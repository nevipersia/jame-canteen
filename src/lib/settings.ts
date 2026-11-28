import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { MENU_TAG } from "@/lib/menu";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

export type EWallet = "gcash" | "maribank";

export type WalletOption = {
  method: EWallet;
  label: string;
  qrUrl: string;
  accountName: string | null;
  numberHint: string | null;
};

export type CheckoutSettings = {
  isOpen: boolean;
  pickupMessage: string | null;
  /** Only wallets that are switched on and have a QR image uploaded. */
  wallets: WalletOption[];
};

function qrUrl(path: string | null): string | null {
  return path ? `${supabaseUrl()}/storage/v1/object/public/payment-qr/${path}` : null;
}

/** Payment options for checkout. Shares the menu cache tag with settings. */
export async function getCheckoutSettings(): Promise<CheckoutSettings> {
  "use cache";
  cacheLife("minutes");
  cacheTag(MENU_TAG);

  const supabase = createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase
    .from("settings")
    .select(
      "is_open, pickup_message, gcash_enabled, gcash_qr_path, gcash_account_name, gcash_number_hint, maribank_enabled, maribank_qr_path, maribank_account_name, maribank_number_hint",
    )
    .eq("id", 1)
    .single();
  if (error || !data) throw new Error(`Couldn't load settings: ${error?.message ?? "no data"}`);

  const wallets: WalletOption[] = [];
  const gcashQr = qrUrl(data.gcash_qr_path);
  if (data.gcash_enabled && gcashQr) {
    wallets.push({
      method: "gcash",
      label: "GCash",
      qrUrl: gcashQr,
      accountName: data.gcash_account_name,
      numberHint: data.gcash_number_hint,
    });
  }
  const mariQr = qrUrl(data.maribank_qr_path);
  if (data.maribank_enabled && mariQr) {
    wallets.push({
      method: "maribank",
      label: "MariBank",
      qrUrl: mariQr,
      accountName: data.maribank_account_name,
      numberHint: data.maribank_number_hint,
    });
  }

  return { isOpen: data.is_open, pickupMessage: data.pickup_message, wallets };
}
