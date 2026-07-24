## Overview
A full-stack web application for students and developers to store, organize, and quickly access academic and coding-related resources with a clean, Notion-inspired UI.

## Skills
- Desktop Window [required] — renders all UI via React/TypeScript desktop windows
- Notion Style [required] — provides the off-white canvas, warm gray sidebar, calm blue accent visual design for all windows
- Design Style Picker [required] — routes each Kro window to the Notion visual style after loading
- App LLM Integration [required] — embeds generative AI text generation for resource suggestions and summarization without requiring an API key

## Components
- Dashboard Window — displays all saved resources in a card-based layout with title, category, description, and quick actions
- Add Resource Window — form-based window for adding new resources with title, link, category dropdown, description, and tags
- Search/Filter Window — provides search bar and category/tag filtering over the resource list
- Resources API (backend service) — Express-based REST API handling CRUD operations for resources with MongoDB persistence
- JWT Auth Middleware — optional authentication layer supporting user-specific resource isolation

## Tech Stack
- Frontend: React + Vite + Tailwind CSS with Notion-style design tokens
- Backend: Node.js + Express with MVC folder structure
- Database: MongoDB + Mongoose with text index for search
- AI Integration: krow_openai package for text generation and summarization
- Deployment: Render/Railway for backend, Vercel/Netlify for frontend
- Auth (optional): JWT-based authentication with bcrypt password hashing