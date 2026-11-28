import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Staff = { id: string; email: string | null };

/**
 * Data access check for staff-only pages and Server Actions.
 * Verifies the session JWT and that the user is listed in public.staff
 * (so a stray Supabase Auth sign-up can't get into the dashboard).
 */
export async function requireStaff(): Promise<Staff> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/admin/login");

  const { data: isStaff, error } = await supabase.rpc("is_staff");
  if (error || !isStaff) {
    await supabase.auth.signOut();
    redirect("/admin/login?error=not-staff");
  }

  return { id: claims.sub, email: (claims.email as string | undefined) ?? null };
}
