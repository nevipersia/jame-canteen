import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { MenuManager } from "@/components/staff/menu-manager";
import { StaffHeader } from "@/components/staff/staff-nav";
import { loadAdminMenu } from "@/lib/staff-menu";

export const metadata: Metadata = { title: "Menu" };

export default function AdminMenuPage() {
  return (
    <Suspense
      fallback={
        <>
          <StaffHeader title="Menu" />
          <p className="px-4 py-10 text-center text-sm text-muted">Loading the menu…</p>
        </>
      }
    >
      <Manager />
    </Suspense>
  );
}

async function Manager() {
  await connection();
  const data = await loadAdminMenu();
  return <MenuManager initial={data} />;
}
