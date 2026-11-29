
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import "./StudentDetails.css";

type DriveOption = {
  id: string;
  drive_name: string;
  job_role: string | null;
  company_id: string;
};

type CompanyOption = {
  id: string;
  company_name: string;
};

type Student = {
  id: string;
  register_no: string;
  name: string;
  email: string | null;
  phone: string | null;
  alternate_phone: string | null;
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  degree: string | null;
  admission_year: number | null;
  graduation_year: number | null;
  cgpa: number | null;
  arrears_count: number | null;
  department_id: string | null;
};

type PlacementApplication = {
  id: string;
  drive_id: string;
  application_status: string;
  drive_name: string;
  job_role: string;
  company_name: string;
  drive_date: string | null;
};

type PlacementOffer = {
  id: string;
  company_name: string;
  job_role: string | null;
  package_lpa: number | null;
  offer_status: string;
  offer_date: string | null;
  joining_date: string | null;
};

export default function StudentDetails() {



// Application form
const [showApplicationForm, setShowApplicationForm] = useState(false);
const [selectedDrive, setSelectedDrive] = useState("");
const [applicationStatus, setApplicationStatus] = useState("applied");

// Offer form
const [showOfferForm, setShowOfferForm] = useState(false);
const [selectedCompany, setSelectedCompany] = useState("");
const [offerJobRole, setOfferJobRole] = useState("");
const [offerPackage, setOfferPackage] = useState("");
const [offerStatus, setOfferStatus] = useState("received");
const [offerDate, setOfferDate] = useState("");
const [joiningDate, setJoiningDate] = useState("");



// Form feedback
const [placementSaving, setPlacementSaving] = useState(false);
const [placementFormError, setPlacementFormError] = useState("");
const [availableDrives, setAvailableDrives] = useState<DriveOption[]>([]);
const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>([]);
const [applications, setApplications] = useState<PlacementApplication[]>([]);
const [offers, setOffers] = useState<PlacementOffer[]>([]);
const [placementLoading, setPlacementLoading] = useState(true);

 const [successMessage, setSuccessMessage] = useState("");
  const { id } = useParams();
  const navigate = useNavigate();

  const [placementRefresh, setPlacementRefresh] = useState(0);

  const [student, setStudent] = useState<Student | null>(null);
  const [departmentName, setDepartmentName] = useState("—");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Student | null>(null);
const [saving, setSaving] = useState(false);
const [saveError, setSaveError] = useState("");

useEffect(() => {
  const loadPlacementOptions = async () => {
    try {
      const [driveResult, companyResult] = await Promise.all([
        supabase
          .from("recruitment_drives")
          .select("id, drive_name, job_role, company_id")
          .order("drive_name"),

        supabase
          .from("companies")
          .select("id, company_name")
          .order("company_name"),
      ]);

      if (driveResult.error) throw driveResult.error;
      if (companyResult.error) throw companyResult.error;

      setAvailableDrives(driveResult.data ?? []);
      setAvailableCompanies(companyResult.data ?? []);
    } catch (err) {
      console.error("Unable to load placement options:", err);
    }
  };

  loadPlacementOptions();
}, []);
useEffect(() => {
  if (!id) return;

  let active = true;

  const loadPlacementInformation = async () => {
    setPlacementLoading(true);
    setPlacementFormError("")

    try {
      // 1. Fetch applications and offers for this student
      const [applicationResult, offerResult] = await Promise.all([
        supabase
          .from("student_applications")
          .select("id, drive_id, application_status")
          .eq("student_id", id),

        supabase
          .from("placement_offers")
          .select(
            "id, company_id, job_role, package_lpa, offer_status, offer_date, joining_date"
          )
          .eq("student_id", id),
      ]);

      if (applicationResult.error) throw applicationResult.error;
      if (offerResult.error) throw offerResult.error;

      const applicationRows = applicationResult.data ?? [];
      const offerRows = offerResult.data ?? [];

      // 2. Fetch recruitment drives
      const driveIds = [
        ...new Set(applicationRows.map((item) => item.drive_id)),
      ];

      let driveRows: any[] = [];

      if (driveIds.length > 0) {
        const { data, error } = await supabase
          .from("recruitment_drives")
          .select("id, drive_name, job_role, drive_date, company_id")
          .in("id", driveIds);

        if (error) throw error;
        driveRows = data ?? [];
      }

      // 3. Fetch company names
      const companyIds = [
        ...new Set([
          ...driveRows.map((item) => item.company_id),
          ...offerRows.map((item) => item.company_id),
        ]),
      ];

      let companyRows: any[] = [];

      if (companyIds.length > 0) {
        const { data, error } = await supabase
          .from("companies")
          .select("id, company_name")
          .in("id", companyIds);

        if (error) throw error;
        companyRows = data ?? [];
      }

      const driveMap = new Map(
        driveRows.map((drive) => [drive.id, drive])
      );

      const companyMap = new Map(
        companyRows.map((company) => [
          company.id,
          company.company_name,
        ])
      );

      const mappedApplications = applicationRows.map((application) => {
        const drive = driveMap.get(application.drive_id);

        return {
          id: application.id,
          drive_id: application.drive_id,
          application_status: application.application_status,
          drive_name: drive?.drive_name ?? "Unknown drive",
          job_role: drive?.job_role ?? "Not specified",
          company_name: drive
            ? companyMap.get(drive.company_id) ?? "Unknown company"
            : "Unknown company",
          drive_date: drive?.drive_date ?? null,
        };
      });

      const mappedOffers = offerRows.map((offer) => ({
        id: offer.id,
        company_name:
          companyMap.get(offer.company_id) ?? "Unknown company",
        job_role: offer.job_role,
        package_lpa: offer.package_lpa,
        offer_status: offer.offer_status,
        offer_date: offer.offer_date,
        joining_date: offer.joining_date,
      }));

      if (active) {
        setApplications(mappedApplications);
        setOffers(mappedOffers);
      }
    } catch (err) {
      if (active) {
        setPlacementFormError(
  err instanceof Error
    ? err.message
    : "Unable to load placement information."
);
      }
    } finally {
      if (active) setPlacementLoading(false);
    }
  };

  loadPlacementInformation();

  return () => {
    active = false;
  };
}, [id, placementRefresh]);
    useEffect(() => {
  if (!successMessage) return;

  const timer = setTimeout(() => {
    setSuccessMessage("");
  }, 3000);

  return () => clearTimeout(timer);
}, [successMessage]); 

  useEffect(() => {
    const loadStudent = async () => {
      if (!id) {
        setError("Student ID is missing.");
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("students")
          .select("*")
          .eq("id", id)
          .single();

        if (error) throw error;

        setStudent(data as Student);
        setEditForm(data as Student);

        if (data.department_id) {
          const { data: department, error: departmentError } =
            await supabase
              .from("departments")
              .select("department_name")
              .eq("id", data.department_id)
              .single();

          if (departmentError) throw departmentError;

          setDepartmentName(department.department_name);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load student details."
        );
      } finally {
        setLoading(false);
      }
    };

    loadStudent();
  }, [id]);

  const getInitials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");

  const display = (value: string | number | null | undefined) =>
    value === null || value === undefined || value === ""
      ? "Not provided"
      : String(value);

  const formatDate = (value: string | null) => {
    if (!value) return "Not provided";

    return new Date(`${value}T00:00:00`).toLocaleDateString("en-CA");
  };

  if (loading) {
    return <div className="profile-loading">Loading student profile...</div>;
  }

  if (error || !student) {
    return (
      <div className="profile-error">
        <p>{error || "Student not found."}</p>
        <button onClick={() => navigate("/students")}>
          Back to Students
        </button>
      </div>
    );
  }

  const personalDetails = [
    { label: "Email", value: display(student.email) },
    { label: "Phone", value: display(student.phone) },
    { label: "Alternate Phone", value: display(student.alternate_phone) },
    { label: "Date of birth", value: formatDate(student.date_of_birth) },
    { label: "Gender", value: display(student.gender) },
    {
      label: "Address",
      value: [student.address, student.city]
        .filter(Boolean)
        .join(", ") || "Not provided",
    },
    { label: "State", value: display(student.state) },
    { label: "Postal code", value: display(student.postal_code) },
  ];

  const academicDetails = [
    { label: "Department", value: departmentName },
    { label: "Degree", value: display(student.degree) },
    { label: "Admission year", value: display(student.admission_year) },
    { label: "Graduation year", value: display(student.graduation_year) },
    { label: "CGPA", value: display(student.cgpa) },
    { label: "Arrears", value: display(student.arrears_count) },
  ];


const handleSaveChanges = async () => {
  if (!student || !editForm) return;

  setSaveError("");

  // Basic validation
  if (!editForm.name.trim()) {
    setSaveError("Student name is required.");
    return;
  }

  if (
    editForm.cgpa !== null &&
    (editForm.cgpa < 0 || editForm.cgpa > 10)
  ) {
    setSaveError("CGPA must be between 0 and 10.");
    return;
  }

  if (
    editForm.arrears_count !== null &&
    (!Number.isInteger(editForm.arrears_count) ||
      editForm.arrears_count < 0)
  ) {
    setSaveError("Arrears must be a non-negative whole number.");
    return;
  }

  setSaving(true);

  try {
    const { id, ...updates } = editForm;

    const { data, error } = await supabase
      .from("students")
      .update({
        ...updates,
        last_manual_update_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;

    setStudent(data as Student);
    setEditForm(data as Student);
    setIsEditing(false);

    setSuccessMessage("Student details updated successfully!");
  } catch (err) {
    setSaveError(
      err instanceof Error
        ? err.message
        : "Unable to update student details."
    );
  } finally {
    setSaving(false);
  }
};

const handleAddApplication = async () => {
  if (!id || !selectedDrive) {
    setPlacementFormError("Please select a recruitment drive.");
    return;
  }

  setPlacementSaving(true);
  setPlacementFormError("")

  try {
    const { error } = await supabase
      .from("student_applications")
      .insert({
        student_id: id,
        drive_id: selectedDrive,
        application_status: applicationStatus,
      });

    if (error) throw error;

    setShowApplicationForm(false);
    setSelectedDrive("");
    setApplicationStatus("applied");
    setPlacementRefresh((previous) => previous + 1);
    setSuccessMessage("Placement application added successfully!");
  } catch (err) {
    setPlacementFormError(
      err instanceof Error
        ? err.message
        : "Unable to add placement application."
    );
  } finally {
    setPlacementSaving(false);
  }
};

const handleAddOffer = async () => {
  if (!id || !selectedCompany) {
    setPlacementFormError("Please select a company.");
    return;
  }

  const packageValue =
    offerPackage.trim() === "" ? null : Number(offerPackage);

  if (
    packageValue !== null &&
    (!Number.isFinite(packageValue) || packageValue < 0)
  ) {
    setPlacementFormError("Please enter a valid package amount.");
    return;
  }

  setPlacementSaving(true);
  setPlacementFormError("");

  try {
    const { error } = await supabase
      .from("placement_offers")
      .insert({
        student_id: id,
        company_id: selectedCompany,
        job_role: offerJobRole.trim() || null,
        package_lpa: packageValue,
        offer_status: offerStatus,
        offer_date: offerDate || null,
        joining_date: joiningDate || null,
      });

    if (error) throw error;

    setShowOfferForm(false);
    setSelectedCompany("");
    setOfferJobRole("");
    setOfferPackage("");
    setOfferStatus("received");
    setOfferDate("");
    setJoiningDate("");

    setPlacementRefresh((previous) => previous + 1);
    setSuccessMessage("Placement offer added successfully!");
  } catch (err) {
    setPlacementFormError(
      err instanceof Error
        ? err.message
        : "Unable to add placement offer."
    );
  } finally {
    setPlacementSaving(false);
  }
};

  return (

    

    <div className="student-profile-page">
    <button
  className="profile-back-button"
  onClick={() => navigate("/students")}
>
  ← Back to Students
</button>
   {/* Success notification */}
{successMessage && (
  <div className="success-message">
    <span className="success-icon">✓</span>
    <span>{successMessage}</span>
  </div>
)}

{/* Edit button - separate from notification */}
<div className="profile-actions">
  <button
    className="edit-student-button"
    onClick={() => setIsEditing(true)}
  >
    ✎ Edit Student
  </button>
</div>


{isEditing && student && editForm && (
  <div className="edit-student-panel">
    <h2>Edit Student Information</h2>

    <h3>Personal Information</h3>

    <div className="edit-form-grid">
      {([
        ["name", "Student Name"],
        ["email", "Email"],
        ["phone", "Phone"],
        ["alternate_phone", "Alternate Phone"],
        ["date_of_birth", "Date of Birth"],
        ["gender", "Gender"],
        ["address", "Address"],
        ["city", "City"],
        ["state", "State"],
        ["postal_code", "Postal Code"],
      ] as const).map(([field, label]) => (
        <label key={field}>
          {label}
          <input
            type={field === "date_of_birth" ? "date" : "text"}
            value={editForm[field] ?? ""}
            onChange={(e) =>
              setEditForm({
                ...editForm,
                [field]: e.target.value || null,
              })
            }
          />
        </label>
      ))}
    </div>

    <h3>Academic Information</h3>

    <div className="edit-form-grid">
      {([
        ["degree", "Degree"],
        ["admission_year", "Admission Year"],
        ["graduation_year", "Graduation Year"],
        ["cgpa", "CGPA"],
        ["arrears_count", "Arrears"],
      ] as const).map(([field, label]) => (
        <label key={field}>
          {label}
          <input
            type="number"
            value={editForm[field] ?? ""}
            onChange={(e) =>
              setEditForm({
                ...editForm,
                [field]:
                  e.target.value === ""
                    ? null
                    : field === "cgpa"
                      ? Number(e.target.value)
                      : Number(e.target.value),
              })
            }
          />
        </label>
      ))}
    </div>

    {saveError && (
  <p style={{ color: "#dc2626", marginTop: "16px" }}>
    {saveError}
  </p>
)}

    <div className="edit-form-actions">
      <button
        type="button"
        onClick={() => {
          setEditForm(student);
          setIsEditing(false);
        }}
      >
        Cancel
      </button>

      <button
  type="button"
  onClick={handleSaveChanges}
  disabled={saving}
>
  {saving ? "Saving..." : "Save Changes"}
</button>
    </div>
  </div>
)}


      <div className="profile-header">
        <div className="profile-identity">
          <div className="profile-avatar">
            {getInitials(student.name)}
          </div>

          <div>
            <h1>{student.name}</h1>
            <p>Registration No. {student.register_no}</p>
          </div>
        </div>

        <div className="profile-metrics">
          <div className="metric-card metric-cgpa">
            <strong>{display(student.cgpa)}</strong>
            <span>CGPA</span>
          </div>

          <div className="metric-card metric-arrears">
            <strong>{display(student.arrears_count)}</strong>
            <span>Arrears</span>
          </div>

          <div className="metric-card metric-graduation">
            <strong>{display(student.graduation_year)}</strong>
            <span>Graduation</span>
          </div>
        </div>
      </div>

      <div className="profile-information-grid">
        <section className="information-card personal-card">
          <h2>Personal information</h2>

          <div className="information-grid">
            {personalDetails.map((item) => (
              <div className="information-item" key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>


            
              </div>

                
                
            ))}
          </div>
        </section>

        <section className="information-card academic-card">
          <h2>Academic information</h2>

          <div className="information-grid">
            {academicDetails.map((item) => (
              <div className="information-item" key={item.label}>
                <span>{item.label}</span>
                <strong
                  className={
                    item.label === "Arrears" &&
                    (student.arrears_count ?? 0) > 0
                      ? "arrears-value"
                      : ""
                  }
                >
                  {item.value}
                </strong>
              </div>
            ))}
          </div>
        </section>




<section className="placement-section">
  <h3>Placement information</h3>

  <div className="placement-grid">

    {/* APPLICATIONS */}
    <div className="placement-card">
      <div className="placement-card-header">
        <strong>Placement Applications</strong>
        <button
          type="button"
          className="placement-add-button"
          onClick={() => {
            setPlacementFormError("");
            setShowApplicationForm(!showApplicationForm);
            setShowOfferForm(false);
          }}
        >
          + Add Application
        </button>
      </div>

      {showApplicationForm && (
        <div className="placement-form">
          <label>
            Recruitment Drive
            <select
              value={selectedDrive}
              onChange={(e) => setSelectedDrive(e.target.value)}
            >
              <option value="">Select recruitment drive</option>
              {availableDrives.map((drive) => (
                <option key={drive.id} value={drive.id}>
                  {drive.drive_name} - {drive.job_role || "Role not specified"}
                </option>
              ))}
            </select>
          </label>

          <label>
            Application Status
            <select
              value={applicationStatus}
              onChange={(e) => setApplicationStatus(e.target.value)}
            >
              {[
                "applied",
                "shortlisted",
                "assessment",
                "interview",
                "selected",
                "rejected",
                "withdrawn",
              ].map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <div className="placement-form-actions">
            <button
              type="button"
              onClick={() => setShowApplicationForm(false)}
              className="placement-cancel-button"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleAddApplication}
              disabled={placementSaving}
              className="placement-save-button"
            >
              {placementSaving ? "Saving..." : "Save Application"}
            </button>
          </div>
        </div>
      )}

      {applications.length === 0 && !placementLoading ? (
        <p className="placement-empty">
          No placement applications found for this student.
        </p>
      ) : (
        <div className="placement-record-list">
          {applications.map((application) => (
            <div className="placement-record" key={application.id}>
              <div>
                <strong>{application.drive_name}</strong>
                <p>{application.company_name}</p>
                <small>{application.job_role}</small>
              </div>

              <span className="placement-status">
                {application.application_status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>

    {/* OFFERS */}
    <div className="placement-card">
      <div className="placement-card-header">
        <strong>Placement Offers</strong>
        <button
          type="button"
          className="placement-add-button"
          onClick={() => {
            setPlacementFormError("");
            setShowOfferForm(!showOfferForm);
            setShowApplicationForm(false);
          }}
        >
          + Add Offer
        </button>
      </div>

      {showOfferForm && (
        <div className="placement-form">
          <label>
            Company
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
            >
              <option value="">Select company</option>
              {availableCompanies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.company_name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Job Role
            <input
              type="text"
              value={offerJobRole}
              onChange={(e) => setOfferJobRole(e.target.value)}
              placeholder="e.g. Python Developer"
            />
          </label>

          <label>
            Package (LPA)
            <input
              type="number"
              min="0"
              step="0.01"
              value={offerPackage}
              onChange={(e) => setOfferPackage(e.target.value)}
              placeholder="e.g. 5.5"
            />
          </label>

          <label>
            Offer Status
            <select
              value={offerStatus}
              onChange={(e) => setOfferStatus(e.target.value)}
            >
              {["received", "accepted", "declined", "revoked", "joined"].map(
                (status) => (
                  <option key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </option>
                )
              )}
            </select>
          </label>

          <label>
            Offer Date
            <input
              type="date"
              value={offerDate}
              onChange={(e) => setOfferDate(e.target.value)}
            />
          </label>

          <label>
            Joining Date
            <input
              type="date"
              value={joiningDate}
              onChange={(e) => setJoiningDate(e.target.value)}
            />
          </label>

          <div className="placement-form-actions">
            <button
              type="button"
              onClick={() => setShowOfferForm(false)}
              className="placement-cancel-button"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleAddOffer}
              disabled={placementSaving}
              className="placement-save-button"
            >
              {placementSaving ? "Saving..." : "Save Offer"}
            </button>
          </div>
        </div>
      )}

      {offers.length === 0 && !placementLoading ? (
        <p className="placement-empty">
          No placement offers received yet.
        </p>
      ) : (
        <div className="placement-record-list">
          {offers.map((offer) => (
            <div className="placement-record" key={offer.id}>
              <div>
                <strong>{offer.company_name}</strong>
                <p>{offer.job_role || "Role not specified"}</p>
                {offer.package_lpa !== null && (
                  <small>{offer.package_lpa} LPA</small>
                )}
              </div>

              <span className="placement-status">
                {offer.offer_status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>

  {placementFormError && (
    <p className="placement-error">{placementFormError}</p>
  )}
</section>


      </div>
    </div>
  );

  

}
