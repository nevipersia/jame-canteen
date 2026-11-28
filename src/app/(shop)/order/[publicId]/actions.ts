"use server";

import { getGuestOrder, type GuestOrder } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Re-reads the guest's own order (fallback when live updates were missed). */
export async function refreshGuestOrder(publicId: string): Promise<Result<GuestOrder>> {
  try {
    const order = await getGuestOrder(publicId);
    return order ? { ok: true, data: order } : { ok: false, error: "Order not found." };
  } catch {
    return { ok: false, error: "Couldn't refresh your order." };
  }
}

/** Guests may cancel only while the order is still new (not yet accepted). */
export async function cancelGuestOrder(publicId: string): Promise<Result<GuestOrder>> {
  const { error } = await createAdminClient().rpc("cancel_order_as_guest", { p_public_id: publicId });
  if (error) {
    return {
      ok: false,
      error: error.message.includes("PAYMENT_PROBLEM")
        ? "There's a problem with your payment, so this order can't be cancelled here. Please see the counter."
        : error.message.includes("CANNOT_CANCEL")
          ? "The kitchen already accepted your order, so it can't be cancelled here. Please ask at the counter."
          : "Couldn't cancel. Check your connection and try again.",
    };
  }
  return refreshGuestOrder(publicId);
}

/** Status of the guest's recent orders on this phone, newest first, for the menu banner. */
export async function getRecentOrderStatuses(
  publicIds: string[],
): Promise<{ publicId: string; status: GuestOrder["status"] }[]> {
  const ids = publicIds.slice(0, 5);
  const results = await Promise.all(
    ids.map(async (publicId) => {
      try {
        const order = await getGuestOrder(publicId);
        return order ? { publicId, status: order.status } : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter((r) => r !== null);
}
