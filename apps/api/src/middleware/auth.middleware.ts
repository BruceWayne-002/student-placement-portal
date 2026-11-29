
import type { Request, Response, NextFunction } from "express";
import { supabase } from "../config/supabase.js";

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export async function requirePlacementTeam(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    // 1. Get the authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Extract Supabase access token
    const token = authHeader.substring(7);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Access token is missing",
      });
    }

    // 3. Verify the token with Supabase Auth
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      console.error("AUTHENTICATION ERROR:", authError?.message);

      return res.status(401).json({
        success: false,
        message: "Invalid or expired session",
      });
    }

    // 4. Find the user's placement team profile
    const {
  data: profile,
  error: profileError,
} = await supabase
  .from("profiles")
  .select("id, email, role")
  .eq("id", user.id)
  .maybeSingle();

// Temporary database diagnostic
const {
  data: visibleProfiles,
  error: profilesError,
} = await supabase
  .from("profiles")
  .select("id, email, role")
  .limit(10);

console.log("PROFILE DATABASE DEBUG:", {
  authenticatedUserId: user.id,
  matchingProfile: profile,
  profileError: profileError?.message ?? null,
  visibleProfiles,
  profilesError: profilesError?.message ?? null,
});

    // 5. Diagnostic information
    console.log("AUTHORIZATION DEBUG:", {
      userFound: Boolean(user),
      userId: user.id,
      profileFound: Boolean(profile),
      profileError: profileError?.message ?? null,
      role: profile?.role ?? null,
      roleAllowed: ["placement_head", "placement_staff"].includes(
        profile?.role ?? ""
      ),
    });

    // 6. Check profile lookup errors
    if (profileError) {
      console.error("PROFILE LOOKUP ERROR:", profileError.message);

      return res.status(500).json({
        success: false,
        message: "Unable to verify placement team profile",
      });
    }

    // 7. Check whether profile exists
    if (!profile) {
      return res.status(403).json({
        success: false,
        message: "Placement team profile not found",
      });
    }

    // 8. Verify allowed roles
    const allowedRoles = ["placement_head", "placement_staff"];

    if (!allowedRoles.includes(profile.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this resource",
      });
    }

    // 9. Attach authenticated user ID to request
    req.userId = user.id;

    // 10. Continue to the requested API route
    next();

  } catch (error) {
    console.error("AUTHENTICATION MIDDLEWARE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Internal authentication error",
    });
  }
}
