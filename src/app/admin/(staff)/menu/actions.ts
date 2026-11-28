"use server";

import { updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { MENU_TAG } from "@/lib/menu";
import { loadAdminMenu, type AdminCategory, type AdminItem } from "@/lib/staff-menu";
import { createClient } from "@/lib/supabase/server";

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
type MenuData = { categories: AdminCategory[]; items: AdminItem[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_PATH = /^[0-9a-f-]{36}\.(webp|jpg|png)$/;

/** Every menu change refreshes the guest menu cache and returns fresh data. */
async function done(): Promise<Result<MenuData>> {
  updateTag(MENU_TAG);
  return { ok: true, data: await loadAdminMenu() };
}

export type ItemInput = {
  id: string | null;
  categoryId: string;
  name: string;
  description: string;
  pricePesos: string;
  imagePath: string | null;
};

export async function saveItem(input: ItemInput): Promise<Result<MenuData>> {
  await requireStaff();
  const name = input.name.trim();
  const description = input.description.trim();
  const price = Number(input.pricePesos);
  if (!name || name.length > 60) return { ok: false, error: "Enter a name (up to 60 characters)." };
  if (description.length > 200) return { ok: false, error: "Keep the description under 200 characters." };
  if (
    !Number.isFinite(price) ||
    price <= 0 ||
    price > 100000 ||
    Math.abs(Math.round(price * 100) - price * 100) > 1e-6 // at most 2 decimals
  ) {
    return { ok: false, error: "Enter a price in pesos, like 85 or 85.50." };
  }
  if (!UUID.test(input.categoryId)) return { ok: false, error: "Choose a category." };
  if (input.imagePath && !IMAGE_PATH.test(input.imagePath)) return { ok: false, error: "That photo didn't upload properly." };

  const supabase = await createClient();
  const row = {
    category_id: input.categoryId,
    name,
    description: description || null,
    price_cents: Math.round(price * 100),
    image_path: input.imagePath,
  };

  let previousImage: string | null = null;
  if (input.id) {
    const { data: before } = await supabase.from("menu_items").select("image_path").eq("id", input.id).single();
    previousImage = before?.image_path ?? null;
    const { error } = await supabase.from("menu_items").update(row).eq("id", input.id);
    if (error) return { ok: false, error: "Couldn't save the item. Try again." };
  } else {
    const { data: last } = await supabase
      .from("menu_items")
      .select("sort_order")
      .eq("category_id", input.categoryId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("menu_items").insert({ ...row, sort_order: (last?.sort_order ?? 0) + 1 });
    if (error) return { ok: false, error: "Couldn't add the item. Try again." };
  }

  // Replaced or removed photo: delete the old file so storage stays tidy.
  if (previousImage && previousImage !== input.imagePath) {
    await supabase.storage.from("menu-images").remove([previousImage]);
  }
  return done();
}

export async function setAvailable(id: string, isAvailable: boolean): Promise<Result<MenuData>> {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("menu_items").update({ is_available: isAvailable }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update. Try again." };
  return done();
}

export async function setItemArchived(id: string, archived: boolean): Promise<Result<MenuData>> {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from("menu_items").update({ is_archived: archived }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update. Try again." };
  return done();
}

export async function saveCategory(id: string | null, name: string): Promise<Result<MenuData>> {
  await requireStaff();
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40) return { ok: false, error: "Enter a category name (up to 40 characters)." };
  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("categories").update({ name: trimmed }).eq("id", id);
    if (error) return { ok: false, error: "Couldn't rename. Try again." };
  } else {
    const { data: last } = await supabase
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("categories").insert({ name: trimmed, sort_order: (last?.sort_order ?? 0) + 1 });
    if (error) return { ok: false, error: "Couldn't add the category. Try again." };
  }
  return done();
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<Result<MenuData>> {
  await requireStaff();
  const supabase = await createClient();
  if (archived) {
    const { count } = await supabase
      .from("menu_items")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id)
      .eq("is_archived", false);
    if (count) {
      return { ok: false, error: `Move or archive its ${count} ${count === 1 ? "item" : "items"} first.` };
    }
  }
  const { error } = await supabase.from("categories").update({ is_archived: archived }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update. Try again." };
  return done();
}

/** Saves a new category order (ids top to bottom). */
export async function reorderCategories(ids: string[]): Promise<Result<MenuData>> {
  await requireStaff();
  if (!ids.every((id) => UUID.test(id))) return { ok: false, error: "Couldn't reorder." };
  const supabase = await createClient();
  const results = await Promise.all(
    ids.map((id, i) => supabase.from("categories").update({ sort_order: i + 1 }).eq("id", id)),
  );
  if (results.some((r) => r.error)) return { ok: false, error: "Couldn't reorder. Try again." };
  return done();
}
