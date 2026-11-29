
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./PlacementDrives.css";

type Company = {
  id: string;
  company_name: string;
};

type RecruitmentDrive = {
  id: string;
  company_id: string;
  drive_name: string;
  job_role: string | null;
  eligibility_criteria: unknown;
  drive_date: string | null;
};

type DriveWithCompany = RecruitmentDrive & {
  company_name: string;
};

export default function PlacementDrives() {
  const [drives, setDrives] = useState<DriveWithCompany[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingDrive, setEditingDrive] = useState<string | null>(null);

  const [selectedCompany, setSelectedCompany] = useState("");
  const [driveName, setDriveName] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [driveDate, setDriveDate] = useState("");
  const [eligibility, setEligibility] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [driveToDelete, setDriveToDelete] =
    useState<DriveWithCompany | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load companies and recruitment drives
  const loadData = async () => {
    setLoading(true);
    setError("");

    const [companyResult, driveResult] = await Promise.all([
      supabase
        .from("companies")
        .select("id, company_name")
        .order("company_name"),

      supabase
        .from("recruitment_drives")
        .select(
          "id, company_id, drive_name, job_role, eligibility_criteria, drive_date"
        )
        .order("drive_date", { ascending: false }),
    ]);

    if (companyResult.error) {
      setError(companyResult.error.message);
      setLoading(false);
      return;
    }

    if (driveResult.error) {
      setError(driveResult.error.message);
      setLoading(false);
      return;
    }

    const companyList = companyResult.data ?? [];
    setCompanies(companyList);

    const companyMap = new Map(
      companyList.map((company) => [company.id, company.company_name])
    );

    const mappedDrives: DriveWithCompany[] = (
      driveResult.data ?? []
    ).map((drive) => ({
      ...drive,
      company_name: companyMap.get(drive.company_id) ?? "Unknown company",
    }));

    setDrives(mappedDrives);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Automatically hide success notification
  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => {
      setSuccess("");
    }, 3000);

    return () => clearTimeout(timer);
  }, [success]);

  // Reset form
  const resetForm = () => {
    setShowForm(false);
    setEditingDrive(null);
    setSelectedCompany("");
    setDriveName("");
    setJobRole("");
    setDriveDate("");
    setEligibility("");
  };

  // Open add form
  const openAddForm = () => {
    resetForm();
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  // Open edit form
  const startEditing = (drive: DriveWithCompany) => {
    setEditingDrive(drive.id);
    setSelectedCompany(drive.company_id);
    setDriveName(drive.drive_name);
    setJobRole(drive.job_role ?? "");
    setDriveDate(drive.drive_date ?? "");

    setEligibility(
      drive.eligibility_criteria
        ? JSON.stringify(drive.eligibility_criteria, null, 2)
        : ""
    );

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Validate and convert eligibility JSON
  const getEligibilityData = () => {
    if (!eligibility.trim()) {
      return { value: null, error: "" };
    }

    try {
      const parsed = JSON.parse(eligibility);

      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return {
          value: null,
          error: "Eligibility criteria must be a JSON object.",
        };
      }

      return { value: parsed, error: "" };
    } catch {
      return {
        value: null,
        error: "Invalid JSON. Please check your eligibility criteria.",
      };
    }
  };

  // Add or update drive
  const handleSaveDrive = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedCompany) {
      setError("Please select a company.");
      return;
    }

    const eligibilityResult = getEligibilityData();

    if (eligibilityResult.error) {
      setError(eligibilityResult.error);
      return;
    }

    const driveData = {
      company_id: selectedCompany,
      drive_name: driveName.trim(),
      job_role: jobRole.trim() || null,
      drive_date: driveDate || null,
      eligibility_criteria: eligibilityResult.value,
    };

    setSaving(true);

    const result = editingDrive
      ? await supabase
          .from("recruitment_drives")
          .update(driveData)
          .eq("id", editingDrive)
      : await supabase
          .from("recruitment_drives")
          .insert(driveData);

    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setSuccess(
      editingDrive
        ? "Recruitment drive updated successfully!"
        : "Recruitment drive added successfully!"
    );

    resetForm();
    await loadData();
  };

  // Open delete modal
  const handleDeleteDrive = (drive: DriveWithCompany) => {
    setDriveToDelete(drive);
    setError("");
    setSuccess("");
  };

  // Cancel deletion
  const cancelDelete = () => {
    if (deleting) return;
    setDriveToDelete(null);
  };

  // Confirm deletion
  const confirmDeleteDrive = async () => {
    if (!driveToDelete || deleting) return;

    const drive = driveToDelete;

    setDeleting(true);
    setError("");

    try {
      // Check student applications linked to this drive
      const { data: applications, error: applicationError } =
        await supabase
          .from("student_applications")
          .select("id")
          .eq("drive_id", drive.id)
          .limit(1);

      if (applicationError) {
        throw new Error(applicationError.message);
      }

      // Check placement offers linked to this drive
      const { data: offers, error: offerError } = await supabase
        .from("placement_offers")
        .select("id")
        .eq("drive_id", drive.id)
        .limit(1);

      if (offerError) {
        throw new Error(offerError.message);
      }

      if (
        (applications?.length ?? 0) > 0 ||
        (offers?.length ?? 0) > 0
      ) {
        setDriveToDelete(null);
        setError(
          "This drive cannot be deleted because student applications or placement offers are linked to it."
        );
        return;
      }

      const { error: deleteError } = await supabase
        .from("recruitment_drives")
        .delete()
        .eq("id", drive.id);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      setDriveToDelete(null);
      setSuccess("Recruitment drive deleted successfully!");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete recruitment drive."
      );
    } finally {
      setDeleting(false);
    }
  };

  // Search drives
  const filteredDrives = drives.filter((drive) =>
    `${drive.drive_name} ${drive.company_name} ${drive.job_role ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // Format date
  const formatDate = (date: string | null) => {
    if (!date) return "Not specified";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section className="module-page drives-page">

      {/* Heading */}
      <div className="drives-heading">
        <div>
          <h1>Placement Drives</h1>
          <p>Manage recruitment drives and eligibility.</p>
        </div>

        <button
          className="drive-add-button"
          onClick={openAddForm}
        >
          + Add Drive
        </button>
      </div>

      {/* Notifications */}
      {success && (
        <div className="drive-success">{success}</div>
      )}

      {error && (
        <div className="drive-error">{error}</div>
      )}

      {/* Add / Edit Form */}
      {showForm && (
        <form
          className="drive-form"
          onSubmit={handleSaveDrive}
        >
          <h2>
            {editingDrive ? "Edit Recruitment Drive" : "Add Recruitment Drive"}
          </h2>

          <div className="drive-form-grid">
            <label>
              Company *
              <select
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                required
              >
                <option value="">Select company</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.company_name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Drive Name *
              <input
                value={driveName}
                onChange={(e) => setDriveName(e.target.value)}
                placeholder="e.g. Campus Recruitment 2026"
                required
              />
            </label>

            <label>
              Job Role
              <input
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value)}
                placeholder="e.g. Python Developer"
              />
            </label>

            <label>
              Drive Date
              <input
                type="date"
                value={driveDate}
                onChange={(e) => setDriveDate(e.target.value)}
              />
            </label>
          </div>

          <label className="drive-eligibility-label">
            Eligibility Criteria (JSON)
            <textarea
              value={eligibility}
              onChange={(e) => setEligibility(e.target.value)}
              placeholder={'{\n  "min_cgpa": 6.0,\n  "max_arrears": 0,\n  "eligible_degrees": ["BCA", "B.Sc"]\n}'}
              rows={6}
            />
            <small>
              Enter valid JSON. Leave empty if no eligibility criteria are specified.
            </small>
          </label>

          <div className="drive-form-actions">
            <button
              type="button"
              className="drive-cancel-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="drive-save-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingDrive
                  ? "Update Drive"
                  : "Save Drive"}
            </button>
          </div>
        </form>
      )}

      {/* Search and count */}
      <div className="drives-toolbar">
        <input
          type="search"
          placeholder="Search drive, company or job role..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <span>{filteredDrives.length} drives</span>
      </div>

      {/* Drives table */}
      <div className="drives-table-wrapper">
        <table className="drives-table">
          <thead>
            <tr>
              <th>Drive Name</th>
              <th>Company</th>
              <th>Job Role</th>
              <th>Drive Date</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}>Loading recruitment drives...</td>
              </tr>
            ) : filteredDrives.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  No recruitment drives found. Add your first drive.
                </td>
              </tr>
            ) : (
              filteredDrives.map((drive) => (
                <tr key={drive.id}>
                  <td>
                    <strong>{drive.drive_name}</strong>
                  </td>

                  <td>{drive.company_name}</td>

                  <td>{drive.job_role || "—"}</td>

                  <td>{formatDate(drive.drive_date)}</td>

                  <td>
                    <div className="drive-actions">
                      <button
                        className="drive-edit-button"
                        onClick={() => startEditing(drive)}
                      >
                        Edit
                      </button>

                      <button
                        className="drive-delete-button"
                        onClick={() => handleDeleteDrive(drive)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Delete confirmation modal */}
      {driveToDelete && (
        <div
          className="drive-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              cancelDelete();
            }
          }}
        >
          <div
            className="drive-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="drive-delete-title"
          >
            <div className="drive-modal-icon">!</div>

            <h2 id="drive-delete-title">Delete Recruitment Drive?</h2>

            <p>
              Are you sure you want to delete{" "}
              <strong>{driveToDelete.drive_name}</strong>?
            </p>

            <span className="drive-modal-warning">
              Drives with linked applications or offers cannot be deleted.
            </span>

            <div className="drive-modal-actions">
              <button
                className="drive-modal-cancel"
                onClick={cancelDelete}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="drive-modal-confirm"
                onClick={confirmDeleteDrive}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

    </section>
  );
}
