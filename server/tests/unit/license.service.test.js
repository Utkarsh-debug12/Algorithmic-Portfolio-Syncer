import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { isValidLicenseFormat, isPremiumActive } from "../../src/services/license.service.js";

describe("License Service", () => {
  test("accepts valid APS license key formats", () => {
    assert.equal(isValidLicenseFormat("APS-ABCD-1234-EF56"), true);
    assert.equal(isValidLicenseFormat("APS-0000-AAAA-ZZZZ"), true);
    assert.equal(isValidLicenseFormat("  APS-XXXX-YYYY-ZZZZ  "), true);
  });

  test("rejects invalid license key formats", () => {
    assert.equal(isValidLicenseFormat(""), false);
    assert.equal(isValidLicenseFormat(null), false);
    assert.equal(isValidLicenseFormat("INVALID-KEY"), false);
    assert.equal(isValidLicenseFormat("APS-123-456-789"), false);
    assert.equal(isValidLicenseFormat("APS-abcd-1234-ef56"), false); // Lowercase rejected
  });

  test("isPremiumActive checks PREMIUM_ENABLED and license key", () => {
    assert.equal(
      isPremiumActive({ PREMIUM_ENABLED: false, LICENSE_KEY: "APS-ABCD-1234-EF56" }),
      false
    );
    assert.equal(isPremiumActive({ PREMIUM_ENABLED: true, LICENSE_KEY: "invalid-key" }), false);
    assert.equal(
      isPremiumActive({ PREMIUM_ENABLED: true, LICENSE_KEY: "APS-ABCD-1234-EF56" }),
      true
    );
  });
});
