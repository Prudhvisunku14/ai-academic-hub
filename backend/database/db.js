import mongoose from 'mongoose';
import { env } from '../src/config/env.js';

let mongoServer = null;

const connectDatabase = async () => {
  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is missing. Add it to your environment variables.');
  }

  // Mask password for safe logging
  const maskedUri = env.mongoUri.replace(/:([^@]+)@/, ':****@');
  console.log(`Connecting to MongoDB URI: ${maskedUri}`);

  try {
    // Attempt connecting to the user's Atlas cluster with a shorter 5s timeout
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log('MongoDB connected successfully to Atlas');
  } catch (err) {
    console.warn(`[DB Connection] Atlas MongoDB connection failed: ${err.message}`);
    console.log('[DB Connection] Spinning up Local In-Memory MongoDB Server as fallback...');
    
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      mongoServer = await MongoMemoryServer.create();
      const localUri = mongoServer.getUri();
      console.log(`[DB Connection] Connecting to Local In-Memory MongoDB URI: ${localUri}`);
      
      await mongoose.connect(localUri);
      console.log('[DB Connection] MongoDB connected successfully to Local In-Memory Server');
    } catch (localErr) {
      console.error(`[DB Connection] Failed to spin up local in-memory MongoDB fallback: ${localErr.message}`);
      throw err; // throw original Atlas connection error if fallback fails
    }
  }
};

export default connectDatabase;
