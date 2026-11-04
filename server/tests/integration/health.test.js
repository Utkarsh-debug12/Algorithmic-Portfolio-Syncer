import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { runMigrations } from "../../scripts/migrate.js";
import { closeDb } from "../../src/repositories/db.js";

describe("Health Route Integration", () => {
  let app;

  before(() => {
    // Ensure migrations are run on the test db
    runMigrations();
    app = createApp();
  });

  after(() => {
    closeDb();
  });

  test("GET /api/v1/health responds with 200 without requiring auth", async () => {
    const res = await request(app).get("/api/v1/health");

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.version, "0.2.0");
    assert.ok(typeof res.body.tools === "object");
    assert.ok("clangFormat" in res.body.tools);
    assert.ok("black" in res.body.tools);
    assert.ok("python" in res.body.tools);
    assert.ok(res.body.github === "configured" || res.body.github === "missing");
  });

  test("Protected routes without X-APS-Secret return 401", async () => {
    // Mounting a dummy route behind auth
    const testApp = createApp();
    testApp.get("/api/v1/dummy-protected", (req, res) => res.json({ secret: true }));

    const res = await request(testApp).get("/api/v1/dummy-protected");
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "UNAUTHORIZED");
  });
});
