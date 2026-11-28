"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Armchair, Bell, BellOff, ChevronRight, LogOut, Receipt, ShoppingBag, WifiOff } from "lucide-react";
import * as actions from "@/app/admin/(staff)/actions";
import { signOut } from "@/app/admin/actions";
import { OrderDetail } from "@/components/staff/order-detail";
import { PaymentChip, StatusChip } from "@/components/staff/chips";
import { ConfirmSheet } from "@/components/ui/sheet";
import { ReasonSheet } from "@/components/ui/reason-sheet";
import { peso } from "@/lib/format";
import {
  REJECTION_LABELS,
  WALLET_LABEL,
  type RejectionReason,
  type StaffOrder,
} from "@/lib/staff-orders";
import { createClient } from "@/lib/supabase/client";

type Tab = "new" | "preparing" | "ready" | "done" | "receipts";
type Result = actions.ActionResult;

export type Confirm = {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  run: () => Promise<Result>;
};

/** Everything a card or the detail sheet can ask the board to do. */
export type BoardOps = {
  run: (fn: () => Promise<Result>) => Promise<string | null>;
  ask: (confirm: Confirm) => void;
  startReject: (order: StaffOrder) => void;
  startComplete: (order: StaffOrder) => void;
  busyId: string | null;
};

const ACTIVE = new Set(["new", "preparing", "ready"]);

function needsReceiptCheck(o: StaffOrder) {
  return (
    o.payment_method !== "cash" &&
    (o.payment_status === "pending_review" || o.payment_status === "problem") &&
    o.status !== "rejected" &&
    o.status !== "cancelled"
  );
}

export function OrdersBoard({
  initialOrders,
  initialOpen,
  today,
  serverNow,
}: {
  initialOrders: StaffOrder[];
  initialOpen: boolean;
  today: string;
  serverNow: number;
}) {
  const [orders, setOrders] = useState(() => new Map(initialOrders.map((o) => [o.id, o])));
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [day, setDay] = useState(today);
  const [tab, setTab] = useState<Tab>("new");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<StaffOrder | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [now, setNow] = useState(serverNow);
  const sound = useChime();
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const upsert = useCallback((o: StaffOrder) => {
    setOrders((prev) => new Map(prev).set(o.id, o));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  const refreshAll = useCallback(async () => {
    const res = await actions.refreshBoard();
    if (res.ok) {
      setOrders(new Map(res.data.orders.map((o) => [o.id, o])));
      setIsOpen(res.data.isOpen);
      setDay(res.data.today);
    }
  }, []);

  // Live updates: Supabase Realtime sends every change to orders this staff
  // account can see (RLS). We re-read the order so items and table come too.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    (async () => {
      // Join with the staff session's token. Without it Realtime treats the
      // board as a guest, and RLS turns every event into an empty one.
      const { data } = await supabase.auth.getSession();
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (cancelled) return;

      channel = supabase
        .channel("staff-orders")
        .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, async (payload) => {
          const id = (payload.new as { id?: string })?.id;
          if (!id) return;
          const res = await actions.getOrder(id);
          if (!res.ok) return;
          upsert(res.data);
          if (payload.eventType === "INSERT") {
            soundRef.current.play();
            showToast(`New order #${res.data.order_number} from ${res.data.customer_name}`);
          }
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setLive(true);
            void refreshAll(); // catch anything missed while disconnected
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            setLive(false);
          }
        });
    })();

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [upsert, showToast, refreshAll]);

  // Back on the tab after the phone slept: reload in case events were missed.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refreshAll();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshAll]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const all = useMemo(
    () => [...orders.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [orders],
  );
  const lists = useMemo(
    () => ({
      new: all.filter((o) => o.status === "new"),
      preparing: all.filter((o) => o.status === "preparing"),
      ready: all.filter((o) => o.status === "ready"),
      done: all
        .filter((o) => !ACTIVE.has(o.status) && (o.business_date === day || o.refund_status === "owed"))
        .reverse(),
      receipts: all.filter(needsReceiptCheck),
    }),
    [all, day],
  );

  const run = useCallback<BoardOps["run"]>(
    async (fn) => {
      const res = await fn();
      if (res.ok) {
        upsert(res.data);
        return null;
      }
      void refreshAll();
      return res.error;
    },
    [upsert, refreshAll],
  );

  const quick = useCallback(
    async (order: StaffOrder, fn: () => Promise<Result>) => {
      setBusyId(order.id);
      const err = await run(fn);
      setBusyId(null);
      if (err) showToast(err);
    },
    [run, showToast],
  );

  const ask = useCallback((c: Confirm) => {
    setConfirmError(null);
    setConfirm(c);
  }, []);

  const startComplete = useCallback(
    (o: StaffOrder) => {
      if (o.payment_method === "cash" && o.payment_status === "unpaid") {
        ask({
          title: `Collect ${peso(o.total_cents)} cash`,
          body: `Order #${o.order_number} for ${o.customer_name} is paid in cash. Take the payment, then hand over the food.`,
          confirmLabel: "Paid and complete",
          cancelLabel: "Not yet",
          run: () => actions.completeOrder(o.id, true),
        });
      } else if (o.payment_method !== "cash" && o.payment_status !== "paid") {
        setSelectedId(o.id);
        showToast(
          o.payment_status === "problem"
            ? "There's a payment problem. Sort it out before handing over the food."
            : "Check the receipt before handing over the food.",
        );
      } else {
        ask({
          title: `Complete order #${o.order_number}?`,
          body: `${o.customer_name} has their food and it's paid.`,
          confirmLabel: "Complete",
          cancelLabel: "Back",
          run: () => actions.completeOrder(o.id, false),
        });
      }
    },
    [ask, showToast],
  );

  const ops: BoardOps = { run, ask, startReject: setRejecting, startComplete, busyId };
  const selected = selectedId ? orders.get(selectedId) ?? null : null;

  async function toggleOpen() {
    const next = !isOpen;
    if (!next) {
      ask({
        title: "Close the canteen?",
        body: "Guests can still see the menu but can't place new orders. Orders already placed stay on the board.",
        confirmLabel: "Close ordering",
        cancelLabel: "Stay open",
        danger: true,
        run: async () => {
          const res = await actions.setCanteenOpen(false);
          if (res.ok) setIsOpen(res.data);
          return res.ok ? { ok: true, data: null as never } : res;
        },
      });
      return;
    }
    const res = await actions.setCanteenOpen(true);
    if (res.ok) setIsOpen(res.data);
    else showToast(res.error);
  }

  const tabs: { key: Exclude<Tab, "receipts">; label: string }[] = [
    { key: "new", label: "New" },
    { key: "preparing", label: "Preparing" },
    { key: "ready", label: "Ready" },
    { key: "done", label: "Done" },
  ];
  const list = lists[tab];

  return (
    <div className="flex flex-1 flex-col pb-6">
      <header className="sticky top-0 z-20 bg-ink text-cream">
        <div className="flex items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Image src="/brand/jame-logo.svg" alt="J'ame" width={56} height={35} unoptimized />
            <span className="text-sm text-sand">Orders</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={sound.enabled ? sound.disable : sound.enable}
              aria-label={sound.enabled ? "Turn off new-order sound" : "Turn on new-order sound"}
              className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs ${sound.enabled ? "text-sand" : "bg-warn-tint text-warn"}`}
            >
              {sound.enabled ? <Bell className="size-4" aria-hidden /> : <BellOff className="size-4" aria-hidden />}
              {!sound.enabled && "Sound off"}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={isOpen}
              onClick={toggleOpen}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs"
            >
              <span className={`relative h-5 w-9 rounded-full transition-colors ${isOpen ? "bg-[#6fae66]" : "bg-ink-soft"}`}>
                <span
                  className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${isOpen ? "right-0.5" : "left-0.5"}`}
                />
              </span>
              {isOpen ? "Open" : "Closed"}
            </button>
            <form action={signOut}>
              <button type="submit" aria-label="Sign out" className="rounded-lg p-1.5 text-sand">
                <LogOut className="size-4" aria-hidden />
              </button>
            </form>
          </div>
        </div>
        {!live && (
          <p className="flex items-center gap-1.5 bg-danger px-3 py-1 text-xs text-white">
            <WifiOff className="size-3.5" aria-hidden /> Reconnecting… new orders may be delayed.
          </p>
        )}
      </header>

      {lists.receipts.length > 0 && tab !== "receipts" && (
        <button
          type="button"
          onClick={() => setTab("receipts")}
          className="mx-3 mt-2 flex items-center justify-between rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn"
        >
          <span className="flex items-center gap-1.5">
            <Receipt className="size-4" aria-hidden />
            {lists.receipts.length} {lists.receipts.length === 1 ? "receipt" : "receipts"} to check
          </span>
          <ChevronRight className="size-4" aria-hidden />
        </button>
      )}

      <nav className="sticky top-[52px] z-10 mt-2 flex border-b border-line bg-white" aria-label="Order status">
        {tab === "receipts" ? (
          <div className="flex w-full items-center justify-between px-3 py-2.5 text-sm">
            <span className="font-medium">Receipts to check ({lists.receipts.length})</span>
            <button type="button" onClick={() => setTab("new")} className="text-brand-dark underline">
              Back to orders
            </button>
          </div>
        ) : (
          tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-current={tab === t.key ? "page" : undefined}
              onClick={() => setTab(t.key)}
              className={`flex-1 border-b-2 py-2.5 text-sm ${
                tab === t.key ? "border-brand font-medium text-ink" : "border-transparent text-muted"
              }`}
            >
              {t.label}
              {t.key !== "done" && lists[t.key].length > 0 && (
                <span
                  className={`ml-1 inline-block min-w-5 rounded-full px-1.5 text-[11px] leading-5 text-white ${
                    t.key === "new" ? "bg-brand" : "bg-muted"
                  }`}
                >
                  {lists[t.key].length}
                </span>
              )}
            </button>
          ))
        )}
      </nav>

      {list.length === 0 ? (
        <p className="px-6 py-16 text-center text-sm text-muted">{EMPTY[tab]}</p>
      ) : (
        <ul className="flex flex-col gap-2.5 px-3 pt-3">
          {list.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              now={now}
              busy={busyId === o.id}
              onOpen={() => setSelectedId(o.id)}
              onAccept={() => quick(o, () => actions.acceptOrder(o.id))}
              onReady={() => quick(o, () => actions.markReady(o.id))}
              onComplete={() => startComplete(o)}
              onReject={() => setRejecting(o)}
            />
          ))}
        </ul>
      )}

      {selected && <OrderDetail order={selected} ops={ops} onClose={() => setSelectedId(null)} />}

      {rejecting && (
        <ReasonSheet<RejectionReason>
          title={`Reject order #${rejecting.order_number}?`}
          subtitle={`${rejecting.customer_name} will see this reason.`}
          reasons={REJECTION_LABELS}
          noteLabel="Note to customer"
          notePlaceholder="Sorry, sisig just ran out. Try the adobo?"
          warning={
            rejecting.payment_method !== "cash" && rejecting.payment_status !== "unpaid" ? (
              <p className="mt-2 rounded-lg bg-warn-tint px-3 py-2 text-xs text-warn">
                Paid by {WALLET_LABEL[rejecting.payment_method]}. You&apos;ll need to refund{" "}
                {peso(rejecting.total_cents)}. It will be listed under Done until marked refunded.
              </p>
            ) : rejecting.payment_method === "cash" && rejecting.payment_status === "paid" ? (
              <p className="mt-2 rounded-lg bg-warn-tint px-3 py-2 text-xs text-warn">
                Cash was already collected. Give {peso(rejecting.total_cents)} back to the customer.
              </p>
            ) : null
          }
          confirmLabel="Reject order"
          cancelLabel="Keep order"
          onCancel={() => setRejecting(null)}
          onConfirm={async (reason, note) => {
            const err = await run(() => actions.rejectOrder(rejecting.id, reason, note));
            if (!err) {
              setRejecting(null);
              showToast(`Order #${rejecting.order_number} rejected`);
            }
            return err;
          }}
        />
      )}

      {confirm && (
        <ConfirmSheet
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.confirmLabel}
          cancelLabel={confirm.cancelLabel}
          danger={confirm.danger}
          busy={confirmBusy}
          error={confirmError}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            setConfirmBusy(true);
            const res = await confirm.run();
            setConfirmBusy(false);
            if (res.ok) {
              if (res.data) upsert(res.data);
              setConfirm(null);
            } else {
              setConfirmError(res.error);
              void refreshAll();
            }
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-20 z-[60] mx-auto w-fit max-w-[90vw] rounded-xl bg-ink px-4 py-2.5 text-sm text-cream"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

const EMPTY: Record<Tab, string> = {
  new: "No new orders. New ones appear here with a sound.",
  preparing: "Nothing being prepared.",
  ready: "Nothing waiting to be picked up or served.",
  done: "Completed, rejected and cancelled orders from today show here.",
  receipts: "All receipts are checked.",
};

export function minutesAgo(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
}

function OrderCard({
  order: o,
  now,
  busy,
  onOpen,
  onAccept,
  onReady,
  onComplete,
  onReject,
}: {
  order: StaffOrder;
  now: number;
  busy: boolean;
  onOpen: () => void;
  onAccept: () => void;
  onReady: () => void;
  onComplete: () => void;
  onReject: () => void;
}) {
  const mins = minutesAgo(o.created_at, now);
  const late = o.status === "new" && mins >= 5;

  return (
    <li
      className={`rounded-xl border bg-white text-sm ${
        o.status === "new" ? "border-line border-l-4 border-l-brand" : "border-line"
      }`}
    >
      <button type="button" onClick={onOpen} className="block w-full px-3 pt-2.5 text-left">
        <div className="flex items-center justify-between">
          <span className="text-lg font-semibold tabular-nums">#{o.order_number}</span>
          <span className={`text-xs ${late ? "font-medium text-danger" : "text-muted"}`}>
            {mins === 0 ? "just now" : `${mins} min`}
          </span>
        </div>
        <p className="flex items-center gap-1 text-ink-soft">
          {o.customer_name} ·{" "}
          {o.fulfillment === "table" ? (
            <>
              <Armchair className="size-3.5" aria-hidden /> {o.table_label}
            </>
          ) : (
            <>
              <ShoppingBag className="size-3.5" aria-hidden /> Pickup
            </>
          )}
        </p>
        <ul className="mt-1.5">
          {o.items.map((it, i) => (
            <li key={i}>
              {it.quantity} × {it.name}
              {it.note && <span className="block text-xs text-warn">“{it.note}”</span>}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between">
          <span className="flex flex-wrap gap-1">
            <PaymentChip order={o} />
            {!ACTIVE.has(o.status) && <StatusChip order={o} />}
          </span>
          <span className="font-medium tabular-nums">{peso(o.total_cents)}</span>
        </div>
        {o.status === "rejected" && o.rejection_reason && (
          <p className="mt-1 text-xs text-muted">Reason: {REJECTION_LABELS[o.rejection_reason]}</p>
        )}
      </button>
      <div className="flex gap-2 px-3 pt-2 pb-3">
        {o.status === "new" && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="h-10 flex-1 rounded-lg border border-danger/40 font-medium text-danger disabled:opacity-50"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onAccept}
              className="h-10 flex-[1.6] rounded-lg bg-brand font-medium text-white disabled:opacity-60"
            >
              {busy ? "Saving…" : "Accept"}
            </button>
          </>
        )}
        {o.status === "preparing" && (
          <button
            type="button"
            disabled={busy}
            onClick={onReady}
            className="h-10 flex-1 rounded-lg bg-brand font-medium text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : "Mark ready"}
          </button>
        )}
        {o.status === "ready" && (
          <button
            type="button"
            disabled={busy}
            onClick={onComplete}
            className="h-10 flex-1 rounded-lg bg-ok font-medium text-white disabled:opacity-60"
          >
            {o.payment_method === "cash" && o.payment_status === "unpaid"
              ? `Collect ${peso(o.total_cents)} and complete`
              : o.fulfillment === "table"
                ? "Served"
                : "Picked up"}
          </button>
        )}
        {!ACTIVE.has(o.status) && (
          <button
            type="button"
            onClick={onOpen}
            className="h-9 flex-1 rounded-lg border border-line text-ink-soft"
          >
            {o.refund_status === "owed" ? "Refund owed · open" : "Details"}
          </button>
        )}
      </div>
    </li>
  );
}

/** Two-tone chime for new orders. Browsers only allow sound after a tap. */
function useChime() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);

  const enable = useCallback(() => {
    ctxRef.current ??= new AudioContext();
    void ctxRef.current.resume();
    setEnabled(true);
    beep(ctxRef.current);
  }, []);
  const disable = useCallback(() => setEnabled(false), []);
  const play = useCallback(() => {
    if (enabled && ctxRef.current) beep(ctxRef.current);
    navigator.vibrate?.([120, 80, 120]);
  }, [enabled]);

  return useMemo(() => ({ enabled, enable, disable, play }), [enabled, enable, disable, play]);
}

function beep(ctx: AudioContext) {
  const t = ctx.currentTime;
  [880, 1320].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t + i * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.4, t + i * 0.18 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t + i * 0.18);
    osc.stop(t + i * 0.18 + 0.17);
  });
}
