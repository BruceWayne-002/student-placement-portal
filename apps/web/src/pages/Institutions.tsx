
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "../lib/api";
import "./Institutions.css";

type Organization = {
  id: string;
  organization_name: string;
  organization_code: string | null;
};

type Institution = {
  id: string;
  college_name: string;
  college_code: string | null;
  organization_id: string | null;
  institution_type: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
};

type Department = {
  id: string;
  college_id: string;
  department_name: string;
  department_code: string | null;
};

export default function Institutions() {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedInstitution, setSelectedInstitution] =
    useState<Institution | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [collegeName, setCollegeName] = useState("");
  const [collegeCode, setCollegeCode] = useState("");
  const [institutionType, setInstitutionType] = useState("");
  const [organizationId, setOrganizationId] = useState("");

  const [organizationName, setOrganizationName] = useState("");
  const [organizationCode, setOrganizationCode] = useState("");
  const [showOrganizationForm, setShowOrganizationForm] = useState(false);

  const [departmentName, setDepartmentName] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadOrganizations = useCallback(async () => {
    const result = await apiFetch("/api/organizations");
    setOrganizations(result.organizations ?? []);
  }, []);

  const loadInstitutions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await apiFetch("/api/institutions");
      setInstitutions(result.institutions ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load institutions."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDepartments = useCallback(async (institution: Institution) => {
    setSelectedInstitution(institution);
    setDepartments([]);
    setError("");

    try {
      const result = await apiFetch(
        `/api/institutions/${institution.id}/departments`
      );
      setDepartments(result.departments ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load departments."
      );
    }
  }, []);

  useEffect(() => {
    void Promise.all([loadOrganizations(), loadInstitutions()]).catch((err) => {
      setError(
        err instanceof Error ? err.message : "Unable to load management data."
      );
    });
  }, [loadOrganizations, loadInstitutions]);

  const createOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await apiFetch("/api/organizations", {
        method: "POST",
        body: JSON.stringify({
          organization_name: organizationName.trim(),
          organization_code: organizationCode.trim() || null,
        }),
      });

      const createdOrganization: Organization = result.organization;

      setOrganizations((previous) => [
        ...previous.filter((item) => item.id !== createdOrganization.id),
        createdOrganization,
      ].sort((a, b) =>
        a.organization_name.localeCompare(b.organization_name)
      ));

      setOrganizationId(createdOrganization.id);
      setOrganizationName("");
      setOrganizationCode("");
      setShowOrganizationForm(false);
      setMessage(result.message || "Organization created successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create organization."
      );
    } finally {
      setSaving(false);
    }
  };

  const createInstitution = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await apiFetch("/api/institutions", {
        method: "POST",
        body: JSON.stringify({
          college_name: collegeName.trim(),
          college_code: collegeCode.trim() || null,
          institution_type: institutionType.trim() || null,
          organization_id: organizationId || null,
        }),
      });

      setMessage(result.message || "Institution created successfully.");
      setCollegeName("");
      setCollegeCode("");
      setInstitutionType("");
      setOrganizationId("");

      await loadInstitutions();
      await loadOrganizations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create institution."
      );
    } finally {
      setSaving(false);
    }
  };

  const createDepartment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedInstitution) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const result = await apiFetch(
        `/api/institutions/${selectedInstitution.id}/departments`,
        {
          method: "POST",
          body: JSON.stringify({
            department_name: departmentName.trim(),
            department_code: departmentCode.trim() || null,
          }),
        }
      );

      setMessage(result.message || "Department created successfully.");
      setDepartmentName("");
      setDepartmentCode("");

      await loadDepartments(selectedInstitution);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create department."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="institutions-page">
      <header className="institutions-header">
        <div>
          <h1>Institution Management</h1>
          <p>Manage organizations, institutions and academic departments.</p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadInstitutions();
            void loadOrganizations().catch((err) =>
              setError(err instanceof Error ? err.message : "Unable to refresh organizations.")
            );
          }}
        >
          Refresh
        </button>
      </header>

      {error && <div className="institution-alert error">{error}</div>}
      {message && <div className="institution-alert success">{message}</div>}

      <section className="institution-panel">
        <div className="institution-section-header">
          <div>
            <h2>Organizations</h2>
            <p>Create and manage parent organizations.</p>
          </div>

          <button
            type="button"
            onClick={() => setShowOrganizationForm((previous) => !previous)}
          >
            {showOrganizationForm ? "Cancel" : "Add Organization"}
          </button>
        </div>

        {showOrganizationForm && (
          <form
            onSubmit={createOrganization}
            className="institution-form"
          >
            <label>
              Organization Name *
              <input
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="Enter organization name"
                required
              />
            </label>

            <label>
              Organization Code
              <input
                value={organizationCode}
                onChange={(e) => setOrganizationCode(e.target.value)}
                placeholder="Enter organization code"
              />
            </label>

            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Create Organization"}
            </button>
          </form>
        )}

        {organizations.length === 0 ? (
          <p>No organizations available. You can register a standalone institution.</p>
        ) : (
          <div className="organization-list">
            {organizations.map((organization) => (
              <div className="department-row" key={organization.id}>
                <strong>{organization.organization_name}</strong>
                <span>{organization.organization_code || "No code"}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="institution-panel">
        <h2>Register Institution</h2>

        <form onSubmit={createInstitution} className="institution-form">
          <label>
            Institution Name *
            <input
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="Enter institution name"
              required
            />
          </label>

          <label>
            Institution Code
            <input
              value={collegeCode}
              onChange={(e) => setCollegeCode(e.target.value)}
              placeholder="Enter unique institution code"
            />
          </label>

          <label>
            Institution Type
            <input
              value={institutionType}
              onChange={(e) => setInstitutionType(e.target.value)}
              placeholder="University, College, Institute..."
            />
          </label>

          <label>
            Parent Organization
            <select
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
            >
              <option value="">Standalone Institution</option>
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.organization_name}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Create Institution"}
          </button>
        </form>
      </section>

      <section className="institution-panel">
        <h2>Registered Institutions</h2>

        {loading ? (
          <p>Loading institutions...</p>
        ) : institutions.length === 0 ? (
          <p>No institutions are assigned to your account.</p>
        ) : (
          <div className="institution-list">
            {institutions.map((institution) => (
              <button
                type="button"
                key={institution.id}
                className={`institution-card ${
                  selectedInstitution?.id === institution.id ? "selected" : ""
                }`}
                onClick={() => void loadDepartments(institution)}
              >
                <strong>{institution.college_name}</strong>
                <span>{institution.college_code || "No institution code"}</span>
                <span>
                  {institution.city || ""}
                  {institution.state ? `, ${institution.state}` : ""}
                </span>
                <small>Manage departments →</small>
              </button>
            ))}
          </div>
        )}
      </section>

      {selectedInstitution && (
        <section className="institution-panel">
          <h2>{selectedInstitution.college_name} — Departments</h2>

          <form onSubmit={createDepartment} className="institution-form">
            <label>
              Department Name *
              <input
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                placeholder="Enter department name"
                required
              />
            </label>

            <label>
              Department Code
              <input
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
                placeholder="Enter department code"
              />
            </label>

            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Add Department"}
            </button>
          </form>

          <div className="department-list">
            {departments.length === 0 ? (
              <p>No departments registered.</p>
            ) : (
              departments.map((department) => (
                <div className="department-row" key={department.id}>
                  <strong>{department.department_name}</strong>
                  <span>{department.department_code || "No code"}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </main>
  );
}
