import type { UserProfile } from "@virallens/shared";
import { getSupabaseAdmin } from "../config/supabase";
import { AppError } from "../utils/AppError";

interface ProfileRow {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Fetches the authenticated user's profile from public.profiles.
 * Only ever queries using the verified userId from req.user.id.
 */
export async function getSafeUserProfile(userId: string): Promise<UserProfile> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, avatar_url, created_at, updated_at")
    .eq("id", userId)
    .single<ProfileRow>();

  if (error) {
    if (error.code === "PGRST116") {
      throw new AppError("User profile not found", 404, "PROFILE_NOT_FOUND");
    }
    throw new AppError(
      "Failed to retrieve user profile",
      500,
      "PROFILE_FETCH_FAILED"
    );
  }

  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name,
    avatarUrl: data.avatar_url,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}
