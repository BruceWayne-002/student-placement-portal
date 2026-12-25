
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import healthRoutes from "./routes/health.routes.js";
import studentsRoutes from "./routes/students.routes.js";
import institutionsRoutes from "./routes/institutions.routes.js";
import organizationsRoutes from "./routes/organizations.routes.js";

dotenv.config({
  path: "apps/api/.env",
  override: true,
});

const app = express();

const PORT = process.env.PORT || 5000;
const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

// Middleware
app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));

// API routes
app.use("/api/health", healthRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/institutions", institutionsRoutes);
app.use("/api/organizations", organizationsRoutes);

app.listen(PORT, () => {
  console.log(`API running at http://localhost:${PORT}`);
  console.log(`Allowed frontend origin: ${FRONTEND_URL}`);
});
