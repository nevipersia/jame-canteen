"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing, ChevronRight, Receipt } from "lucide-react";
import { getRecentOrderStatuses } from "@/app/(shop)/order/[publicId]/actions";

const ORDERS_KEY = "jame-orders";
const RECENT_MS = 6 * 60 * 60 * 1000;
const OPEN = new Set(["new", "preparing", "ready"]);

type Saved = { publicId: string; orderNumber: number; at: number };
type Open = Saved & { ready: boolean };

/** "Your order #12 · View status" for an order on this phone that isn't finished yet. */
export function RecentOrderLink() {
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    let cancelled = false;
    let recent: Saved[] = [];
    try {
      const list = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]") as Saved[];
      recent = list.filter((o) => o && Date.now() - o.at < RECENT_MS && /^[a-f0-9]{32}$/.test(o.publicId));
    } catch {}
    if (recent.length === 0) return;

    getRecentOrderStatuses(recent.map((o) => o.publicId))
      .then((statuses) => {
        if (cancelled) return;
        const byId = new Map(statuses.map((s) => [s.publicId, s.status]));
        const first = recent.find((o) => OPEN.has(byId.get(o.publicId) ?? ""));
        setOpen(first ? { ...first, ready: byId.get(first.publicId) === "ready" } : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!open) return null;
  return (
    <Link
      href={`/order/${open.publicId}`}
      className={`mx-4 mt-3 flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${
        open.ready ? "border-ok bg-ok-tint text-ok" : "border-brand/40 bg-brand-tint text-brand-dark"
      }`}
    >
      <span className="flex items-center gap-2">
        {open.ready ? <BellRing className="size-4" aria-hidden /> : <Receipt className="size-4" aria-hidden />}
        {open.ready ? `Order #${open.orderNumber} is ready` : `Your order #${open.orderNumber}`}
      </span>
      <span className="flex items-center gap-0.5 font-medium">
        View status <ChevronRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
