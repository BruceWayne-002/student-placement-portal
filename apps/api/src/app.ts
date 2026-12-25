import express from "express";
import cors from "cors";

import healthRoutes from "./routes/health.routes.js";
import studentsRoutes from "./routes/students.routes.js";
import institutionsRoutes from "./routes/institutions.routes.js";
import organizationsRoutes from "./routes/organizations.routes.js";

const app = express();

const allowedOrigins = [
  "http://localhost:5173",
  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));

app.use("/api/health", healthRoutes);
app.use("/api/students", studentsRoutes);
app.use("/api/institutions", institutionsRoutes);
app.use("/api/organizations", organizationsRoutes);

export default app;