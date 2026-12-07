export const errorHandler = (error, _req, res, _next) => {
  let status = error.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = error.message || 'Something went wrong';

  if (error.name === 'MulterError') {
    status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'File is too large.' : error.message;
  } else if (error.type === 'entity.too.large') {
    status = 413;
    message = 'Request body is too large.';
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body.';
  } else if (error.name === 'ValidationError' || error.name === 'CastError') {
    status = 400;
  } else if (error.code === 11000) {
    status = 409;
    message = 'Duplicate value.';
  }

  if (status >= 500) console.error(`[error] ${status} ${message}`, error.cause?.message || '');
  // Never leak internals for unexpected 5xx errors in production.
  if (status === 500 && process.env.NODE_ENV === 'production') message = 'Internal server error';

  res.status(status).json({
    success: false,
    message,
    ...(error.code && typeof error.code === 'string' ? { code: error.code } : {}),
    ...(process.env.NODE_ENV === 'production' ? {} : { stack: error.stack }),
  });
};
