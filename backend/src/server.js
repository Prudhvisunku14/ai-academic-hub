import app from './app.js';
import { env, validateEnv } from './config/env.js';
import connectDatabase from '../database/db.js';

const start = async () => {
  const problems = validateEnv();
  if (problems.length) {
    problems.forEach((p) => console.error(`[config] ${p}`));
    if (env.isProd) {
      console.error('Refusing to start with an invalid production configuration.');
      process.exit(1);
    }
  }

  try {
    await connectDatabase();
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    if (env.isProd) process.exit(1);
    console.warn('Starting in development without a database; /api routes will return 503 and /api/ready will fail.');
  }

  app.listen(env.port, () => {
    console.log(`Academic Resource Hub API listening on :${env.port} (${env.nodeEnv})`);
  });
};

start();
