"use client";

import { useEffect, useState } from "react";
import { Armchair, Check, LoaderCircle, ShoppingBag, TriangleAlert, ZoomIn } from "lucide-react";
import * as actions from "@/app/admin/(staff)/actions";
import type { BoardOps } from "@/components/staff/orders-board";
import { PaymentChip, StatusChip } from "@/components/staff/chips";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { Sheet } from "@/components/ui/sheet";
import { peso, pesoExact } from "@/lib/format";
import {
  normalizeReference,
  PROBLEM_LABELS,
  REJECTION_LABELS,
  WALLET_LABEL,
  type ProblemReason,
  type StaffOrder,
} from "@/lib/staff-orders";

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "";

export function OrderDetail({
  order: o,
  ops,
  onClose,
}: {
  order: StaffOrder;
  ops: BoardOps;
  onClose: () => void;
}) {
  const [flagging, setFlagging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wallet = o.payment_method !== "cash" ? o.payment_method : null;
  const active = o.status === "new" || o.status === "preparing" || o.status === "ready";

  async function act(fn: () => Promise<actions.ActionResult>) {
    setBusy(true);
    setError(null);
    const err = await ops.run(fn);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <>
      <Sheet title={`Order #${o.order_number}`} onClose={onClose}>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
          <StatusChip order={o} />
          <span className="flex items-center gap-1">
            {o.customer_name} ·
            {o.fulfillment === "table" ? (
              <>
                <Armchair className="size-3.5" aria-hidden /> {o.table_label}
              </>
            ) : (
              <>
                <ShoppingBag className="size-3.5" aria-hidden /> Pickup
              </>
            )}
            · {time(o.created_at)}
          </span>
        </div>

        <div className="mt-3 rounded-xl bg-cream px-3 py-2.5 text-sm">
          {o.items.map((it, i) => (
            <div key={i} className="flex justify-between gap-3 py-0.5">
              <span>
                {it.quantity} × {it.name}
                {it.note && <span className="block text-xs text-warn">“{it.note}”</span>}
              </span>
              <span className="tabular-nums">{peso(it.unit_price_cents * it.quantity)}</span>
            </div>
          ))}
          <div className="mt-1.5 flex justify-between border-t border-dashed border-line pt-1.5 font-medium">
            <span>Total</span>
            <span className="tabular-nums">{peso(o.total_cents)}</span>
          </div>
        </div>

        {o.status === "rejected" && o.rejection_reason && (
          <div className="mt-3 rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger">
            Rejected: {REJECTION_LABELS[o.rejection_reason]}
            {o.rejection_note && <span className="block text-xs">“{o.rejection_note}”</span>}
          </div>
        )}

        <section className="mt-3 rounded-xl border border-line px-3 py-2.5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Payment</span>
            <PaymentChip order={o} />
          </div>

          {wallet ? (
            <WalletPayment order={o} wallet={wallet} ops={ops} onFlag={() => setFlagging(true)} />
          ) : o.payment_status === "unpaid" && o.status !== "rejected" && o.status !== "cancelled" ? (
            <div className="mt-2 flex items-center justify-between gap-3 text-sm">
              <span className="text-ink-soft">Collect {peso(o.total_cents)} in cash.</span>
              <button
                type="button"
                onClick={() =>
                  ops.ask({
                    title: `Mark ${peso(o.total_cents)} cash as paid?`,
                    body: `Only after you've received the cash for order #${o.order_number}.`,
                    confirmLabel: "Cash received",
                    cancelLabel: "Back",
                    run: () => actions.markCashPaid(o.id),
                  })
                }
                className="h-9 shrink-0 rounded-lg bg-ok px-3 font-medium text-white"
              >
                Mark paid
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-ink-soft">
              {o.payment_status === "paid" ? `Cash ${peso(o.total_cents)} received.` : "No payment collected."}
            </p>
          )}

          {o.refund_status === "owed" && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-danger-tint px-3 py-2 text-sm text-danger">
              <span>
                Refund {peso(o.total_cents)}
                {wallet ? ` by ${WALLET_LABEL[wallet]} or cash` : " in cash"}.
              </span>
              <button
                type="button"
                onClick={() =>
                  ops.ask({
                    title: `Mark ${peso(o.total_cents)} as refunded?`,
                    body: `Confirm ${o.customer_name} got their money back for order #${o.order_number}.`,
                    confirmLabel: "Refunded",
                    cancelLabel: "Back",
                    run: () => actions.markRefunded(o.id),
                  })
                }
                className="h-9 shrink-0 rounded-lg bg-danger px-3 font-medium text-white"
              >
                Mark refunded
              </button>
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}

        {active && (
          <div className="mt-4 flex gap-2">
            {(o.status === "new" || o.status === "preparing") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => ops.startReject(o)}
                className="h-12 flex-1 rounded-xl border border-danger/40 font-medium text-danger disabled:opacity-50"
              >
                Reject
              </button>
            )}
            {o.status === "new" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act(() => actions.acceptOrder(o.id))}
                className="h-12 flex-[1.6] rounded-xl bg-brand font-medium text-white disabled:opacity-60"
              >
                {busy ? "Saving…" : "Accept"}
              </button>
            )}
            {o.status === "preparing" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act(() => actions.markReady(o.id))}
                className="h-12 flex-[1.6] rounded-xl bg-brand font-medium text-white disabled:opacity-60"
              >
                {busy ? "Saving…" : "Mark ready"}
              </button>
            )}
            {o.status === "ready" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => ops.startComplete(o)}
                className="h-12 flex-1 rounded-xl bg-ok font-medium text-white disabled:opacity-60"
              >
                {o.fulfillment === "table" ? "Served" : "Picked up"}
              </button>
            )}
          </div>
        )}
      </Sheet>

      {flagging && (
        <ReasonSheet<ProblemReason>
          title="What's wrong with the payment?"
          subtitle={`${o.customer_name} will be asked to see the counter.`}
          reasons={PROBLEM_LABELS}
          noteLabel="Note"
          notePlaceholder="Sent ₱150 instead of ₱170"
          confirmLabel="Flag problem"
          cancelLabel="Back"
          onCancel={() => setFlagging(false)}
          onConfirm={async (reason, note) => {
            const err = await ops.run(() => actions.flagPaymentProblem(o.id, reason, note));
            if (!err) setFlagging(false);
            return err;
          }}
        />
      )}
    </>
  );
}

function WalletPayment({
  order: o,
  wallet,
  ops,
  onFlag,
}: {
  order: StaffOrder;
  wallet: "gcash" | "maribank";
  ops: BoardOps;
  onFlag: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [ref, setRef] = useState(o.payment_reference ?? "");
  const [dupe, setDupe] = useState<{ orderNumber: number; businessDate: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);
  const normalized = normalizeReference(ref);
  const canConfirm = o.payment_status === "pending_review" || o.payment_status === "problem";
  const closed = o.status === "rejected" || o.status === "cancelled";

  useEffect(() => {
    if (!o.receipt_path) return;
    let alive = true;
    actions.getReceiptUrl(o.receipt_path).then((res) => {
      if (!alive) return;
      if (res.ok) setUrl(res.data);
      else setUrlError(res.error);
    });
    return () => {
      alive = false;
    };
  }, [o.receipt_path]);

  // Check for reuse as the reference is typed.
  useEffect(() => {
    if (!canConfirm || normalized.length < 6) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the hint when the input is too short to check
      setDupe(null);
      return;
    }
    let alive = true;
    setChecking(true);
    const t = window.setTimeout(async () => {
      const res = await actions.findReference(wallet, normalized, o.id);
      if (!alive) return;
      setChecking(false);
      setDupe(res.ok ? res.data : null);
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [normalized, wallet, o.id, canConfirm]);

  function confirmPaid() {
    if (normalized.length < 6) {
      setRefError("Type the reference number from the receipt.");
      return;
    }
    if (dupe) {
      setRefError(`Already used on order #${dupe.orderNumber}. Flag a problem instead.`);
      return;
    }
    ops.ask({
      title: `Confirm ${pesoExact(o.total_cents)} ${WALLET_LABEL[wallet]} payment?`,
      body: (
        <>
          Only if the receipt shows <strong className="font-semibold text-ink">{pesoExact(o.total_cents)}</strong> sent to
          J&apos;ame, reference <strong className="font-semibold text-ink">{normalized}</strong>.
        </>
      ),
      confirmLabel: "Confirm paid",
      cancelLabel: "Back",
      run: () => actions.confirmWalletPayment(o.id, wallet, normalized),
    });
  }

  return (
    <div className="mt-2">
      <div className="flex gap-3">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="relative block shrink-0" aria-label="Open receipt full size">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img src={url} alt="Payment receipt" className="h-40 w-28 rounded-lg border border-line object-cover" />
            <span className="absolute right-1 bottom-1 rounded bg-ink/70 p-0.5 text-white">
              <ZoomIn className="size-3.5" aria-hidden />
            </span>
          </a>
        ) : (
          <div className="flex h-40 w-28 shrink-0 items-center justify-center rounded-lg bg-sand text-xs text-muted">
            {urlError ?? (o.receipt_path ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : "No receipt")}
          </div>
        )}
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-xs text-muted">Expected</p>
          <p className="text-xl font-semibold tabular-nums">{pesoExact(o.total_cents)}</p>
          <p className="mt-1 text-xs text-muted">Check the amount, the name J&apos;ame and today&apos;s date on the receipt.</p>
          {o.payment_status === "problem" && o.payment_problem_reason && (
            <p className="mt-2 flex items-start gap-1 text-xs text-danger">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
              {PROBLEM_LABELS[o.payment_problem_reason]}
              {o.payment_problem_note ? `: ${o.payment_problem_note}` : ""}
            </p>
          )}
        </div>
      </div>

      {o.payment_status === "paid" && o.payment_reference && (
        <p className="mt-2 flex items-center gap-1 text-sm text-ok">
          <Check className="size-4" aria-hidden /> Confirmed · ref {o.payment_reference}
        </p>
      )}

      {canConfirm && !closed && (
        <>
          <label className="mt-3 block text-xs text-muted" htmlFor="ref">
            Reference no. from the receipt
          </label>
          <input
            id="ref"
            inputMode="numeric"
            autoComplete="off"
            value={ref}
            onChange={(e) => {
              setRef(e.target.value);
              setRefError(null);
            }}
            placeholder="1012 345 678"
            className="mt-1 h-11 w-full rounded-lg border border-line px-3 text-base tracking-wide outline-none focus:border-brand"
          />
          <p className="mt-1 min-h-4 text-xs">
            {refError ? (
              <span className="text-danger">{refError}</span>
            ) : checking ? (
              <span className="text-muted">Checking…</span>
            ) : dupe ? (
              <span className="text-danger">
                Already used on order #{dupe.orderNumber} ({dupe.businessDate})
              </span>
            ) : normalized.length >= 6 ? (
              <span className="text-ok">Not used on any other order</span>
            ) : null}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={onFlag}
              className="h-11 flex-1 rounded-lg border border-danger/40 font-medium text-danger"
            >
              Problem
            </button>
            <button
              type="button"
              onClick={confirmPaid}
              className="flex h-11 flex-[1.6] items-center justify-center gap-1 rounded-lg bg-ok font-medium text-white"
            >
              <Check className="size-4" aria-hidden /> Confirm paid
            </button>
          </div>
        </>
      )}

      {o.payment_status === "paid" && !closed && (
        <button type="button" onClick={onFlag} className="mt-2 text-xs text-danger underline">
          Found a problem after confirming?
        </button>
      )}
    </div>
  );
}
