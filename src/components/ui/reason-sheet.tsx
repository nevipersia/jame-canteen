"use client";

import { useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";

/**
 * Pick-a-reason confirmation (reject an order, flag a payment problem).
 * A reason is always required; "other" also requires a note.
 */
export function ReasonSheet<R extends string>({
  title,
  subtitle,
  reasons,
  noteLabel,
  notePlaceholder,
  warning,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  subtitle: string;
  reasons: Record<R, string>;
  noteLabel: string;
  notePlaceholder: string;
  warning?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: (reason: R, note: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState<R | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!reason) return setError("Choose a reason.");
    if (reason === "other" && !note.trim()) return setError("Add a note when the reason is Other.");
    setBusy(true);
    setError(null);
    const err = await onConfirm(reason, note);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <Sheet title={title} onClose={onCancel} busy={busy} role="alertdialog">
      <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
      <div className="mt-3 flex flex-col gap-1.5" role="radiogroup" aria-label="Reason">
        {(Object.keys(reasons) as R[]).map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={reason === key}
            onClick={() => {
              setReason(key);
              setError(null);
            }}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm ${
              reason === key ? "border-danger bg-danger-tint ring-1 ring-danger" : "border-line"
            }`}
          >
            <span
              className={`size-4 shrink-0 rounded-full border-2 ${reason === key ? "border-[5px] border-danger" : "border-line"}`}
              aria-hidden
            />
            {reasons[key]}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-xs text-muted">
        {noteLabel} {reason === "other" ? <span className="text-danger">(required)</span> : "(optional)"}
        <textarea
          value={note}
          maxLength={200}
          rows={2}
          onChange={(e) => {
            setNote(e.target.value);
            setError(null);
          }}
          placeholder={notePlaceholder}
          className="mt-1 w-full resize-none rounded-xl border border-line px-3 py-2 text-sm text-ink outline-none focus:border-brand"
        />
      </label>
      {warning}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={onCancel}
          className="h-12 flex-1 rounded-xl border border-line font-medium disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={submit}
          className="flex h-12 flex-[1.3] items-center justify-center gap-2 rounded-xl bg-danger font-medium text-white disabled:opacity-80"
        >
          {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
