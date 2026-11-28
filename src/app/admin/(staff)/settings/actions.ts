"use server";

import { updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { MENU_TAG, TABLES_TAG } from "@/lib/menu";
import { loadAdminSettings, loadAdminTables, type AdminSettings, type AdminTable } from "@/lib/staff-settings";
import { createClient } from "@/lib/supabase/server";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const QR_PATH = /^(gcash|maribank)-[0-9a-f-]{36}\.(png|jpg|webp)$/;

export async function savePickupMessage(message: string): Promise<Result<AdminSettings>> {
  await requireStaff();
  const trimmed = message.trim().slice(0, 160);
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update({ pickup_message: trimmed || null }).eq("id", 1);
  if (error) return { ok: false, error: "Couldn't save. Try again." };
  updateTag(MENU_TAG);
  return { ok: true, data: await loadAdminSettings() };
}

export async function saveWallet(
  method: "gcash" | "maribank",
  input: { enabled: boolean; qrPath: string | null; accountName: string; numberHint: string },
): Promise<Result<AdminSettings>> {
  await requireStaff();
  if (input.qrPath && !QR_PATH.test(input.qrPath) && !/^test-(gcash|maribank)\.png$/.test(input.qrPath)) {
    return { ok: false, error: "That QR image didn't upload properly." };
  }
  if (input.enabled && !input.qrPath) {
    return { ok: false, error: "Upload the QR code before turning this on." };
  }
  const accountName = input.accountName.trim().slice(0, 60);
  const numberHint = input.numberHint.trim().slice(0, 40);

  const supabase = await createClient();
  const { data: before } = await supabase.from("settings").select(`${method}_qr_path`).eq("id", 1).single();
  const oldPath = (before as Record<string, string | null> | null)?.[`${method}_qr_path`] ?? null;

  const { error } = await supabase
    .from("settings")
    .update({
      [`${method}_enabled`]: input.enabled,
      [`${method}_qr_path`]: input.qrPath,
      [`${method}_account_name`]: accountName || null,
      [`${method}_number_hint`]: numberHint || null,
    })
    .eq("id", 1);
  if (error) return { ok: false, error: "Couldn't save. Try again." };

  if (oldPath && oldPath !== input.qrPath) {
    await supabase.storage.from("payment-qr").remove([oldPath]);
  }
  updateTag(MENU_TAG); // checkout reads payment settings under this tag
  return { ok: true, data: await loadAdminSettings() };
}

// ---- Tables -------------------------------------------------------------

async function tablesDone(): Promise<Result<AdminTable[]>> {
  updateTag(TABLES_TAG);
  return { ok: true, data: await loadAdminTables() };
}

export async function addTable(label: string): Promise<Result<AdminTable[]>> {
  await requireStaff();
  const trimmed = label.trim();
  if (!trimmed || trimmed.length > 20) return { ok: false, error: "Enter a table name (up to 20 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.from("dining_tables").insert({ label: trimmed });
  if (error) {
    return { ok: false, error: error.code === "23505" ? `There's already a table called ${trimmed}.` : "Couldn't add the table." };
  }
  return tablesDone();
}

export async function renameTable(id: string, label: string): Promise<Result<AdminTable[]>> {
  await requireStaff();
  const trimmed = label.trim();
  if (!trimmed || trimmed.length > 20) return { ok: false, error: "Enter a table name (up to 20 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.from("dining_tables").update({ label: trimmed }).eq("id", id);
  if (error) {
    return { ok: false, error: error.code === "23505" ? `There's already a table called ${trimmed}.` : "Couldn't rename." };
  }
  return tablesDone();
}

export async function setTableActive(id: string, active: boolean): Promise<Result<AdminTable[]>> {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("dining_tables").update({ is_active: active }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update the table." };
  return tablesDone();
}

/** New link for a table. Its old QR sticker and NFC tag stop working. */
export async function regenerateTableLink(id: string): Promise<Result<AdminTable[]>> {
  await requireStaff();
  const token = crypto.randomUUID().replaceAll("-", "");
  const supabase = await createClient();
  const { error } = await supabase.from("dining_tables").update({ token }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't make a new link." };
  return tablesDone();
}
