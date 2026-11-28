"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Receipt } from "lucide-react";

const ORDERS_KEY = "jame-orders";
const RECENT_MS = 6 * 60 * 60 * 1000;

type Saved = { publicId: string; orderNumber: number; at: number };

/** "Your order #12 · View status" for orders placed on this phone today. */
export function RecentOrderLink() {
  const [recent, setRecent] = useState<Saved | null>(null);

  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]") as Saved[];
      const latest = list.find((o) => o && Date.now() - o.at < RECENT_MS && /^[a-f0-9]{32}$/.test(o.publicId));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this phone's storage
      if (latest) setRecent(latest);
    } catch {}
  }, []);

  if (!recent) return null;
  return (
    <Link
      href={`/order/${recent.publicId}`}
      className="mx-4 mt-3 flex items-center justify-between rounded-xl border border-brand/40 bg-brand-tint px-3 py-2 text-sm text-brand-dark"
    >
      <span className="flex items-center gap-2">
        <Receipt className="size-4" aria-hidden />
        Your order #{recent.orderNumber}
      </span>
      <span className="flex items-center gap-0.5 font-medium">
        View status <ChevronRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
