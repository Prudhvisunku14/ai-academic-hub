import mongoose from 'mongoose';
import { env } from '../src/config/env.js';

/** Connects to MongoDB or throws. There is deliberately NO in-memory fallback: silently
 *  switching to a throw-away database would make user data disappear on restart. */
const connectDatabase = async () => {
  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is missing. Add it to your environment variables.');
  }
  const masked = env.mongoUri.replace(/:([^@/]+)@/, ':****@');
  console.log(`Connecting to MongoDB: ${masked}`);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  console.log('MongoDB connected');
};

export default connectDatabase;
