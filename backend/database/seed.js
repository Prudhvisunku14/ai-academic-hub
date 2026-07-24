import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';
import Resource from './resource.model.js';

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

const seed = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is missing in backend/.env');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    await Resource.deleteMany();
    await Resource.insertMany(sampleResources);

    console.log('Sample resources inserted successfully');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error.message);
    process.exit(1);
  }
};

seed();
