"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { isLocalOrigin, TableQr, tableUrl, useOrigin } from "@/components/staff/table-qr";
import { LocalWarning } from "@/components/staff/tables-manager";
import type { AdminTable } from "@/lib/staff-settings";

/** A grid of table stickers, laid out for A4 or Letter paper. */
export function PrintSheet({ tables }: { tables: AdminTable[] }) {
  const origin = useOrigin();

  return (
    <div className="flex flex-1 flex-col bg-white print:bg-white">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-ink px-4 py-3 text-cream print:hidden">
        <Link href="/admin/settings/tables" aria-label="Back to tables">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="flex-1 font-medium">Print QR stickers</h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white"
        >
          <Printer className="size-4" aria-hidden /> Print
        </button>
      </header>
      {origin && isLocalOrigin(origin) && <LocalWarning />}
      <p className="mx-4 mt-3 text-xs text-muted print:hidden">
        Cut along the dashed lines. Turned-off tables aren&apos;t included.
      </p>

      <div className="grid grid-cols-2 gap-3 p-3 print:grid-cols-3 print:gap-0 print:p-0">
        {tables.map((t) => (
          <div
            key={t.id}
            className="flex break-inside-avoid flex-col items-center rounded-xl border-2 border-dashed border-line px-2 py-3 text-center print:rounded-none"
          >
            <Image src="/brand/jame-logo.svg" alt="J'ame" width={88} height={55} unoptimized />
            <p className="mt-1 text-xs text-ink-soft">Tap or scan to order</p>
            <div className="mt-1.5">
              <TableQr url={origin ? tableUrl(origin, t.token) : ""} label={t.label} size={130} />
            </div>
            <p className="mt-1.5 text-lg font-semibold">{t.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
