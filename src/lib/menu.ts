import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  imageUrl: string | null;
  isAvailable: boolean;
};

export type MenuCategory = {
  id: string;
  name: string;
  items: MenuItem[];
};

export type Menu = {
  isOpen: boolean;
  pickupMessage: string | null;
  categories: MenuCategory[];
};

/** Cache tags. Staff actions call updateTag() with these after edits. */
export const MENU_TAG = "menu";
export const TABLES_TAG = "tables";

function publicClient() {
  return createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function menuImageUrl(path: string | null): string | null {
  if (!path) return null;
  return `${supabaseUrl()}/storage/v1/object/public/menu-images/${path}`;
}

/**
 * The live menu plus whether the canteen is open. Cached on the server and
 * refreshed when staff change the menu or settings (updateTag(MENU_TAG)).
 * Read with the publishable key, so RLS only exposes non-archived rows.
 */
export async function getMenu(): Promise<Menu> {
  "use cache";
  cacheLife("minutes");
  cacheTag(MENU_TAG);

  const supabase = publicClient();
  const [categories, items, settings] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name")
      .eq("is_archived", false)
      .order("sort_order")
      .order("name"),
    supabase
      .from("menu_items")
      .select("id, category_id, name, description, price_cents, image_path, is_available")
      .eq("is_archived", false)
      .order("sort_order")
      .order("name"),
    supabase.from("settings").select("is_open, pickup_message").eq("id", 1).single(),
  ]);

  const error = categories.error ?? items.error ?? settings.error;
  if (error || !categories.data || !items.data || !settings.data) {
    throw new Error(`Couldn't load the menu: ${error?.message ?? "no data"}`);
  }

  const byCategory = new Map<string, MenuItem[]>();
  for (const row of items.data) {
    const list = byCategory.get(row.category_id) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      description: row.description,
      priceCents: row.price_cents,
      imageUrl: menuImageUrl(row.image_path),
      isAvailable: row.is_available,
    });
    byCategory.set(row.category_id, list);
  }

  return {
    isOpen: settings.data.is_open,
    pickupMessage: settings.data.pickup_message,
    categories: categories.data
      .map((c) => ({ id: c.id, name: c.name, items: byCategory.get(c.id) ?? [] }))
      .filter((c) => c.items.length > 0),
  };
}

const TOKEN_PATTERN = /^[a-f0-9]{32}$/;

/** Resolves an NFC/QR table token to its label, or null if unknown or inactive. */
export async function getTableByToken(token: string): Promise<{ label: string } | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(TABLES_TAG);

  if (!TOKEN_PATTERN.test(token)) return null;

  const { data, error } = await createAdminClient().rpc("get_table_by_token", {
    p_token: token,
  });
  if (error) throw new Error(`Couldn't look up the table: ${error.message}`);
  const row = (data as { label: string }[] | null)?.[0];
  return row ? { label: row.label } : null;
}
