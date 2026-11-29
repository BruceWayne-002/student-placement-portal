
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./Interviews.css";

type ApplicationOption = {
  id: string;
  student_id: string;
  drive_id: string;
  student_name: string;
  register_no: string;
  company_name: string;
  drive_name: string;
  job_role: string;
};

type Interview = {
  id: string;
  application_id: string;
  round_name: string;
  interview_date: string | null;
  interview_time: string | null;
  interview_mode: string | null;
  meeting_link: string | null;
  location: string | null;
  interviewer_name: string | null;
  interview_status: string;
  result: string;
  notes: string | null;
  student_name: string;
  register_no: string;
  company_name: string;
  drive_name: string;
  job_role: string;
};

const emptyForm = {
  application_id: "",
  round_name: "",
  interview_date: "",
  interview_time: "",
  interview_mode: "online",
  meeting_link: "",
  location: "",
  interviewer_name: "",
  interview_status: "scheduled",
  result: "pending",
  notes: "",
};

export default function Interviews() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [applications, setApplications] = useState<ApplicationOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [resultFilter, setResultFilter] = useState("all");

  const [showForm, setShowForm] = useState(false);
  const [editingInterview, setEditingInterview] = useState<string | null>(null);
  const [interviewToDelete, setInterviewToDelete] = useState<Interview | null>(
    null
  );

  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateField = (field: keyof typeof emptyForm, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  // Load applications and interview records
  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        applicationResult,
        interviewResult,
        studentResult,
        driveResult,
        companyResult,
      ] = await Promise.all([
        supabase
          .from("student_applications")
          .select("id, student_id, drive_id"),

        supabase
          .from("interviews")
          .select("*")
          .order("interview_date", { ascending: false }),

        supabase
          .from("students")
          .select("id, name, register_no"),

        supabase
          .from("recruitment_drives")
          .select("id, drive_name, job_role, company_id"),

        supabase
          .from("companies")
          .select("id, company_name"),
      ]);

      if (applicationResult.error) throw applicationResult.error;
      if (interviewResult.error) throw interviewResult.error;
      if (studentResult.error) throw studentResult.error;
      if (driveResult.error) throw driveResult.error;
      if (companyResult.error) throw companyResult.error;

      const studentMap = new Map(
        (studentResult.data ?? []).map((student) => [
          student.id,
          {
            name: student.name,
            register_no: student.register_no,
          },
        ])
      );

      const companyMap = new Map(
        (companyResult.data ?? []).map((company) => [
          company.id,
          company.company_name,
        ])
      );

      const driveMap = new Map(
        (driveResult.data ?? []).map((drive) => [
          drive.id,
          {
            name: drive.drive_name,
            role: drive.job_role ?? "Not specified",
            company_id: drive.company_id,
          },
        ])
      );

      const applicationList: ApplicationOption[] = (
        applicationResult.data ?? []
      ).map((application) => {
        const student = studentMap.get(application.student_id);
        const drive = driveMap.get(application.drive_id);

        return {
          id: application.id,
          student_id: application.student_id,
          drive_id: application.drive_id,
          student_name: student?.name ?? "Unknown student",
          register_no: student?.register_no ?? "—",
          company_name: drive
            ? companyMap.get(drive.company_id) ?? "Unknown company"
            : "Unknown company",
          drive_name: drive?.name ?? "Unknown drive",
          job_role: drive?.role ?? "Not specified",
        };
      });

      const applicationMap = new Map(
        applicationList.map((application) => [
          application.id,
          application,
        ])
      );

      const interviewList: Interview[] = (
        interviewResult.data ?? []
      ).map((interview) => {
        const application = applicationMap.get(interview.application_id);

        return {
          ...interview,
          student_name: application?.student_name ?? "Unknown student",
          register_no: application?.register_no ?? "—",
          company_name: application?.company_name ?? "Unknown company",
          drive_name: application?.drive_name ?? "Unknown drive",
          job_role: application?.job_role ?? "Not specified",
        };
      });

      setApplications(applicationList);
      setInterviews(interviewList);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load interview information."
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
    setEditingInterview(null);
    setShowForm(false);
  };

  const openAddForm = () => {
    resetForm();
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const startEditing = (interview: Interview) => {
    setEditingInterview(interview.id);

    setForm({
      application_id: interview.application_id,
      round_name: interview.round_name,
      interview_date: interview.interview_date ?? "",
      interview_time: interview.interview_time?.slice(0, 5) ?? "",
      interview_mode: interview.interview_mode ?? "online",
      meeting_link: interview.meeting_link ?? "",
      location: interview.location ?? "",
      interviewer_name: interview.interviewer_name ?? "",
      interview_status: interview.interview_status,
      result: interview.result,
      notes: interview.notes ?? "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Add or update an interview
  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.application_id) {
      setError("Please select a student application.");
      return;
    }

    if (!form.round_name.trim()) {
      setError("Please enter the interview round.");
      return;
    }

    if (
      form.interview_mode === "online" &&
      form.meeting_link.trim() &&
      !/^https?:\/\//i.test(form.meeting_link.trim())
    ) {
      setError("Meeting link must start with http:// or https://.");
      return;
    }

    const interviewData = {
      application_id: form.application_id,
      round_name: form.round_name.trim(),
      interview_date: form.interview_date || null,
      interview_time: form.interview_time || null,
      interview_mode: form.interview_mode,
      meeting_link: form.meeting_link.trim() || null,
      location: form.location.trim() || null,
      interviewer_name: form.interviewer_name.trim() || null,
      interview_status: form.interview_status,
      result: form.result,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    setSaving(true);

    const response = editingInterview
      ? await supabase
          .from("interviews")
          .update(interviewData)
          .eq("id", editingInterview)
      : await supabase.from("interviews").insert(interviewData);

    setSaving(false);

    if (response.error) {
      setError(response.error.message);
      return;
    }

    setSuccess(
      editingInterview
        ? "Interview updated successfully!"
        : "Interview scheduled successfully!"
    );

    resetForm();
    await loadData();
  };

  const confirmDelete = async () => {
    if (!interviewToDelete || deleting) return;

    setDeleting(true);
    setError("");

    const { error: deleteError } = await supabase
      .from("interviews")
      .delete()
      .eq("id", interviewToDelete.id);

    setDeleting(false);

    if (deleteError) {
      setInterviewToDelete(null);
      setError(deleteError.message);
      return;
    }

    setInterviewToDelete(null);
    setSuccess("Interview deleted successfully!");
    await loadData();
  };

  const filteredInterviews = interviews.filter((interview) => {
    const searchText = [
      interview.student_name,
      interview.register_no,
      interview.company_name,
      interview.drive_name,
      interview.job_role,
      interview.round_name,
    ]
      .join(" ")
      .toLowerCase();

    return (
      searchText.includes(search.toLowerCase()) &&
      (statusFilter === "all" ||
        interview.interview_status === statusFilter) &&
      (resultFilter === "all" || interview.result === resultFilter)
    );
  });

  const formatDate = (date: string | null) => {
    if (!date) return "Not scheduled";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatTime = (time: string | null) => {
    if (!time) return "—";

    const [hours, minutes] = time.split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes));

    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <section className="module-page interviews-page">
      <div className="interviews-heading">
        <div>
          <h1>Interview Management</h1>
          <p>Schedule interviews and track candidate results.</p>
        </div>

        <button className="interview-add-button" onClick={openAddForm}>
          + Schedule Interview
        </button>
      </div>

      {success && <div className="interview-success">{success}</div>}
      {error && <div className="interview-error">{error}</div>}

      {/* Summary cards */}
      <div className="interview-summary">
        <div className="interview-summary-card">
          <span>Total Interviews</span>
          <strong>{interviews.length}</strong>
        </div>

        <div className="interview-summary-card">
          <span>Scheduled</span>
          <strong>
            {interviews.filter((item) => item.interview_status === "scheduled").length}
          </strong>
        </div>

        <div className="interview-summary-card">
          <span>Completed</span>
          <strong>
            {interviews.filter((item) => item.interview_status === "completed").length}
          </strong>
        </div>

        <div className="interview-summary-card">
          <span>Selected</span>
          <strong>
            {interviews.filter((item) => item.result === "selected").length}
          </strong>
        </div>
      </div>

      {/* Add / Edit form */}
      {showForm && (
        <form className="interview-form" onSubmit={handleSave}>
          <h2>
            {editingInterview ? "Edit Interview" : "Schedule New Interview"}
          </h2>

          <div className="interview-form-grid">
            <label className="interview-full-width">
              Student Application *
              <select
                value={form.application_id}
                onChange={(e) => updateField("application_id", e.target.value)}
                required
              >
                <option value="">Select student application</option>
                {applications.map((application) => (
                  <option key={application.id} value={application.id}>
                    {application.student_name} ({application.register_no}) —{" "}
                    {application.company_name} — {application.drive_name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Interview Round *
              <input
                value={form.round_name}
                onChange={(e) => updateField("round_name", e.target.value)}
                placeholder="e.g. Technical Round 1"
                required
              />
            </label>

            <label>
              Interviewer Name
              <input
                value={form.interviewer_name}
                onChange={(e) => updateField("interviewer_name", e.target.value)}
                placeholder="Enter interviewer name"
              />
            </label>

            <label>
              Interview Date
              <input
                type="date"
                value={form.interview_date}
                onChange={(e) => updateField("interview_date", e.target.value)}
              />
            </label>

            <label>
              Interview Time
              <input
                type="time"
                value={form.interview_time}
                onChange={(e) => updateField("interview_time", e.target.value)}
              />
            </label>

            <label>
              Interview Mode
              <select
                value={form.interview_mode}
                onChange={(e) => updateField("interview_mode", e.target.value)}
              >
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="phone">Phone</option>
              </select>
            </label>

            <label>
              Interview Status
              <select
                value={form.interview_status}
                onChange={(e) => updateField("interview_status", e.target.value)}
              >
                <option value="scheduled">Scheduled</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>

            <label>
              Result
              <select
                value={form.result}
                onChange={(e) => updateField("result", e.target.value)}
              >
                <option value="pending">Pending</option>
                <option value="selected">Selected</option>
                <option value="rejected">Rejected</option>
                <option value="on_hold">On Hold</option>
              </select>
            </label>

            {form.interview_mode === "online" && (
              <label className="interview-full-width">
                Meeting Link
                <input
                  type="url"
                  value={form.meeting_link}
                  onChange={(e) => updateField("meeting_link", e.target.value)}
                  placeholder="https://meet.example.com/..."
                />
              </label>
            )}

            {form.interview_mode === "offline" && (
              <label className="interview-full-width">
                Interview Location
                <input
                  value={form.location}
                  onChange={(e) => updateField("location", e.target.value)}
                  placeholder="Enter interview venue"
                />
              </label>
            )}

            <label className="interview-full-width">
              Notes
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => updateField("notes", e.target.value)}
                placeholder="Additional interview information..."
              />
            </label>
          </div>

          {applications.length === 0 && (
            <p className="interview-form-hint">
              No student applications are available. Import or create student
              applications before scheduling interviews.
            </p>
          )}

          <div className="interview-form-actions">
            <button
              type="button"
              className="interview-cancel-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="interview-save-button"
              disabled={saving || applications.length === 0}
            >
              {saving
                ? "Saving..."
                : editingInterview
                  ? "Update Interview"
                  : "Save Interview"}
            </button>
          </div>
        </form>
      )}

      {/* Search and filters */}
      <div className="interviews-toolbar">
        <input
          type="search"
          placeholder="Search student, company, drive or round..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value)}
        >
          <option value="all">All results</option>
          <option value="pending">Pending</option>
          <option value="selected">Selected</option>
          <option value="rejected">Rejected</option>
          <option value="on_hold">On Hold</option>
        </select>

        <span>{filteredInterviews.length} interviews</span>
      </div>

      {/* Interview table */}
      <div className="interviews-table-wrapper">
        <table className="interviews-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Company / Drive</th>
              <th>Round</th>
              <th>Date & Time</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Result</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8}>Loading interviews...</td>
              </tr>
            ) : filteredInterviews.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  No interviews found. Schedule your first interview.
                </td>
              </tr>
            ) : (
              filteredInterviews.map((interview) => (
                <tr key={interview.id}>
                  <td>
                    <strong>{interview.student_name}</strong>
                    <small>{interview.register_no}</small>
                  </td>

                  <td>
                    <strong>{interview.company_name}</strong>
                    <small>{interview.drive_name}</small>
                  </td>

                  <td>{interview.round_name}</td>

                  <td>
                    {formatDate(interview.interview_date)}
                    <small>{formatTime(interview.interview_time)}</small>
                  </td>

                  <td>
                    <span className="interview-mode">
                      {interview.interview_mode ?? "—"}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`interview-status status-${interview.interview_status}`}
                    >
                      {interview.interview_status.replace("_", " ")}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`interview-result result-${interview.result}`}
                    >
                      {interview.result.replace("_", " ")}
                    </span>
                  </td>

                  <td>
                    <div className="interview-actions">
                      <button
                        className="interview-edit-button"
                        onClick={() => startEditing(interview)}
                      >
                        Edit
                      </button>

                      <button
                        className="interview-delete-button"
                        onClick={() => setInterviewToDelete(interview)}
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
      {interviewToDelete && (
        <div
          className="interview-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setInterviewToDelete(null);
            }
          }}
        >
          <div
            className="interview-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="interview-delete-title"
          >
            <div className="interview-modal-icon">!</div>

            <h2 id="interview-delete-title">Delete Interview?</h2>

            <p>
              Delete the <strong>{interviewToDelete.round_name}</strong> for{" "}
              <strong>{interviewToDelete.student_name}</strong>?
            </p>

            <div className="interview-modal-actions">
              <button
                className="interview-modal-cancel"
                onClick={() => setInterviewToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="interview-modal-confirm"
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
