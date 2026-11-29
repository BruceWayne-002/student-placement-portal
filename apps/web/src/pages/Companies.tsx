
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./Companies.css";

type Company = {
  id: string;
  company_name: string;
  industry: string | null;
  website: string | null;
};

export default function Companies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingCompany, setEditingCompany] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Custom delete confirmation modal
  const [companyToDelete, setCompanyToDelete] =
    useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Load companies
  const loadCompanies = async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("companies")
      .select("id, company_name, industry, website")
      .order("company_name");

    if (error) {
      setError(error.message);
    } else {
      setCompanies(data ?? []);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  // Automatically hide success message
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
    setEditingCompany(null);
    setCompanyName("");
    setIndustry("");
    setWebsite("");
  };

  // Add company
  const handleAddCompany = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const { error } = await supabase.from("companies").insert({
      company_name: companyName.trim(),
      industry: industry.trim() || null,
      website: website.trim() || null,
    });

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess("Company added successfully!");
    resetForm();
    await loadCompanies();
  };

  // Start editing
  const startEditing = (company: Company) => {
    setEditingCompany(company.id);
    setCompanyName(company.company_name);
    setIndustry(company.industry ?? "");
    setWebsite(company.website ?? "");

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Update company
  const handleUpdateCompany = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!editingCompany) return;

    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("companies")
      .update({
        company_name: companyName.trim(),
        industry: industry.trim() || null,
        website: website.trim() || null,
      })
      .eq("id", editingCompany);

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess("Company updated successfully!");
    resetForm();
    await loadCompanies();
  };

  // Open delete confirmation modal
  const handleDeleteCompany = (company: Company) => {
    setCompanyToDelete(company);
    setError("");
    setSuccess("");
  };

  // Cancel deletion
  const cancelDelete = () => {
    if (deleting) return;
    setCompanyToDelete(null);
  };

  // Confirm and delete company
  const confirmDeleteCompany = async () => {
    if (!companyToDelete || deleting) return;

    const company = companyToDelete;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      // Check recruitment drives
      const { data: drives, error: driveError } = await supabase
        .from("recruitment_drives")
        .select("id")
        .eq("company_id", company.id)
        .limit(1);

      if (driveError) {
        throw new Error(
          `Could not check recruitment drives: ${driveError.message}`
        );
      }

      // Check placement offers
      const { data: offers, error: offerError } = await supabase
        .from("placement_offers")
        .select("id")
        .eq("company_id", company.id)
        .limit(1);

      if (offerError) {
        throw new Error(
          `Could not check placement offers: ${offerError.message}`
        );
      }

      // Prevent deleting companies linked to placement records
      if ((drives?.length ?? 0) > 0 || (offers?.length ?? 0) > 0) {
        setCompanyToDelete(null);
        setError(
          "This company cannot be deleted because it is linked to recruitment drives or placement offers."
        );
        return;
      }

      // Delete company
      const { error: deleteError } = await supabase
        .from("companies")
        .delete()
        .eq("id", company.id);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      setCompanyToDelete(null);
      setSuccess(`${company.company_name} deleted successfully!`);

      await loadCompanies();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while deleting the company."
      );
    } finally {
      setDeleting(false);
    }
  };

  // Search companies
  const filteredCompanies = companies.filter((company) =>
    `${company.company_name} ${company.industry ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <section className="module-page companies-page">

      {/* Page heading */}
      <div className="companies-heading">
        <div>
          <h1>Company Management</h1>
          <p>Manage companies registered for campus placements.</p>
        </div>

        <button
          className="company-add-button"
          onClick={() => {
            if (showForm) {
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
        >
          + Add Company
        </button>
      </div>

      {/* Notifications */}
      {success && (
        <div className="company-success">{success}</div>
      )}

      {error && (
        <div className="company-error">{error}</div>
      )}

      {/* Add / Edit form */}
      {showForm && (
        <form
          className="company-form"
          onSubmit={
            editingCompany
              ? handleUpdateCompany
              : handleAddCompany
          }
        >
          <h2>
            {editingCompany ? "Edit Company" : "Add New Company"}
          </h2>

          <label>
            Company Name *
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Enter company name"
              required
            />
          </label>

          <label>
            Industry
            <input
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. IT Services"
            />
          </label>

          <label>
            Website
            <input
              type="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://example.com"
            />
          </label>

          <div className="company-form-actions">
            <button
              type="button"
              className="company-cancel-button"
              onClick={resetForm}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="company-save-button"
            >
              {editingCompany ? "Update Company" : "Save Company"}
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <div className="companies-toolbar">
        <input
          type="search"
          placeholder="Search company or industry..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <span>{filteredCompanies.length} companies</span>
      </div>

      {/* Companies table */}
      <div className="companies-table-wrapper">
        <table className="companies-table">
          <thead>
            <tr>
              <th>Company Name</th>
              <th>Industry</th>
              <th>Website</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4}>Loading companies...</td>
              </tr>
            ) : filteredCompanies.length === 0 ? (
              <tr>
                <td colSpan={4}>No companies found.</td>
              </tr>
            ) : (
              filteredCompanies.map((company) => (
                <tr key={company.id}>
                  <td>
                    <strong>{company.company_name}</strong>
                  </td>

                  <td>{company.industry || "—"}</td>

                  <td>
                    {company.website ? (
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Visit website
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>

                  <td>
                    <div className="company-actions">
                      <button
                        className="company-edit-button"
                        onClick={() => startEditing(company)}
                      >
                        Edit
                      </button>

                      <button
                        className="company-delete-button"
                        onClick={() => handleDeleteCompany(company)}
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

      {/* Custom delete confirmation modal */}
      {companyToDelete && (
        <div
          className="delete-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              cancelDelete();
            }
          }}
        >
          <div
            className="delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <div className="delete-modal-icon">!</div>

            <h2 id="delete-modal-title">Delete Company?</h2>

            <p>
              Are you sure you want to delete{" "}
              <strong>{companyToDelete.company_name}</strong>?
            </p>

            <span className="delete-modal-warning">
              This action cannot be undone.
            </span>

            <div className="delete-modal-actions">
              <button
                className="delete-cancel-button"
                onClick={cancelDelete}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="delete-confirm-button"
                onClick={confirmDeleteCompany}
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
