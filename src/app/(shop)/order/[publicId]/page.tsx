import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { Armchair, Banknote, Check, Clock, ShoppingBag } from "lucide-react";
import { peso } from "@/lib/format";
import { getGuestOrder, type GuestOrder } from "@/lib/orders";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

// Order confirmation. Live status updates and cancelling come in phase 5.
export default function OrderPage({ params }: PageProps<"/order/[publicId]">) {
  return (
    <Suspense fallback={<div className="flex-1" aria-busy="true" />}>
      <Order params={params} />
    </Suspense>
  );
}

async function Order({ params }: { params: PageProps<"/order/[publicId]">["params"] }) {
  const { publicId } = await params;
  const order = await getGuestOrder(publicId);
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
  return <OrderSummary order={order} />;
}

function OrderSummary({ order }: { order: GuestOrder }) {
  const isWallet = order.payment_method !== "cash";
  const wallet = order.payment_method === "gcash" ? "GCash" : "MariBank";

  return (
    <main className="flex flex-1 flex-col pb-8">
      <div className="border-b border-line bg-white px-4 pt-8 pb-5 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-ok-tint text-ok">
          <Check className="size-6" aria-hidden />
        </div>
        <p className="mt-3 text-sm text-muted">Order number</p>
        <p className="text-5xl font-semibold text-brand tabular-nums">#{order.order_number}</p>
        <p className="mt-1 flex items-center justify-center gap-1.5 text-sm">
          {order.customer_name} ·
          {order.fulfillment === "table" ? (
            <>
              <Armchair className="size-4" aria-hidden /> {order.table_label}
            </>
          ) : (
            <>
              <ShoppingBag className="size-4" aria-hidden /> Pickup
            </>
          )}
        </p>
      </div>

      <div className="mx-4 mt-4">
        {isWallet ? (
          <p className="flex items-start gap-2 rounded-xl bg-warn-tint px-3 py-2.5 text-sm text-warn">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Order placed. Staff will check your {wallet} receipt for {peso(order.total_cents)} while the kitchen
              gets started.
            </span>
          </p>
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-warn-tint px-3 py-2.5 text-sm text-warn">
            <Banknote className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Pay <strong className="font-semibold">{peso(order.total_cents)}</strong> in cash at the counter.
              Show this order number.
            </span>
          </p>
        )}
      </div>

      <section className="mx-4 mt-4 rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
        {order.items.map((item, i) => (
          <div key={i} className="flex justify-between gap-3 py-0.5">
            <span>
              {item.quantity} × {item.name}
              {item.note && <span className="block text-xs text-muted">“{item.note}”</span>}
            </span>
            <span className="tabular-nums">{peso(item.unit_price_cents * item.quantity)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t border-dashed border-line pt-2 font-medium">
          <span>Total</span>
          <span className="tabular-nums">{peso(order.total_cents)}</span>
        </div>
      </section>

      <p className="mx-4 mt-4 text-center text-xs text-muted">
        Keep this page open. Live updates on your order are coming soon.
      </p>

      <Link
        href="/"
        className="mx-4 mt-6 rounded-xl border border-line bg-white py-3 text-center text-sm font-medium text-brand-dark"
      >
        Order more
      </Link>
    </main>
  );
}
