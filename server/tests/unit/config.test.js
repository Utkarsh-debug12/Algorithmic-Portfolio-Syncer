import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { configSchema } from "../../src/config.js";

describe("Config Schema Validation", () => {
  const baseValidEnv = {
    SERVER_SHARED_SECRET: "dev-secret-change-me-at-least-some-chars",
  };

  test("accepts valid default configuration", () => {
    const parsed = configSchema.parse(baseValidEnv);
    assert.equal(parsed.SERVER_HOST, "127.0.0.1");
    assert.equal(parsed.SERVER_PORT, 4310);
    assert.equal(parsed.NODE_ENV, "development");
    assert.equal(parsed.SYNC_UPDATE_EXISTING, false);
  });

  test("allows IPv6 loopback ::1", () => {
    const parsed = configSchema.parse({
      ...baseValidEnv,
      SERVER_HOST: "::1",
    });
    assert.equal(parsed.SERVER_HOST, "::1");
  });

  test("rejects non-loopback host (0.0.0.0)", () => {
    assert.throws(
      () => {
        configSchema.parse({
          ...baseValidEnv,
          SERVER_HOST: "0.0.0.0",
        });
      },
      (err) => {
        assert.match(err.message, /SERVER_HOST must be loopback/);
        return true;
      }
    );
  });

  test("rejects external host (e.g. 192.168.1.10)", () => {
    assert.throws(
      () => {
        configSchema.parse({
          ...baseValidEnv,
          SERVER_HOST: "192.168.1.10",
        });
      },
      (err) => {
        assert.match(err.message, /SERVER_HOST must be loopback/);
        return true;
      }
    );
  });

  test("coerces boolean strings correctly", () => {
    const parsedTrue = configSchema.parse({
      ...baseValidEnv,
      PREMIUM_ENABLED: "true",
      SYNC_DRY_RUN: "1",
    });
    assert.equal(parsedTrue.PREMIUM_ENABLED, true);
    assert.equal(parsedTrue.SYNC_DRY_RUN, true);

    const parsedFalse = configSchema.parse({
      ...baseValidEnv,
      PREMIUM_ENABLED: "false",
      SYNC_DRY_RUN: "0",
    });
    assert.equal(parsedFalse.PREMIUM_ENABLED, false);
    assert.equal(parsedFalse.SYNC_DRY_RUN, false);
  });
});
