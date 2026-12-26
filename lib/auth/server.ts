import "server-only";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { UserProfile } from "@/lib/types";

export async function getAuthenticatedContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null };
  }
  return { supabase, user };
}

export async function getProfileByAuthId(authId: string): Promise<UserProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("auth_id", authId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data as UserProfile;
}

/**
 * Returns /home for users who finished onboarding, or /onboarding for new users.
 */
export async function getPostAuthRedirectPath(authId: string): Promise<"/home" | "/onboarding"> {
  const profile = await getProfileByAuthId(authId);
  return profile ? "/home" : "/onboarding";
}

/**
 * Use inside Server Component pages that only need a logged-in Auth user (e.g. /onboarding).
 */
export async function requirePageAuth() {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    redirect("/login");
  }
  return { supabase, user };
}

/**
 * Use inside private app pages (/home, /people, /recap, /saved, /settings, /chat, /record).
 * Sends unauthenticated visitors to /login and new users to /onboarding.
 */
export async function requirePageProfile() {
  const { supabase, user } = await requirePageAuth();
  const { data: profile } = await supabase
    .from("users")
    .select("*")
    .eq("auth_id", user.id)
    .maybeSingle();

  if (!profile) {
    redirect("/onboarding");
  }

  return { supabase, user, profile: profile as UserProfile };
}

/**
 * Use inside API routes that require a logged-in Supabase Auth user.
 */
export async function requireApiAuth() {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Please log in to continue." },
        { status: 401 }
      ),
    };
  }
  return { ok: true as const, supabase, user };
}

/**
 * Use inside API routes that also require a completed public.users profile.
 */
export async function requireApiProfile() {
  const auth = await requireApiAuth();
  if (!auth.ok) return auth;

  const { data: profile } = await auth.supabase
    .from("users")
    .select("*")
    .eq("auth_id", auth.user.id)
    .maybeSingle();

  if (!profile) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Please finish onboarding first." },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true as const,
    supabase: auth.supabase,
    user: auth.user,
    profile: profile as UserProfile,
  };
}
