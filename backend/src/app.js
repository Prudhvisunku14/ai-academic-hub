import path from 'path';
import fs from 'fs';
import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import resourceRoutes from './routes/resource.routes.js';
import aiRoutes from './routes/ai.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import { errorHandler } from './middleware/error.middleware.js';
import { notFound } from './middleware/notFound.middleware.js';
import { env } from './config/env.js';

const app = express();

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.use(
  cors({
    origin: env.clientUrl === '*' ? true : env.clientUrl.split(',').map((item) => item.trim()),
    credentials: true,
  }),
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(morgan('dev'));

// Serve uploaded static files (PDFs, DOCX, thumbnails)
app.use('/uploads', express.static(uploadDir));

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Academic Resource Hub API is healthy',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/resources', resourceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/upload', uploadRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
