
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import "./Companies.css";

type Tab = "companies" | "leads";

type Company = {
  id: string;
  company_name: string;
  industry: string | null;
  website: string | null;
  hr_name: string | null;
  hr_contact: string | null;
  hr_email: string | null;
};

type CompanyLead = {
  id: string;
  company_name: string;
  hr_name: string | null;
  contact_number: string | null;
  email_id: string | null;
  follow_up_status: string;
  remarks: string | null;
};

const LEAD_STATUSES = [
  "Not Contacted",
  "Contacted",
  "Follow-up Required",
  "Interested",
  "Not Interested",
  "Converted",
];

const EMPTY_COMPANY = {
  company_name: "",
  industry: "",
  website: "",
  hr_name: "",
  hr_contact: "",
  hr_email: "",
};

const EMPTY_LEAD = {
  company_name: "",
  hr_name: "",
  contact_number: "",
  email_id: "",
  follow_up_status: "Not Contacted",
  remarks: "",
};

export default function Companies() {
  const [activeTab, setActiveTab] = useState<Tab>("companies");

  const [companies, setCompanies] = useState<Company[]>([]);
  const [leads, setLeads] = useState<CompanyLead[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [companyForm, setCompanyForm] = useState(EMPTY_COMPANY);
  const [leadForm, setLeadForm] = useState(EMPTY_LEAD);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [companyToDelete, setCompanyToDelete] =
    useState<Company | null>(null);

  const [leadToDelete, setLeadToDelete] =
    useState<CompanyLead | null>(null);

  const [deleting, setDeleting] = useState(false);

  // Load registered companies
  const loadCompanies = async () => {
    const { data, error } = await supabase
      .from("companies")
      .select(
        "id, company_name, industry, website, hr_name, hr_contact, hr_email"
      )
      .order("company_name");

    if (error) throw error;

    setCompanies(data ?? []);
  };

  // Load prospective company leads
  const loadLeads = async () => {
    const { data, error } = await supabase
      .from("company_leads")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    setLeads(data ?? []);
  };

  const refreshData = async () => {
    setLoading(true);
    setError("");

    try {
      await Promise.all([loadCompanies(), loadLeads()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load company information."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  useEffect(() => {
    if (!success) return;

    const timer = window.setTimeout(() => {
      setSuccess("");
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [success]);

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setCompanyForm(EMPTY_COMPANY);
    setLeadForm(EMPTY_LEAD);
  };

  const notifyError = (err: unknown) => {
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong. Please try again."
    );
  };

  // Switch tabs and reset search/form
  const switchTab = (tab: Tab) => {
    resetForm();
    setSearch("");
    setError("");
    setSuccess("");
    setActiveTab(tab);
  };

  // Add / update registered company
  const saveCompany = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      company_name: companyForm.company_name.trim(),
      industry: companyForm.industry.trim() || null,
      website: companyForm.website.trim() || null,
      hr_name: companyForm.hr_name.trim() || null,
      hr_contact: companyForm.hr_contact.trim() || null,
      hr_email: companyForm.hr_email.trim() || null,
    };

    try {
      const query = editingId
        ? supabase
            .from("companies")
            .update(payload)
            .eq("id", editingId)
        : supabase.from("companies").insert(payload);

      const { error } = await query;

      if (error) throw error;

      setSuccess(
        editingId
          ? "Company updated successfully!"
          : "Company added successfully!"
      );

      resetForm();
      await loadCompanies();
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  };

  const editCompany = (company: Company) => {
    setEditingId(company.id);

    setCompanyForm({
      company_name: company.company_name,
      industry: company.industry ?? "",
      website: company.website ?? "",
      hr_name: company.hr_name ?? "",
      hr_contact: company.hr_contact ?? "",
      hr_email: company.hr_email ?? "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Add / update company lead
  const saveLead = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      company_name: leadForm.company_name.trim(),
      hr_name: leadForm.hr_name.trim() || null,
      contact_number: leadForm.contact_number.trim() || null,
      email_id: leadForm.email_id.trim() || null,
      follow_up_status: leadForm.follow_up_status,
      remarks: leadForm.remarks.trim() || null,
      updated_at: new Date().toISOString(),
    };

    try {
      const query = editingId
        ? supabase
            .from("company_leads")
            .update(payload)
            .eq("id", editingId)
        : supabase.from("company_leads").insert(payload);

      const { error } = await query;

      if (error) throw error;

      setSuccess(
        editingId
          ? "Company lead updated successfully!"
          : "Company lead added successfully!"
      );

      resetForm();
      await loadLeads();
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  };

  const editLead = (lead: CompanyLead) => {
    setEditingId(lead.id);

    setLeadForm({
      company_name: lead.company_name,
      hr_name: lead.hr_name ?? "",
      contact_number: lead.contact_number ?? "",
      email_id: lead.email_id ?? "",
      follow_up_status: lead.follow_up_status,
      remarks: lead.remarks ?? "",
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  };

  // Delete registered company with existing safeguards
  const confirmDeleteCompany = async () => {
    if (!companyToDelete || deleting) return;

    const company = companyToDelete;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      const { data: drives, error: driveError } = await supabase
        .from("recruitment_drives")
        .select("id")
        .eq("company_id", company.id)
        .limit(1);

      if (driveError) throw driveError;

      const { data: offers, error: offerError } = await supabase
        .from("placement_offers")
        .select("id")
        .eq("company_id", company.id)
        .limit(1);

      if (offerError) throw offerError;

      if ((drives?.length ?? 0) > 0 || (offers?.length ?? 0) > 0) {
        setCompanyToDelete(null);
        throw new Error(
          "This company cannot be deleted because it is linked to recruitment drives or placement offers."
        );
      }

      const { error } = await supabase
        .from("companies")
        .delete()
        .eq("id", company.id);

      if (error) throw error;

      setCompanyToDelete(null);
      setSuccess(`${company.company_name} deleted successfully!`);

      await loadCompanies();
    } catch (err) {
      notifyError(err);
    } finally {
      setDeleting(false);
    }
  };

  // Delete lead
  const confirmDeleteLead = async () => {
    if (!leadToDelete || deleting) return;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      const { error } = await supabase
        .from("company_leads")
        .delete()
        .eq("id", leadToDelete.id);

      if (error) throw error;

      setLeadToDelete(null);
      setSuccess(`${leadToDelete.company_name} lead deleted successfully!`);

      await loadLeads();
    } catch (err) {
      notifyError(err);
    } finally {
      setDeleting(false);
    }
  };

  const filteredCompanies = companies.filter((company) =>
    [
      company.company_name,
      company.industry,
      company.hr_name,
      company.hr_email,
      company.hr_contact,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const filteredLeads = leads.filter((lead) =>
    [
      lead.company_name,
      lead.hr_name,
      lead.contact_number,
      lead.email_id,
      lead.follow_up_status,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const openAddForm = () => {
    resetForm();
    setShowForm(true);
    setError("");
    setSuccess("");
  };

  return (
    <section className="module-page companies-page">
      <div className="companies-heading">
        <div>
          <h1>Company Management</h1>
          <p>
            Manage registered companies and maintain recruitment leads.
          </p>
        </div>

        <button
          className="company-add-button"
          onClick={openAddForm}
        >
          + {activeTab === "companies" ? "Add Company" : "Add Lead"}
        </button>
      </div>

      {/* Tabs */}
      <div className="company-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "companies"}
          className={activeTab === "companies" ? "active" : ""}
          onClick={() => switchTab("companies")}
        >
          <span>Registered Companies</span>
          <span className="company-tab-count">{companies.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "leads"}
          className={activeTab === "leads" ? "active" : ""}
          onClick={() => switchTab("leads")}
        >
          <span>Company Leads</span>
          <span className="company-tab-count">{leads.length}</span>
        </button>
      </div>

      {success && <div className="company-success">{success}</div>}
      {error && <div className="company-error">{error}</div>}

      {/* Registered company form */}
      {showForm && activeTab === "companies" && (
        <form className="company-form" onSubmit={saveCompany}>
          <h2>{editingId ? "Edit Company" : "Add New Company"}</h2>

          <label>
            Company Name *
            <input
              value={companyForm.company_name}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  company_name: e.target.value,
                })
              }
              placeholder="Enter company name"
              required
            />
          </label>

          <label>
            Industry
            <input
              value={companyForm.industry}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  industry: e.target.value,
                })
              }
              placeholder="e.g. IT Services"
            />
          </label>

          <label>
            Website
            <input
              type="url"
              value={companyForm.website}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  website: e.target.value,
                })
              }
              placeholder="https://example.com"
            />
          </label>

          <label>
            HR Name
            <input
              value={companyForm.hr_name}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  hr_name: e.target.value,
                })
              }
              placeholder="Enter HR name"
            />
          </label>

          <label>
            HR Contact Number
            <input
              type="tel"
              value={companyForm.hr_contact}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  hr_contact: e.target.value,
                })
              }
              placeholder="Enter contact number"
            />
          </label>

          <label>
            HR Email ID
            <input
              type="email"
              value={companyForm.hr_email}
              onChange={(e) =>
                setCompanyForm({
                  ...companyForm,
                  hr_email: e.target.value,
                })
              }
              placeholder="hr@company.com"
            />
          </label>

          <div className="company-form-actions">
            <button
              type="button"
              className="company-cancel-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="company-save-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Company"
                  : "Save Company"}
            </button>
          </div>
        </form>
      )}

      {/* Company lead form */}
      {showForm && activeTab === "leads" && (
        <form className="company-form" onSubmit={saveLead}>
          <h2>{editingId ? "Edit Company Lead" : "Add Company Lead"}</h2>

          <label>
            Company Name *
            <input
              value={leadForm.company_name}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  company_name: e.target.value,
                })
              }
              placeholder="Enter company name"
              required
            />
          </label>

          <label>
            HR Name
            <input
              value={leadForm.hr_name}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  hr_name: e.target.value,
                })
              }
              placeholder="Enter HR name"
            />
          </label>

          <label>
            Contact Number
            <input
              type="tel"
              value={leadForm.contact_number}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  contact_number: e.target.value,
                })
              }
              placeholder="Enter contact number"
            />
          </label>

          <label>
            Email ID
            <input
              type="email"
              value={leadForm.email_id}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  email_id: e.target.value,
                })
              }
              placeholder="hr@company.com"
            />
          </label>

          <label>
            Follow-up Status
            <select
              value={leadForm.follow_up_status}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  follow_up_status: e.target.value,
                })
              }
            >
              {LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <label className="company-form-full">
            Remarks
            <textarea
              value={leadForm.remarks}
              onChange={(e) =>
                setLeadForm({
                  ...leadForm,
                  remarks: e.target.value,
                })
              }
              placeholder="Enter follow-up details or discussion notes..."
              rows={3}
            />
          </label>

          <div className="company-form-actions">
            <button
              type="button"
              className="company-cancel-button"
              onClick={resetForm}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="company-save-button"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Lead"
                  : "Save Lead"}
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <div className="companies-toolbar">
        <input
          type="search"
          placeholder={
            activeTab === "companies"
              ? "Search company, industry or HR..."
              : "Search company, HR or email..."
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <span>
          {activeTab === "companies"
            ? `${filteredCompanies.length} companies`
            : `${filteredLeads.length} leads`}
        </span>
      </div>

      {/* Registered companies table */}
      {activeTab === "companies" && (
        <div className="companies-table-wrapper">
          <table className="companies-table">
            <thead>
              <tr>
                <th>Company Name</th>
                <th>Industry</th>
                <th>Website</th>
                <th>HR Name</th>
                <th>Contact Number</th>
                <th>Email ID</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>Loading companies...</td>
                </tr>
              ) : filteredCompanies.length === 0 ? (
                <tr>
                  <td colSpan={7}>No companies found.</td>
                </tr>
              ) : (
                filteredCompanies.map((company) => (
                  <tr key={company.id}>
                    <td><strong>{company.company_name}</strong></td>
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
                      ) : "—"}
                    </td>
                    <td>{company.hr_name || "—"}</td>
                    <td>{company.hr_contact || "—"}</td>
                    <td>{company.hr_email || "—"}</td>
                    <td>
                      <div className="company-actions">
                        <button
                          className="company-edit-button"
                          onClick={() => editCompany(company)}
                        >
                          Edit
                        </button>
                        <button
                          className="company-delete-button"
                          onClick={() => setCompanyToDelete(company)}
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
      )}

      {/* Company leads table */}
      {activeTab === "leads" && (
        <div className="companies-table-wrapper">
          <table className="companies-table leads-table">
            <thead>
              <tr>
                <th>Company Name</th>
                <th>HR Name</th>
                <th>Contact Number</th>
                <th>Email ID</th>
                <th>Follow-up Status</th>
                <th>Remarks</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>Loading leads...</td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={7}>No company leads found.</td>
                </tr>
              ) : (
                filteredLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td><strong>{lead.company_name}</strong></td>
                    <td>{lead.hr_name || "—"}</td>
                    <td>{lead.contact_number || "—"}</td>
                    <td>{lead.email_id || "—"}</td>
                    <td>
                      <span className="lead-status">
                        {lead.follow_up_status}
                      </span>
                    </td>
                    <td className="lead-remarks">
                      {lead.remarks || "—"}
                    </td>
                    <td>
                      <div className="company-actions">
                        <button
                          className="company-edit-button"
                          onClick={() => editLead(lead)}
                        >
                          Edit
                        </button>
                        <button
                          className="company-delete-button"
                          onClick={() => setLeadToDelete(lead)}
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
      )}

      {/* Registered company delete confirmation */}
      {companyToDelete && (
        <div className="delete-modal-overlay">
          <div
            className="delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-company-title"
          >
            <div className="delete-modal-icon">!</div>
            <h2 id="delete-company-title">Delete Company?</h2>
            <p>
              Are you sure you want to delete{" "}
              <strong>{companyToDelete.company_name}</strong>?
            </p>
            <span className="delete-modal-warning">
              Companies linked to recruitment drives or offers cannot be deleted.
            </span>
            <div className="delete-modal-actions">
              <button
                className="delete-cancel-button"
                onClick={() => setCompanyToDelete(null)}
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

      {/* Lead delete confirmation */}
      {leadToDelete && (
        <div className="delete-modal-overlay">
          <div
            className="delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-lead-title"
          >
            <div className="delete-modal-icon">!</div>
            <h2 id="delete-lead-title">Delete Company Lead?</h2>
            <p>
              Are you sure you want to delete{" "}
              <strong>{leadToDelete.company_name}</strong>?
            </p>
            <span className="delete-modal-warning">
              This action cannot be undone.
            </span>
            <div className="delete-modal-actions">
              <button
                className="delete-cancel-button"
                onClick={() => setLeadToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                className="delete-confirm-button"
                onClick={confirmDeleteLead}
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
