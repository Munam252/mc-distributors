// M&C Distributors — auth utilities
//
// Multi-role model:
//   - Each user has a list of roles (e.g. [ADMIN, ACCOUNTANT]).
//   - On login they pick which role to ACT AS for this session (the "activeRole").
//     Single-role users skip the picker and use that one role automatically.
//   - The JWT cookie carries: { sub, name, roles[], activeRole }.
//   - requireRole(...) enforces against activeRole (not the union of all their roles)
//     because the user explicitly chose to act as that role this session.
//   - They can switch hats mid-session via the topbar dropdown (re-signs the JWT).
//
// IMPORTANT (Next.js 16): proxy alone is NOT enough. Always re-check auth
// inside server actions/route handlers using requireUser()/requireRole().

import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, landingPathForRoleLite } from "@/lib/auth-shared";

// Re-export so other server modules keep importing from "@/lib/auth".
export { SESSION_COOKIE };

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const SESSION_TTL_SECONDS = 60 * 60 * 8;  // 8 hours — typical work shift
const PENDING_COOKIE      = "mc_pending"; // short-lived, between login + role pick
const PENDING_TTL_SECONDS = 5 * 60;       // 5 min — long enough to pick a role

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET is missing or shorter than 32 characters. Set it in .env."
    );
  }
  return new TextEncoder().encode(secret);
}

// ─────────────────────────────────────────────
// Password hashing
// ─────────────────────────────────────────────

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 12);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

// ─────────────────────────────────────────────
// Session JWT
// ─────────────────────────────────────────────

export type SessionPayload = JWTPayload & {
  sub:        string;        // user id
  name:       string;
  roles:      UserRole[];    // every role this user holds
  activeRole: UserRole;      // the role they are acting as this session
};

export async function signSession(
  payload: Omit<SessionPayload, "iat" | "exp">,
): Promise<string> {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────
// Cookie helpers (server-only)
// ─────────────────────────────────────────────

export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

// ─────────────────────────────────────────────
// Current user (for Server Components & Server Actions)
// ─────────────────────────────────────────────

export async function getCurrentUser(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return await verifySession(token);
}

export async function requireUser(): Promise<SessionPayload> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Enforces that the user's CURRENT ACTIVE role is in the allowlist.
 * If they hold multiple roles but are acting as a non-allowed one, they get /forbidden
 * — they can switch hats in the topbar to access this page.
 */
export async function requireRole(...allowed: UserRole[]): Promise<SessionPayload> {
  const user = await requireUser();
  if (!allowed.includes(user.activeRole)) redirect("/forbidden");
  return user;
}

// ─────────────────────────────────────────────
// Login flow
// ─────────────────────────────────────────────

export const loginSchema = z.object({
  email:    z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export type LoginResult =
  | { ok: true;  userId: string; name: string; roles: UserRole[] }
  | { ok: false; error: string };

/**
 * Validates credentials. Does NOT set the cookie yet — the caller decides
 * whether to set an activeRole directly (single-role user) or send them to
 * /select-role (multi-role user).
 */
export async function login(input: LoginInput): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active) {
    return { ok: false, error: "Invalid email or password" };
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { ok: false, error: "Invalid email or password" };
  }
  if (user.roles.length === 0) {
    return { ok: false, error: "Your account has no role assigned. Contact the admin." };
  }

  return { ok: true, userId: user.id, name: user.name, roles: user.roles };
}

/**
 * Issue a session cookie with a chosen activeRole.
 * Used by:
 *   - login action (single-role users, after successful credential check)
 *   - /select-role action (multi-role users, after they pick)
 *   - topbar role switcher (mid-session hat change)
 *
 * Re-validates against the DB that the user actually holds the requested role
 * (defense in depth — never trust client-supplied role).
 */
export async function startSessionAs(userId: string, activeRole: UserRole): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active)                  throw new Error("User not found or inactive");
  if (!user.roles.includes(activeRole))       throw new Error("User does not hold the requested role");

  const token = await signSession({
    sub:        user.id,
    name:       user.name,
    roles:      user.roles,
    activeRole,
  });
  await setSessionCookie(token);
}

/** Where to land a user given their active role. */
export function landingPathForRole(role: UserRole): string {
  return landingPathForRoleLite(role);
}

// ─────────────────────────────────────────────
// Pending-login flow (for multi-role users between login and role pick)
// ─────────────────────────────────────────────

type PendingPayload = JWTPayload & {
  sub:   string;
  name:  string;
  roles: UserRole[];
};

export async function setPendingCookie(p: Omit<PendingPayload, "iat" | "exp">): Promise<void> {
  const token = await new SignJWT(p)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${PENDING_TTL_SECONDS}s`)
    .sign(secretKey());
  const jar = await cookies();
  jar.set(PENDING_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PENDING_TTL_SECONDS,
  });
}

export async function getPending(): Promise<PendingPayload | null> {
  const jar = await cookies();
  const token = jar.get(PENDING_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return payload as PendingPayload;
  } catch {
    return null;
  }
}

export async function clearPendingCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(PENDING_COOKIE);
}
