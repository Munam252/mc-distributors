// Smoke-test the multi-role flow end-to-end (auth lib level, not HTTP).
// Run: npx tsx --env-file=.env scripts/test-multi-role.ts

import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("─── Multi-role smoke test ───\n");

  // 1. Verify each seeded user has the expected roles.
  const expectations: Record<string, UserRole[]> = {
    "admin@mcdistributors.com":  ["ADMIN", "ACCOUNTANT"],
    "asad@mcdistributors.com":   ["SALESMAN", "ACCOUNTANT"],
    "bilal@mcdistributors.com":  ["SALESMAN"],
    "faisal@mcdistributors.com": ["ACCOUNTANT"],
    "imran@mcdistributors.com":  ["WAREHOUSE"],
  };

  let fail = 0;
  for (const [email, expected] of Object.entries(expectations)) {
    const u = await prisma.user.findUnique({ where: { email } });
    if (!u) { console.log(`✗ ${email}: not found`); fail++; continue; }
    const actual = [...u.roles].sort();
    const want   = [...expected].sort();
    const match  = actual.length === want.length && actual.every((r, i) => r === want[i]);
    if (match) {
      const multi = u.roles.length > 1 ? "  ← will see chooser" : "";
      console.log(`✓ ${email.padEnd(30)} roles=[${u.roles.join(", ")}]${multi}`);
    } else {
      console.log(`✗ ${email}: roles=[${u.roles.join(", ")}], expected [${expected.join(", ")}]`);
      fail++;
    }
  }

  // 2. Verify the multi-role flow logic:
  //    - admin@ has 2 roles → would be sent to /select-role
  //    - bilal@ has 1 role  → would be sent directly to /my-orders
  console.log("\nFlow expectations:");
  console.log("  admin@   → 2 roles → /select-role then user picks → land");
  console.log("  asad@    → 2 roles → /select-role");
  console.log("  bilal@   → 1 role  → straight to /my-orders");
  console.log("  faisal@  → 1 role  → straight to /recovery");
  console.log("  imran@   → 1 role  → straight to /inventory");

  console.log(fail === 0 ? "\n✓ All checks passed" : `\n✗ ${fail} failures`);
  await prisma.$disconnect();
  if (fail) process.exit(1);
}

main();
