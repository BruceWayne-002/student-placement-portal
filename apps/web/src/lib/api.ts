
import { supabase } from "./supabase";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function apiFetch(
  endpoint: string,
  options: RequestInit = {}
) {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session) {
    throw new Error("Please log in to continue.");
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
  });

  const responseText = await response.text();

  let result: any;

  try {
    result = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(
      `The server returned an invalid response (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    throw new Error(
      result.message || `API request failed (${response.status})`
    );
  }

  return result;
}

// Temporary endpoint test
export async function testCommitEndpoint(
  rows: Record<string, unknown>[]
) {
  try {
    const result = await apiFetch("/api/students/import/commit", {
      method: "POST",
      body: JSON.stringify({
        rows,
        dryRun: true,
      }),
    });

    console.log("Dry-run result:", result);
  } catch (error) {
    console.error("Dry-run failed:", error);
  }
}
