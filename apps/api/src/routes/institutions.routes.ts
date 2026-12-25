
import { Router, type Response } from "express";
import {
  requirePlacementTeam,
  type AuthenticatedRequest,
} from "../middleware/auth.middleware.js";
import { requireInstitutionAccess } from "../middleware/institution.middleware.js";
import { supabase } from "../config/supabase.js";

const router = Router();

const clean = (value: unknown) => String(value ?? "").trim();

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function requirePlacementHead(
  req: AuthenticatedRequest,
  res: Response,
  next: () => void
) {
  if (req.userRole !== "placement_head") {
    return res.status(403).json({
      success: false,
      message: "Only placement heads can perform this action",
    });
  }

  next();
}

// GET /api/institutions
// List institutions assigned to the logged-in user.
router.get("/", requirePlacementTeam, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { data, error } = await supabase
      .from("institution_memberships")
      .select(`
        college_id,
        colleges (
          id,
          college_name,
          college_code,
          organization_id,
          institution_type,
          country,
          state,
          city
        )
      `)
      .eq("profile_id", req.userId!);

    if (error) throw error;

    return res.json({
      success: true,
      institutions: (data ?? []).map((item) => item.colleges).filter(Boolean),
    });
  } catch (error) {
    console.error("LIST INSTITUTIONS ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve institutions",
    });
  }
});

// POST /api/institutions
// Create an institution. Organization is optional.
router.post(
  "/",
  requirePlacementTeam,
  requirePlacementHead,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const collegeName = clean(req.body.college_name);
      const collegeCode = clean(req.body.college_code) || null;
      const organizationId = clean(req.body.organization_id) || null;
      const institutionType = clean(req.body.institution_type) || null;

      if (!collegeName) {
        return res.status(400).json({
          success: false,
          message: "Institution name is required",
        });
      }

      if (organizationId && !isUuid(organizationId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid organization ID",
        });
      }

      if (organizationId) {
        const { data: organization, error } = await supabase
          .from("organizations")
          .select("id")
          .eq("id", organizationId)
          .maybeSingle();

        if (error) throw error;

        if (!organization) {
          return res.status(404).json({
            success: false,
            message: "Organization not found",
          });
        }
      }

      const { data: existing, error: lookupError } = await supabase
        .from("colleges")
        .select("id")
        .ilike("college_name", collegeName)
        .limit(1);

      if (lookupError) throw lookupError;

      if (existing?.length) {
        return res.status(409).json({
          success: false,
          message: "An institution with this name already exists",
        });
      }

      if (collegeCode) {
        const { data: codeMatch, error: codeError } = await supabase
          .from("colleges")
          .select("id")
          .eq("college_code", collegeCode)
          .limit(1);

        if (codeError) throw codeError;

        if (codeMatch?.length) {
          return res.status(409).json({
            success: false,
            message: "This institution code is already in use",
          });
        }
      }

      const { data: institution, error } = await supabase
        .from("colleges")
        .insert({
          college_name: collegeName,
          college_code: collegeCode,
          organization_id: organizationId,
          institution_type: institutionType,
        })
        .select()
        .single();

      if (error) throw error;

      const { error: membershipError } = await supabase
        .from("institution_memberships")
        .insert({
          profile_id: req.userId!,
          college_id: institution.id,
        });

      if (membershipError) {
        // Avoid leaving an institution without its creator's access.
        await supabase.from("colleges").delete().eq("id", institution.id);
        throw membershipError;
      }

      return res.status(201).json({
        success: true,
        message: "Institution created successfully",
        institution,
      });
    } catch (error) {
      console.error("CREATE INSTITUTION ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to create institution",
      });
    }
  }
);

// GET /api/institutions/:institutionId/departments
router.get(
  "/:institutionId/departments",
  requirePlacementTeam,
  requireInstitutionAccess,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const institutionId = clean(req.params.institutionId);

      if (!isUuid(institutionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid institution ID",
        });
      }

      const { data, error } = await supabase
        .from("departments")
        .select("id, college_id, department_name, department_code, created_at")
        .eq("college_id", institutionId)
        .order("department_name");

      if (error) throw error;

      return res.json({
        success: true,
        departments: data ?? [],
      });
    } catch (error) {
      console.error("LIST DEPARTMENTS ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to retrieve departments",
      });
    }
  }
);

// POST /api/institutions/:institutionId/departments
router.post(
  "/:institutionId/departments",
  requirePlacementTeam,
  requirePlacementHead,
  requireInstitutionAccess,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const institutionId = clean(req.params.institutionId);
      const departmentName = clean(req.body.department_name);
      const departmentCode = clean(req.body.department_code) || null;

      if (!isUuid(institutionId) || !departmentName) {
        return res.status(400).json({
          success: false,
          message: "Valid institution ID and department name are required",
        });
      }

      const { data: existing, error: lookupError } = await supabase
        .from("departments")
        .select("id, department_name, department_code")
        .eq("college_id", institutionId);

      if (lookupError) throw lookupError;

      const duplicate = (existing ?? []).some((department) =>
        department.department_name.toLowerCase() === departmentName.toLowerCase() ||
        (departmentCode &&
          department.department_code?.toLowerCase() === departmentCode.toLowerCase())
      );

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: "This department already exists in the institution",
        });
      }

      const { data: department, error } = await supabase
        .from("departments")
        .insert({
          college_id: institutionId,
          department_name: departmentName,
          department_code: departmentCode,
        })
        .select()
        .single();

      if (error) throw error;

      return res.status(201).json({
        success: true,
        message: "Department created successfully",
        department,
      });
    } catch (error) {
      console.error("CREATE DEPARTMENT ERROR:", error);
      return res.status(500).json({
        success: false,
        message: "Unable to create department",
      });
    }
  }
);

export default router;
