import mongoose from 'mongoose';

export const dbRequired = (_req, res, next) => {
  if (mongoose.connection.readyState === 1) return next();
  return res.status(503).json({ success: false, message: 'Database is unavailable. Please try again shortly.' });
};
