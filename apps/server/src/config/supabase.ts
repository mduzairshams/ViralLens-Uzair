import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import { AppError } from "../utils/AppError";

let supabaseAdminClient: SupabaseClient | null = null;

/**
 * Returns a singleton Supabase admin client using the backend-only service-role key.
 * Session persistence is disabled because each request is authenticated independently.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new AppError(
      "Supabase is not configured on the server",
      503,
      "SUPABASE_NOT_CONFIGURED"
    );
  }

  if (!supabaseAdminClient) {
    supabaseAdminClient = createClient(
      env.supabaseUrl,
      env.supabaseServiceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }

  return supabaseAdminClient;
}
