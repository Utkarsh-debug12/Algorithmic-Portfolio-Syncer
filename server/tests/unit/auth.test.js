import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { authMiddleware } from "../../src/middleware/auth.js";
import { corsMiddleware } from "../../src/middleware/cors.js";
import { config } from "../../src/config.js";
import { AppError } from "../../src/utils/errors.js";

describe("Auth Middleware", () => {
  test("calls next() with AppError 401 when header is missing", () => {
    let capturedError = null;
    const req = { headers: {} };
    const res = {};
    const next = (err) => {
      capturedError = err;
    };

    authMiddleware(req, res, next);
    assert.ok(capturedError instanceof AppError);
    assert.equal(capturedError.httpStatus, 401);
    assert.equal(capturedError.code, "UNAUTHORIZED");
  });

  test("calls next() with AppError 401 when secret does not match", () => {
    let capturedError = null;
    const req = { headers: { "x-aps-secret": "wrong-secret-value-definitely" } };
    const res = {};
    const next = (err) => {
      capturedError = err;
    };

    authMiddleware(req, res, next);
    assert.ok(capturedError instanceof AppError);
    assert.equal(capturedError.httpStatus, 401);
    assert.equal(capturedError.code, "UNAUTHORIZED");
  });

  test("calls next() with no error when secret matches exactly", () => {
    let calledWithoutError = false;
    const req = { headers: { "x-aps-secret": config.SERVER_SHARED_SECRET } };
    const res = {};
    const next = (err) => {
      assert.equal(err, undefined);
      calledWithoutError = true;
    };

    authMiddleware(req, res, next);
    assert.equal(calledWithoutError, true);
  });
});

describe("CORS Middleware", () => {
  test("allows requests without origin header (curl/internal)", () => {
    let called = false;
    const req = { headers: {} };
    const res = { setHeader: () => {} };
    corsMiddleware(req, res, (err) => {
      assert.equal(err, undefined);
      called = true;
    });
    assert.equal(called, true);
  });

  test("allows chrome-extension origin", () => {
    let called = false;
    const headers = {};
    const req = { headers: { origin: "chrome-extension://myrandomextensionid12345" } };
    const res = {
      setHeader: (k, v) => {
        headers[k] = v;
      },
    };
    corsMiddleware(req, res, (err) => {
      assert.equal(err, undefined);
      called = true;
    });
    assert.equal(called, true);
    assert.equal(
      headers["Access-Control-Allow-Origin"],
      "chrome-extension://myrandomextensionid12345"
    );
  });

  test("allows moz-extension origin", () => {
    let called = false;
    const req = { headers: { origin: "moz-extension://a4f2-98ab" } };
    const res = { setHeader: () => {} };
    corsMiddleware(req, res, (err) => {
      assert.equal(err, undefined);
      called = true;
    });
    assert.equal(called, true);
  });

  test("rejects arbitrary web origins (malicious website)", () => {
    let capturedError = null;
    const req = { headers: { origin: "https://evil-site.com" } };
    const res = { setHeader: () => {} };
    corsMiddleware(req, res, (err) => {
      capturedError = err;
    });
    assert.ok(capturedError instanceof AppError);
    assert.equal(capturedError.httpStatus, 403);
    assert.equal(capturedError.code, "FORBIDDEN");
  });
});
