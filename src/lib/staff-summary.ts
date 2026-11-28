import "server-only";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type DaySummary = {
  date: string;
  placed: number;
  completed: number;
  active: number;
  rejected: number;
  cancelled: number;
  received: { cash: number; gcash: number; maribank: number; total: number };
  receivedCount: { cash: number; gcash: number; maribank: number };
  unpaidCashActive: number;
  receiptsToCheck: number;
  refundsOwed: { count: number; cents: number };
  refunded: { count: number; cents: number };
  topItems: { name: string; quantity: number }[];
};

type Row = {
  status: string;
  payment_method: "cash" | "gcash" | "maribank";
  payment_status: string;
  refund_status: string;
  total_cents: number;
  order_items: { name: string; quantity: number }[];
};

/** End-of-day numbers for one Manila business day. */
export async function loadDaySummary(date: string): Promise<DaySummary> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("status, payment_method, payment_status, refund_status, total_cents, order_items ( name, quantity )")
    .eq("business_date", date)
    .limit(2000);
  if (error) throw new Error("Couldn't load the summary.");
  const rows = (data ?? []) as Row[];

  const s: DaySummary = {
    date,
    placed: rows.length,
    completed: 0,
    active: 0,
    rejected: 0,
    cancelled: 0,
    received: { cash: 0, gcash: 0, maribank: 0, total: 0 },
    receivedCount: { cash: 0, gcash: 0, maribank: 0 },
    unpaidCashActive: 0,
    receiptsToCheck: 0,
    refundsOwed: { count: 0, cents: 0 },
    refunded: { count: 0, cents: 0 },
    topItems: [],
  };
  const items = new Map<string, number>();

  for (const o of rows) {
    const served = o.status !== "rejected" && o.status !== "cancelled";
    if (o.status === "completed") s.completed++;
    else if (o.status === "rejected") s.rejected++;
    else if (o.status === "cancelled") s.cancelled++;
    else s.active++;

    // Money kept: paid and not refunded.
    if (o.payment_status === "paid" && o.refund_status !== "refunded" && o.refund_status !== "owed") {
      s.received[o.payment_method] += o.total_cents;
      s.receivedCount[o.payment_method]++;
      s.received.total += o.total_cents;
    }
    if (served && o.payment_method === "cash" && o.payment_status === "unpaid") s.unpaidCashActive++;
    if (served && o.payment_method !== "cash" && (o.payment_status === "pending_review" || o.payment_status === "problem")) {
      s.receiptsToCheck++;
    }
    if (o.refund_status === "owed") {
      s.refundsOwed.count++;
      s.refundsOwed.cents += o.total_cents;
    }
    if (o.refund_status === "refunded") {
      s.refunded.count++;
      s.refunded.cents += o.total_cents;
    }
    if (served) for (const it of o.order_items) items.set(it.name, (items.get(it.name) ?? 0) + it.quantity);
  }

  s.topItems = [...items.entries()]
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 8);
  return s;
}
