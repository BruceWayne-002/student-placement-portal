
import { Router } from "express";
import { supabase } from "../config/supabase.js";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Student Data Portal API is running"
  });
});

router.get("/database", async (_req, res) => {
  try {
    const { error } = await supabase
      .from("colleges")
      .select("id")
      .limit(1);

    if (error) {
      throw error;
    }

    res.status(200).json({
      success: true,
      message: "Supabase database connected successfully"
    });
  } catch (error) {
    console.error("Database connection failed:", error);

    res.status(503).json({
      success: false,
      message: "Database connection or colleges table check failed"
    });
  }
});

export default router;
