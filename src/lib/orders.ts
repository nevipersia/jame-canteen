import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type OrderStatus = "new" | "preparing" | "ready" | "completed" | "rejected" | "cancelled";
export type PaymentStatus = "unpaid" | "pending_review" | "paid" | "problem";

export type GuestOrder = {
  public_id: string;
  order_number: number;
  customer_name: string;
  fulfillment: "pickup" | "table";
  table_label: string | null;
  total_cents: number;
  status: OrderStatus;
  payment_method: "cash" | "gcash" | "maribank";
  payment_status: PaymentStatus;
  rejection_reason: "sold_out" | "payment_problem" | "busy_or_closing" | "other" | null;
  rejection_note: string | null;
  refund_status: "none" | "owed" | "refunded";
  created_at: string;
  items: { name: string; quantity: number; unit_price_cents: number; note: string | null }[];
};

const PUBLIC_ID = /^[a-f0-9]{32}$/;

/** A guest's own order, looked up by its secret public id. Never cached. */
export async function getGuestOrder(publicId: string): Promise<GuestOrder | null> {
  if (!PUBLIC_ID.test(publicId)) return null;
  const { data, error } = await createAdminClient().rpc("get_order_for_guest", {
    p_public_id: publicId,
  });
  if (error) throw new Error(`Couldn't load the order: ${error.message}`);
  return (data as GuestOrder | null) ?? null;
}
