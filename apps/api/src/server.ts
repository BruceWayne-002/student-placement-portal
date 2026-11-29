
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import healthRoutes from "./routes/health.routes.js";
import studentsRoutes from "./routes/students.routes.js";
dotenv.config();

const app = express();

const PORT = process.env.PORT || 5000;
const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

app.use(cors({
  origin: FRONTEND_URL
}));

app.use(express.json({ limit: "10mb" }));

app.use("/api/health", healthRoutes);
app.use("/api/students", studentsRoutes);

app.listen(PORT, () => {
  console.log(`API running at http://localhost:${PORT}`);
});
