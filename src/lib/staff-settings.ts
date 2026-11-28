import "server-only";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { supabaseUrl } from "@/lib/supabase/env";

export type WalletSettings = {
  enabled: boolean;
  qrPath: string | null;
  qrUrl: string | null;
  accountName: string;
  numberHint: string;
};

export type AdminSettings = {
  isOpen: boolean;
  pickupMessage: string;
  gcash: WalletSettings;
  maribank: WalletSettings;
};

export type AdminTable = { id: string; label: string; token: string; is_active: boolean };

const qrUrl = (path: string | null) =>
  path ? `${supabaseUrl()}/storage/v1/object/public/payment-qr/${path}` : null;

export async function loadAdminSettings(): Promise<AdminSettings> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error("Couldn't load settings.");
  return {
    isOpen: data.is_open,
    pickupMessage: data.pickup_message ?? "",
    gcash: {
      enabled: data.gcash_enabled,
      qrPath: data.gcash_qr_path,
      qrUrl: qrUrl(data.gcash_qr_path),
      accountName: data.gcash_account_name ?? "",
      numberHint: data.gcash_number_hint ?? "",
    },
    maribank: {
      enabled: data.maribank_enabled,
      qrPath: data.maribank_qr_path,
      qrUrl: qrUrl(data.maribank_qr_path),
      accountName: data.maribank_account_name ?? "",
      numberHint: data.maribank_number_hint ?? "",
    },
  };
}

export async function loadAdminTables(): Promise<AdminTable[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from("dining_tables").select("id, label, token, is_active");
  if (error) throw new Error("Couldn't load tables.");
  // Natural order: Table 2 before Table 10.
  return (data ?? []).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}
