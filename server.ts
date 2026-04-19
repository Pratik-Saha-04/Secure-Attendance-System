import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import authRouter from "./server/api/auth.js";
import adminRouter from "./server/api/admin.js";
import attendanceRouter from "./server/api/attendance.js";
import { initScheduler } from "./server/core/scheduler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 7860;

  app.use(express.json({ limit: '50mb' })); // Increased limit for video uploads

  // API routes
  app.use("/api/auth", authRouter);
  app.use("/api/classrooms", adminRouter);
  app.use("/api/attendance", attendanceRouter);

  // Serve static frontend for Phase 5
  app.use('/student', express.static(path.join(__dirname, 'frontend')));
  app.get('/student', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'student.html'));
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    const publicUrl = process.env.APP_URL || process.env.SPACE_HOST ? `https://${process.env.SPACE_HOST || process.env.APP_URL}` : `http://localhost:${PORT}`;
    console.log(`Server successfully bound to 0.0.0.0 manually exposing port ${PORT}`);
    console.log(`Publicly accessible via your Hugging Face Space URL or APP_URL: ${publicUrl}`);
    initScheduler();
  });
}

startServer();
