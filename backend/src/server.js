import app from './app.js';
import { env } from './config/env.js';
import connectDatabase from '../database/db.js';

const startServer = async () => {
  try {
    await connectDatabase();
    app.locals.database = { connected: true, error: null };
  } catch (error) {
    app.locals.database = { connected: false, error: error.message };

    if (env.nodeEnv === 'production') {
      console.error('Fatal: Could not connect to MongoDB:', error.message);
      process.exit(1);
    }

    console.warn('MongoDB unavailable; starting API in development mode without database access.');
    console.warn(error.message);
  }

  app.listen(env.port, () => {
    console.log(`Academic Resource Hub API running on http://localhost:${env.port}`);
  });
};

startServer();
