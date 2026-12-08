import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';
import Resource from './resource.model.js';
import User from './user.model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const sampleResources = [
  {
    title: 'React Official Documentation',
    link: 'https://react.dev',
    category: 'Documentation',
    description: 'The official React docs for learning hooks, components, and modern patterns.',
    tags: ['react', 'frontend', 'docs'],
  },
  {
    title: 'NeetCode Blind 75 Walkthrough',
    link: 'https://www.youtube.com/watch?v=KLlXCFG5TnA',
    category: 'YouTube',
    description: 'A practical coding interview preparation video that students revisit often.',
    tags: ['interview', 'dsa', 'youtube'],
  },
  {
    title: 'Node.js Design Patterns Repository',
    link: 'https://github.com/PacktPublishing/Node.js-Design-Patterns-Third-Edition',
    category: 'GitHub',
    description: 'Examples and architecture patterns for writing cleaner Node.js applications.',
    tags: ['nodejs', 'architecture', 'backend'],
  },
];

// Development helper. Seeds sample resources for ONE existing user (SEED_USERNAME).
// It never touches other users' data and refuses to run in production.
const seed = async () => {
  try {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing in backend/.env');
    const username = (process.env.SEED_USERNAME || '').toLowerCase();
    if (!username) throw new Error('Set SEED_USERNAME to an existing account (register one first)');

    await mongoose.connect(process.env.MONGODB_URI);
    const user = await User.findOne({ username });
    if (!user) throw new Error(`No user "${username}". Register it first.`);

    await Resource.deleteMany({ owner: user._id, 'metadata.seed': true });
    await Resource.insertMany(sampleResources.map((r) => ({ ...r, owner: user._id, metadata: { seed: true } })));

    console.log(`Sample resources inserted for ${username}`);
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exit(1);
  }
};

seed();
