
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

// Safe configuration diagnostic
console.log("SUPABASE CONFIG CHECK:", {
  urlLoaded: Boolean(supabaseUrl),
  projectUrl: supabaseUrl,
  secretKeyLoaded: Boolean(supabaseSecretKey),
  secretKeyType: supabaseSecretKey?.startsWith("sb_secret_")
    ? "Secret key"
    : "Other key type",
});

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Supabase environment variables are missing");
}

export const supabase = createClient(
  supabaseUrl,
  supabaseSecretKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);
