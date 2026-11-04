import { config } from "../config.js";
import { AppError } from "../utils/errors.js";

export function corsMiddleware(req, res, next) {
  const origin = req.headers.origin;
  const allowedOrigin = `chrome-extension://${config.EXTENSION_ID}`;

  if (!origin) {
    // Non-browser requests (e.g., curl, internal tests) do not send Origin
    return next();
  }

  if (origin !== allowedOrigin) {
    return next(new AppError("FORBIDDEN", 403, `Origin ${origin} is not allowed`));
  }

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-APS-Secret");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  next();
}
