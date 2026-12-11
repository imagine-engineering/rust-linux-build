import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateSnapshot } from "../site/assets/model.mjs";

const [previous, candidate] = process.argv.slice(2).map((path) =>
  validateSnapshot(JSON.parse(readFileSync(path, "utf8")))
);
const automatic = new Set([
  "status", "verification", "targetVerification", "buildVerification",
  "parityVerification", "contractVerification", "anneal"
]);
const reviewed = (snapshot) => snapshot.tasks.map((row) =>
  Object.fromEntries(Object.entries(row).filter(([field]) => !automatic.has(field)))
);
assert.deepEqual(reviewed(candidate), reviewed(previous));
