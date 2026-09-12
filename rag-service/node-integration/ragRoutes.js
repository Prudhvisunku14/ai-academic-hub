// Example routes to drop into your existing Express app.
// Requires: npm install multer (for handling the uploaded PDF file)

const express = require("express");
const multer = require("multer");
const { ingestPdf, askQuestion, summarizeDocument } = require("./ragClient");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Assumes you have existing auth middleware that sets req.user.id
router.post("/pdfs/upload", upload.single("file"), async (req, res) => {
  try {
    const result = await ingestPdf({
      studentId: req.user.id,
      title: req.body.title || req.file.originalname,
      fileBuffer: req.file.buffer,
      fileName: req.file.originalname,
    });
    res.json(result);
  } catch (err) {
    const message = err.response?.data?.detail || err.message;
    res.status(err.response?.status || 500).json({ error: message });
  }
});

router.post("/assistant/ask", async (req, res) => {
  try {
    const result = await askQuestion({
      studentId: req.user.id,
      question: req.body.question,
      documentId: req.body.documentId || null,
    });
    res.json(result);
  } catch (err) {
    const message = err.response?.data?.detail || err.message;
    res.status(err.response?.status || 500).json({ error: message });
  }
});

router.post("/assistant/summarize", async (req, res) => {
  try {
    const result = await summarizeDocument({
      studentId: req.user.id,
      documentId: req.body.documentId,
    });
    res.json(result);
  } catch (err) {
    const message = err.response?.data?.detail || err.message;
    res.status(err.response?.status || 500).json({ error: message });
  }
});

module.exports = router;

// In your main app.js:
// const ragRoutes = require("./ragRoutes");
// app.use("/api", ragRoutes);
