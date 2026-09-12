import mongoose from 'mongoose';

export const dbRequired = (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }

  const database = req.app.locals.database || {};

  return res.status(503).json({
    success: false,
    message: 'Database is unavailable. Check MongoDB Atlas network access or MONGODB_URI.',
    database: {
      connected: false,
      error: database.error || 'MongoDB is not connected',
    },
  });
};
