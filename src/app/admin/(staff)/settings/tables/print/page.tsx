import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PrintSheet } from "@/components/staff/print-sheet";
import { loadAdminTables } from "@/lib/staff-settings";

export const metadata: Metadata = { title: "Print table QR codes" };

export default function PrintPage() {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-center text-sm text-muted">Loading…</p>}>
      <Print />
    </Suspense>
  );
}

async function Print() {
  await connection();
  const tables = (await loadAdminTables()).filter((t) => t.is_active);
  return <PrintSheet tables={tables} />;
}
