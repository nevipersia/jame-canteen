import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { getMenu } from "@/lib/menu";
import { getCheckoutSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const [menu, settings] = await Promise.all([getMenu(), getCheckoutSettings()]);
  return <CheckoutView menu={menu} settings={settings} />;
}
