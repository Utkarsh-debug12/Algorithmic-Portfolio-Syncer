import { AppError } from "../utils/errors.js";

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(
        new AppError("VALIDATION_ERROR", 422, "Invalid request payload", result.error.flatten())
      );
    }
    req.validatedBody = result.data;
    next();
  };
}
