-- Migrate user.role (single) → user.roles (array)
-- Preserves data: every existing single role becomes a one-element array.

-- 1. Add new column with a default of empty array so the ADD COLUMN succeeds.
ALTER TABLE "users" ADD COLUMN "roles" "UserRole"[] NOT NULL DEFAULT ARRAY[]::"UserRole"[];

-- 2. Copy existing single role into the new array column.
UPDATE "users" SET "roles" = ARRAY["role"]::"UserRole"[];

-- 3. Drop the old single-role column.
ALTER TABLE "users" DROP COLUMN "role";

-- 4. Drop the default — application code is responsible for setting roles on create.
ALTER TABLE "users" ALTER COLUMN "roles" DROP DEFAULT;
