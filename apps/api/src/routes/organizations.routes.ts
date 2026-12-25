
import { Router, type Response, type NextFunction } from "express";
import {
  requirePlacementTeam,
  type AuthenticatedRequest,
} from "../middleware/auth.middleware.js";
import { supabase } from "../config/supabase.js";

const router = Router();

function requirePlacementHead(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (req.userRole !== "placement_head") {
    return res.status(403).json({
      success: false,
      message: "Only placement heads can manage organizations",
    });
  }

  return next();
}

// GET /api/organizations
// Return organizations containing institutions assigned to the user.
router.get(
  "/",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { data: memberships, error: membershipError } = await supabase
        .from("institution_memberships")
        .select("college_id")
        .eq("profile_id", req.userId!);

      if (membershipError) throw membershipError;

      const institutionIds = (memberships ?? []).map(
        (membership) => membership.college_id
      );

      if (institutionIds.length === 0) {
        return res.json({ success: true, organizations: [] });
      }

      const { data: institutions, error: institutionError } =
        await supabase
          .from("colleges")
          .select("organization_id")
          .in("id", institutionIds)
          .not("organization_id", "is", null);

      if (institutionError) throw institutionError;

      const organizationIds = [
        ...new Set(
          (institutions ?? [])
            .map((institution) => institution.organization_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      if (organizationIds.length === 0) {
        return res.json({ success: true, organizations: [] });
      }

      const { data: organizations, error } = await supabase
        .from("organizations")
        .select("id, organization_name, organization_code, created_at")
        .in("id", organizationIds)
        .order("organization_name");

      if (error) throw error;

      return res.json({
        success: true,
        organizations: organizations ?? [],
      });
    } catch (error) {
      console.error("LIST ORGANIZATIONS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve organizations",
      });
    }
  }
);

// POST /api/organizations
// Create an organization.
router.post(
  "/",
  requirePlacementTeam,
  requirePlacementHead,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const organizationName = String(
        req.body.organization_name ?? ""
      ).trim();

      const organizationCode = String(
        req.body.organization_code ?? ""
      ).trim() || null;

      if (!organizationName) {
        return res.status(400).json({
          success: false,
          message: "Organization name is required",
        });
      }

      if (organizationCode) {
        const { data: existing, error: lookupError } = await supabase
          .from("organizations")
          .select("id")
          .eq("organization_code", organizationCode)
          .maybeSingle();

        if (lookupError) throw lookupError;

        if (existing) {
          return res.status(409).json({
            success: false,
            message: "Organization code is already in use",
          });
        }
      }

      const { data: duplicate, error: duplicateError } = await supabase
        .from("organizations")
        .select("id")
        .ilike("organization_name", organizationName)
        .limit(1);

      if (duplicateError) throw duplicateError;

      if (duplicate?.length) {
        return res.status(409).json({
          success: false,
          message: "Organization already exists",
        });
      }

      const { data: organization, error } = await supabase
        .from("organizations")
        .insert({
          organization_name: organizationName,
          organization_code: organizationCode,
        })
        .select()
        .single();

      if (error) throw error;

      return res.status(201).json({
        success: true,
        message: "Organization created successfully",
        organization,
      });
    } catch (error) {
      console.error("CREATE ORGANIZATION ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create organization",
      });
    }
  }
);

// GET /api/organizations/:id/institutions
// Return institutions belonging to an organization that the user can access.
router.get(
  "/:id/institutions",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const organizationId = Array.isArray(req.params.id)
  ? req.params.id[0]
  : req.params.id;

if (!organizationId) {
  return res.status(400).json({
    success: false,
    message: "Organization ID is required",
  });
}

      const { data: memberships, error: membershipError } = await supabase
        .from("institution_memberships")
        .select("college_id")
        .eq("profile_id", req.userId!);

      if (membershipError) throw membershipError;

      const accessibleIds = (memberships ?? []).map(
        (membership) => membership.college_id
      );

      if (accessibleIds.length === 0) {
        return res.json({ success: true, institutions: [] });
      }

      const { data: institutions, error } = await supabase
        .from("colleges")
        .select("id, college_name, college_code, organization_id, institution_type")
        .eq("organization_id", organizationId)
        .in("id", accessibleIds)
        .order("college_name");

      if (error) throw error;

      return res.json({
        success: true,
        institutions: institutions ?? [],
      });
    } catch (error) {
      console.error("ORGANIZATION INSTITUTIONS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve organization institutions",
      });
    }
  }
);

export default router;
