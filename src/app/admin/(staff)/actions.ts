"use server";

import { updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { MENU_TAG } from "@/lib/menu";
import type { OrderStatus } from "@/lib/orders";
import { loadBoard } from "@/lib/staff-board";
import {
  normalizeReference,
  STAFF_ORDER_SELECT,
  toStaffOrder,
  type ProblemReason,
  type RejectionReason,
  type StaffOrder,
} from "@/lib/staff-orders";
import { createClient } from "@/lib/supabase/server";

export type ActionResult<T = StaffOrder> = { ok: true; data: T } | { ok: false; error: string };

const CHANGED = "This order was just changed on another screen. It has been refreshed.";

/**
 * Runs a guarded update: it only applies if the order is still in one of
 * the expected states, so two taps (or two phones) can't double-apply.
 */
async function guardedUpdate(
  id: string,
  patch: Record<string, unknown>,
  where: { status?: OrderStatus[]; payment_status?: string[]; refund_status?: string[] },
): Promise<ActionResult> {
  await requireStaff();
  const supabase = await createClient();
  let query = supabase.from("orders").update(patch).eq("id", id);
  if (where.status) query = query.in("status", where.status);
  if (where.payment_status) query = query.in("payment_status", where.payment_status);
  if (where.refund_status) query = query.in("refund_status", where.refund_status);
  const { data, error } = await query.select(STAFF_ORDER_SELECT).maybeSingle();
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data) return { ok: false, error: CHANGED };
  return { ok: true, data: toStaffOrder(data) };
}

function friendly(message: string): string {
  if (message.includes("other_reason_has_note")) return "Add a note for the customer when the reason is Other.";
  if (message.includes("problem_has_reason")) return "Choose what's wrong with the payment.";
  return "That didn't save. Check your connection and try again.";
}

/** Full reload of the board (after reconnecting or returning to the tab). */
export async function refreshBoard(): Promise<ActionResult<{ orders: StaffOrder[]; isOpen: boolean; today: string }>> {
  try {
    return { ok: true, data: await loadBoard() };
  } catch {
    return { ok: false, error: "Couldn't refresh orders." };
  }
}

export async function getOrder(id: string): Promise<ActionResult> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").select(STAFF_ORDER_SELECT).eq("id", id).maybeSingle();
  if (error || !data) return { ok: false, error: "Couldn't load that order." };
  return { ok: true, data: toStaffOrder(data) };
}

export async function acceptOrder(id: string) {
  return guardedUpdate(id, { status: "preparing" }, { status: ["new"] });
}

export async function markReady(id: string) {
  return guardedUpdate(id, { status: "ready" }, { status: ["preparing"] });
}

/** Hand the food over. For cash, `collectCash` also records the payment. */
export async function completeOrder(id: string, collectCash: boolean) {
  const patch: Record<string, unknown> = { status: "completed" };
  if (collectCash) patch.payment_status = "paid";
  return guardedUpdate(id, patch, { status: ["ready"] });
}

export async function rejectOrder(id: string, reason: RejectionReason, note: string) {
  const trimmed = note.trim().slice(0, 200);
  if (reason === "other" && !trimmed) return { ok: false as const, error: "Add a note for the customer when the reason is Other." };
  return guardedUpdate(
    id,
    { status: "rejected", rejection_reason: reason, rejection_note: trimmed || null },
    { status: ["new", "preparing"] },
  );
}

export async function markCashPaid(id: string) {
  return guardedUpdate(id, { payment_status: "paid" }, { payment_status: ["unpaid"] });
}

/** Finds another order already confirmed with this reference number. */
export async function findReference(
  method: "gcash" | "maribank",
  reference: string,
  excludeId: string,
): Promise<ActionResult<{ orderNumber: number; businessDate: string } | null>> {
  await requireStaff();
  const ref = normalizeReference(reference);
  if (!ref) return { ok: true, data: null };
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("order_number, business_date")
    .eq("payment_method", method)
    .eq("payment_reference", ref)
    .neq("id", excludeId)
    .maybeSingle();
  return { ok: true, data: data ? { orderNumber: data.order_number, businessDate: data.business_date } : null };
}

export async function confirmWalletPayment(id: string, method: "gcash" | "maribank", reference: string) {
  const ref = normalizeReference(reference);
  if (ref.length < 6 || ref.length > 30) {
    return { ok: false as const, error: "Type the reference number from the receipt (6 to 30 letters or digits)." };
  }
  const dupe = await findReference(method, ref, id);
  if (dupe.ok && dupe.data) {
    return { ok: false as const, error: `That reference number was already used on order #${dupe.data.orderNumber} (${dupe.data.businessDate}).` };
  }
  const result = await guardedUpdate(
    id,
    { payment_status: "paid", payment_reference: ref, payment_problem_reason: null, payment_problem_note: null },
    { payment_status: ["pending_review", "problem"] },
  );
  if (!result.ok && result.error.startsWith("That didn't save")) {
    // Most likely the unique index caught a duplicate at the same moment.
    return { ok: false as const, error: "That reference number was already used on another order." };
  }
  return result;
}

export async function flagPaymentProblem(id: string, reason: ProblemReason, note: string) {
  const trimmed = note.trim().slice(0, 200);
  if (reason === "other" && !trimmed) return { ok: false as const, error: "Add a short note about what's wrong." };
  return guardedUpdate(
    id,
    { payment_status: "problem", payment_problem_reason: reason, payment_problem_note: trimmed || null },
    { payment_status: ["pending_review", "paid"] },
  );
}

export async function markRefunded(id: string) {
  return guardedUpdate(id, { refund_status: "refunded" }, { refund_status: ["owed"] });
}

/** Short-lived link to view a receipt. Only staff can read the bucket. */
export async function getReceiptUrl(path: string): Promise<ActionResult<string>> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, 300);
  if (error || !data) return { ok: false, error: "Couldn't open the receipt." };
  return { ok: true, data: data.signedUrl };
}

export async function setCanteenOpen(isOpen: boolean): Promise<ActionResult<boolean>> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .update({ is_open: isOpen })
    .eq("id", 1)
    .select("is_open")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't change opening status. Try again." };
  updateTag(MENU_TAG); // guests see open/closed right away
  return { ok: true, data: data.is_open };
}
