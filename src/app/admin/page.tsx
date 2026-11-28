import { Suspense } from "react";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "Staff" };

// Placeholder staff home until the orders board (phase 4) is built.
export default function AdminPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between bg-ink px-4 py-3 text-cream">
        <span className="text-sm font-medium">J&apos;ame · Staff</span>
        <form action={signOut}>
          <button type="submit" className="text-sm text-sand underline-offset-2 hover:underline">
            Sign out
          </button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <StaffWelcome />
        </Suspense>
      </main>
    </div>
  );
}

async function StaffWelcome() {
  const staff = await requireStaff();
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="font-medium">You&apos;re signed in</p>
      <p className="mt-1 text-sm text-muted">{staff.email}</p>
      <p className="mt-3 text-sm text-ink-soft">
        The orders board and menu manager come next.
      </p>
    </div>
  );
}
