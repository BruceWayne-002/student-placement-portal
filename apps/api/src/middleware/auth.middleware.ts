
import type { Request, Response, NextFunction } from "express";
import { supabase } from "../config/supabase.js";

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userRole?: "placement_head" | "placement_staff";
}

const ALLOWED_ROLES = ["placement_head", "placement_staff"] as const;

export async function requirePlacementTeam(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Access token is missing",
      });
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session",
      });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("PROFILE LOOKUP ERROR:", profileError.message);

      return res.status(500).json({
        success: false,
        message: "Unable to verify placement team profile",
      });
    }

    if (!profile) {
      return res.status(403).json({
        success: false,
        message: "Placement team profile not found",
      });
    }

    if (!ALLOWED_ROLES.includes(profile.role as typeof ALLOWED_ROLES[number])) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this resource",
      });
    }

    req.userId = user.id;
    req.userRole = profile.role as AuthenticatedRequest["userRole"];

    return next();
  } catch (error) {
    console.error("AUTHENTICATION MIDDLEWARE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Internal authentication error",
    });
  }
}
