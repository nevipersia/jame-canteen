"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Check, Copy, Printer, QrCode, TriangleAlert } from "lucide-react";
import * as actions from "@/app/admin/(staff)/settings/actions";
import { isLocalOrigin, TableQr, tableUrl, useOrigin } from "@/components/staff/table-qr";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import type { AdminTable } from "@/lib/staff-settings";

type Result = Awaited<ReturnType<typeof actions.addTable>>;

export function TablesManager({ initial }: { initial: AdminTable[] }) {
  const [tables, setTables] = useState(initial);
  const [newLabel, setNewLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<AdminTable | null>(null);
  const origin = useOrigin();
  const local = origin ? isLocalOrigin(origin) : false;

  async function run(p: Promise<Result>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const res = await p;
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    setTables(res.data);
    setOpen((o) => (o ? res.data.find((t) => t.id === o.id) ?? null : null));
    return true;
  }

  return (
    <div className="flex flex-1 flex-col pb-6">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-ink px-4 py-3 text-cream">
        <Link href="/admin/settings" aria-label="Back to settings">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="flex-1 font-medium">Tables</h1>
        <Link
          href="/admin/settings/tables/print"
          className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white"
        >
          <Printer className="size-4" aria-hidden /> Print QR
        </Link>
      </header>

      {local && <LocalWarning />}

      <p className="mx-4 mt-3 text-xs text-muted">
        Each table has its own link. Put it on an NFC tag and print it as a QR sticker. Guests who tap or scan it
        order straight to that table.
      </p>

      <ul className="mx-3 mt-3 rounded-xl border border-line bg-white">
        {tables.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 border-b border-line px-3 py-2.5 last:border-0">
            <button type="button" onClick={() => setOpen(t)} className="flex flex-1 items-center gap-3 text-left">
              <QrCode className={`size-5 ${t.is_active ? "text-brand-dark" : "text-muted"}`} aria-hidden />
              <span>
                <span className={`block font-medium ${t.is_active ? "" : "text-muted line-through"}`}>{t.label}</span>
                {!t.is_active && <span className="text-xs text-muted">Turned off</span>}
              </span>
            </button>
            <button type="button" onClick={() => setOpen(t)} className="text-sm text-brand-dark underline">
              QR and link
            </button>
          </li>
        ))}
      </ul>

      <form
        className="mx-3 mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(actions.addTable(newLabel))) setNewLabel("");
        }}
      >
        <input
          value={newLabel}
          maxLength={20}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Table 11"
          className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand"
        />
        <button type="submit" disabled={busy || !newLabel.trim()} className="rounded-xl bg-brand px-4 font-medium text-white disabled:opacity-50">
          Add table
        </button>
      </form>
      {error && !open && <p className="mx-4 mt-2 text-sm text-danger">{error}</p>}

      {open && (
        <TableSheet
          table={open}
          origin={origin}
          busy={busy}
          error={error}
          onClose={() => {
            setOpen(null);
            setError(null);
          }}
          onRename={(label) => run(actions.renameTable(open.id, label))}
          onActive={(active) => run(actions.setTableActive(open.id, active))}
          onRegenerate={() => run(actions.regenerateTableLink(open.id))}
        />
      )}
    </div>
  );
}

export function LocalWarning() {
  return (
    <p className="mx-3 mt-3 flex items-start gap-2 rounded-xl bg-warn-tint px-3 py-2 text-xs text-warn print:hidden">
      <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
      <span>
        You&apos;re on a local test address, so these links only work on this computer. Open this page on the live
        site before printing stickers or writing NFC tags.
      </span>
    </p>
  );
}

function TableSheet({
  table,
  origin,
  busy,
  error,
  onClose,
  onRename,
  onActive,
  onRegenerate,
}: {
  table: AdminTable;
  origin: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onRename: (label: string) => Promise<boolean>;
  onActive: (active: boolean) => Promise<boolean>;
  onRegenerate: () => Promise<boolean>;
}) {
  const [label, setLabel] = useState(table.label);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"regenerate" | "off" | null>(null);
  const url = origin ? tableUrl(origin, table.token) : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <>
      <Sheet title={table.label} onClose={onClose} busy={busy}>
        <div className="mt-3 flex flex-col items-center">
          <TableQr url={url} label={table.label} size={180} />
          <p className="mt-2 w-full rounded-lg bg-cream px-2 py-1.5 text-center font-mono text-[11px] break-all text-ink-soft">{url}</p>
          <button
            type="button"
            onClick={copy}
            className="mt-2 flex items-center gap-1.5 rounded-lg border border-brand px-3 py-1.5 text-sm text-brand-dark"
          >
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Copied" : "Copy link for NFC tag"}
          </button>
          <p className="mt-1 text-center text-xs text-muted">
            Write it to the tag as a URL record with an NFC app (like NFC Tools).
          </p>
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void onRename(label);
          }}
        >
          <label className="sr-only" htmlFor="table-label">Table name</label>
          <input
            id="table-label"
            value={label}
            maxLength={20}
            onChange={(e) => setLabel(e.target.value)}
            className="h-10 flex-1 rounded-lg border border-line px-3 text-base outline-none focus:border-brand"
          />
          <button type="submit" disabled={busy || label.trim() === table.label} className="rounded-lg border border-line px-3 text-sm font-medium disabled:opacity-40">
            Rename
          </button>
        </form>

        {error && <p className="mt-2 text-sm text-danger">{error}</p>}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => (table.is_active ? setConfirm("off") : void onActive(true))}
            className="h-11 flex-1 rounded-xl border border-line text-sm font-medium"
          >
            {table.is_active ? "Turn off table" : "Turn table back on"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm("regenerate")}
            className="h-11 flex-1 rounded-xl border border-danger/40 text-sm font-medium text-danger"
          >
            New link
          </button>
        </div>
      </Sheet>

      {confirm === "regenerate" && (
        <ConfirmSheet
          title={`Make a new link for ${table.label}?`}
          body="The current QR sticker and NFC tag for this table stop working right away. Use this if a sticker was copied or taken. You'll need to print a new sticker and rewrite the tag."
          confirmLabel="Make new link"
          cancelLabel="Keep current link"
          danger
          busy={busy}
          onConfirm={async () => {
            if (await onRegenerate()) setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "off" && (
        <ConfirmSheet
          title={`Turn off ${table.label}?`}
          body="Its QR and NFC link will show “This table link isn't working” until you turn it back on. Guests can still order for pickup."
          confirmLabel="Turn off"
          cancelLabel="Keep on"
          danger
          busy={busy}
          onConfirm={async () => {
            if (await onActive(false)) setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}
