"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Armchair,
  Banknote,
  Bell,
  BellRing,
  Check,
  Clock,
  LoaderCircle,
  ShoppingBag,
  TriangleAlert,
  X,
} from "lucide-react";
import { cancelGuestOrder, refreshGuestOrder } from "@/app/(shop)/order/[publicId]/actions";
import { ConfirmSheet } from "@/components/ui/sheet";
import { peso } from "@/lib/format";
import type { GuestOrder } from "@/lib/orders";
import { createClient } from "@/lib/supabase/client";

const WALLET = { cash: "cash", gcash: "GCash", maribank: "MariBank" } as const;

const REJECTION_TEXT: Record<NonNullable<GuestOrder["rejection_reason"]>, string> = {
  sold_out: "Something in your order sold out",
  payment_problem: "There was a problem with your payment",
  busy_or_closing: "The kitchen is too busy or closing",
  other: "The canteen couldn't take your order",
};

type LiveFields = Pick<
  GuestOrder,
  "status" | "payment_status" | "rejection_reason" | "rejection_note" | "refund_status"
>;

export function OrderStatus({ initial, pickupMessage }: { initial: GuestOrder; pickupMessage: string | null }) {
  const [order, setOrder] = useState(initial);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const chime = useReadyChime();
  const prevStatus = useRef(initial.status);

  const apply = useCallback((next: GuestOrder | (Partial<GuestOrder> & LiveFields)) => {
    setOrder((o) => ({ ...o, ...next }));
  }, []);

  // Live updates: the database broadcasts every change to this order on a
  // public channel named after its secret id.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`order:${initial.public_id}`)
      .on("broadcast", { event: "order_updated" }, ({ payload }) => apply(payload as LiveFields))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void refreshGuestOrder(initial.public_id).then((r) => r.ok && apply(r.data));
        }
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [initial.public_id, apply]);

  // Safety net: refresh when the phone wakes up, and every 30 seconds.
  useEffect(() => {
    const refresh = () => void refreshGuestOrder(initial.public_id).then((r) => r.ok && apply(r.data));
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    const t = window.setInterval(refresh, 30_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(t);
    };
  }, [initial.public_id, apply]);

  // Chime and buzz once when the food is ready.
  useEffect(() => {
    if (order.status === "ready" && prevStatus.current !== "ready") chime.play();
    prevStatus.current = order.status;
  }, [order.status, chime]);

  useEffect(() => {
    document.title =
      order.status === "ready" ? `Ready! #${order.order_number} · J'ame` : `Order #${order.order_number} · J'ame`;
  }, [order.status, order.order_number]);

  async function cancel() {
    setCancelBusy(true);
    setCancelError(null);
    const res = await cancelGuestOrder(order.public_id);
    setCancelBusy(false);
    if (res.ok) {
      apply(res.data);
      setConfirmCancel(false);
    } else {
      setCancelError(res.error);
      void refreshGuestOrder(order.public_id).then((r) => r.ok && apply(r.data));
    }
  }

  const ended = order.status === "rejected" || order.status === "cancelled";
  const wallet = order.payment_method !== "cash";

  return (
    <main className="flex flex-1 flex-col pb-8">
      <div className="border-b border-line bg-white px-4 pt-7 pb-5 text-center">
        <HeaderIcon status={order.status} />
        <p className="mt-3 text-sm text-muted">Order number</p>
        <p className={`text-5xl font-semibold tabular-nums ${ended ? "text-muted line-through" : "text-brand"}`}>
          #{order.order_number}
        </p>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-sm">
          {order.customer_name} ·
          {order.fulfillment === "table" ? (
            <>
              <Armchair className="size-4" aria-hidden /> {order.table_label}
            </>
          ) : (
            <>
              <ShoppingBag className="size-4" aria-hidden /> Pickup
            </>
          )}
        </p>
      </div>

      <div aria-live="polite" className="contents">
        {order.status === "rejected" ? (
          <Ended
            tone="danger"
            title="Your order wasn't accepted"
            reason={order.rejection_reason ? REJECTION_TEXT[order.rejection_reason] : null}
            note={order.rejection_note}
          />
        ) : order.status === "cancelled" ? (
          <Ended tone="muted" title="You cancelled this order" reason={null} note={null} />
        ) : (
          <>
            {order.status === "ready" && (
              <div className="mx-4 mt-4 rounded-2xl bg-ok px-4 py-4 text-center text-white">
                <p className="text-xl font-semibold">Your food is ready!</p>
                <p className="mt-0.5 text-sm text-white/90">
                  {order.fulfillment === "table"
                    ? "It's on its way to your table."
                    : pickupMessage || "Collect it at the counter. Show your order number."}
                </p>
              </div>
            )}
            <Steps order={order} />
          </>
        )}

        <PaymentNote order={order} />
      </div>

      <section className="mx-4 mt-4 rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
        {order.items.map((item, i) => (
          <div key={i} className="flex justify-between gap-3 py-0.5">
            <span>
              {item.quantity} × {item.name}
              {item.note && <span className="block text-xs text-muted">“{item.note}”</span>}
            </span>
            <span className="tabular-nums">{peso(item.unit_price_cents * item.quantity)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t border-dashed border-line pt-2 font-medium">
          <span>Total</span>
          <span className="tabular-nums">{peso(order.total_cents)}</span>
        </div>
      </section>

      {!ended && order.status !== "completed" && order.status !== "ready" && (
        <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 text-xs text-muted">
          <span>Keep this page open. It updates by itself{chime.enabled ? " and chimes when your food is ready." : "."}</span>
          {!chime.enabled && (
            <button
              type="button"
              onClick={chime.enable}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-brand px-2.5 py-1.5 font-medium text-brand-dark"
            >
              <Bell className="size-3.5" aria-hidden /> Turn on sound
            </button>
          )}
        </div>
      )}

      <div className="mx-4 mt-6 flex flex-col gap-2">
        {order.status === "new" && order.payment_status !== "problem" && (
          <button
            type="button"
            onClick={() => {
              setCancelError(null);
              setConfirmCancel(true);
            }}
            className="rounded-xl border border-danger/40 bg-white py-3 text-sm font-medium text-danger"
          >
            Cancel order
          </button>
        )}
        <Link
          href="/"
          className="rounded-xl border border-line bg-white py-3 text-center text-sm font-medium text-brand-dark"
        >
          {ended ? "Order again" : "Order more"}
        </Link>
      </div>

      {confirmCancel && (
        <ConfirmSheet
          title={`Cancel order #${order.order_number}?`}
          body={
            wallet && order.payment_status !== "unpaid"
              ? `The kitchen hasn't started yet. You paid ${peso(order.total_cents)} by ${WALLET[order.payment_method]}, so you'll get it back at the counter.`
              : "The kitchen hasn't started yet. This can't be undone."
          }
          confirmLabel="Cancel order"
          cancelLabel="Keep order"
          danger
          busy={cancelBusy}
          error={cancelError}
          onConfirm={cancel}
          onCancel={() => setConfirmCancel(false)}
        />
      )}
    </main>
  );
}

function HeaderIcon({ status }: { status: GuestOrder["status"] }) {
  const cls = "mx-auto flex size-11 items-center justify-center rounded-full";
  if (status === "rejected") return <div className={`${cls} bg-danger-tint text-danger`}><X className="size-6" aria-hidden /></div>;
  if (status === "cancelled") return <div className={`${cls} bg-sand text-ink-soft`}><X className="size-6" aria-hidden /></div>;
  if (status === "ready") return <div className={`${cls} bg-ok text-white`}><BellRing className="size-6" aria-hidden /></div>;
  return <div className={`${cls} bg-ok-tint text-ok`}><Check className="size-6" aria-hidden /></div>;
}

function Steps({ order }: { order: GuestOrder }) {
  const order_: GuestOrder["status"][] = ["new", "preparing", "ready", "completed"];
  const at = order_.indexOf(order.status);
  const steps = [
    { label: "Order placed", hint: "Waiting for the kitchen to accept it" },
    { label: "Preparing", hint: "The kitchen is making your food" },
    { label: "Ready", hint: order.fulfillment === "table" ? "On its way to your table" : "Collect it at the counter" },
    { label: order.fulfillment === "table" ? "Served" : "Picked up", hint: "Enjoy your meal!" },
  ];

  return (
    <ol className="mx-4 mt-4 rounded-xl border border-line bg-white px-3 py-3">
      {steps.map((s, i) => {
        const done = i < at || (i === at && order.status === "completed");
        const current = i === at && order.status !== "completed";
        return (
          <li key={s.label} className="flex gap-3 py-1.5" aria-current={current ? "step" : undefined}>
            <span
              className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
                done ? "bg-brand text-white" : current ? "border-2 border-brand text-brand" : "border-2 border-line"
              }`}
            >
              {done ? (
                <Check className="size-3.5" aria-hidden />
              ) : current && order.status === "ready" ? (
                <BellRing className="size-3.5" aria-hidden />
              ) : current ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              ) : null}
            </span>
            <div className={done || current ? "" : "text-muted/70"}>
              <p className={`text-sm ${current ? "font-medium" : ""}`}>{s.label}</p>
              {current && <p className="text-xs text-muted">{s.hint}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function PaymentNote({ order }: { order: GuestOrder }) {
  const total = peso(order.total_cents);
  const box = "mx-4 mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm";

  if (order.refund_status === "owed") {
    return (
      <p className={`${box} bg-warn-tint text-warn`}>
        <Banknote className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          You paid {total} by {WALLET[order.payment_method]}. Show this screen at the counter to get your refund.
        </span>
      </p>
    );
  }
  if (order.refund_status === "refunded") {
    return (
      <p className={`${box} bg-ok-tint text-ok`}>
        <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> Your {total} was refunded.
      </p>
    );
  }
  if (order.status === "rejected" || order.status === "cancelled") return null;

  switch (order.payment_status) {
    case "paid":
      return (
        <p className={`${box} bg-ok-tint text-ok`}>
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden /> Paid {total}
          {order.payment_method !== "cash" ? ` by ${WALLET[order.payment_method]}` : " in cash"}. Thank you!
        </p>
      );
    case "pending_review":
      return (
        <p className={`${box} bg-warn-tint text-warn`}>
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Staff are checking your {WALLET[order.payment_method]} receipt for {total}. The kitchen has your order.</span>
        </p>
      );
    case "problem":
      return (
        <p className={`${box} bg-danger-tint text-danger`}>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            There&apos;s a problem with your {WALLET[order.payment_method]} payment. Please see the staff at the
            counter. Your food will be held there until it&apos;s sorted out.
          </span>
        </p>
      );
    default:
      return (
        <p className={`${box} bg-warn-tint text-warn`}>
          <Banknote className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Pay <strong className="font-semibold">{total}</strong> in cash at the counter. Show your order number.
          </span>
        </p>
      );
  }
}

function Ended({
  tone,
  title,
  reason,
  note,
}: {
  tone: "danger" | "muted";
  title: string;
  reason: string | null;
  note: string | null;
}) {
  return (
    <div
      className={`mx-4 mt-4 rounded-xl border px-3 py-3 ${
        tone === "danger" ? "border-danger/30 bg-danger-tint text-danger" : "border-line bg-white text-ink-soft"
      }`}
    >
      <p className="font-medium">{title}</p>
      {reason && <p className="mt-0.5 text-sm">{reason}.</p>}
      {note && <p className="mt-1 text-sm text-ink-soft">“{note}”</p>}
    </div>
  );
}

/** Ready chime. Phones allow sound only after a tap on the page. */
function useReadyChime() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    // Coming straight from "Place order", the tap may still count.
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    ctx.resume().then(
      () => setEnabled(ctx.state === "running"),
      () => setEnabled(false),
    );
    return () => void ctx.close();
  }, []);

  const enable = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    void ctx.resume().then(() => {
      setEnabled(ctx.state === "running");
      tone(ctx, [660]);
    });
  }, []);

  const play = useCallback(() => {
    navigator.vibrate?.([200, 100, 200, 100, 400]);
    const ctx = ctxRef.current;
    if (ctx && ctx.state === "running") tone(ctx, [660, 880, 1320]);
  }, []);

  return { enabled, enable, play };
}

function tone(ctx: AudioContext, freqs: number[]) {
  const t = ctx.currentTime;
  freqs.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + i * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.4, t + i * 0.2 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.2 + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t + i * 0.2);
    osc.stop(t + i * 0.2 + 0.19);
  });
}
