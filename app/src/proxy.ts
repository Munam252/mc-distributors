// M&C Distributors — route protection (Next.js 16 "proxy", formerly middleware).
//
// Rules:
//   - /login, /forbidden          → always public
//   - /select-role                → public, but only useful with a pending cookie
//   - everything else             → requires a valid session cookie (mc_session)
//   - logged-in user hitting /login or /select-role → bounced to their landing
//
// SECURITY NOTE: Proxy alone is NOT sufficient (Next.js 16 docs). Server actions
// can bypass the matcher, so requireUser()/requireRole() are also enforced
// inside each protected page/action.

import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { SESSION_COOKIE, landingPathForRoleLite } from "@/lib/auth-shared";

const ALWAYS_PUBLIC = new Set(["/login", "/forbidden", "/select-role"]);

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET ?? "";
  return new TextEncoder().encode(secret);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;

  let activeRole: string | undefined;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secretKey());
      activeRole = (payload as { activeRole?: string }).activeRole;
    } catch {
      // invalid/expired → treat as logged out
    }
  }
  const isAuthed = !!activeRole;
  const isPublic = ALWAYS_PUBLIC.has(pathname);

  // Authenticated users shouldn't sit on the login or chooser pages.
  if (isAuthed && (pathname === "/login" || pathname === "/select-role")) {
    return NextResponse.redirect(new URL(landingPathForRoleLite(activeRole), request.url));
  }

  // Unauthenticated request to a protected path → /login (?next= preserves intent).
  if (!isAuthed && !isPublic) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico)).*)",
  ],
};
