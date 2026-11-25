import assert from "node:assert/strict";
import test from "node:test";
import { approvedPackages, packageSavings, weeklyCooldownMs } from "../lib/walletMonetization";

test("package savings use the approved price of an individual hour", () => {
  const unit = approvedPackages[0].price_minor;
  assert.deepEqual(approvedPackages.map(row => row.price_minor), [19900, 54900, 84900, 149000]);
  assert.deepEqual(approvedPackages.map(row => packageSavings(row.hours, row.price_minor, unit)), [0, 8, 15, 25]);
  assert.equal(weeklyCooldownMs / 3_600_000, 168);
});
