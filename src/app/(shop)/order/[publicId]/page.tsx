import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { OrderStatus } from "@/components/order/order-status";
import { getGuestOrder } from "@/lib/orders";
import { getCheckoutSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

// The guest's order page: live status, payment state and cancel while new.
export default function OrderPage({ params }: PageProps<"/order/[publicId]">) {
  return (
    <Suspense fallback={<div className="flex-1" aria-busy="true" />}>
      <Order params={params} />
    </Suspense>
  );
}

async function Order({ params }: { params: PageProps<"/order/[publicId]">["params"] }) {
  const { publicId } = await params;
  const [order, settings] = await Promise.all([getGuestOrder(publicId), getCheckoutSettings()]);
  if (!order) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="text-lg font-medium">We couldn&apos;t find that order</h1>
        <p className="text-sm text-muted">Check the link, or ask the staff at the counter.</p>
        <Link href="/" className="rounded-xl bg-brand px-5 py-3 font-medium text-white">
          Go to the menu
        </Link>
      </main>
    );
  }
  return <OrderStatus initial={order} pickupMessage={settings.pickupMessage} />;
}
