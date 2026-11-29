
import { useNavigate } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "./Students.css";

type Student = {
  id: string;
  register_no: string;
  name: string;
  college_id: string | null;
  college_name: string | null;
  department_id: string | null;
  department_name: string | null;
  degree: string | null;
  admission_year: number | null;
  graduation_year: number | null;
  email: string | null;
  phone: string | null;
  alternate_phone: string | null;
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  cgpa: number | null;
  arrears_count: number | null;
  is_placed: boolean;
};

type FilterResponse = {
  total_count: number;
  rows: Student[];
};

type Option = {
  id: string;
  name: string;
};

const PAGE_SIZE = 25;
const EXPORT_BATCH_SIZE = 500;

export default function Students() {
  const navigate = useNavigate();

  const [students, setStudents] = useState<Student[]>([]);
  const [colleges, setColleges] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);
  const [companies, setCompanies] = useState<Option[]>([]);
  const [years, setYears] = useState<number[]>([]);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [college, setCollege] = useState("all");
  const [status, setStatus] = useState("all");
  const [department, setDepartment] = useState("all");
  const [graduationYear, setGraduationYear] = useState("all");
  const [arrears, setArrears] = useState("all");
  const [cgpaMode, setCgpaMode] = useState("all");
  const [cgpaValue, setCgpaValue] = useState("");
  const [company, setCompany] = useState("all");

  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const getFilterArgs = useCallback(
    (limit: number, offset: number) => ({
      p_search: debouncedSearch.trim() || null,
      p_college_id: college === "all" ? null : college,
      p_placement_status: status,
      p_department_id: department === "all" ? null : department,
      p_graduation_year:
        graduationYear === "all" ? null : Number(graduationYear),
      p_arrears_mode: arrears,
      p_cgpa_mode: cgpaMode,
      p_cgpa_value:
        cgpaMode === "all" || cgpaValue.trim() === ""
          ? null
          : Number(cgpaValue),
      p_company_id: company === "all" ? null : company,
      p_limit: limit,
      p_offset: offset,
    }),
    [
      debouncedSearch,
      college,
      status,
      department,
      graduationYear,
      arrears,
      cgpaMode,
      cgpaValue,
      company,
    ]
  );

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "filter_students",
        getFilterArgs(PAGE_SIZE, (page - 1) * PAGE_SIZE)
      );

      if (rpcError) throw rpcError;

      const result = data as FilterResponse;

      setStudents(result?.rows ?? []);
      setTotalCount(Number(result?.total_count ?? 0));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load students."
      );
    } finally {
      setLoading(false);
    }
  }, [getFilterArgs, page]);

  // Load dropdown options
  useEffect(() => {
    const loadOptions = async () => {
      const [
        collegeResult,
        departmentResult,
        companyResult,
        yearResult,
      ] = await Promise.all([
        supabase.from("colleges").select("id, college_name").order("college_name"),
        supabase.from("departments").select("id, department_name").order("department_name"),
        supabase.from("companies").select("id, company_name").order("company_name"),
        supabase.from("students").select("graduation_year").not("graduation_year", "is", null),
      ]);

      if (collegeResult.error) {
        setError(collegeResult.error.message);
      } else {
        setColleges(
          (collegeResult.data ?? []).map((item) => ({
            id: item.id,
            name: item.college_name,
          }))
        );
      }

      if (departmentResult.error) {
        setError(departmentResult.error.message);
      } else {
        setDepartments(
          (departmentResult.data ?? []).map((item) => ({
            id: item.id,
            name: item.department_name,
          }))
        );
      }

      if (companyResult.error) {
        setError(companyResult.error.message);
      } else {
        setCompanies(
          (companyResult.data ?? []).map((item) => ({
            id: item.id,
            name: item.company_name,
          }))
        );
      }

      if (yearResult.error) {
        setError(yearResult.error.message);
      } else {
        const uniqueYears = [
          ...new Set(
            (yearResult.data ?? [])
              .map((item) => item.graduation_year)
              .filter((year): year is number => year !== null)
          ),
        ].sort((a, b) => b - a);

        setYears(uniqueYears);
      }
    };

    loadOptions();
  }, []);

  // Debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [search]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [
    debouncedSearch,
    college,
    status,
    department,
    graduationYear,
    arrears,
    cgpaMode,
    cgpaValue,
    company,
  ]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCollege("all");
    setStatus("all");
    setDepartment("all");
    setGraduationYear("all");
    setArrears("all");
    setCgpaMode("all");
    setCgpaValue("");
    setCompany("all");
    setPage(1);
  };

  const getAllFilteredStudents = async (): Promise<Student[]> => {
    const allRows: Student[] = [];
    let offset = 0;
    let expectedCount = totalCount;

    while (offset < expectedCount) {
      const { data, error } = await supabase.rpc(
        "filter_students",
        getFilterArgs(EXPORT_BATCH_SIZE, offset)
      );

      if (error) throw error;

      const result = data as FilterResponse;
      expectedCount = Number(result.total_count ?? 0);

      const rows = result.rows ?? [];
      allRows.push(...rows);

      if (rows.length === 0) break;
      offset += rows.length;
    }

    return allRows;
  };

  const exportExcel = async () => {
    setExporting(true);
    setError("");

    try {
      const rows = await getAllFilteredStudents();

      const worksheet = XLSX.utils.json_to_sheet(
        rows.map((student) => ({
          "Register Number": student.register_no,
          "Student Name": student.name,
          College: student.college_name ?? "",
          Department: student.department_name ?? "",
          "Graduation Year": student.graduation_year ?? "",
          CGPA: student.cgpa ?? "",
          Arrears: student.arrears_count ?? "",
          "Placement Status": student.is_placed ? "Placed" : "Unplaced",
          "Company Filter": company === "all"
            ? "All Companies"
            : companies.find((item) => item.id === company)?.name ?? "",
          Email: student.email ?? "",
          Phone: student.phone ?? "",
        }))
      );

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Students");

      XLSX.writeFile(workbook, "Student_Filtered_Report.xlsx");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Excel export failed.");
    } finally {
      setExporting(false);
    }
  };

  const exportPDF = async () => {
    setExporting(true);
    setError("");

    try {
      const rows = await getAllFilteredStudents();
      const doc = new jsPDF({ orientation: "landscape" });

      doc.setFontSize(16);
      doc.text("Student Placement Report", 14, 15);

      doc.setFontSize(9);
      doc.text(`Total matching students: ${rows.length}`, 14, 22);
      doc.text(`Generated: ${new Date().toLocaleDateString("en-IN")}`, 14, 28);

      autoTable(doc, {
        startY: 34,
        head: [[
          "Register No.",
          "Student Name",
          "College",
          "Department",
          "Year",
          "CGPA",
          "Arrears",
          "Placement",
        ]],
        body: rows.map((student) => [
          student.register_no,
          student.name,
          student.college_name ?? "—",
          student.department_name ?? "—",
          student.graduation_year ?? "—",
          student.cgpa ?? "—",
          student.arrears_count ?? "—",
          student.is_placed ? "Placed" : "Unplaced",
        ]),
        styles: { fontSize: 7, cellPadding: 2 },
        headStyles: { fillColor: [37, 99, 235] },
        margin: { left: 10, right: 10 },
      });

      doc.save("Student_Filtered_Report.pdf");
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="students-page">
      <div className="students-heading">
        <div>
          <h1>Student Management</h1>
          <p>Manage, search and filter student placement records.</p>
        </div>
      </div>

      <div className="student-summary">
        <div className="student-summary-card">
          <span>Matching Students</span>
          <h2>{loading ? "..." : totalCount.toLocaleString("en-IN")}</h2>
        </div>

        <div className="student-summary-card">
          <span>Current Page</span>
          <h2>{page} / {totalPages}</h2>
        </div>

        <div className="student-summary-card">
          <span>Records Per Page</span>
          <h2>{PAGE_SIZE}</h2>
        </div>
      </div>

      <section className="student-records">
        <div className="records-heading">
          <div>
            <h2>All Students</h2>
            <p>Apply filters to find the students you need.</p>
          </div>

          <div className="student-export-actions">
            <button type="button" onClick={exportExcel} disabled={exporting || loading || totalCount === 0}>
              {exporting ? "Exporting..." : "Export Excel"}
            </button>
            <button type="button" onClick={exportPDF} disabled={exporting || loading || totalCount === 0}>
              Export PDF
            </button>
          </div>
        </div>

        <div className="student-filters">
          <div className="student-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search name or register number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select value={college} onChange={(e) => setCollege(e.target.value)}>
            <option value="all">All Colleges</option>
            {colleges.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>

          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All Placement Status</option>
            <option value="placed">Placed</option>
            <option value="unplaced">Unplaced</option>
          </select>

          <select value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="all">All Departments</option>
            {departments.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>

          <select value={graduationYear} onChange={(e) => setGraduationYear(e.target.value)}>
            <option value="all">All Graduation Years</option>
            {years.map((year) => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>

          <select value={arrears} onChange={(e) => setArrears(e.target.value)}>
            <option value="all">Any Arrears</option>
            <option value="0">0 Arrears</option>
            <option value="1">1 Arrear</option>
            <option value="2">2 Arrears</option>
            <option value="3+">3 or More</option>
          </select>

          <div className="cgpa-filter">
            <select value={cgpaMode} onChange={(e) => setCgpaMode(e.target.value)}>
              <option value="all">Any CGPA</option>
              <option value="above">Above</option>
              <option value="below">Below</option>
            </select>

            <input
              type="number"
              min="0"
              max="10"
              step="0.01"
              placeholder="CGPA"
              value={cgpaValue}
              disabled={cgpaMode === "all"}
              onChange={(e) => setCgpaValue(e.target.value)}
            />
          </div>

          <select value={company} onChange={(e) => setCompany(e.target.value)}>
            <option value="all">All Companies</option>
            {companies.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>

          <button type="button" className="clear-filters-button" onClick={clearFilters}>
            Clear All Filters
          </button>
        </div>

        {error && <div className="form-message error">{error}</div>}

        <div className="student-table-wrapper">
          <table className="student-table">
            <thead>
              <tr>
                <th>REGISTER NUMBER</th>
                <th>STUDENT NAME</th>
                <th>COLLEGE</th>
                <th>DEPARTMENT</th>
                <th>GRADUATION YEAR</th>
                <th>CGPA</th>
                <th>ARREARS</th>
                <th>PLACEMENT</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr><td colSpan={8}>Loading student records...</td></tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="student-empty-state">
                      <h3>No student records found</h3>
                      <p>Try changing or clearing your filters.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr
                    key={student.id}
                    onClick={() => navigate(`/students/${student.id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td>{student.register_no}</td>
                    <td>{student.name}</td>
                    <td>{student.college_name ?? "—"}</td>
                    <td>{student.department_name ?? "—"}</td>
                    <td>{student.graduation_year ?? "—"}</td>
                    <td>{student.cgpa ?? "—"}</td>
                    <td>{student.arrears_count ?? "—"}</td>
                    <td>
                      <span className={`placement-status ${student.is_placed ? "placed" : "unplaced"}`}>
                        {student.is_placed ? "Placed" : "Unplaced"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="student-table-footer">
          <span>
            Showing {students.length ? (page - 1) * PAGE_SIZE + 1 : 0}
            {"–"}
            {(page - 1) * PAGE_SIZE + students.length}
            {" of "}
            {totalCount.toLocaleString("en-IN")} students
          </span>

          <div className="pagination">
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>

            <span>Page {page} of {totalPages}</span>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
