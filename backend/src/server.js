import app from './app.js';
import { env } from './config/env.js';
import connectDatabase from '../database/db.js';

const startServer = async () => {
  try {
    await connectDatabase();
  } catch (error) {
    console.error('Fatal: Could not connect to MongoDB:', error.message);
    process.exit(1);
  }

  app.listen(env.port, () => {
    console.log(`Academic Resource Hub API running on http://localhost:${env.port}`);
  });
};

startServer();
