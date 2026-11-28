"use client";

import { useEffect, type ReactNode } from "react";

/**
 * Bottom sheet used for confirmations. Tapping the backdrop or pressing
 * Escape cancels, unless `busy` (e.g. while an order is being placed).
 */
export function Sheet({
  title,
  onClose,
  busy = false,
  role = "dialog",
  children,
}: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  role?: "dialog" | "alertdialog";
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, busy]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50"
      onClick={() => !busy && onClose()}
    >
      <div
        role={role}
        aria-modal="true"
        aria-labelledby="sheet-title"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" />
        <h2 id="sheet-title" className="font-medium">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  danger = false,
  busy = false,
  error = null,
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
}) {
  return (
    <Sheet title={title} onClose={onCancel} role="alertdialog" busy={busy}>
      <div className="mt-1 text-sm text-muted">{body}</div>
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
          className="h-11 flex-1 rounded-xl border border-line font-medium disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`h-11 flex-1 rounded-xl font-medium text-white disabled:opacity-80 ${danger ? "bg-danger" : "bg-brand"}`}
        >
          {busy ? "Saving…" : confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
