
import type { Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "./auth.middleware.js";
import { supabase } from "../config/supabase.js";

export async function requireInstitutionAccess(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const institutionId = String(
      req.params.institutionId || req.params.id || req.body.institution_id || ""
    ).trim();

    if (!institutionId) {
      return res.status(400).json({
        success: false,
        message: "Institution ID is required",
      });
    }

    const { data: membership, error } = await supabase
      .from("institution_memberships")
      .select("id")
      .eq("profile_id", req.userId!)
      .eq("college_id", institutionId)
      .maybeSingle();

    if (error) {
      console.error("INSTITUTION MEMBERSHIP ERROR:", error.message);

      return res.status(500).json({
        success: false,
        message: "Unable to verify institution access",
      });
    }

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this institution",
      });
    }

    return next();
  } catch (error) {
    console.error("INSTITUTION AUTHORIZATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to authorize institution access",
    });
  }
}
