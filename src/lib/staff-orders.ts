import type { OrderStatus, PaymentStatus } from "@/lib/orders";

export type RejectionReason = "sold_out" | "payment_problem" | "busy_or_closing" | "other";
export type ProblemReason = "wrong_amount" | "unclear" | "duplicate" | "other";

export type StaffOrder = {
  id: string;
  order_number: number;
  business_date: string;
  customer_name: string;
  fulfillment: "pickup" | "table";
  table_label: string | null;
  status: OrderStatus;
  payment_method: "cash" | "gcash" | "maribank";
  payment_status: PaymentStatus;
  receipt_path: string | null;
  payment_reference: string | null;
  payment_problem_reason: ProblemReason | null;
  payment_problem_note: string | null;
  rejection_reason: RejectionReason | null;
  rejection_note: string | null;
  refund_status: "none" | "owed" | "refunded";
  total_cents: number;
  created_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  items: { name: string; quantity: number; note: string | null; unit_price_cents: number }[];
};

/** Columns the board needs, including the table label and items. */
export const STAFF_ORDER_SELECT = `
  id, order_number, business_date, customer_name, fulfillment, status,
  payment_method, payment_status, receipt_path, payment_reference,
  payment_problem_reason, payment_problem_note, rejection_reason, rejection_note,
  refund_status, total_cents, created_at, accepted_at, ready_at,
  dining_tables ( label ),
  order_items ( name, quantity, note, unit_price_cents, position )
`;

type Row = Omit<StaffOrder, "table_label" | "items"> & {
  dining_tables: { label: string } | null;
  order_items: (StaffOrder["items"][number] & { position: number })[];
};

export function toStaffOrder(row: unknown): StaffOrder {
  const r = row as Row;
  const { dining_tables, order_items, ...rest } = r;
  return {
    ...rest,
    table_label: dining_tables?.label ?? null,
    items: [...(order_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(({ name, quantity, note, unit_price_cents }) => ({ name, quantity, note, unit_price_cents })),
  };
}

export const REJECTION_LABELS: Record<RejectionReason, string> = {
  sold_out: "Item sold out",
  payment_problem: "Payment problem",
  busy_or_closing: "Kitchen too busy / closing",
  other: "Other",
};

export const PROBLEM_LABELS: Record<ProblemReason, string> = {
  wrong_amount: "Wrong amount",
  unclear: "Receipt unclear or not a receipt",
  duplicate: "Receipt already used",
  other: "Other",
};

export const WALLET_LABEL = { cash: "Cash", gcash: "GCash", maribank: "MariBank" } as const;

/** Receipt reference numbers: keep letters and digits only. */
export function normalizeReference(ref: string): string {
  return ref.replace(/[^0-9a-z]/gi, "").toUpperCase();
}
