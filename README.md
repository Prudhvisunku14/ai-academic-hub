# Academic Resource Hub

> **Production-readiness update (branch `fix/production-readiness`)** — authentication, per-user isolation,
> persistent RAG (MongoDB-backed embeddings), grounded answers with verified page citations, and honest failure
> handling were added. See [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md), [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md),
> [`docs/RAG_EVALUATION.md`](docs/RAG_EVALUATION.md) and [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md).
>
> Local dev: `backend` (`npm run dev`, `STORAGE_DRIVER=local`), `rag-service` (`pip install -r requirements-dev.txt`,
> `uvicorn main:app --port 8001`), `frontend` (`npm run dev`). Tests: see docs/TEST_RESULTS.md.


Academic Resource Hub is a production-ready full-stack web application for students and developers who want one clean place to save, organize, and revisit academic and coding resources.

It is designed for real daily use:
- Save GitHub repositories, coding problems, tutorials, docs, notes, and articles
- Search quickly across titles, descriptions, and tags
- Filter by category and tags
- Edit or delete saved resources anytime
- Use a calm, productivity-first interface inspired by modern knowledge tools

---

## Project Structure

```text
academic-resource-hub-2/
├── frontend/     # React + Vite + Tailwind application
├── backend/      # Node.js + Express API (contains database/ folder)
├── .env.example
└── README.md
```

---

## Tech Stack

### Frontend
- React
- Vite
- Tailwind CSS
- Lucide React icons

### Backend
- Node.js
- Express
- Mongoose
- Express Validator
- CORS
- Morgan

### Database
- MongoDB Atlas or local MongoDB

---

## Features

- Resource dashboard with clean card-based layout
- Add resource form with validation
- Edit resource flow
- Delete resource flow
- Search across title, description, and tags
- Filter by category
- Filter by tag
- MongoDB text index for backend search support
- Responsive interface for desktop and mobile
- Empty states, loading states, and polished hover behavior

---

## Categories Included

- GitHub
- LinkedIn
- GeeksforGeeks
- LeetCode
- Codeforces
- YouTube
- Documentation
- Blog/Article
- Notes
- Other

---

## Environment Variables

### Root `.env.example`

```env
PORT=9050
MONGODB_URI=mongodb+srv://your-username:your-password@your-cluster.mongodb.net/academic-resource-hub?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-this-in-production
VITE_API_BASE_URL=http://localhost:9050/api
```

### Backend `.env.example`

```env
PORT=9050
MONGODB_URI=mongodb+srv://your-username:your-password@your-cluster.mongodb.net/academic-resource-hub?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-this-in-production
```

---

## Local Development Setup

### 1. Clone or open the project

Place the project on your machine and open the root folder.

### 2. Create environment files

Create these files:

- `backend/.env`
- `frontend/.env`

#### `backend/.env`

```env
PORT=9050
MONGODB_URI=your-mongodb-connection-string
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-this-in-production
```

#### `frontend/.env`

```env
VITE_API_BASE_URL=http://localhost:9050/api
```

### 3. Install backend dependencies

```bash
cd backend
npm install
```

### 4. Install frontend dependencies

```bash
cd frontend
npm install
```

### 5. Start the backend

```bash
cd backend
npm run dev
```

### 6. Start the frontend

```bash
cd frontend
npm run dev
```

### 7. Open the app

Open the frontend local address shown by Vite, usually:

```text
http://localhost:5173
```

---

## MongoDB Atlas Setup

1. Create a MongoDB Atlas account.
2. Create a new cluster.
3. Create a database user.
4. Add your IP address to the network access list.
5. Copy the connection string.
6. Paste it into `backend/.env` as `MONGODB_URI`.
7. Make sure the database name is `academic-resource-hub` or another name you prefer.

Example:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/academic-resource-hub?retryWrites=true&w=majority
```

---

## Seed Sample Data (Optional)

After setting up `backend/.env`, you can insert sample resources.

```bash
cd backend
npm run seed
```

---

## API Endpoints

### Resources

- `POST /api/resources` → Add a new resource
- `GET /api/resources` → Get all resources
- `GET /api/resources/:id` → Get one resource
- `GET /api/resources/search?q=react` → Search resources
- `PUT /api/resources/:id` → Update a resource
- `DELETE /api/resources/:id` → Delete a resource

### Health Check

- `GET /api/health`

### AI Study Assistant

- `POST /api/pdfs/upload` - Upload a PDF and ingest it into the RAG pipeline
- `POST /api/assistant/ask` - Ask a question grounded in uploaded PDFs
- `POST /api/assistant/summarize` - Summarize one uploaded PDF

---

## Backend Deployment Guide

You can deploy the backend to Render or Railway.

### Option A: Deploy Backend on Render

#### 1. Push your code to GitHub
Create a GitHub repository and push this project.

#### 2. Create a new Web Service on Render
- Sign in to Render
- Click **New +**
- Choose **Web Service**
- Connect your GitHub repository

#### 3. Configure the service

Use these settings:
- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`

#### 4. Add environment variables

Add these in Render:

- `PORT` = `10000` or leave default if Render provides one
- `MONGODB_URI` = your MongoDB Atlas connection string
- `CLIENT_URL` = your frontend deployed URL
- `JWT_SECRET` = a long secure random string
- `NODE_ENV` = `production`

#### 5. CORS setup

Make sure `CLIENT_URL` matches your deployed frontend domain exactly.

Example:

```env
CLIENT_URL=https://academic-resource-hub.vercel.app
```

#### 6. Deploy

After deployment, your backend URL will look like:

```text
https://your-backend-name.onrender.com
```

Your API base URL becomes:

```text
https://your-backend-name.onrender.com/api
```

### Option B: Deploy Backend on Railway

#### 1. Create a new Railway project
- Sign in to Railway
- Choose **Deploy from GitHub Repo**
- Select your repository

#### 2. Configure the backend service
- Set the root directory to `backend`
- Railway will detect Node.js automatically

#### 3. Add environment variables
Add:
- `MONGODB_URI`
- `CLIENT_URL`
- `JWT_SECRET`
- `NODE_ENV=production`

#### 4. Deploy
After deployment, copy your public backend URL.

---

## Frontend Deployment Guide

You can deploy the frontend to Vercel or Netlify.

### Option A: Deploy Frontend on Vercel

#### 1. Import the project
- Sign in to Vercel
- Click **Add New Project**
- Import your GitHub repository

#### 2. Configure the frontend
Use these settings:
- Root directory: `frontend`
- Framework preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`

#### 3. Add environment variable

Add:

```env
VITE_API_BASE_URL=https://your-backend-name.onrender.com/api
```

#### 4. Deploy
Once deployed, copy your frontend domain.

#### 5. Update backend CORS
Set backend `CLIENT_URL` to your Vercel URL.

### Option B: Deploy Frontend on Netlify

#### 1. Create a new site from Git
- Sign in to Netlify
- Choose your GitHub repository

#### 2. Configure build settings
- Base directory: `frontend`
- Build command: `npm run build`
- Publish directory: `frontend/dist`

#### 3. Add environment variable

```env
VITE_API_BASE_URL=https://your-backend-name.onrender.com/api
```

#### 4. Deploy
After deployment, update your backend `CLIENT_URL` with the Netlify domain.

---

## Production Checklist

Before going live, make sure you:

- Use MongoDB Atlas instead of a local database
- Set a secure `JWT_SECRET`
- Set `NODE_ENV=production`
- Set `CLIENT_URL` to the exact frontend domain
- Set `VITE_API_BASE_URL` to the exact backend API URL
- Test create, edit, delete, and search flows after deployment

---

## Notes on Authentication

This version includes JWT-related environment preparation, but the main resource flow is currently focused on the core resource management experience.

If you want to extend this into multi-user mode, the next realistic step is:
- Add a User model
- Add register/login endpoints
- Attach each resource to a user ID
- Protect the resource routes with JWT middleware

---

## Why This Project Feels Real

This app is intentionally designed as a practical portfolio project rather than a tutorial-style CRUD build:

- Clear separation of frontend, backend, and database logic
- MVC structure on the backend
- Validation and error handling
- Searchable and filterable interface
- Thoughtful empty and loading states
- Clean visual system suitable for daily academic use
- Real deployment path with MongoDB Atlas and modern hosting platforms

---

## License

You can use this project as a personal portfolio piece or as a base for your own productivity product.
