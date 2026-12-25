import "./ImportExcel.css";
import { apiFetch } from "../lib/api";
import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import {
  saveExcelFile,
  getExcelFile,
  removeExcelFile,
} from "../lib/excelStorage";



type ExcelRow = Record<string, unknown>;




const requiredWorkbookSheets = [
  "Colleges",
  "Departments",
  "Students",
] as const;

const optionalWorkbookSheets = [
  "Companies",
  "Recruitment_Drives",
  "Student_Applications",
  "Placement_Offers",
] as const;

type WorkbookSheetName =
  | (typeof requiredWorkbookSheets)[number]
  | (typeof optionalWorkbookSheets)[number];

function buildWorkbookPayload(
  book: XLSX.WorkBook
): Record<WorkbookSheetName, ExcelRow[]> {
  const payload = {} as Record<WorkbookSheetName, ExcelRow[]>;
  const normalizeSheet = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases: Record<WorkbookSheetName, string[]> = {
    Colleges: ["colleges", "college"],
    Departments: ["departments", "department"],
    Students: ["students", "student"],
    Companies: ["companies", "company"],
    Recruitment_Drives: ["recruitmentdrives", "recruitmentdrive", "drives"],
    Student_Applications: ["studentapplications", "studentapplication", "applications"],
    Placement_Offers: ["placementoffers", "placementoffer", "offers"],
  };
  const actualNames = new Map(book.SheetNames.map(name => [normalizeSheet(name), name]));

  for (const sheetName of requiredWorkbookSheets) {
    const actualName = aliases[sheetName]
      .map(alias => actualNames.get(normalizeSheet(alias)))
      .find(Boolean);
    if (!actualName) {
      throw new Error(`Required worksheet "${sheetName}" is missing.`);
    }
    const worksheet = book.Sheets[actualName];
    payload[sheetName] = XLSX.utils.sheet_to_json<ExcelRow>(worksheet, {
      defval: "",
      raw: false,
    }).filter(row => Object.values(row).some(value => String(value ?? "").trim() !== ""));
  }

  for (const sheetName of optionalWorkbookSheets) {
    const actualName = aliases[sheetName]
      .map(alias => actualNames.get(normalizeSheet(alias)))
      .find(Boolean);
    const worksheet = actualName ? book.Sheets[actualName] : undefined;
    payload[sheetName] = worksheet
      ? XLSX.utils.sheet_to_json<ExcelRow>(worksheet, { defval: "", raw: false })
          .filter(row => Object.values(row).some(value => String(value ?? "").trim() !== ""))
      : [];
  }
  // Other worksheets (pivot tables, reports and derived lists) are intentionally ignored.
  return payload;
}




const fields = [
  {
    key: "register_no",
    label: "Register Number",
    aliases: ["register number", "register no", "reg no", "reg number", "student id"],
    required: true,
  },
  {
    key: "name",
    label: "Student Name",
    aliases: ["student name", "name", "candidate name", "full name"],
    required: true,
  },
  {
    key: "college_code",
    label: "College Code",
    aliases: ["college code", "college id", "institution code"],
    required: true,
  },
  {
    key: "department_code",
    label: "Department",
    aliases: ["department code", "department", "dept", "dept code"],
    required: true,
  },
  {
    key: "degree",
    label: "Degree",
    aliases: ["degree", "course", "programme", "program"],
    required: false,
  },
  {
    key: "class_section",
    label: "Class / Section",
    aliases: ["class", "section", "class section"],
    required: false,
  },
  {
    key: "eligibility",
    label: "Eligibility",
    aliases: ["eligibility", "eligiblity", "eligible"],
    required: false,
  },
  {
    key: "tenth_marks",
    label: "10th Marks",
    aliases: ["10th marks", "tenth marks", "10th mark"],
    required: false,
  },
  {
    key: "tenth_percentage",
    label: "10th Percentage",
    aliases: ["10th percentage", "tenth percentage", "tenth percent"],
    required: false,
  },
  {
    key: "twelfth_marks",
    label: "12th Marks",
    aliases: ["12th marks", "12th mark", "twelfth marks", "twelth marks"],
    required: false,
  },
  {
    key: "twelfth_percentage",
    label: "12th Percentage",
    aliases: ["12th percentage", "twelfth percentage", "twelth percentage"],
    required: false,
  },
  {
    key: "admission_year",
    label: "Admission Year",
    aliases: ["admission year", "joining year", "batch start year"],
    required: false,
  },
  {
    key: "graduation_year",
    label: "Graduation Year",
    aliases: ["graduation year", "passing year", "year of passing"],
    required: false,
  },
  {
    key: "email",
    label: "Email",
    aliases: ["email", "email address", "mail id"],
    required: false,
  },
  {
    key: "phone",
    label: "Phone",
    aliases: ["phone", "mobile", "mobile number", "contact number"],
    required: false,
  },
  {
    key: "alternate_phone",
    label: "Alternate Phone",
    aliases: ["alternate phone", "alternate mobile", "secondary phone"],
    required: false,
  },
  {
    key: "date_of_birth",
    label: "Date of Birth",
    aliases: ["date of birth", "dob", "birth date"],
    required: false,
  },
  {
    key: "gender",
    label: "Gender",
    aliases: ["gender", "sex"],
    required: false,
  },
  {
    key: "address",
    label: "Address",
    aliases: ["address", "residential address"],
    required: false,
  },
  {
    key: "city",
    label: "City",
    aliases: ["city", "town"],
    required: false,
  },
  {
    key: "state",
    label: "State",
    aliases: ["state", "province"],
    required: false,
  },
  {
    key: "postal_code",
    label: "Postal Code",
    aliases: ["postal code", "pincode", "pin code", "zip code"],
    required: false,
  },
  {
    key: "cgpa",
    label: "CGPA",
    aliases: ["cgpa", "gpa", "cumulative grade point average"],
    required: false,
  },
  {
    key: "arrears_count",
    label: "Arrears Count",
    aliases: ["arrears", "arrears count", "standing arrears", "backlogs"],
    required: false,
  },
];

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

function getAutomaticMapping(headers: string[]) {
  const result: Record<string, string> = {};

  fields.forEach((field) => {
    const possibleNames = [field.key, field.label, ...field.aliases].map(
      normalize
    );

    const match = headers.find((header) =>
      possibleNames.includes(normalize(header))
    );

    if (match) {
      result[field.key] = match;
    }
  });

  return result;
}



type ValidationIssue = {
  row: number;
  field: string;
  message: string;
};

type ValidationResult = {
  valid: boolean;
  issues: ValidationIssue[];
};

function validateStudentRows(
  rows: ExcelRow[],
  mapping: Record<string, string>
): ValidationResult[] {
  const studentKeys = rows.map((row) => {
  const registerNo = String(
    row[mapping.register_no] ?? ""
  ).trim().toLowerCase();

  const collegeCode = String(
    row[mapping.college_code] ?? ""
  ).trim().toLowerCase();

  return `${collegeCode}::${registerNo}`;
});

  return rows.map((row, index) => {
    const issues: ValidationIssue[] = [];

    const getValue = (key: string) =>
      String(row[mapping[key]] ?? "").trim();

    // Required fields
    ["register_no", "name", "college_code", "department_code"].forEach(
      (key) => {
        if (!mapping[key] || !getValue(key)) {
          issues.push({
            row: index + 2,
            field: key,
            message: `${key} is required`,
          });
        }
      }
    );

    // Duplicate register number
   const registerNo = getValue("register_no").toLowerCase();
const collegeCode = getValue("college_code").toLowerCase();

const studentKey = `${collegeCode}::${registerNo}`;

if (
  registerNo &&
  collegeCode &&
  studentKeys.filter((key) => key === studentKey).length > 1
) {
  issues.push({
    row: index + 2,
    field: "register_no",
    message: "Duplicate student in the same college",
  });
}
        // Email validation
const email = getValue("email");

if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  issues.push({
    row: index + 2,
    field: "email",
    message: "Invalid email address",
  });
}


    // CGPA validation
    const cgpa = getValue("cgpa");

    if (cgpa && (!Number.isFinite(Number(cgpa)) ||
      Number(cgpa) < 0 || Number(cgpa) > 10)) {
      issues.push({
        row: index + 2,
        field: "cgpa",
        message: "CGPA must be between 0 and 10",
      });
    }

    // Arrears validation
    const arrears = getValue("arrears_count");

    if (
      arrears &&
      (!Number.isInteger(Number(arrears)) || Number(arrears) < 0)
    ) {
      issues.push({
        row: index + 2,
        field: "arrears_count",
        message: "Arrears must be a non-negative whole number",
      });
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  });
}


export default function ImportExcel() {
  
  const [previewLoading, setPreviewLoading] = useState(false);
const [backendPreview, setBackendPreview] = useState<any>(null);
const [workbookPreview, setWorkbookPreview] = useState<any>(null);
const [backendError, setBackendError] = useState("");
  const [commitLoading, setCommitLoading] = useState(false);
const [importResult, setImportResult] = useState<any>(null);
  const [fileName, setFileName] = useState("");
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState("");

  const [headers, setHeaders] = useState<string[]>([]);
  const [allRows, setAllRows] = useState<ExcelRow[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showValidation, setShowValidation] = useState(false);

  const loadSheet = (book: XLSX.WorkBook, sheetName: string) => {
    const worksheet = book.Sheets[sheetName];

    const data = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: "",
      raw: false,
    });

    

    if (data.length === 0) {
      setHeaders([]);
      setAllRows([]);
      setMapping({});
      return;
    }

    const columnHeaders = (data[0] as unknown[]).map(
      (value, index) => String(value || `Column ${index + 1}`).trim()
    );

    const records = data
      .slice(1)
      .filter((row) =>
        (row as unknown[]).some(
          (cell) => String(cell ?? "").trim() !== ""
        )
      )
      .map((row) => {
        const values = row as unknown[];

        return Object.fromEntries(
          columnHeaders.map((header, index) => [
            header,
            values[index] ?? "",
          ])
        );
      });

    setHeaders(columnHeaders);
    setAllRows(records);
    setMapping(getAutomaticMapping(columnHeaders));
  };
  useEffect(() => {
  const restoreUpload = async () => {
    try {
      const saved = await getExcelFile();

      if (!saved) return;

      const buffer = await saved.file.arrayBuffer();
      const book = XLSX.read(buffer, { type: "array" });

      setWorkbook(book);
      setFileName(saved.fileName);
      setSheetNames(book.SheetNames);

      const firstSheet = book.SheetNames.find(name =>
        ["student", "students"].includes(normalize(name))
      ) ?? book.SheetNames[0];

      if (firstSheet) {
        setSelectedSheet(firstSheet);
        loadSheet(book, firstSheet);
      }
    } catch (err) {
      console.error("Unable to restore Excel file:", err);
      setError("Unable to restore the previous Excel upload.");
    }
  };

  restoreUpload();
}, []);
  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setLoading(true);

    try {
      const extension = file.name.split(".").pop()?.toLowerCase();

      if (!["xlsx", "xls"].includes(extension ?? "")) {
        throw new Error("Please upload an Excel file (.xlsx or .xls).");
      }
      await saveExcelFile(file);
      const buffer = await file.arrayBuffer();
      const book = XLSX.read(buffer, { type: "array" });
      

      if (book.SheetNames.length === 0) {
        throw new Error("No worksheets found in this file.");
      }

      setWorkbook(book);
      setFileName(file.name);
      setSheetNames(book.SheetNames);

      const firstSheet = book.SheetNames.find(name =>
        ["student", "students"].includes(normalize(name))
      ) ?? book.SheetNames[0];
      setSelectedSheet(firstSheet);
      loadSheet(book, firstSheet);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to read Excel file."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSheetChange = (sheetName: string) => {
  if (!workbook) return;

  setShowValidation(false);
  setSelectedSheet(sheetName);
  loadSheet(workbook, sheetName);
};

  const handleMappingChange = (fieldKey: string, header: string) => {
  setShowValidation(false);

  setMapping((current) => {
    const updated = { ...current };

    if (header === "") {
      delete updated[fieldKey];
    } else {
      updated[fieldKey] = header;
    }

    return updated;
  });
};

const resetUpload = async () => {
  try {
    await removeExcelFile();

    setFileName("");
    setWorkbook(null);
    setSheetNames([]);
    setSelectedSheet("");
    setHeaders([]);
    setAllRows([]);
    setMapping({});
    setError("");

    const input = document.getElementById(
      "excel-upload"
    ) as HTMLInputElement | null;

    if (input) input.value = "";
  } catch (err) {
    console.error("Unable to remove Excel file:", err);
    setError("Unable to remove the saved Excel file.");
  }
};

  const requiredFields = fields.filter((field) => field.required);

  const missingRequiredFields = requiredFields.filter(
    (field) => !mapping[field.key]
  );

  const mappedCount = fields.filter(
    (field) => Boolean(mapping[field.key])
  ).length;

  const isStudentsSheet =
    normalize(selectedSheet) === "students" ||
    normalize(selectedSheet) === "student";

  const mappedPreview = allRows.slice(0, 5).map((row) => {
    const result: Record<string, unknown> = {};

    fields.forEach((field) => {
      const sourceColumn = mapping[field.key];
      result[field.label] = sourceColumn ? row[sourceColumn] ?? "" : "";
    });

    return result;
  });

    const validationResults =
  isStudentsSheet && missingRequiredFields.length === 0
    ? validateStudentRows(allRows, mapping)
    : [];



const validCount = validationResults.filter(
  (result) => result.valid
).length;

const invalidCount = validationResults.length - validCount;

const allIssues = validationResults.flatMap(
  (result) => result.issues
);


const handleValidateAndPreview = async () => {
  setShowValidation(true);
  setBackendError("");
  setBackendPreview(null);

  if (missingRequiredFields.length > 0 || allRows.length === 0) {
    return;
  }



  setPreviewLoading(true);

  try {
    const mappedRows = allRows.map((row) => {
      const mapped: Record<string, unknown> = {};

      fields.forEach((field) => {
        const sourceColumn = mapping[field.key];
        mapped[field.key] = sourceColumn
          ? row[sourceColumn] ?? ""
          : "";
      });

      return mapped;
    });

    await apiFetch("/api/students/import/preview", {
      method: "POST",
      body: JSON.stringify({ rows: mappedRows }),
    });

    setBackendPreview(null);
  } catch (err) {
    setBackendError(
      err instanceof Error
        ? err.message
        : "Unable to validate records with the backend."
    );
  } finally {
    setPreviewLoading(false);
  }
};



const handleWorkbookPreview = async () => {
  if (!workbook) {
    setBackendError("Please upload an Excel workbook first.");
    return;
  }

  setPreviewLoading(true);
  setBackendError("");
 setWorkbookPreview(null);

  try {
    // Read all seven worksheets
    const workbookPayload = buildWorkbookPayload(workbook);

    // Send the complete workbook to the backend
    const result = await apiFetch(
      "/api/students/import/workbook/preview",
      {
        method: "POST",
        body: JSON.stringify({
          workbook: workbookPayload,
          fileName,
        }),
      }
    );

    setWorkbookPreview(result);
  } catch (err) {
    setBackendError(
      err instanceof Error
        ? err.message
        : "Unable to preview the workbook."
    );
  } finally {
    setPreviewLoading(false);
  }
};




const handleCommitImport = async () => {
  if (!workbook || !workbookPreview?.success) {
    alert("Please preview and validate the complete workbook first.");
    return;
  }

  const confirmed = window.confirm(
    "You are about to import the required Colleges, Departments and Students sheets. Optional placement sheets will be imported only when present.\n\n" +
    "Existing matching records will be handled by the database import function.\n\n" +
    "Do you want to continue?"
  );

  if (!confirmed) return;

  setCommitLoading(true);
  setBackendError("");
  setImportResult(null);

  try {
    const workbookPayload = buildWorkbookPayload(workbook);

    const result = await apiFetch(
      "/api/students/import/workbook/commit",
      {
        method: "POST",
        body: JSON.stringify({
          workbook: workbookPayload,
          fileName,
        }),
      }
    );

    if (!result.success) {
      throw new Error(result.message || "Workbook import failed.");
    }

    setImportResult(result);
    alert("Complete workbook imported successfully.");
  } catch (err) {
    setBackendError(
      err instanceof Error
        ? err.message
        : "Unable to import the complete workbook."
    );
  } finally {
    setCommitLoading(false);
  }
};


  return (
    <div className="import-page">
      <div className="page-heading">
        <h1>Excel Import</h1>
        <p>Upload, map and review student records before importing.</p>
      </div>

      <div style={{ marginBottom: "20px" }}>
 
</div>

      <section className="import-upload-card">
        <div className="import-upload-icon">⇧</div>
        <h2>Upload Excel Workbook</h2>
        <p>Select an Excel file containing your student information.</p>

        <label htmlFor="excel-upload" className="import-upload-button">
          Choose Excel File
        </label>

        <input
          id="excel-upload"
          type="file"
          accept=".xlsx,.xls"
          onChange={handleFileUpload}
          hidden
        />

        <span className="import-file-hint">
          Supported formats: XLSX and XLS
        </span>
      </section>

      {error && <div className="form-message error">{error}</div>}
      {loading && <p>Reading Excel workbook...</p>}

      {fileName && (
        <>
          <section className="import-file-info">
            <div>
              <strong>{fileName}</strong>
              <p>{sheetNames.length} worksheets detected</p>
            </div>

            <button type="button" onClick={resetUpload}>
              Remove File
            </button>
          </section>

          <section className="import-preview-card">
            <div className="import-preview-heading">
              <div>
                <h2>Data Preview</h2>
                <p>Select the worksheet you want to work with.</p>
              </div>

              <select
                value={selectedSheet}
                onChange={(e) => handleSheetChange(e.target.value)}
              >
                {sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="import-record-count">
              <strong>{allRows.length.toLocaleString("en-IN")}</strong>
              <span>records detected</span>
            </div>

            <div className="student-table-wrapper">
              <table className="student-table">
                <thead>
                  <tr>
                    {headers.map((header, index) => (
                      <th key={`${header}-${index}`}>{header}</th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {allRows.length ? (
                    allRows.slice(0, 10).map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {headers.map((header, columnIndex) => (
                          <td key={`${rowIndex}-${columnIndex}`}>
                            {String(row[header] ?? "") || "—"}
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={Math.max(headers.length, 1)}>
                        No records found in this worksheet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="import-preview-note">
              Showing up to 10 rows. All {allRows.length} records are retained
              for mapping.
            </p>

            
          </section>

          {isStudentsSheet && (
            <section className="import-preview-card">
              <div className="import-preview-heading">
                <div>
                  <h2>Column Mapping</h2>
                  <p>
                    Match Excel columns with the student database fields.
                  </p>
                </div>
              </div>

              <div className="mapping-summary">
                <strong>{mappedCount} / {fields.length}</strong>
                <span>fields matched automatically or manually</span>
              </div>

              <div className="mapping-grid">
                {fields.map((field) => (
                  <div className="mapping-item" key={field.key}>
                    <label htmlFor={`mapping-${field.key}`}>
                      {field.label}
                      {field.required && (
                        <span className="mapping-required"> Required</span>
                      )}
                    </label>

                    <select
                      id={`mapping-${field.key}`}
                      value={mapping[field.key] ?? ""}
                      onChange={(e) =>
                        handleMappingChange(field.key, e.target.value)
                      }
                    >
                      <option value="">-- Select Excel column --</option>

                      {headers.map((header, index) => (
                        <option key={`${header}-${index}`} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {missingRequiredFields.length > 0 ? (
                <p className="mapping-warning">
                  Required fields not mapped:{" "}
                  {missingRequiredFields.map((field) => field.label).join(", ")}
                </p>
              ) : (
                <p className="mapping-success">
                  All required fields have been mapped.
                </p>
              )}

              <h3 className="mapped-preview-title">Mapped Data Preview</h3>

              <div className="student-table-wrapper">
                <table className="student-table">
                  <thead>
                    <tr>
                      {fields.map((field) => (
                        <th key={field.key}>{field.label}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {mappedPreview.map((row, index) => (
                      <tr key={index}>
                        {fields.map((field) => (
                          <td key={field.key}>
                            {String(row[field.label] ?? "") || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="import-preview-note">
                This is a preview only. No records have been saved to Supabase.
              </p>

              
<button className="import-action-button"
  type="button"
  disabled={
    missingRequiredFields.length > 0 ||
    allRows.length === 0 ||
    previewLoading
  }
  onClick={handleValidateAndPreview}
>
  {previewLoading ? "Validating..." : "Validate & Preview"}
</button>



<button className="import-action-button"
  type="button"
  disabled={!workbook || previewLoading}
  onClick={handleWorkbookPreview}
>
  {previewLoading
    ? "Checking Workbook..."
    : "Preview Complete Workbook"}
</button>


{showValidation && (
  <div className="validation-results">
    <h3>Validation Results</h3>

    <p>Total Records: {validationResults.length}</p>
    <p>Valid Records: {validCount}</p>
    <p>Invalid Records: {invalidCount}</p>

    {invalidCount > 0 && (
      <div>
        <h4>Issues Found</h4>

        {allIssues.slice(0, 20).map((issue, index) => (
          <p key={`${issue.row}-${issue.field}-${index}`}>
            Row {issue.row} — {issue.field}: {issue.message}
          </p>
        ))}

        {allIssues.length > 20 && (
          <p>Showing the first 20 issues.</p>
        )}
      </div>
    )}

    {invalidCount === 0 && (
      <p>All student records passed validation!</p>
    )}
  </div>
)}



{backendError && (
  <div className="form-message error">
    {backendError}
  </div>
)}


{workbookPreview && (
  <div className="validation-results">
    <h3>Complete Workbook Preview</h3>

    <p>
      Total Records:{" "}
      {workbookPreview.summary?.totalRecords ?? 0}
    </p>

    <h4>Sheet-wise Record Counts</h4>

    <div className="student-table-wrapper">
      <table className="student-table">
        <thead>
          <tr>
            <th>Worksheet</th>
            <th>Records</th>
          </tr>
        </thead>

        <tbody>
          {Object.entries(
            workbookPreview.summary?.sheets ?? {}
          ).map(([sheet, count]) => (
            <tr key={sheet}>
              <td>{sheet}</td>
              <td>{String(count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <h4>Validation Status</h4>

    <p>
      {workbookPreview.success && workbookPreview.canImport
        ? "Workbook is valid and ready to import."
        : workbookPreview.success
          ? "Preview completed, but conflicts or invalid records must be resolved before importing."
          : "Workbook validation failed."}
    </p>

    {workbookPreview.issues?.length > 0 && (
      <>
        <h4>Validation Issues</h4>
        <ul>
          {workbookPreview.issues.map(
            (issue: string, index: number) => (
              <li key={index}>{issue}</li>
            )
          )}
        </ul>
      </>
    )}

    <p className="import-preview-note">
      Preview only. No records have been inserted or updated.
    </p>
  </div>
)}



{workbookPreview?.success && workbookPreview?.canImport && (
  <button
    className="import-action-button"
    type="button"
    onClick={handleCommitImport}
    disabled={commitLoading || previewLoading}
  >
    {commitLoading ? "Importing Workbook..." : "Commit Import"}
  </button>
)}


{importResult && (
  <div className="validation-results">
    <h3>Import Completed Successfully!</h3>

    <p>
      Total Records: {importResult.result?.inserted?.Students ?? 0} inserted student records
    </p>

    <p>
      Inserted Records: {importResult.inserted ?? 0}
    </p>

    <p>
      Updated Records: {importResult.updated ?? 0}
    </p>

    <p>Skipped Records: {importResult.skipped ?? 0}</p>
    <p>Import batch: {importResult.batchId}</p>
    <p>Workbook data has been saved to Supabase.</p>
  </div>
)}
            </section>



          )}


          

          {!isStudentsSheet && (
            <div className="import-preview-note">
              Student column mapping is available when you select the Students
              worksheet.
            </div>
          )}

          {/* Complete Workbook Preview */}
<section className="import-preview-card">
  <h2>Complete Workbook Import</h2>

  <p>Import Colleges, Departments and Students. Optional placement sheets are included only when present; report and derived sheets are ignored.</p>

  <button className="import-action-button"
    type="button"
    disabled={!workbook || previewLoading}
    onClick={handleWorkbookPreview}
  >
    {previewLoading
      ? "Checking Workbook..."
      : "Preview Complete Workbook"}
  </button>
</section>
        </>
      )}
    </div>
  );
}
