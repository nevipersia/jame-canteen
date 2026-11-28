import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Checkout" };

// Placeholder until phase 3 (checkout and payments).
export default function CheckoutPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="text-lg font-medium">Checkout is coming next</h1>
      <p className="text-sm text-muted">Your cart is saved on this phone.</p>
      <Link href="/cart" className="rounded-xl border border-line bg-white px-5 py-3 font-medium">
        Back to cart
      </Link>
    </main>
  );
}
