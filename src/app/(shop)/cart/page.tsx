import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { getMenu } from "@/lib/menu";

export const metadata: Metadata = { title: "Your cart" };

export default async function CartPage() {
  const menu = await getMenu();
  return <CartView menu={menu} />;
}
