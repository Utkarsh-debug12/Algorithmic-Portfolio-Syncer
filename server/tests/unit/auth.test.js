import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { authMiddleware } from "../../src/middleware/auth.js";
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
