import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { TablesManager } from "@/components/staff/tables-manager";
import { StaffHeader } from "@/components/staff/staff-nav";
import { loadAdminTables } from "@/lib/staff-settings";

export const metadata: Metadata = { title: "Tables" };

export default function TablesPage() {
  return (
    <Suspense
      fallback={
        <>
          <StaffHeader title="Tables" />
          <p className="px-4 py-10 text-center text-sm text-muted">Loading tables…</p>
        </>
      }
    >
      <Tables />
    </Suspense>
  );
}

async function Tables() {
  await connection();
  return <TablesManager initial={await loadAdminTables()} />;
}
