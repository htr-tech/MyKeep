import { createHash } from "node:crypto";

// Derive a stable local D1 UUID from the database name so `cf dev` and
// `npm run db:local` always target the same local database without storing
// account-specific identifiers in the repository.
export function localDatabaseId(name) {
  const digest = createHash("sha256").update(name).digest("hex");
  return [
    digest.slice(0, 8),
    digest.slice(8, 12),
    `4${digest.slice(13, 16)}`,
    `8${digest.slice(17, 20)}`,
    digest.slice(20, 32),
  ].join("-");
}
