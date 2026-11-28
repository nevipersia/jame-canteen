import "server-only";
import { requireStaff } from "@/lib/auth";
import { STAFF_ORDER_SELECT, toStaffOrder, type StaffOrder } from "@/lib/staff-orders";
import { createClient } from "@/lib/supabase/server";

export function manilaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

/**
 * Everything the board shows: today's orders, plus any older order that is
 * still active or still owes a refund (so nothing is forgotten overnight).
 */
export async function loadBoard(): Promise<{ orders: StaffOrder[]; isOpen: boolean; today: string }> {
  await requireStaff();
  const supabase = await createClient();
  const today = manilaToday();
  const [orders, settings] = await Promise.all([
    supabase
      .from("orders")
      .select(STAFF_ORDER_SELECT)
      .or(`business_date.eq.${today},status.in.(new,preparing,ready),refund_status.eq.owed`)
      .order("created_at", { ascending: true })
      .limit(500),
    supabase.from("settings").select("is_open").eq("id", 1).single(),
  ]);
  if (orders.error) throw new Error(`Couldn't load orders: ${orders.error.message}`);
  return {
    orders: (orders.data ?? []).map(toStaffOrder),
    isOpen: settings.data?.is_open ?? false,
    today,
  };
}
