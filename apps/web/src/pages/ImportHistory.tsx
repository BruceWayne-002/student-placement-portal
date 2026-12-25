
import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";


type ImportRow = {
  id: string;
  row_number: number;
  register_no: string | null;
  action: string | null;
  student_id: string | null;
  validation_errors: unknown;
};

type ImportBatch = {
  id: string;
  file_name: string;
  total_rows: number;
  inserted_rows: number;
  updated_rows: number;
  skipped_rows: number;
  failed_rows: number;
  status: string;
  created_at: string;
  completed_at: string | null;
};

export default function ImportHistory() {
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedBatch, setSelectedBatch] = useState<ImportBatch | null>(null);
const [selectedRows, setSelectedRows] = useState<ImportRow[]>([]);
const [detailsLoading, setDetailsLoading] = useState(false);
const [rowFilter, setRowFilter] = useState("all");

  const loadHistory = async () => {
    try {
      setLoading(true);
      setError("");

      const result = await apiFetch("/api/students/import/history");

      if (!result.success) {
        throw new Error(result.message || "Unable to load import history.");
      }

      setBatches(result.imports || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };


  const loadBatchDetails = async (batch: ImportBatch) => {
  try {
    setDetailsLoading(true);
    setError("");

    const result = await apiFetch(
      `/api/students/import/history/${batch.id}`
    );

    if (!result.success) {
      throw new Error(result.message || "Unable to load import details.");
    }

    setSelectedBatch(result.batch);
    setSelectedRows(result.rows || []);
    setRowFilter("all");
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Unable to load import details."
    );
  } finally {
    setDetailsLoading(false);
  }
};

  useEffect(() => {
    loadHistory();
  }, []);

  const totalImports = batches.length;
  const filteredRows = selectedRows.filter((row) => {
  if (rowFilter === "all") return true;
  return row.action === rowFilter;
});

  const totalInserted = batches.reduce(
    (sum, batch) => sum + (batch.inserted_rows || 0), 0
  );

  const totalSkipped = batches.reduce(
    (sum, batch) => sum + (batch.skipped_rows || 0), 0
  );

  const totalFailed = batches.reduce(
    (sum, batch) => sum + (batch.failed_rows || 0), 0
  );

  const formatDate = (date: string) =>
    new Date(date).toLocaleString();

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "20px",
    flex: "1 1 180px",
  } as const;

  const buttonStyle = {
    padding: "9px 16px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    background: "#ffffff",
    cursor: "pointer",
  } as const;

  return (
    <div style={{ padding: "28px", color: "#1f2937" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h1 style={{ fontSize: "28px", margin: 0 }}>
            Import History
          </h1>
          <p style={{ color: "#6b7280", marginTop: "8px" }}>
            Track your Excel imports and student records.
          </p>
        </div>

        <button
          onClick={loadHistory}
          disabled={loading}
          style={buttonStyle}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: "14px",
            background: "#fee2e2",
            color: "#991b1b",
            borderRadius: "8px",
            marginBottom: "20px",
          }}
        >
          {error}
          <button onClick={loadHistory} style={{ marginLeft: "12px" }}>
            Retry
          </button>
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: "16px",
          flexWrap: "wrap",
          marginBottom: "28px",
        }}
      >
        <div style={cardStyle}>
          <p style={{ color: "#6b7280", margin: 0 }}>Total Imports</p>
          <h2>{totalImports}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#6b7280", margin: 0 }}>Inserted Students</p>
          <h2 style={{ color: "#15803d" }}>{totalInserted}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#6b7280", margin: 0 }}>Skipped Records</p>
          <h2 style={{ color: "#b45309" }}>{totalSkipped}</h2>
        </div>

        <div style={cardStyle}>
          <p style={{ color: "#6b7280", margin: 0 }}>Failed Records</p>
          <h2 style={{ color: "#dc2626" }}>{totalFailed}</h2>
        </div>
      </div>

      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "12px",
          padding: "20px",
          overflowX: "auto",
        }}
      >
        <h2 style={{ fontSize: "19px", marginTop: 0 }}>
          Recent Import Activity
        </h2>

        {loading ? (
          <p>Loading import history...</p>
        ) : batches.length === 0 ? (
          <p style={{ color: "#6b7280" }}>
            No import history found.
          </p>
        ) : (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
              minWidth: "750px",
            }}
          >
            <thead>
              <tr style={{ background: "#f9fafb" }}>
                {[
                  "File Name",
                  "Date",
                  "Total",
                  "Inserted",
                  "Skipped",
                  "Failed",
                  "Status",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: "13px",
                      borderBottom: "1px solid #e5e7eb",
                      fontSize: "13px",
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            
<tbody>
  {batches.map((batch) => (
    <tr
      key={batch.id}
      onClick={() => loadBatchDetails(batch)}
      style={{
        cursor: "pointer",
        background:
          selectedBatch?.id === batch.id ? "#eff6ff" : "#ffffff",
      }}
      title="Click to view import details"
    >
      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {batch.file_name}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {formatDate(batch.created_at)}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {batch.total_rows}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {batch.inserted_rows}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {batch.skipped_rows}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        {batch.failed_rows}
      </td>

      <td style={{ padding: "14px", borderBottom: "1px solid #eee" }}>
        <span
          style={{
            padding: "5px 10px",
            borderRadius: "20px",
            background:
              batch.status === "completed" ? "#dcfce7" : "#fef3c7",
            color:
              batch.status === "completed" ? "#166534" : "#92400e",
            fontSize: "12px",
          }}
        >
          {batch.status}
        </span>
      </td>
    </tr>
  ))}
</tbody>

          </table>
        )}
      </div>


      {detailsLoading && (
        <p>Loading import details...</p>
      )}

      {selectedBatch && !detailsLoading && (
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: "12px",
            padding: "20px",
            marginTop: "24px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h2>Import Details</h2>
              <p>{selectedBatch.file_name}</p>
            </div>

            <button
              onClick={() => {
                setSelectedBatch(null);
                setSelectedRows([]);
              }}
              style={buttonStyle}
            >
              Close
            </button>
          </div>

          <p>
            Total: {selectedBatch.total_rows} | Inserted:{" "}
            {selectedBatch.inserted_rows} | Skipped:{" "}
            {selectedBatch.skipped_rows} | Failed:{" "}
            {selectedBatch.failed_rows}
          </p>

          <div
  style={{
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    margin: "20px 0",
  }}
>
  {["all", "insert", "skip", "error"].map((filter) => (
    <button
      key={filter}
      onClick={() => setRowFilter(filter)}
      style={{
        padding: "8px 16px",
        borderRadius: "8px",
        border: "1px solid #d1d5db",
        background: rowFilter === filter ? "#2563eb" : "#ffffff",
        color: rowFilter === filter ? "#ffffff" : "#374151",
        cursor: "pointer",
      }}
    >
      {{
        all: "All Records",
        insert: "Inserted",
        skip: "Skipped",
        error: "Failed",
      }[filter]}
    </button>
  ))}
</div>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr>
                  <th>Excel Row</th>
                  <th>Register Number</th>
                  <th>Action</th>
                  <th>Student ID</th>
                  <th>Validation Errors</th>
                </tr>
              </thead>

              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.row_number}</td>
                    <td>{row.register_no || "-"}</td>
                    <td>{row.action || "-"}</td>
                    <td>{row.student_id || "-"}</td>
                    <td>
  {row.validation_errors
    ? Array.isArray(row.validation_errors)
      ? row.validation_errors.join(", ")
      : JSON.stringify(row.validation_errors)
    : "-"}
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredRows.length === 0 && (
            <p>No individual records found for this batch.</p>
          )}
        </div>
      )}


    </div>
    


  );
}
