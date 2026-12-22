import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const handleCastError = (err) =>
  new AppError(`Invalid ${err.path}: ${err.value}`, 400);

const handleDuplicateFieldsError = (err) => {
  const duplicateKeys = Object.keys(err.keyValue || {});
  const fieldList = duplicateKeys.length > 0 ? duplicateKeys.join(', ') : 'field';
  return new AppError(`Duplicate value for ${fieldList}. Please use a different value.`, 409);
};

const handleValidationError = (err) => {
  const messages = Object.values(err.errors || {}).map((item) => item.message);
  return new AppError('Validation failed', 400, messages);
};

const handleJwtError = () =>
  new AppError('Invalid authentication token. Please sign in again.', 401);

const handleJwtExpiredError = () =>
  new AppError('Authentication token has expired. Please sign in again.', 401);

export const errorHandler = (err, req, res, _next) => {
  let normalizedError = err;

  if (err.name === 'CastError') normalizedError = handleCastError(err);
  else if (err.code === 11000) normalizedError = handleDuplicateFieldsError(err);
  else if (err.name === 'ValidationError') normalizedError = handleValidationError(err);
  else if (err.name === 'JsonWebTokenError') normalizedError = handleJwtError();
  else if (err.name === 'TokenExpiredError') normalizedError = handleJwtExpiredError();
  else if (err.type === 'entity.parse.failed') {
    normalizedError = new AppError('Malformed JSON payload in request body.', 400);
  }

  const statusCode = normalizedError.statusCode || 500;
  const status = normalizedError.status || (String(statusCode).startsWith('4') ? 'fail' : 'error');
  const message =
    normalizedError.isOperational || !env.isProduction
      ? normalizedError.message || 'Internal server error'
      : 'Something went wrong. Please try again later.';

  if (!normalizedError.isOperational || statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl} -> ${statusCode}:`, err);
  }

  const responseBody = {
    success: false,
    status,
    message,
    ...(normalizedError.details ? { details: normalizedError.details } : {}),
    ...(!env.isProduction ? { stack: err.stack } : {}),
  };

  res.status(statusCode).json(responseBody);
};
