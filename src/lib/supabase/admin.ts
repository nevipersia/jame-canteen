import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

/**
 * Privileged Supabase client using the secret key. It bypasses Row Level
 * Security, so only use it in server code for guest flows that the database
 * functions validate themselves (placing, viewing and cancelling an order,
 * creating receipt upload URLs). Never import it into a Client Component.
 */
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "Missing environment variable SUPABASE_SECRET_KEY. Copy .env.example to .env.local and fill it in.",
    );
  }
  return createClient(supabaseUrl(), secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
