import crypto from "node:crypto";
import { config } from "../config.js";
import { AppError } from "../utils/errors.js";

export function authMiddleware(req, res, next) {
  const secret = req.headers["x-aps-secret"];
  if (!secret || typeof secret !== "string") {
    return next(new AppError("UNAUTHORIZED", 401, "Missing X-APS-Secret header"));
  }

  const expected = config.SERVER_SHARED_SECRET;
  const bufSecret = Buffer.from(secret, "utf-8");
  const bufExpected = Buffer.from(expected, "utf-8");

  if (bufSecret.length !== bufExpected.length || !crypto.timingSafeEqual(bufSecret, bufExpected)) {
    return next(new AppError("UNAUTHORIZED", 401, "Invalid X-APS-Secret header"));
  }

  next();
}
