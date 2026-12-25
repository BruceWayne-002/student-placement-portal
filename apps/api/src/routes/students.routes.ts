
import { Router, type Response } from "express";
import {
  requirePlacementTeam,
  type AuthenticatedRequest,
} from "../middleware/auth.middleware.js";
import { supabase } from "../config/supabase.js";
import type { Json } from "../types/database.types.js";

const router = Router();




type ImportStudent = {
  register_no?: string;
  name?: string;
  college_code?: string;
  department_code?: string;
  degree?: string;
  admission_year?: number | string;
  graduation_year?: number | string;
  email?: string;
  phone?: string;
  alternate_phone?: string;
  date_of_birth?: string;
  gender?: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  cgpa?: number | string;
  arrears_count?: number | string;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

// Normalize arbitrary application records into JSON accepted by Supabase RPCs.
function toSupabaseJson(value: unknown): Json {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new Error("Import payload contains a value that cannot be serialized as JSON.");
  }
  return JSON.parse(serialized) as Json;
}

// Public test route
router.get("/test", (_req, res) => {
  res.json({
    success: true,
    message: "Students API is working",
  });
});

// Protected authentication test
router.get(
  "/secure-test",
  requirePlacementTeam,
  (req: AuthenticatedRequest, res) => {
    res.json({
      success: true,
      message: "Placement team authentication successful",
      userId: req.userId,
    });
  }
);



// Import History Details - retrieve individual rows
router.get(
  "/import/history/:batchId",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const batchId = clean(req.params.batchId);

      if (!req.userId) {
  return res.status(401).json({
    success: false,
    message: "Authentication required.",
  });
}

const userId = req.userId;

      const { data: batch, error: batchError } = await supabase
        .from("import_batches")
        .select("*")
        .eq("id", batchId)
        .eq("uploaded_by", req.userId)
        .maybeSingle();

      if (batchError) throw batchError;

      if (!batch) {
        return res.status(404).json({
          success: false,
          message: "Import batch not found.",
        });
      }

      const { data: rows, error: rowsError } = await supabase
        .from("import_rows")
        .select(`
          id,
          row_number,
          register_no,
          raw_data,
          validation_errors,
          action,
          student_id,
          created_at
        `)
        .eq("batch_id", batchId)
        .order("row_number", { ascending: true });

      if (rowsError) throw rowsError;

      return res.json({
        success: true,
        batch,
        rows,
      });
    } catch (error) {
      console.error("IMPORT HISTORY DETAILS ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve import history details.",
      });
    }
  }
);


// Excel import preview - does NOT insert or update students
router.post(
  "/import/preview",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rows = req.body.rows as ImportStudent[] | undefined;

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No student records were provided.",
        });
      }

      if (rows.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Maximum 1000 records per preview request.",
        });
      }

      // 1. Validate required fields
      const issues: {
        row: number;
        field: string;
        message: string;
      }[] = [];

      const seenStudents = new Set<string>();

      rows.forEach((row, index) => {
        const registerNo = clean(row.register_no);
        const collegeCode = clean(row.college_code);
        const name = clean(row.name);
        const departmentCode = clean(row.department_code);

        if (!registerNo) {
          issues.push({
            row: index + 2,
            field: "register_no",
            message: "Register number is required",
          });
        }

        if (!name) {
          issues.push({
            row: index + 2,
            field: "name",
            message: "Student name is required",
          });
        }

        if (!collegeCode) {
          issues.push({
            row: index + 2,
            field: "college_code",
            message: "College code is required",
          });
        }

        if (!departmentCode) {
          issues.push({
            row: index + 2,
            field: "department_code",
            message: "Department code is required",
          });
        }

        const studentKey =
          `${collegeCode.toLowerCase()}::${registerNo.toLowerCase()}`;

        if (registerNo && collegeCode && seenStudents.has(studentKey)) {
          issues.push({
            row: index + 2,
            field: "register_no",
            message: "Duplicate student in this college",
          });
        }

        if (registerNo && collegeCode) {
          seenStudents.add(studentKey);
        }
      });

      if (issues.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Some records have missing or duplicate fields.",
          issues,
        });
      }

      // 2. Fetch colleges
      const collegeCodes = [
        ...new Set(rows.map((row) => clean(row.college_code))),
      ];

      const { data: colleges, error: collegeError } = await supabase
        .from("colleges")
        .select("id, college_code")
        .in("college_code", collegeCodes);

      if (collegeError) {
        throw collegeError;
      }

      const collegeMap = new Map(
        (colleges ?? []).map((college) => [
          college.college_code,
          college.id,
        ])
      );

      // 3. Fetch departments
      const { data: departments, error: departmentError } =
        await supabase
          .from("departments")
          .select("id, department_code, college_id");

      if (departmentError) {
        throw departmentError;
      }

      const departmentMap = new Map(
        (departments ?? []).map((department) => [
          `${department.college_id}::${department.department_code}`,
          department.id,
        ])
      );

      // 4. Resolve college and department IDs
      const resolvedRows = rows.map((row, index) => {
        const collegeCode = clean(row.college_code);
        const departmentCode = clean(row.department_code);

        const collegeId = collegeMap.get(collegeCode);

        const departmentId = collegeId
          ? departmentMap.get(`${collegeId}::${departmentCode}`)
          : undefined;

        const rowIssues: string[] = [];

        if (!collegeId) {
          rowIssues.push(`College ${collegeCode} was not found`);
        }

        if (collegeId && !departmentId) {
          rowIssues.push(
            `Department ${departmentCode} was not found in ${collegeCode}`
          );
        }

        return {
          excelRow: index + 2,
          ...row,
          college_id: collegeId ?? null,
          department_id: departmentId ?? null,
          issues: rowIssues,
        };
      });

      // 5. Find existing students
      const registerNumbers = [
        ...new Set(rows.map((row) => clean(row.register_no))),
      ];

      const { data: existingStudents, error: studentError } =
        await supabase
          .from("students")
          .select("register_no, college_id")
          .in("register_no", registerNumbers);

      if (studentError) {
        throw studentError;
      }

      const existingKeys = new Set(
        (existingStudents ?? []).map(
          (student) =>
            `${student.college_id}::${student.register_no.toLowerCase()}`
        )
      );

      // 6. Prepare final preview
      const preview = resolvedRows.map((row) => {
        const key =
          `${row.college_id}::${clean(row.register_no).toLowerCase()}`;

        const status = row.issues.length > 0
          ? "invalid"
          : existingKeys.has(key)
            ? "existing"
            : "new";

        return {
          ...row,
          status,
        };
      });

      const invalidCount = preview.filter(
        (row) => row.status === "invalid"
      ).length;

      const existingCount = preview.filter(
        (row) => row.status === "existing"
      ).length;

      const newCount = preview.filter(
        (row) => row.status === "new"
      ).length;

      return res.json({
        success: true,
        message: "Import preview generated successfully.",
        summary: {
          totalRecords: rows.length,
          newRecords: newCount,
          existingRecords: existingCount,
          invalidRecords: invalidCount,
        },
        records: preview,
      });
    } catch (error) {
      console.error("STUDENT IMPORT PREVIEW ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to generate student import preview.",
      });
    }
  }
);



// Excel import commit - inserts new students only
router.post(
  "/import/commit",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rows = req.body.rows as ImportStudent[] | undefined;

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No student records were provided.",
        });
      }

      if (rows.length > 1000) {
        return res.status(400).json({
          success: false,
          message: "Maximum 1000 records per import.",
        });
      }

      const issues: string[] = [];
      const seenStudents = new Set<string>();

      // 1. Validate and normalize input
      const normalizedRows = rows.map((row, index) => {
        const registerNo = clean(row.register_no);
        const name = clean(row.name);
        const collegeCode = clean(row.college_code);
        const departmentCode = clean(row.department_code);

        if (!registerNo || !name || !collegeCode || !departmentCode) {
          issues.push(`Excel row ${index + 2}: Required fields are missing.`);
        }

        const key =
          `${collegeCode.toLowerCase()}::${registerNo.toLowerCase()}`;

        if (registerNo && collegeCode && seenStudents.has(key)) {
          issues.push(
            `Excel row ${index + 2}: Duplicate student in this college.`
          );
        }

        if (registerNo && collegeCode) {
          seenStudents.add(key);
        }

        const optionalNumber = (
          value: unknown,
          field: string,
          integer = false
        ): number | null => {
          const text = clean(value);
          if (!text) return null;

          const number = Number(text);

          if (
            !Number.isFinite(number) ||
            (integer && !Number.isInteger(number))
          ) {
            issues.push(`Excel row ${index + 2}: Invalid ${field}.`);
            return null;
          }

          return number;
        };

        const admissionYear = optionalNumber(
          row.admission_year,
          "admission year",
          true
        );

        const graduationYear = optionalNumber(
          row.graduation_year,
          "graduation year",
          true
        );

        const cgpa = optionalNumber(row.cgpa, "CGPA");
        const arrearsCount = optionalNumber(
          row.arrears_count,
          "arrears count",
          true
        );

        if (cgpa !== null && (cgpa < 0 || cgpa > 10)) {
          issues.push(`Excel row ${index + 2}: CGPA must be between 0 and 10.`);
        }

        if (arrearsCount !== null && arrearsCount < 0) {
          issues.push(`Excel row ${index + 2}: Arrears cannot be negative.`);
        }

        if (
          admissionYear !== null &&
          graduationYear !== null &&
          graduationYear < admissionYear
        ) {
          issues.push(
            `Excel row ${index + 2}: Graduation year cannot precede admission year.`
          );
        }

        const dateOfBirth = clean(row.date_of_birth) || null;

        if (
          dateOfBirth &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
            Number.isNaN(Date.parse(dateOfBirth)))
        ) {
          issues.push(`Excel row ${index + 2}: Invalid date of birth.`);
        }

        return {
          register_no: registerNo,
          name,
          college_code: collegeCode,
          department_code: departmentCode,
          degree: clean(row.degree) || null,
          admission_year: admissionYear,
          graduation_year: graduationYear,
          email: clean(row.email) || null,
          phone: clean(row.phone) || null,
          alternate_phone: clean(row.alternate_phone) || null,
          date_of_birth: dateOfBirth,
          gender: clean(row.gender) || null,
          address: clean(row.address) || null,
          city: clean(row.city) || null,
          state: clean(row.state) || null,
          postal_code: clean(row.postal_code) || null,
          cgpa,
          arrears_count: arrearsCount,
        };
      });

      if (issues.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Import validation failed. No records were inserted.",
          issues,
        });
      }

      // 2. Resolve college IDs
      const collegeCodes = [
        ...new Set(normalizedRows.map((row) => row.college_code)),
      ];

      const { data: colleges, error: collegeError } = await supabase
        .from("colleges")
        .select("id, college_code")
        .in("college_code", collegeCodes);

      if (collegeError) throw collegeError;

      const collegeMap = new Map<string, string>(
        (colleges ?? []).map((college) => [
          clean(college.college_code).toLowerCase(),
          college.id,
        ] as const)
      );

      // 3. Resolve department IDs
      const { data: departments, error: departmentError } = await supabase
        .from("departments")
        .select("id, department_code, college_id");

      if (departmentError) throw departmentError;

      const departmentMap = new Map<string, string>(
        (departments ?? []).map((department) => [
          `${department.college_id}::${clean(department.department_code).toLowerCase()}`,
          department.id,
        ] as const)
      );
      const resolvedRows: Record<string, unknown>[] = [];

      normalizedRows.forEach((row, index) => {
        const collegeId = collegeMap.get(row.college_code.toLowerCase());

        if (!collegeId) {
          issues.push(
            `Excel row ${index + 2}: College ${row.college_code} was not found.`
          );
          return;
        }

        const departmentId = departmentMap.get(
          `${collegeId}::${row.department_code.toLowerCase()}`
        );

        if (!departmentId) {
          issues.push(
            `Excel row ${index + 2}: Department ${row.department_code} was not found in this college.`
          );
          return;
        }

        const { college_code, department_code, ...student } = row;

        resolvedRows.push({
          ...student,
          college_id: collegeId,
          department_id: departmentId,
        });
      });

      if (issues.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Some college or department references are invalid. No records were inserted.",
          issues,
        });
      }


      // 4. Check which students already exist
const registerNumbers = [
  ...new Set(
    resolvedRows.map((row) => String(row.register_no))
  ),
];

const { data: existingStudents, error: existingError } =
  await supabase
    .from("students")
    .select("register_no, college_id")
    .in("register_no", registerNumbers);

if (existingError) throw existingError;

const existingKeys = new Set(
  (existingStudents ?? []).map(
    (student) =>
      `${student.college_id}::${student.register_no}`
  )
);

const existingCount = resolvedRows.filter((row) =>
  existingKeys.has(
    `${row.college_id}::${String(row.register_no)}`
  )
).length;

const newCount = resolvedRows.length - existingCount;


      // Safe dry-run: validate records without inserting them
// 5. Safe dry-run: validate without inserting
if (req.body.dryRun === true) {
  return res.json({
    success: true,
    dryRun: true,
    message: "Dry-run successful. No records were inserted.",
    result: {
      totalRecords: resolvedRows.length,
      newRecords: newCount,
      existingRecords: existingCount,
      readyToInsert: newCount,
    },
  });
}

      // 4. Execute the transactional PostgreSQL import function
     const { data, error: importError } = await supabase.rpc(
  "commit_student_import_with_history",
  {
    p_rows: toSupabaseJson(resolvedRows),
    p_file_name: String(req.body.fileName || "").trim(),
    p_uploaded_by: req.userId!,
  }
);



      if (importError) throw importError;

      return res.json({
        success: true,
        message: "Student import completed successfully.",
        result: data,
      });
    } catch (error) {
      console.error("STUDENT IMPORT COMMIT ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to import student records. No partial database import should have occurred.",
      });
    }
  }
);



type WorkbookSheet =
  | "Colleges"
  | "Departments"
  | "Companies"
  | "Students"
  | "Recruitment_Drives"
  | "Student_Applications"
  | "Placement_Offers";

type WorkbookPayload = Record<WorkbookSheet, Record<string, unknown>[]>;

const requiredWorkbookSheets: WorkbookSheet[] = [
  "Colleges",
  "Departments",
  "Students",
];

const optionalWorkbookSheets: WorkbookSheet[] = [
  "Companies",
  "Recruitment_Drives",
  "Student_Applications",
  "Placement_Offers",
];

const workbookSheets: WorkbookSheet[] = [
  ...requiredWorkbookSheets,
  ...optionalWorkbookSheets,
];


const requiredWorkbookFields: Record<WorkbookSheet, string[]> = {
  Colleges: ["college_code", "college_name"],
  Departments: ["department_code", "department_name", "college_code"],
  Companies: ["company_code", "company_name"],
  Students: [
    "register_no",
    "name",
    "college_code",
    "department_code",
  ],
  Recruitment_Drives: [
    "drive_code",
    "company_code",
    "drive_name",
  ],
  Student_Applications: [
    "application_code",
    "register_no",
    "drive_code",
    "application_status",
  ],
  Placement_Offers: [
    "offer_code",
    "register_no",
    "company_code",
    "offer_status",
  ],
};


const normalizeHeader = (value: unknown): string =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

const headerAliases: Record<string, Record<string, string>> = {
  Colleges: {
    collegecode: "college_code", institutioncode: "college_code", collegeid: "college_code",
    collegename: "college_name", institutionname: "college_name", name: "college_name",
    country: "country", state: "state", city: "city",
  },
  Departments: {
    departmentcode: "department_code", deptcode: "department_code", departmentid: "department_code",
    departmentname: "department_name", department: "department_name", branch: "department_name",
    collegecode: "college_code", institutioncode: "college_code",
  },
  Students: {
    rollnumber: "register_no", registernumber: "register_no", registerno: "register_no",
    studentid: "register_no", name: "name", studentname: "name", candidatename: "name",
    collegecode: "college_code", institutioncode: "college_code", collegeid: "college_code",
    branch: "department_name_reference", department: "department_name_reference",
    departmentname: "department_name_reference", dept: "department_name_reference",
    class: "class_section", section: "class_section", coursesection: "class_section",
    course: "degree", degree: "degree", programme: "degree", program: "degree",
    eligibility: "eligibility", eligiblity: "eligibility", eligible: "eligibility",
    tenthmarks: "tenth_marks", tenthmark: "tenth_marks", tenthpercentage: "tenth_percentage",
    tenthpercent: "tenth_percentage", tenth: "tenth_percentage", tenthmarkpercentage: "tenth_percentage",
    twelfthmarks: "twelfth_marks", twelthmarks: "twelfth_marks", twelfthmark: "twelfth_marks",
    twelthmark: "twelfth_marks", twelfthpercentage: "twelfth_percentage", twelthpercentage: "twelfth_percentage",
    twelfthpercent: "twelfth_percentage", twelthpercent: "twelfth_percentage", cgpa: "cgpa",
    email: "email", emailid: "email", emailaddress: "email", mailid: "email",
    phone: "phone", phonenumber: "phone", mobilenumber: "phone", mobile: "phone", contactnumber: "phone",
    alternatephone: "alternate_phone", alternatemobile: "alternate_phone",
    dob: "date_of_birth", dateofbirth: "date_of_birth", birthdate: "date_of_birth",
    gender: "gender", sex: "gender", address: "address", city: "city", state: "state",
    postalcode: "postal_code", pincode: "postal_code", zipcode: "postal_code",
    admissionyear: "admission_year", joiningyear: "admission_year",
    graduationyear: "graduation_year", passingyear: "graduation_year",
    arrears: "arrears_count", arrearscount: "arrears_count", backlogs: "arrears_count",
  },
  Companies: { companycode: "company_code", companyname: "company_name", name: "company_name" },
  Recruitment_Drives: { drivecode: "drive_code", companycode: "company_code", drivenname: "drive_name", drivename: "drive_name" },
  Student_Applications: { applicationcode: "application_code", registernumber: "register_no", registerno: "register_no", rollnumber: "register_no", drivecode: "drive_code", applicationstatus: "application_status" },
  Placement_Offers: { offercode: "offer_code", registernumber: "register_no", registerno: "register_no", rollnumber: "register_no", companycode: "company_code", offerstatus: "offer_status" },
};

function normalizeWorkbookPayload(input: unknown): { workbook: WorkbookPayload | null; issues: string[] } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { workbook: null, issues: ["Invalid workbook payload."] };
  }
  const raw = input as Record<string, unknown>;
  const sheetLookup = new Map(Object.keys(raw).map(name => [normalizeHeader(name), name]));
  const aliases: Record<string, string[]> = {
    Colleges: ["colleges", "college"], Departments: ["departments", "department"],
    Students: ["students", "student"], Companies: ["companies", "company"],
    Recruitment_Drives: ["recruitmentdrives", "recruitmentdrive", "drives"],
    Student_Applications: ["studentapplications", "studentapplication", "applications"],
    Placement_Offers: ["placementoffers", "placementoffer", "offers"],
  };
  const result = {} as WorkbookPayload;
  const issues: string[] = [];

  for (const sheet of workbookSheets) {
    const sourceName = aliases[sheet].map(alias => sheetLookup.get(alias)).find(Boolean);
    const source = sourceName ? raw[sourceName] : undefined;
    if (!sourceName && requiredWorkbookSheets.includes(sheet)) {
      issues.push(`Required worksheet "${sheet}" is missing.`);
      result[sheet] = [];
      continue;
    }
    if (source === undefined || source === null) { result[sheet] = []; continue; }
    if (!Array.isArray(source)) { issues.push(`${sheet}: Worksheet data is invalid.`); result[sheet] = []; continue; }

    const mapping = headerAliases[sheet] ?? {};
    result[sheet] = (source as unknown[]).map((value, index) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return {};
      const row = value as Record<string, unknown>;
      const normalized: Record<string, unknown> = {};
      for (const [header, cell] of Object.entries(row)) {
        const canonical = mapping[normalizeHeader(header)];
        if (canonical && normalized[canonical] === undefined && cell !== undefined) {
          normalized[canonical] = cell;
        }
      }
      return normalized;
    }).filter(row => Object.values(row).some(value => clean(value) !== ""));
  }

  // Branch in the source student sheet is a department name, not a department code.
  const departmentRows = result.Departments;
  result.Students = result.Students.map((student, index) => {
    const collegeCode = clean(student.college_code);
    const branch = clean(student.department_name_reference);
    if (!student.department_code && branch) {
      const matches = departmentRows.filter(department =>
        clean(department.college_code).toLowerCase() === collegeCode.toLowerCase() &&
        clean(department.department_name).toLowerCase() === branch.toLowerCase()
      );
      if (matches.length === 1) student.department_code = matches[0].department_code;
      else issues.push(`Students, row ${index + 2}: Branch "${branch}" ${matches.length ? "matches more than one department" : "was not found"} for college ${collegeCode}.`);
    }
    const dob = clean(student.date_of_birth);
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      const dmy = dob.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
      if (dmy) student.date_of_birth = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    }
    return student;
  });
  return { workbook: result, issues };
}


function validateWorkbook(
  workbook: unknown
): {
  valid: boolean;
  issues: string[];
  counts: Record<string, number>;
} {
  const issues: string[] = [];
  const counts: Record<string, number> = {};

  if (
    !workbook ||
    typeof workbook !== "object" ||
    Array.isArray(workbook)
  ) {
    return {
      valid: false,
      issues: ["Invalid workbook payload."],
      counts,
    };
  }

  const data = workbook as Record<string, unknown>;

  type Row = Record<string, unknown>;

  const rowsBySheet: Record<string, Row[]> = {};
  let totalRows = 0;

  const normalize = (value: unknown) =>
    String(value ?? "").trim().toLowerCase();

  const isValidDate = (value: unknown): boolean => {
    if (value === null || value === undefined || value === "") {
      return true;
    }

    const date = String(value).trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return false;
    }

    const parsed = new Date(`${date}T00:00:00.000Z`);

    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === date
    );
  };

  // 1. Check worksheet structure and required fields
 for (const sheet of workbookSheets) {
  const rows = data[sheet];

  if (
    rows === undefined &&
    optionalWorkbookSheets.includes(sheet)
  ) {
    rowsBySheet[sheet] = [];
    counts[sheet] = 0;
    continue;
  }

  if (!Array.isArray(rows)) {
    issues.push(`${sheet}: Worksheet data is missing or invalid.`);
    continue;
  }
    counts[sheet] = rows.length;
    totalRows += rows.length;
    rowsBySheet[sheet] = [];

    rows.forEach((row, index) => {
      const excelRow = index + 2;

      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row)
      ) {
        issues.push(`${sheet}, row ${excelRow}: Invalid row data.`);
        return;
      }

      const record = row as Row;
      rowsBySheet[sheet].push(record);

      for (const field of requiredWorkbookFields[sheet]) {
        if (!normalize(record[field])) {
          issues.push(
            `${sheet}, row ${excelRow}: ${field} is required.`
          );
        }
      }
    });
  }

  if (totalRows > 10000) {
    issues.push("Maximum 10,000 total worksheet rows per workbook.");
  }

  // Stop if worksheet structure is invalid
  if (issues.length > 0) {
    return { valid: false, issues, counts };
  }

  const checkDuplicates = (
    sheet: WorkbookSheet,
    getKey: (row: Row) => string,
    label: string
  ) => {
    const seen = new Set<string>();

    rowsBySheet[sheet].forEach((row, index) => {
      const key = getKey(row);

      if (!key || key === "::") return;

      if (seen.has(key)) {
        issues.push(
          `${sheet}, row ${index + 2}: Duplicate ${label}.`
        );
      }

      seen.add(key);
    });
  };

  // 2. Detect duplicates within worksheets
  checkDuplicates(
    "Colleges",
    row => normalize(row.college_code),
    "college code"
  );

  checkDuplicates(
    "Departments",
    row =>
      `${normalize(row.college_code)}::${normalize(row.department_code)}`,
    "department code within college"
  );

  checkDuplicates(
    "Companies",
    row => normalize(row.company_code),
    "company code"
  );

  checkDuplicates(
    "Students",
    row =>
      `${normalize(row.college_code)}::${normalize(row.register_no)}`,
    "student register number within college"
  );

  checkDuplicates(
    "Recruitment_Drives",
    row => normalize(row.drive_code),
    "drive code"
  );

  checkDuplicates(
    "Student_Applications",
    row => normalize(row.application_code),
    "application code"
  );

  checkDuplicates(
    "Placement_Offers",
    row => normalize(row.offer_code),
    "offer code"
  );

  // 3. Build workbook reference sets
  const collegeCodes = new Set(
    rowsBySheet.Colleges.map(row => normalize(row.college_code))
  );

  const departmentKeys = new Set(
    rowsBySheet.Departments.map(
      row =>
        `${normalize(row.college_code)}::${normalize(row.department_code)}`
    )
  );

  const companyCodes = new Set(
    rowsBySheet.Companies.map(row => normalize(row.company_code))
  );

  const studentKeys = new Set(
    rowsBySheet.Students.map(
      row =>
        `${normalize(row.college_code)}::${normalize(row.register_no)}`
    )
  );

  const driveCodes = new Set(
    rowsBySheet.Recruitment_Drives.map(row => normalize(row.drive_code))
  );

  // 4. Validate college references
  rowsBySheet.Departments.forEach((row, index) => {
    if (!collegeCodes.has(normalize(row.college_code))) {
      issues.push(
        `Departments, row ${index + 2}: College code ${String(row.college_code)} is not present in the Colleges sheet.`
      );
    }
  });

  rowsBySheet.Students.forEach((row, index) => {
    const collegeCode = normalize(row.college_code);
    const departmentCode = normalize(row.department_code);

    if (!collegeCodes.has(collegeCode)) {
      issues.push(
        `Students, row ${index + 2}: College code ${String(row.college_code)} is not present in the Colleges sheet.`
      );
    }

    if (
      !departmentKeys.has(`${collegeCode}::${departmentCode}`)
    ) {
      issues.push(
        `Students, row ${index + 2}: Department ${String(row.department_code)} does not belong to the specified college in the workbook.`
      );
    }

    const referenceName = normalize(row.department_name_reference);

    if (referenceName) {
      const matchingDepartment = rowsBySheet.Departments.some(
        department =>
          normalize(department.college_code) === collegeCode &&
          normalize(department.department_code) === departmentCode &&
          normalize(department.department_name) === referenceName
      );

      if (!matchingDepartment) {
        issues.push(
          `Students, row ${index + 2}: Department name reference does not match the department code.`
        );
      }
    }
  });

  // 5. Validate company and drive references
  rowsBySheet.Recruitment_Drives.forEach((row, index) => {
    if (!companyCodes.has(normalize(row.company_code))) {
      issues.push(
        `Recruitment_Drives, row ${index + 2}: Company code ${String(row.company_code)} is not present in the Companies sheet.`
      );
    }
  });

  // 6. Validate student references in applications
  rowsBySheet.Student_Applications.forEach((row, index) => {
    const registerNo = normalize(row.register_no);
    const driveCode = normalize(row.drive_code);

    const matchingStudents = rowsBySheet.Students.filter(
      student => normalize(student.register_no) === registerNo
    );

    if (matchingStudents.length === 0) {
      issues.push(
        `Student_Applications, row ${index + 2}: Student ${String(row.register_no)} is not present in the Students sheet.`
      );
    } else if (matchingStudents.length > 1) {
      issues.push(
        `Student_Applications, row ${index + 2}: Register number is ambiguous across colleges.`
      );
    }

    if (!driveCodes.has(driveCode)) {
      issues.push(
        `Student_Applications, row ${index + 2}: Drive code ${String(row.drive_code)} is not present in the Recruitment_Drives sheet.`
      );
    }

    const status = normalize(row.application_status);

    const allowedStatuses = [
      "applied",
      "shortlisted",
      "assessment",
      "interview",
      "selected",
      "rejected",
      "withdrawn",
    ];

    if (!allowedStatuses.includes(status)) {
      issues.push(
        `Student_Applications, row ${index + 2}: Invalid application status.`
      );
    }

    if (!isValidDate(row.applied_date)) {
      issues.push(
        `Student_Applications, row ${index + 2}: Invalid applied date. Use YYYY-MM-DD.`
      );
    }
  });

  // 7. Validate placement offer references
  rowsBySheet.Placement_Offers.forEach((row, index) => {
    const registerNo = normalize(row.register_no);

    const matchingStudents = rowsBySheet.Students.filter(
      student => normalize(student.register_no) === registerNo
    );

    if (matchingStudents.length === 0) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Student ${String(row.register_no)} is not present in the Students sheet.`
      );
    } else if (matchingStudents.length > 1) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Register number is ambiguous across colleges.`
      );
    }

    if (!companyCodes.has(normalize(row.company_code))) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Company code is not present in the Companies sheet.`
      );
    }

    const driveCode = normalize(row.drive_code);

    if (
      driveCode &&
      !driveCodes.has(driveCode)
    ) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Drive code is not present in the Recruitment_Drives sheet.`
      );
    }

    const status = normalize(row.offer_status);

    const allowedStatuses = [
      "received",
      "accepted",
      "declined",
      "revoked",
      "joined",
    ];

    if (!allowedStatuses.includes(status)) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Invalid offer status.`
      );
    }

    if (
      row.package_lpa !== null &&
      row.package_lpa !== undefined &&
      String(row.package_lpa).trim() !== ""
    ) {
      const packageValue = Number(row.package_lpa);

      if (!Number.isFinite(packageValue) || packageValue < 0) {
        issues.push(
          `Placement_Offers, row ${index + 2}: Invalid package_lpa.`
        );
      }
    }

    if (!isValidDate(row.offer_date)) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Invalid offer date. Use YYYY-MM-DD.`
      );
    }

    if (!isValidDate(row.joining_date)) {
      issues.push(
        `Placement_Offers, row ${index + 2}: Invalid joining date. Use YYYY-MM-DD.`
      );
    }
  });

  // 8. Validate recruitment drive dates
  rowsBySheet.Recruitment_Drives.forEach((row, index) => {
    if (!isValidDate(row.drive_date)) {
      issues.push(
        `Recruitment_Drives, row ${index + 2}: Invalid drive date. Use YYYY-MM-DD.`
      );
    }
  });

  // 9. Validate student numeric fields and dates
  rowsBySheet.Students.forEach((row, index) => {
    const excelRow = index + 2;

    const cgpaText = String(row.cgpa ?? "").trim();

    if (cgpaText) {
      const cgpa = Number(cgpaText);

      if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) {
        issues.push(
          `Students, row ${excelRow}: CGPA must be between 0 and 10.`
        );
      }
    }

    const arrearsText = String(row.arrears_count ?? "").trim();

    if (arrearsText) {
      const arrears = Number(arrearsText);

      if (
        !Number.isInteger(arrears) ||
        arrears < 0
      ) {
        issues.push(
          `Students, row ${excelRow}: Arrears count must be a non-negative integer.`
        );
      }
    }

    for (const field of ["admission_year", "graduation_year"]) {
      const value = String(row[field] ?? "").trim();

      if (value && !/^\d{4}$/.test(value)) {
        issues.push(
          `Students, row ${excelRow}: ${field} must be a four-digit year.`
        );
      }
    }

    const admissionYear = Number(row.admission_year);
    const graduationYear = Number(row.graduation_year);

    if (
      row.admission_year !== null &&
      row.admission_year !== undefined &&
      String(row.admission_year).trim() !== "" &&
      row.graduation_year !== null &&
      row.graduation_year !== undefined &&
      String(row.graduation_year).trim() !== "" &&
      graduationYear < admissionYear
    ) {
      issues.push(
        `Students, row ${excelRow}: Graduation year cannot precede admission year.`
      );
    }

    if (!isValidDate(row.date_of_birth)) {
      issues.push(
        `Students, row ${excelRow}: Invalid date of birth. Use YYYY-MM-DD.`
      );
    }
  });

  return {
    valid: issues.length === 0,
    issues,
    counts,
  };
}



type RecordClassification = "NEW" | "EXISTING" | "CONFLICT" | "INVALID";

type WorkbookRecordResult = {
  row: number;
  identifier: string;
  classification: RecordClassification;
  reason: string;
};

type SheetClassificationSummary = {
  total: number;
  new: number;
  existing: number;
  conflict: number;
  invalid: number;
};

type WorkbookClassificationResult = {
  success: boolean;
  sheets: Record<
    string,
    {
      summary: SheetClassificationSummary;
      records: WorkbookRecordResult[];
    }
  >;
  overall: SheetClassificationSummary;
  issues: string[];
};




async function validateWorkbookAgainstDatabase(
  workbook: Record<string, unknown>
): Promise<string[]> {
  const issues: string[] = [];

  type Row = Record<string, unknown>;

  const rows = (sheet: string): Row[] =>
    Array.isArray(workbook[sheet])
      ? (workbook[sheet] as Row[])
      : [];

  const cleanValue = (value: unknown) =>
    String(value ?? "").trim();

  const key = (value: unknown) =>
    cleanValue(value).toLowerCase();

  // Fetch existing colleges
  const { data: colleges, error: collegeError } =
    await supabase
      .from("colleges")
      .select("id, college_code, college_name");

  if (collegeError) throw collegeError;

  // Fetch existing departments
  const { data: departments, error: departmentError } =
    await supabase
      .from("departments")
      .select("id, college_id, department_code, department_name");

  if (departmentError) throw departmentError;

  // Fetch existing companies
  const { data: companies, error: companyError } =
    await supabase
      .from("companies")
      .select("id, company_code, company_name");

  if (companyError) throw companyError;

  // Fetch existing recruitment drives
  const { data: drives, error: driveError } =
    await supabase
      .from("recruitment_drives")
      .select("id, drive_code, drive_name");

  if (driveError) throw driveError;

  // 1. Check college code and name conflicts
  for (const [index, row] of rows("Colleges").entries()) {
    const code = key(row.college_code);
    const name = key(row.college_name);

    const existing = (colleges ?? []).find(
      item =>
        key(item.college_code) === code ||
        key(item.college_name) === name
    );

    if (
      existing &&
      (
        key(existing.college_code) !== code ||
        key(existing.college_name) !== name
      )
    ) {
      issues.push(
        `Colleges, row ${index + 2}: Existing college code or name conflicts with this record.`
      );
    }
  }

  // 2. Check department code and name conflicts
  for (const [index, row] of rows("Departments").entries()) {
    const college = rows("Colleges").find(
      item => key(item.college_code) === key(row.college_code)
    );

    const collegeCode = key(row.college_code);
    const departmentCode = key(row.department_code);
    const departmentName = key(row.department_name);

    const existingCollege = (colleges ?? []).find(
      item => key(item.college_code) === collegeCode
    );

    const collegeId = existingCollege?.id;

    const existing = (departments ?? []).find(
      item =>
        item.college_id === collegeId &&
        (
          key(item.department_code) === departmentCode ||
          key(item.department_name) === departmentName
        )
    );

    if (
      existing &&
      (
        key(existing.department_code) !== departmentCode ||
        key(existing.department_name) !== departmentName
      )
    ) {
      issues.push(
        `Departments, row ${index + 2}: Existing department code or name conflicts within this college.`
      );
    }

    // The college variable is used to make the workbook relationship explicit.
    if (!college && !existingCollege) {
      continue;
    }
  }

  // 3. Check company code and name conflicts
  for (const [index, row] of rows("Companies").entries()) {
    const code = key(row.company_code);
    const name = key(row.company_name);

    const existing = (companies ?? []).find(
      item =>
        key(item.company_code) === code ||
        key(item.company_name) === name
    );

    if (
      existing &&
      (
        key(existing.company_code) !== code ||
        key(existing.company_name) !== name
      )
    ) {
      issues.push(
        `Companies, row ${index + 2}: Existing company code or name conflicts with this record.`
      );
    }
  }

  // 4. Check student register numbers already in the database
  const registerNumbers = [
    ...new Set(rows("Students").map(row => cleanValue(row.register_no))),
  ].filter(Boolean);

  const existingStudents: {
    register_no: string;
    college_id: string | null;
  }[] = [];

  // Query in batches to avoid oversized database requests
  for (let i = 0; i < registerNumbers.length; i += 400) {
    const batch = registerNumbers.slice(i, i + 400);

    const { data, error } = await supabase
      .from("students")
      .select("register_no, college_id")
      .in("register_no", batch);

    if (error) throw error;

    existingStudents.push(...(data ?? []));
  }

  const existingCollegeCodes = new Map(
    (colleges ?? []).map(item => [
      item.id,
      key(item.college_code),
    ])
  );

  for (const [index, row] of rows("Students").entries()) {
    const registerNo = key(row.register_no);
    const collegeCode = key(row.college_code);

    const existing = existingStudents.find(
      item =>
        key(item.register_no) === registerNo &&
        item.college_id !== null &&
        existingCollegeCodes.get(item.college_id) === collegeCode
    );

    if (existing) {
      // Existing students are reported separately in the next preview stage.
      // They are not treated as validation errors.
    }
  }

  // 5. Check recruitment drive code conflicts
  for (const [index, row] of rows("Recruitment_Drives").entries()) {
    const code = key(row.drive_code);
    const name = key(row.drive_name);

    const existing = (drives ?? []).find(
      item => key(item.drive_code) === code
    );

    if (existing && key(existing.drive_name) !== name) {
      issues.push(
        `Recruitment_Drives, row ${index + 2}: Drive code already exists with a different drive name.`
      );
    }
  }






  // 6. Check application codes already in the database
  const applicationCodes = [
    ...new Set(
      rows("Student_Applications").map(row =>
        cleanValue(row.application_code)
      )
    ),
  ].filter(Boolean);

  for (let i = 0; i < applicationCodes.length; i += 400) {
    const batch = applicationCodes.slice(i, i + 400);

    const { data, error } = await supabase
      .from("student_applications")
      .select("application_code")
      .in("application_code", batch);

    if (error) throw error;

    for (const existing of data ?? []) {
      issues.push(
        `Student_Applications: Application code ${existing.application_code} already exists in the database.`
      );
    }
  }

  // 7. Check offer codes already in the database
  const offerCodes = [
    ...new Set(
      rows("Placement_Offers").map(row =>
        cleanValue(row.offer_code)
      )
    ),
  ].filter(Boolean);

  for (let i = 0; i < offerCodes.length; i += 400) {
    const batch = offerCodes.slice(i, i + 400);

    const { data, error } = await supabase
      .from("placement_offers")
      .select("offer_code")
      .in("offer_code", batch);

    if (error) throw error;

    for (const existing of data ?? []) {
      issues.push(
        `Placement_Offers: Offer code ${existing.offer_code} already exists in the database.`
      );
    }
  }

  return issues;
}

async function classifyReferenceSheets(
  workbook: Record<string, unknown>
): Promise<Pick<WorkbookClassificationResult, "success" | "sheets" | "overall" | "issues">> {
  type Row = Record<string, unknown>;

  const rows = (sheet: string): Row[] =>
    Array.isArray(workbook[sheet])
      ? (workbook[sheet] as Row[])
      : [];

  const clean = (value: unknown) => String(value ?? "").trim();
  const key = (value: unknown) => clean(value).toLowerCase();

  const createSummary = (): SheetClassificationSummary => ({
    total: 0,
    new: 0,
    existing: 0,
    conflict: 0,
    invalid: 0,
  });

  const sheets: WorkbookClassificationResult["sheets"] = {};
  const issues: string[] = [];

  // Fetch existing reference records
  const [
  { data: colleges, error: collegeError },
  { data: departments, error: departmentError },
  { data: companies, error: companyError },
  { data: drives, error: driveError },
  { data: existingOffers, error: offerError },
] = await Promise.all([
  supabase.from("colleges").select("id, college_code, college_name"),
  supabase.from("departments").select("id, college_id, department_code, department_name"),
  supabase.from("companies").select("id, company_code, company_name"),
  supabase.from("recruitment_drives").select(`
    id,
    drive_code,
    company_id,
    drive_name,
    job_role,
    eligibility_criteria_text,
    drive_date
  `),
  supabase.from("placement_offers").select(`
    id,
    offer_code,
    student_id,
    company_id,
    drive_id,
    job_role,
    package_lpa,
    offer_status,
    offer_date,
    joining_date
  `),
]);

if (collegeError) throw collegeError;
if (departmentError) throw departmentError;
if (companyError) throw companyError;
if (driveError) throw driveError;
if (offerError) throw offerError;


  const collegeRows = rows("Colleges");
  const collegeResults: WorkbookRecordResult[] = [];

  // 1. Classify Colleges
  for (const [index, row] of collegeRows.entries()) {
    const code = key(row.college_code);
    const name = key(row.college_name);

    if (!code || !name) {
      collegeResults.push({
        row: index + 2,
        identifier: clean(row.college_code) || clean(row.college_name) || "Unknown",
        classification: "INVALID",
        reason: "College code or name is missing.",
      });
      continue;
    }

    const existing = (colleges ?? []).find(
      item => key(item.college_code) === code || key(item.college_name) === name
    );

    let classification: RecordClassification = "NEW";
    let reason = "College does not exist in the database.";

    if (existing) {
      if (
        key(existing.college_code) === code &&
        key(existing.college_name) === name
      ) {
        classification = "EXISTING";
        reason = "Matching college already exists.";
      } else {
        classification = "CONFLICT";
        reason = "College code or name belongs to a different existing college.";
      }
    }

    collegeResults.push({
      row: index + 2,
      identifier: clean(row.college_code),
      classification,
      reason,
    });
  }

  sheets.Colleges = {
    summary: createSummary(),
    records: collegeResults,
  };

  // 2. Classify Departments
  const departmentResults: WorkbookRecordResult[] = [];

  for (const [index, row] of rows("Departments").entries()) {
    const collegeCode = key(row.college_code);
    const code = key(row.department_code);
    const name = key(row.department_name);

    const parentCollege = collegeResults.find(
      item => key(item.identifier) === collegeCode
    );

    if (!collegeCode || !code || !name || !parentCollege) {
      departmentResults.push({
        row: index + 2,
        identifier: clean(row.department_code) || "Unknown",
        classification: "INVALID",
        reason: "Department details or referenced college are missing or invalid.",
      });
      continue;
    }

    if (parentCollege.classification === "CONFLICT" ||
        parentCollege.classification === "INVALID") {
      departmentResults.push({
        row: index + 2,
        identifier: clean(row.department_code),
        classification: "CONFLICT",
        reason: "The referenced college has a conflict.",
      });
      continue;
    }

    if (parentCollege.classification === "NEW") {
      departmentResults.push({
        row: index + 2,
        identifier: clean(row.department_code),
        classification: "NEW",
        reason: "Department belongs to a new college.",
      });
      continue;
    }

    const existingCollege = (colleges ?? []).find(
      item => key(item.college_code) === collegeCode
    );

    const existing = (departments ?? []).find(
      item =>
        item.college_id === existingCollege?.id &&
        (
          key(item.department_code) === code ||
          key(item.department_name) === name
        )
    );

    let classification: RecordClassification = "NEW";
    let reason = "Department does not exist in the database.";

    if (existing) {
      if (
        key(existing.department_code) === code &&
        key(existing.department_name) === name
      ) {
        classification = "EXISTING";
        reason = "Matching department already exists.";
      } else {
        classification = "CONFLICT";
        reason = "Department code or name conflicts within this college.";
      }
    }

    departmentResults.push({
      row: index + 2,
      identifier: clean(row.department_code),
      classification,
      reason,
    });
  }

  sheets.Departments = {
    summary: createSummary(),
    records: departmentResults,
  };

  // 3. Classify Companies
  const companyResults: WorkbookRecordResult[] = [];

  for (const [index, row] of rows("Companies").entries()) {
    const code = key(row.company_code);
    const name = key(row.company_name);

    if (!code || !name) {
      companyResults.push({
        row: index + 2,
        identifier: clean(row.company_code) || clean(row.company_name) || "Unknown",
        classification: "INVALID",
        reason: "Company code or name is missing.",
      });
      continue;
    }

    const existing = (companies ?? []).find(
      item => key(item.company_code) === code || key(item.company_name) === name
    );

    let classification: RecordClassification = "NEW";
    let reason = "Company does not exist in the database.";

    if (existing) {
      if (
        key(existing.company_code) === code &&
        key(existing.company_name) === name
      ) {
        classification = "EXISTING";
        reason = "Matching company already exists.";
      } else {
        classification = "CONFLICT";
        reason = "Company code or name belongs to a different existing company.";
      }
    }

    companyResults.push({
      row: index + 2,
      identifier: clean(row.company_code),
      classification,
      reason,
    });
  }

  sheets.Companies = {
    summary: createSummary(),
    records: companyResults,
  };

    // 4. Classify Students
  const studentResults: WorkbookRecordResult[] = [];

  const studentRows = rows("Students");

  const registerNumbers = [
    ...new Set(studentRows.map(row => clean(row.register_no))),
  ].filter(Boolean);

  const existingStudentRows: Record<string, unknown>[] = [];

  // Fetch existing students in batches
  for (let i = 0; i < registerNumbers.length; i += 400) {
    const batch = registerNumbers.slice(i, i + 400);

    const { data, error } = await supabase
      .from("students")
.select(`
  id,
  register_no,
  college_id,
        department_id,
        name,
        degree,
        admission_year,
        graduation_year,
        email,
        phone,
        alternate_phone,
        date_of_birth,
        gender,
        address,
        city,
        state,
        postal_code,
        cgpa,
        arrears_count,
        class_section,
        eligibility,
        tenth_marks,
        tenth_percentage,
        twelfth_marks,
        twelfth_percentage
      `)
      .in("register_no", batch);

    if (error) throw error;

    existingStudentRows.push(
      ...((data ?? []) as unknown as Record<string, unknown>[])
    );
  }

  // Compare values consistently (blank values are treated as equal)
  const comparableValue = (
    value: unknown,
    field: string
  ): string => {
    const valueText = clean(value);

    if (!valueText) return "";

    if (field === "date_of_birth") {
      return valueText.slice(0, 10);
    }

    if (
      ["admission_year", "graduation_year", "cgpa", "arrears_count", "tenth_marks", "tenth_percentage", "twelfth_marks", "twelfth_percentage"]
        .includes(field)
    ) {
      const number = Number(valueText);
      return Number.isFinite(number) ? String(number) : valueText;
    }

    return valueText.toLowerCase();
  };

  const studentFields = [
    "name",
    "degree",
    "admission_year",
    "graduation_year",
    "email",
    "phone",
    "alternate_phone",
    "date_of_birth",
    "gender",
    "address",
    "city",
    "state",
    "postal_code",
    "cgpa",
    "arrears_count",
    "class_section",
    "eligibility",
    "tenth_marks",
    "tenth_percentage",
    "twelfth_marks",
    "twelfth_percentage",
  ];

  for (const [index, row] of studentRows.entries()) {
    const collegeCode = key(row.college_code);
    const departmentCode = key(row.department_code);
    const registerNo = key(row.register_no);

    const collegeResult = collegeResults.find(
      item => key(item.identifier) === collegeCode
    );

    const departmentIndex = rows("Departments").findIndex(
  department =>
    key(department.department_code) === departmentCode &&
    key(department.college_code) === collegeCode
);

const departmentResult = departmentResults[departmentIndex];

    if (!collegeResult || !departmentResult || !registerNo) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no) || "Unknown",
        classification: "INVALID",
        reason: "Student details or referenced college/department are missing.",
      });
      continue;
    }

    if (
      collegeResult.classification === "CONFLICT" ||
      departmentResult.classification === "CONFLICT"
    ) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "CONFLICT",
        reason: "The referenced college or department has a conflict.",
      });
      continue;
    }

    if (
      collegeResult.classification === "INVALID" ||
      departmentResult.classification === "INVALID"
    ) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "INVALID",
        reason: "The referenced college or department is invalid.",
      });
      continue;
    }

    // A student under a new college or department is also new
    if (
      collegeResult.classification === "NEW" ||
      departmentResult.classification === "NEW"
    ) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "NEW",
        reason: "Student belongs to a new college or department.",
      });
      continue;
    }

    const existingCollege = (colleges ?? []).find(
      item => key(item.college_code) === collegeCode
    );

    const existingDepartment = (departments ?? []).find(
      item =>
        item.college_id === existingCollege?.id &&
        key(item.department_code) === departmentCode
    );

    if (!existingCollege || !existingDepartment) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "INVALID",
        reason: "Could not resolve the student's college or department in the database.",
      });
      continue;
    }

    const existingStudent = existingStudentRows.find(
      item =>
        key(item.register_no) === registerNo &&
        item.college_id === existingCollege.id
    );

    if (!existingStudent) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "NEW",
        reason: "Student does not exist in the database.",
      });
      continue;
    }

    // Compare department relationship and every stored student field
    const departmentMatches =
      existingStudent.department_id === existingDepartment.id;

    const fieldsMatch = studentFields.every(field =>
      comparableValue(existingStudent[field], field) ===
      comparableValue(row[field], field)
    );

    if (departmentMatches && fieldsMatch) {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "EXISTING",
        reason: "Student already exists with matching details.",
      });
    } else {
      studentResults.push({
        row: index + 2,
        identifier: clean(row.register_no),
        classification: "CONFLICT",
        reason: "Student already exists, but one or more student fields differ.",
      });
    }
  }

    // 5. Classify Recruitment Drives
  const driveResults: WorkbookRecordResult[] = [];

  for (const [index, row] of rows("Recruitment_Drives").entries()) {
    const driveCode = key(row.drive_code);
    const companyCode = key(row.company_code);

    const companyResult = companyResults.find(
      item => key(item.identifier) === companyCode
    );

    if (!driveCode || !companyResult) {
      driveResults.push({
        row: index + 2,
        identifier: clean(row.drive_code) || "Unknown",
        classification: "INVALID",
        reason: "Drive code or company reference is missing.",
      });
      continue;
    }

    if (companyResult.classification === "CONFLICT") {
      driveResults.push({
        row: index + 2,
        identifier: clean(row.drive_code),
        classification: "CONFLICT",
        reason: "Referenced company has a conflict.",
      });
      continue;
    }

    if (companyResult.classification === "INVALID") {
      driveResults.push({
        row: index + 2,
        identifier: clean(row.drive_code),
        classification: "INVALID",
        reason: "Referenced company is invalid.",
      });
      continue;
    }

    if (companyResult.classification === "NEW") {
      driveResults.push({
        row: index + 2,
        identifier: clean(row.drive_code),
        classification: "NEW",
        reason: "Drive belongs to a new company.",
      });
      continue;
    }

    const existingCompany = (companies ?? []).find(
      item => key(item.company_code) === companyCode
    );

    const existingDrive = (drives ?? []).find(
      item => key(item.drive_code) === driveCode
    );

    if (!existingDrive) {
      driveResults.push({
        row: index + 2,
        identifier: clean(row.drive_code),
        classification: "NEW",
        reason: "Recruitment drive does not exist in the database.",
      });
      continue;
    }

    const matches =
      existingDrive.company_id === existingCompany?.id &&
      key(existingDrive.drive_name) === key(row.drive_name) &&
      key(existingDrive.job_role) === key(row.job_role) &&
      key(existingDrive.eligibility_criteria_text) ===
        key(row.eligibility_criteria_text) &&
      key(existingDrive.drive_date).slice(0, 10) ===
        key(row.drive_date).slice(0, 10);

    driveResults.push({
      row: index + 2,
      identifier: clean(row.drive_code),
      classification: matches ? "EXISTING" : "CONFLICT",
      reason: matches
        ? "Matching recruitment drive already exists."
        : "Drive code exists, but its details differ.",
    });
  }

  sheets.Recruitment_Drives = {
    summary: createSummary(),
    records: driveResults,
  };


  sheets.Students = {
    summary: createSummary(),
    records: studentResults,
    
  };



  
// Calculate counts for the seven completed sheets

    // 6. Classify Student Applications
  const applicationResults: WorkbookRecordResult[] = [];
  const applicationRows = rows("Student_Applications");

  const { data: existingApplications, error: applicationError } =
    await supabase
      .from("student_applications")
      .select(`
        application_code,
        student_id,
        drive_id,
        application_status,
        applied_date,
        applied_at
      `);

  if (applicationError) throw applicationError;

  for (const [index, row] of applicationRows.entries()) {
    const applicationCode = key(row.application_code);
    const registerNo = key(row.register_no);
    const driveCode = key(row.drive_code);
    const collegeCode = key(
      rows("Students").find(
        student => key(student.register_no) === registerNo
      )?.college_code
    );

    const studentIndex = rows("Students").findIndex(
      student =>
        key(student.register_no) === registerNo &&
        key(student.college_code) === collegeCode
    );

    const studentResult = studentResults[studentIndex];
    const driveResult = driveResults.find(
      item => key(item.identifier) === driveCode
    );

    if (
      !applicationCode ||
      !registerNo ||
      !driveCode ||
      studentIndex < 0 ||
      !studentResult ||
      !driveResult
    ) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code) || "Unknown",
        classification: "INVALID",
        reason: "Application code or referenced student/drive is missing or invalid.",
      });
      continue;
    }

    if (
      studentResult.classification === "CONFLICT" ||
      driveResult.classification === "CONFLICT"
    ) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "CONFLICT",
        reason: "Referenced student or recruitment drive has a conflict.",
      });
      continue;
    }

    if (
      studentResult.classification === "INVALID" ||
      driveResult.classification === "INVALID"
    ) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "INVALID",
        reason: "Referenced student or recruitment drive is invalid.",
      });
      continue;
    }

    if (
      studentResult.classification === "NEW" ||
      driveResult.classification === "NEW"
    ) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "NEW",
        reason: "Application belongs to a new student or recruitment drive.",
      });
      continue;
    }

    const college = (colleges ?? []).find(
      item => key(item.college_code) === collegeCode
    );

    const existingStudent = existingStudentRows.find(
      item =>
        key(item.register_no) === registerNo &&
        item.college_id === college?.id
    );

    const existingDrive = (drives ?? []).find(
      item => key(item.drive_code) === driveCode
    );

    if (!existingStudent || !existingDrive) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "INVALID",
        reason: "Could not resolve the referenced student or drive in the database.",
      });
      continue;
    }

    const sameCode = (existingApplications ?? []).find(
      item => key(item.application_code) === applicationCode
    );

    const sameRelationship = (existingApplications ?? []).find(
      item =>
        item.student_id === existingStudent.id &&
        item.drive_id === existingDrive.id
    );

    const appliedDate = clean(row.applied_date).slice(0, 10);
    const existingAppliedDate = clean(
      sameRelationship?.applied_date ?? sameRelationship?.applied_at
    ).slice(0, 10);

    const matches =
      sameRelationship &&
      key(sameRelationship.application_code) === applicationCode &&
      key(sameRelationship.application_status) ===
        key(row.application_status) &&
      existingAppliedDate === appliedDate;

    if (matches) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "EXISTING",
        reason: "Matching student application already exists.",
      });
    } else if (sameCode || sameRelationship) {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "CONFLICT",
        reason: "Application code or student-drive relationship already exists with different details.",
      });
    } else {
      applicationResults.push({
        row: index + 2,
        identifier: clean(row.application_code),
        classification: "NEW",
        reason: "Student application does not exist in the database.",
      });
    }
  }

  sheets.Student_Applications = {
    summary: createSummary(),
    records: applicationResults,
  };




  // 7. Classify Placement Offers
  const offerResults: WorkbookRecordResult[] = [];
  const offerRows = rows("Placement_Offers");
  const processedOfferCodes = new Set<string>();

  for (const [index, row] of offerRows.entries()) {
    const offerCode = key(row.offer_code);
    const registerNo = key(row.register_no);
    const companyCode = key(row.company_code);
    const driveCode = key(row.drive_code);

    const identifier = clean(row.offer_code) || "Unknown";

    // Required fields
    if (!offerCode || !registerNo || !companyCode || !driveCode ||
        !clean(row.offer_status)) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "INVALID",
        reason: "Offer code, student, company, drive or offer status is missing.",
      });
      continue;
    }

    // Detect duplicate offer codes within the uploaded workbook
    if (processedOfferCodes.has(offerCode)) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "CONFLICT",
        reason: "Duplicate offer code exists in the uploaded workbook.",
      });
      continue;
    }

    processedOfferCodes.add(offerCode);

    // Resolve referenced workbook records
    const studentIndex = studentRows.findIndex(
      student => key(student.register_no) === registerNo
    );

    const studentResult = studentResults[studentIndex];

    const companyResult = companyResults.find(
      item => key(item.identifier) === companyCode
    );

    const driveResult = driveResults.find(
      item => key(item.identifier) === driveCode
    );

    const workbookDrive = rows("Recruitment_Drives").find(
      drive => key(drive.drive_code) === driveCode
    );

    if (!studentResult || !companyResult || !driveResult || !workbookDrive) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "INVALID",
        reason: "Referenced student, company or recruitment drive is missing.",
      });
      continue;
    }

    // Parent conflicts
    if (
      studentResult.classification === "CONFLICT" ||
      companyResult.classification === "CONFLICT" ||
      driveResult.classification === "CONFLICT"
    ) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "CONFLICT",
        reason: "Referenced student, company or recruitment drive has a conflict.",
      });
      continue;
    }

    // Parent invalid records
    if (
      studentResult.classification === "INVALID" ||
      companyResult.classification === "INVALID" ||
      driveResult.classification === "INVALID"
    ) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "INVALID",
        reason: "Referenced student, company or recruitment drive is invalid.",
      });
      continue;
    }

    // A new parent means the offer is also new
    if (
      studentResult.classification === "NEW" ||
      companyResult.classification === "NEW" ||
      driveResult.classification === "NEW"
    ) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "NEW",
        reason: "Offer belongs to a new student, company or recruitment drive.",
      });
      continue;
    }

    // Resolve existing database records
    const existingStudent = existingStudentRows.find(
      item => key(item.register_no) === registerNo
    );

    const existingCompany = (companies ?? []).find(
      item => key(item.company_code) === companyCode
    );

    const existingDrive = (drives ?? []).find(
      item => key(item.drive_code) === driveCode
    );

    if (!existingStudent || !existingCompany || !existingDrive) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "INVALID",
        reason: "Could not resolve the referenced database records.",
      });
      continue;
    }

    // Verify that the offer company matches the drive company
    if (
      existingDrive.company_id !== existingCompany.id ||
      key(workbookDrive.company_code) !== companyCode
    ) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "CONFLICT",
        reason: "The offer company does not match the recruitment drive company.",
      });
      continue;
    }

    const existingOffer = (existingOffers ?? []).find(
      item => key(item.offer_code) === offerCode
    );

    if (!existingOffer) {
      offerResults.push({
        row: index + 2,
        identifier,
        classification: "NEW",
        reason: "Placement offer does not exist in the database.",
      });
      continue;
    }

    // Compare offer fields
    const packageMatches =
      Number(existingOffer.package_lpa ?? 0) ===
      Number(row.package_lpa ?? 0);

    const dateMatches = (value1: unknown, value2: unknown) =>
      clean(value1).slice(0, 10) === clean(value2).slice(0, 10);

    const matches =
      existingOffer.student_id === existingStudent.id &&
      existingOffer.company_id === existingCompany.id &&
      existingOffer.drive_id === existingDrive.id &&
      key(existingOffer.job_role) === key(row.job_role) &&
      packageMatches &&
      key(existingOffer.offer_status) === key(row.offer_status) &&
      dateMatches(existingOffer.offer_date, row.offer_date) &&
      dateMatches(existingOffer.joining_date, row.joining_date);

    offerResults.push({
      row: index + 2,
      identifier,
      classification: matches ? "EXISTING" : "CONFLICT",
      reason: matches
        ? "Matching placement offer already exists."
        : "Offer code exists, but one or more offer details differ.",
    });
  }

  sheets.Placement_Offers = {
    summary: createSummary(),
    records: offerResults,
  };


// Calculate counts for the six completed sheets
  for (const sheet of Object.values(sheets)) {
    for (const record of sheet.records) {
      sheet.summary.total++;
      sheet.summary[record.classification.toLowerCase() as keyof SheetClassificationSummary]++;
      
      if (
        record.classification === "CONFLICT" ||
        record.classification === "INVALID"
      ) {
        issues.push(
          `Row ${record.row}, ${record.identifier}: ${record.reason}`
        );
      }
    }
  }

  const overall = createSummary();

  for (const sheet of Object.values(sheets)) {
    for (const field of ["total", "new", "existing", "conflict", "invalid"] as const) {
      overall[field] += sheet.summary[field];
    }
  }

  return {
    success: overall.conflict === 0 && overall.invalid === 0,
    sheets,
    overall,
    issues,
  };
}

//end


// Multi-sheet workbook preview - no database changes
router.post(
  "/import/workbook/preview",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const normalized = normalizeWorkbookPayload(req.body?.workbook);
      if (!normalized.workbook || normalized.issues.length > 0) {
        return res.status(400).json({ success: false, dryRun: true, message: "Workbook normalization failed.", issues: normalized.issues });
      }
      const workbook = normalized.workbook;
      const validation = validateWorkbook(workbook);

      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          dryRun: true,
          message: "Workbook validation failed.",
          issues: validation.issues,
        });
      }

      const classification = await classifyReferenceSheets(
        workbook as Record<string, unknown>
      );

      return res.json({
        success: true,
        dryRun: true,
        canImport: classification.success,
        message: classification.success
          ? "Workbook preview and classification completed successfully."
          : "Preview completed. Resolve conflicts and invalid records before importing.",
        summary: {
          totalRecords: classification.overall.total,
          newRecords: classification.overall.new,
          existingRecords: classification.overall.existing,
          conflictRecords: classification.overall.conflict,
          invalidRecords: classification.overall.invalid,
          sheets: validation.counts,
        },
        overall: classification.overall,
        classifications: classification.sheets,
        issues: classification.issues,
      });
    } catch (error) {
      console.error("WORKBOOK PREVIEW ERROR:", error);

      return res.status(500).json({
        success: false,
        dryRun: true,
        message: "Unable to classify workbook records.",
      });
    }
  }
);


// Multi-sheet workbook commit - one PostgreSQL transaction
router.post(
  "/import/workbook/commit",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    let batchId: string | null = null;

    try {
      const normalized = normalizeWorkbookPayload(req.body?.workbook);
      if (!normalized.workbook || normalized.issues.length > 0) {
        return res.status(400).json({ success: false, message: "Workbook normalization failed. Nothing was imported.", issues: normalized.issues });
      }
      const workbook = normalized.workbook;
      const fileName = clean(req.body?.fileName) || "workbook.xlsx";

      const validation = validateWorkbook(workbook);

      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          message: "Workbook validation failed. Nothing was imported.",
          issues: validation.issues,
        });
      }

      if (!req.userId) {
        return res.status(401).json({
          success: false,
          message: "Authenticated user not found.",
        });
      }

      const sheetNames = [
        "Colleges",
        "Departments",
        "Companies",
        "Students",
        "Recruitment_Drives",
        "Student_Applications",
        "Placement_Offers",
      ];

      
const totalRows = workbookSheets.reduce(
  (total, sheet) => total + workbook[sheet].length,
  0
);


      // 1. Create import history batch.
      const { data: batch, error: batchError } = await supabase
        .from("import_batches")
        .insert({
          file_name: fileName,
          uploaded_by: req.userId,
          total_rows: totalRows,
          status: "processing",
        })
        .select("id")
        .single();

      if (batchError) throw batchError;

      batchId = batch.id;

      // 2. Run the original import with tracking enabled.
      const { data, error } = await supabase.rpc(
        "commit_multi_sheet_import",
        {
          p_workbook: toSupabaseJson(workbook),
          p_file_name: fileName,
          p_batch_id: batchId,
        }
      );

      if (error) throw error;

      // 3. Read tracked changes.
      const { data: trackedItems, error: trackingError } = await supabase
        .from("import_batch_items")
        .select("action")
        .eq("batch_id", batchId);

      if (trackingError) throw trackingError;

      const inserted = trackedItems.filter(
        (item) => item.action === "inserted"
      ).length;

      const updated = trackedItems.filter(
        (item) => item.action === "updated"
      ).length;

      const skippedValue =
        data && typeof data === "object" && !Array.isArray(data)
          ? data.skipped
          : undefined;
      const skippedObject =
        skippedValue && typeof skippedValue === "object" && !Array.isArray(skippedValue)
          ? skippedValue
          : {};

      const skipped = Object.values(skippedObject).reduce(
        (sum: number, value: unknown) =>
          sum + (Number(value) || 0),
        0
      );

      // 4. Complete import history.
      const { error: updateError } = await supabase
        .from("import_batches")
        .update({
          inserted_rows: inserted,
          updated_rows: updated,
          skipped_rows: skipped,
          status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", batchId)
        .eq("uploaded_by", req.userId);

      if (updateError) throw updateError;

      return res.json({
        success: true,
        message: "Multi-sheet workbook import completed.",
        batchId,
        inserted,
        updated,
        skipped,
        result: data,
      });
    } catch (error) {
      console.error("MULTI-SHEET IMPORT ERROR:", error);

      if (batchId && req.userId) {
        await supabase
          .from("import_batches")
          .update({ status: "failed" })
          .eq("id", batchId)
          .eq("uploaded_by", req.userId);
      }

      return res.status(500).json({
        success: false,
        message: "Unable to complete workbook import.",
      });
    }
  }
);



// Import History - list workbook imports
router.get(
  "/import/history",
  requirePlacementTeam,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required.",
        });
      }

      const { data, error } = await supabase
        .from("import_batches")
        .select(`
          id,
          file_name,
          total_rows,
          inserted_rows,
          updated_rows,
          skipped_rows,
          failed_rows,
          status,
          created_at,
          completed_at
        `)
        .eq("uploaded_by", req.userId)
        .order("created_at", { ascending: false });

      if (error) throw error;

      return res.json({
        success: true,
        imports: data ?? [],
      });
    } catch (error) {
      console.error("IMPORT HISTORY ERROR:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve import history.",
      });
    }
  }
);

export default router;
