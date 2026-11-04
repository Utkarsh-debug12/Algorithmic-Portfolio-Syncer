import { AppError } from "../utils/errors.js";
import { logger } from "../logger.js";

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.httpStatus).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details || {},
      },
    });
  }

  // Handle express JSON syntax error
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON payload in request body",
        details: {},
      },
    });
  }

  logger.error({ err, path: req.path }, "Unhandled error caught by error-handler");

  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal server error",
      details: {},
    },
  });
}
