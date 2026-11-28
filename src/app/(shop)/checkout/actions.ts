"use server";

import { randomUUID } from "node:crypto";
import { MAX_RECEIPT_BYTES, RECEIPT_TYPES } from "@/lib/receipts";
import { createAdminClient } from "@/lib/supabase/admin";

const RECEIPT_PATH = /^\d{4}-\d{2}-\d{2}\/[a-f0-9-]{36}\.(jpg|png|webp|heic|heif)$/;

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Gives the guest a one-time link to upload their payment screenshot into
 * the private receipts bucket. Guests can never read receipts back.
 */
export async function createReceiptUpload(input: {
  contentType: string;
  size: number;
}): Promise<Result<{ path: string; token: string }>> {
  const ext = RECEIPT_TYPES[input.contentType];
  if (!ext) return { ok: false, error: "Upload a photo or screenshot (JPG, PNG, WebP or HEIC)." };
  if (!(input.size > 0) || input.size > MAX_RECEIPT_BYTES) {
    return { ok: false, error: "That image is too big. Use a screenshot under 5 MB." };
  }

  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const path = `${day}/${randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient()
    .storage.from("receipts")
    .createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't start the upload. Try again." };
  return { ok: true, data: { path: data.path, token: data.token } };
}

export type PlaceOrderInput = {
  customerName: string;
  tableToken: string | null;
  paymentMethod: "cash" | "gcash" | "maribank";
  receiptPath: string | null;
  expectedTotalCents: number;
  items: { menuItemId: string; quantity: number; note: string }[];
};

export type PlaceOrderResult =
  | { ok: true; publicId: string; orderNumber: number }
  | { ok: false; error: string; code: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const name = String(input.customerName ?? "").trim();
  if (name.length < 1 || name.length > 40) {
    return { ok: false, code: "BAD_NAME", error: "Enter your name (up to 40 characters)." };
  }
  if (!["cash", "gcash", "maribank"].includes(input.paymentMethod)) {
    return { ok: false, code: "BAD_METHOD", error: "Choose how you'll pay." };
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) {
    return { ok: false, code: "EMPTY_ORDER", error: "Your cart is empty." };
  }
  const items = input.items.map((i) => ({
    menu_item_id: String(i.menuItemId),
    quantity: Math.trunc(Number(i.quantity)),
    note: String(i.note ?? "").slice(0, 120),
  }));
  if (items.some((i) => !UUID.test(i.menu_item_id) || !(i.quantity >= 1 && i.quantity <= 50))) {
    return { ok: false, code: "BAD_ITEMS", error: "Something in your cart isn't right. Go back to the cart and try again." };
  }

  const admin = createAdminClient();
  let receiptPath: string | null = null;
  if (input.paymentMethod !== "cash") {
    receiptPath = String(input.receiptPath ?? "");
    if (!RECEIPT_PATH.test(receiptPath)) {
      return { ok: false, code: "RECEIPT_REQUIRED", error: "Upload your payment receipt first." };
    }
    const { data: exists } = await admin.storage.from("receipts").exists(receiptPath);
    if (!exists) {
      return { ok: false, code: "RECEIPT_REQUIRED", error: "Your receipt didn't finish uploading. Upload it again." };
    }
  }

  const { data, error } = await admin.rpc("place_order", {
    p_customer_name: name,
    p_table_token: input.tableToken || null,
    p_payment_method: input.paymentMethod,
    p_receipt_path: receiptPath,
    p_items: items,
    p_expected_total_cents: Math.trunc(Number(input.expectedTotalCents)),
  });

  if (error) return friendlyError(error.message);
  const row = (data as { public_id: string; order_number: number }[] | null)?.[0];
  if (!row) return { ok: false, code: "UNKNOWN", error: "Something went wrong. Try again." };
  return { ok: true, publicId: row.public_id, orderNumber: row.order_number };
}

function friendlyError(message: string): PlaceOrderResult {
  const fail = (code: string, error: string): PlaceOrderResult => ({ ok: false, code, error });
  if (message.includes("CANTEEN_CLOSED")) return fail("CANTEEN_CLOSED", "Sorry, we just closed. Your cart is saved for next time.");
  const soldOut = message.match(/SOLD_OUT:(.+)/);
  if (soldOut) return fail("SOLD_OUT", `${soldOut[1].trim()} just sold out. Remove it from your cart and try again.`);
  if (message.includes("PRICE_CHANGED")) return fail("PRICE_CHANGED", "Some prices just changed. Check your cart for the new total before paying.");
  if (message.includes("UNKNOWN_ITEM")) return fail("UNKNOWN_ITEM", "An item in your cart is no longer on the menu. Check your cart.");
  if (message.includes("UNKNOWN_TABLE")) return fail("UNKNOWN_TABLE", "This table link isn't working. Ask the staff, or choose pickup.");
  if (message.includes("PAYMENT_METHOD_UNAVAILABLE")) return fail("PAYMENT_METHOD_UNAVAILABLE", "That payment option isn't available right now. Choose another.");
  if (message.includes("RECEIPT_REQUIRED")) return fail("RECEIPT_REQUIRED", "Upload your payment receipt first.");
  if (message.includes("orders_receipt_path_uniq")) return fail("RECEIPT_USED", "That receipt was already used for another order. Upload this order's receipt.");
  if (message.includes("TOO_MANY_ITEMS")) return fail("TOO_MANY_ITEMS", "That's a lot of different items. Split it into two orders.");
  return fail("UNKNOWN", "Something went wrong placing your order. Try again.");
}
