
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./Offers.css";

type StudentOption = {
  id: string;
  name: string;
  register_no: string;
};

type CompanyOption = {
  id: string;
  company_name: string;
};

type DriveOption = {
  id: string;
  drive_name: string;
  company_id: string;
  job_role: string | null;
};

type Offer = {
  id: string;
  student_id: string;
  company_id: string;
  drive_id: string | null;
  job_role: string | null;
  package_lpa: number | null;
  offer_status: string;
  offer_date: string | null;
  joining_date: string | null;
  student_name: string;
  register_no: string;
  company_name: string;
  drive_name: string;
};

const emptyForm = {
  student_id: "",
  company_id: "",
  drive_id: "",
  job_role: "",
  package_lpa: "",
  offer_status: "received",
  offer_date: "",
  joining_date: "",
};

export default function Offers() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [drives, setDrives] = useState<DriveOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingOffer, setEditingOffer] = useState<string | null>(null);
  const [offerToDelete, setOfferToDelete] = useState<Offer | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateField = (field: keyof typeof emptyForm, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  // Load students, companies, drives and placement offers
  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        offerResult,
        studentResult,
        companyResult,
        driveResult,
      ] = await Promise.all([
        supabase
          .from("placement_offers")
          .select("*")
          .order("created_at", { ascending: false }),

        supabase
          .from("students")
          .select("id, name, register_no")
          .order("name"),

        supabase
          .from("companies")
          .select("id, company_name")
          .order("company_name"),

        supabase
          .from("recruitment_drives")
          .select("id, drive_name, company_id, job_role")
          .order("drive_name"),
      ]);

      if (offerResult.error) throw offerResult.error;
      if (studentResult.error) throw studentResult.error;
      if (companyResult.error) throw companyResult.error;
      if (driveResult.error) throw driveResult.error;

      const studentList = studentResult.data ?? [];
      const companyList = companyResult.data ?? [];
      const driveList = driveResult.data ?? [];

      setStudents(studentList);
      setCompanies(companyList);
      setDrives(driveList);

      const studentMap = new Map(
        studentList.map((student) => [student.id, student])
      );

      const companyMap = new Map(
        companyList.map((company) => [company.id, company.company_name])
      );

      const driveMap = new Map(
        driveList.map((drive) => [drive.id, drive.drive_name])
      );

      const offerList: Offer[] = (offerResult.data ?? []).map((offer) => ({
        ...offer,
        student_name:
          studentMap.get(offer.student_id)?.name ?? "Unknown student",
        register_no:
          studentMap.get(offer.student_id)?.register_no ?? "—",
        company_name:
          companyMap.get(offer.company_id) ?? "Unknown company",
        drive_name: offer.drive_id
          ? driveMap.get(offer.drive_id) ?? "Unknown drive"
          : "No drive linked",
      }));

      setOffers(offerList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load placement offers."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => setSuccess(""), 3000);
    return () => clearTimeout(timer);
  }, [success]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingOffer(null);
    setShowForm(false);
  };

  const openAddForm = () => {
    resetForm();
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const startEditing = (offer: Offer) => {
    setEditingOffer(offer.id);

    setForm({
      student_id: offer.student_id,
      company_id: offer.company_id,
      drive_id: offer.drive_id ?? "",
      job_role: offer.job_role ?? "",
      package_lpa:
        offer.package_lpa === null ? "" : String(offer.package_lpa),
      offer_status: offer.offer_status,
      offer_date: offer.offer_date ?? "",
      joining_date: offer.joining_date ?? "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Add or update an offer
  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.student_id) {
      setError("Please select a student.");
      return;
    }

    if (!form.company_id) {
      setError("Please select a company.");
      return;
    }

    if (
      form.package_lpa.trim() !== "" &&
      (!Number.isFinite(Number(form.package_lpa)) ||
        Number(form.package_lpa) < 0)
    ) {
      setError("Please enter a valid package amount.");
      return;
    }

    const selectedDrive = drives.find(
      (drive) => drive.id === form.drive_id
    );

    if (selectedDrive && selectedDrive.company_id !== form.company_id) {
      setError("The selected drive does not belong to this company.");
      return;
    }

    const offerData = {
      student_id: form.student_id,
      company_id: form.company_id,
      drive_id: form.drive_id || null,
      job_role: form.job_role.trim() || null,
      package_lpa:
        form.package_lpa.trim() === ""
          ? null
          : Number(form.package_lpa),
      offer_status: form.offer_status,
      offer_date: form.offer_date || null,
      joining_date: form.joining_date || null,
    };

    setSaving(true);

    const response = editingOffer
      ? await supabase
          .from("placement_offers")
          .update(offerData)
          .eq("id", editingOffer)
      : await supabase.from("placement_offers").insert(offerData);

    setSaving(false);

    if (response.error) {
      setError(response.error.message);
      return;
    }

    setSuccess(
      editingOffer
        ? "Placement offer updated successfully!"
        : "Placement offer added successfully!"
    );

    resetForm();
    await loadData();
  };

  const confirmDelete = async () => {
    if (!offerToDelete || deleting) return;

    setDeleting(true);
    setError("");

    const { error: deleteError } = await supabase
      .from("placement_offers")
      .delete()
      .eq("id", offerToDelete.id);

    setDeleting(false);

    if (deleteError) {
      setOfferToDelete(null);
      setError(deleteError.message);
      return;
    }

    setOfferToDelete(null);
    setSuccess("Placement offer deleted successfully!");
    await loadData();
  };

  const filteredOffers = offers.filter((offer) => {
    const searchText = [
      offer.student_name,
      offer.register_no,
      offer.company_name,
      offer.drive_name,
      offer.job_role ?? "",
      offer.offer_status,
    ]
      .join(" ")
      .toLowerCase();

    return (
      searchText.includes(search.toLowerCase()) &&
      (statusFilter === "all" || offer.offer_status === statusFilter)
    );
  });

  const formatDate = (date: string | null) => {
    if (!date) return "—";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatPackage = (amount: number | null) => {
    if (amount === null || amount === undefined) return "Not specified";

    return `₹${Number(amount).toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    })} LPA`;
  };

  const statusLabel = (status: string) =>
    status.replace("_", " ");

  const acceptedCount = offers.filter(
    (offer) =>
      offer.offer_status === "accepted" ||
      offer.offer_status === "joined"
  ).length;

  const receivedCount = offers.filter(
    (offer) => offer.offer_status === "received"
  ).length;

  const joinedCount = offers.filter(
    (offer) => offer.offer_status === "joined"
  ).length;

  const availableDrives = drives.filter(
    (drive) => drive.company_id === form.company_id
  );

  return (
    <section className="module-page offers-page">
      <div className="offers-heading">
        <div>
          <h1>Placement Offers</h1>
          <p>Manage student offers, packages and joining information.</p>
        </div>

        <button className="offer-add-button" onClick={openAddForm}>
          + Add Offer
        </button>
      </div>

      {success && <div className="offer-success">{success}</div>}
      {error && <div className="offer-error">{error}</div>}

      {/* Summary cards */}
      <div className="offers-summary">
        <div className="offer-summary-card">
          <span>Total Offers</span>
          <strong>{offers.length}</strong>
        </div>

        <div className="offer-summary-card">
          <span>Received</span>
          <strong>{receivedCount}</strong>
        </div>

        <div className="offer-summary-card">
          <span>Accepted / Joined</span>
          <strong>{acceptedCount}</strong>
        </div>

        <div className="offer-summary-card">
          <span>Joined</span>
          <strong>{joinedCount}</strong>
        </div>
      </div>

      {/* Add / Edit form */}
      {showForm && (
        <form className="offer-form" onSubmit={handleSave}>
          <h2>{editingOffer ? "Edit Placement Offer" : "Add New Offer"}</h2>

          <div className="offer-form-grid">
            <label>
              Student *
              <select
                value={form.student_id}
                onChange={(e) => updateField("student_id", e.target.value)}
                required
              >
                <option value="">Select student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} ({student.register_no})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Company *
              <select
                value={form.company_id}
                onChange={(e) => {
                  updateField("company_id", e.target.value);
                  updateField("drive_id", "");
                }}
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
              Recruitment Drive
              <select
                value={form.drive_id}
                onChange={(e) => updateField("drive_id", e.target.value)}
                disabled={!form.company_id}
              >
                <option value="">No drive linked</option>
                {availableDrives.map((drive) => (
                  <option key={drive.id} value={drive.id}>
                    {drive.drive_name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Job Role
              <input
                value={form.job_role}
                onChange={(e) => updateField("job_role", e.target.value)}
                placeholder="e.g. Python Developer"
              />
            </label>

            <label>
              Package (LPA)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.package_lpa}
                onChange={(e) => updateField("package_lpa", e.target.value)}
                placeholder="e.g. 4.5"
              />
            </label>

            <label>
              Offer Status *
              <select
                value={form.offer_status}
                onChange={(e) => updateField("offer_status", e.target.value)}
              >
                <option value="received">Received</option>
                <option value="accepted">Accepted</option>
                <option value="declined">Declined</option>
                <option value="revoked">Revoked</option>
                <option value="joined">Joined</option>
              </select>
            </label>

            <label>
              Offer Date
              <input
                type="date"
                value={form.offer_date}
                onChange={(e) => updateField("offer_date", e.target.value)}
              />
            </label>

            <label>
              Joining Date
              <input
                type="date"
                value={form.joining_date}
                onChange={(e) => updateField("joining_date", e.target.value)}
              />
            </label>
          </div>

          {students.length === 0 && (
            <p className="offer-form-hint">
              No students are available. Import student records before adding
              placement offers.
            </p>
          )}

          {companies.length === 0 && (
            <p className="offer-form-hint">
              Add a company in the Companies page before creating an offer.
            </p>
          )}

          <div className="offer-form-actions">
            <button
              type="button"
              className="offer-cancel-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="offer-save-button"
              disabled={saving || students.length === 0 || companies.length === 0}
            >
              {saving
                ? "Saving..."
                : editingOffer
                  ? "Update Offer"
                  : "Save Offer"}
            </button>
          </div>
        </form>
      )}

      {/* Search and filters */}
      <div className="offers-toolbar">
        <input
          type="search"
          placeholder="Search student, company, role or drive..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="received">Received</option>
          <option value="accepted">Accepted</option>
          <option value="declined">Declined</option>
          <option value="revoked">Revoked</option>
          <option value="joined">Joined</option>
        </select>

        <span>{filteredOffers.length} offers</span>
      </div>

      {/* Offers table */}
      <div className="offers-table-wrapper">
        <table className="offers-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Company</th>
              <th>Job Role</th>
              <th>Package</th>
              <th>Offer Date</th>
              <th>Joining Date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8}>Loading placement offers...</td>
              </tr>
            ) : filteredOffers.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  No placement offers found. Add your first offer.
                </td>
              </tr>
            ) : (
              filteredOffers.map((offer) => (
                <tr key={offer.id}>
                  <td>
                    <strong>{offer.student_name}</strong>
                    <small>{offer.register_no}</small>
                  </td>

                  <td>
                    <strong>{offer.company_name}</strong>
                    <small>{offer.drive_name}</small>
                  </td>

                  <td>{offer.job_role || "—"}</td>

                  <td className="offer-package">
                    {formatPackage(offer.package_lpa)}
                  </td>

                  <td>{formatDate(offer.offer_date)}</td>

                  <td>{formatDate(offer.joining_date)}</td>

                  <td>
                    <span
                      className={`offer-status offer-status-${offer.offer_status}`}
                    >
                      {statusLabel(offer.offer_status)}
                    </span>
                  </td>

                  <td>
                    <div className="offer-actions">
                      <button
                        className="offer-edit-button"
                        onClick={() => startEditing(offer)}
                      >
                        Edit
                      </button>

                      <button
                        className="offer-delete-button"
                        onClick={() => setOfferToDelete(offer)}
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

      {/* Delete confirmation */}
      {offerToDelete && (
        <div
          className="offer-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setOfferToDelete(null);
            }
          }}
        >
          <div
            className="offer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-delete-title"
          >
            <div className="offer-modal-icon">!</div>

            <h2 id="offer-delete-title">Delete Placement Offer?</h2>

            <p>
              Delete the offer for <strong>{offerToDelete.student_name}</strong>{" "}
              from <strong>{offerToDelete.company_name}</strong>?
            </p>

            <div className="offer-modal-actions">
              <button
                className="offer-modal-cancel"
                onClick={() => setOfferToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="offer-modal-confirm"
                onClick={confirmDelete}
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
