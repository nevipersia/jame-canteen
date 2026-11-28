import "server-only";
import { requireStaff } from "@/lib/auth";
import { menuImageUrl } from "@/lib/menu";
import { createClient } from "@/lib/supabase/server";

export type AdminCategory = { id: string; name: string; sort_order: number; is_archived: boolean };
export type AdminItem = {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  image_path: string | null;
  image_url: string | null;
  is_available: boolean;
  is_archived: boolean;
  sort_order: number;
};

/** The whole menu for staff, including sold-out and archived items. */
export async function loadAdminMenu(): Promise<{ categories: AdminCategory[]; items: AdminItem[] }> {
  await requireStaff();
  const supabase = await createClient();
  const [cats, items] = await Promise.all([
    supabase.from("categories").select("id, name, sort_order, is_archived").order("sort_order").order("name"),
    supabase
      .from("menu_items")
      .select("id, category_id, name, description, price_cents, image_path, is_available, is_archived, sort_order")
      .order("sort_order")
      .order("name"),
  ]);
  if (cats.error || items.error) throw new Error("Couldn't load the menu.");
  return {
    categories: cats.data ?? [],
    items: (items.data ?? []).map((i) => ({ ...i, image_url: menuImageUrl(i.image_path) })),
  };
}
