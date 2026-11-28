import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, Receipt, TriangleAlert } from "lucide-react";
import { StaffHeader } from "@/components/staff/staff-nav";
import { peso } from "@/lib/format";
import { manilaToday } from "@/lib/staff-board";
import { loadDaySummary, type DaySummary } from "@/lib/staff-summary";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage({ searchParams }: PageProps<"/admin/today">) {
  return (
    <>
      <StaffHeader title="Day summary" />
      <Suspense fallback={<p className="px-4 py-10 text-center text-sm text-muted">Adding it up…</p>}>
        <Summary searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function shift(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function Summary({ searchParams }: { searchParams: PageProps<"/admin/today">["searchParams"] }) {
  await connection();
  const today = manilaToday();
  const raw = (await searchParams).date;
  const date = typeof raw === "string" && DATE.test(raw) && raw <= today ? raw : today;
  const s = await loadDaySummary(date);
  return <SummaryView s={s} isToday={date === today} prev={shift(date, -1)} next={shift(date, 1)} />;
}

function SummaryView({ s, isToday, prev, next }: { s: DaySummary; isToday: boolean; prev: string; next: string }) {
  const label = new Date(`${s.date}T00:00:00Z`).toLocaleDateString("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-3 px-3 py-3 pb-6">
      <div className="flex items-center justify-between rounded-xl border border-line bg-white px-2 py-1.5">
        <Link href={`/admin/today?date=${prev}`} aria-label="Previous day" className="p-1.5 text-ink-soft">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span className="font-medium">{isToday ? `Today · ${label}` : label}</span>
        {isToday ? (
          <span className="size-8" />
        ) : (
          <Link href={`/admin/today?date=${next}`} aria-label="Next day" className="p-1.5 text-ink-soft">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        )}
      </div>

      <div className="rounded-xl bg-ink px-4 py-3 text-cream">
        <p className="text-xs text-sand">Money received</p>
        <p className="text-3xl font-semibold tabular-nums">{peso(s.received.total)}</p>
        <p className="mt-0.5 text-xs text-sand">Paid orders, minus refunds</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Tile label="Cash" value={peso(s.received.cash)} sub={plural(s.receivedCount.cash, "order")} />
        <Tile label="GCash" value={peso(s.received.gcash)} sub={plural(s.receivedCount.gcash, "order")} />
        <Tile label="MariBank" value={peso(s.received.maribank)} sub={plural(s.receivedCount.maribank, "order")} />
      </div>

      {(s.receiptsToCheck > 0 || s.refundsOwed.count > 0 || s.unpaidCashActive > 0 || s.active > 0) && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-warn-tint px-3 py-2.5 text-sm text-warn">
          <p className="flex items-center gap-1.5 font-medium">
            <TriangleAlert className="size-4" aria-hidden /> Before closing up
          </p>
          {s.active > 0 && <p>{s.active} {s.active === 1 ? "order is" : "orders are"} still open on the board.</p>}
          {s.receiptsToCheck > 0 && (
            <p>
              {s.receiptsToCheck} {s.receiptsToCheck === 1 ? "receipt" : "receipts"} not confirmed yet.
            </p>
          )}
          {s.unpaidCashActive > 0 && <p>{s.unpaidCashActive} cash {s.unpaidCashActive === 1 ? "order" : "orders"} not paid yet.</p>}
          {s.refundsOwed.count > 0 && (
            <p>
              {s.refundsOwed.count} {s.refundsOwed.count === 1 ? "refund" : "refunds"} owed · {peso(s.refundsOwed.cents)}
            </p>
          )}
          {isToday && (
            <Link href="/admin" className="mt-0.5 font-medium underline">
              Go to orders
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Tile label="Orders placed" value={String(s.placed)} />
        <Tile label="Completed" value={String(s.completed)} />
        <Tile label="Rejected" value={String(s.rejected)} />
        <Tile label="Cancelled by guests" value={String(s.cancelled)} />
      </div>

      {s.refunded.count > 0 && (
        <p className="flex items-center gap-1.5 px-1 text-sm text-ink-soft">
          <Receipt className="size-4" aria-hidden /> Refunded: {s.refunded.count} · {peso(s.refunded.cents)}
        </p>
      )}

      <section className="rounded-xl border border-line bg-white px-3 py-2.5">
        <h2 className="mb-1.5 text-xs font-medium tracking-wide text-muted uppercase">Most ordered</h2>
        {s.topItems.length === 0 ? (
          <p className="text-sm text-muted">No orders yet.</p>
        ) : (
          <ol className="text-sm">
            {s.topItems.map((it) => (
              <li key={it.name} className="flex justify-between border-b border-line py-1 last:border-0">
                <span>{it.name}</span>
                <span className="font-medium tabular-nums">{it.quantity}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </div>
  );
}
