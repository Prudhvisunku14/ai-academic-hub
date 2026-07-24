import mongoose from 'mongoose';
import { env } from '../src/config/env.js';

const connectDatabase = async () => {
  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is missing. Add it to your environment variables.');
  }

  // Mask password for safe logging
  const maskedUri = env.mongoUri.replace(/:([^@]+)@/, ':****@');
  console.log(`Connecting to MongoDB URI: ${maskedUri}`);

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 15000,
    });
    console.log('MongoDB connected successfully');
  } catch (err) {
    console.error('Error connecting to MongoDB:', err.message);
    throw err;
  }
};

export default connectDatabase;
