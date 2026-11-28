import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { SettingsView } from "@/components/staff/settings-view";
import { StaffHeader } from "@/components/staff/staff-nav";
import { requireStaff } from "@/lib/auth";
import { loadAdminSettings } from "@/lib/staff-settings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <>
          <StaffHeader title="Settings" />
          <p className="px-4 py-10 text-center text-sm text-muted">Loading settings…</p>
        </>
      }
    >
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  await connection();
  const [settings, staff] = await Promise.all([loadAdminSettings(), requireStaff()]);
  return <SettingsView initial={settings} staffEmail={staff.email} />;
}
