import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { OrdersBoard } from "@/components/staff/orders-board";
import { loadBoard } from "@/lib/staff-board";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Board />
    </Suspense>
  );
}

async function Board() {
  // Staff data is always per-request. Marking it before any Supabase call
  // keeps the auth library's own clock reads out of prerendering.
  await connection();
  const { orders, isOpen, today } = await loadBoard();
  // eslint-disable-next-line react-hooks/purity -- server component rendered once per request (see connection() above)
  const serverNow = Date.now();
  return <OrdersBoard initialOrders={orders} initialOpen={isOpen} today={today} serverNow={serverNow} />;
}

function BoardSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true" aria-label="Loading orders">
      <div className="h-12 bg-ink" />
      <div className="h-11 border-b border-line bg-white" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="mx-3 mt-3 h-36 rounded-xl border border-line bg-white" />
      ))}
    </div>
  );
}
