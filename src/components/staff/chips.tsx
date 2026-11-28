import { Banknote, Check, Clock, TriangleAlert } from "lucide-react";
import { WALLET_LABEL, type StaffOrder } from "@/lib/staff-orders";

const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] whitespace-nowrap";

export function PaymentChip({ order: o }: { order: StaffOrder }) {
  const wallet = WALLET_LABEL[o.payment_method];
  if (o.refund_status === "owed") {
    return <span className={`${base} bg-danger-tint text-danger`}><TriangleAlert className="size-3" aria-hidden /> Refund owed</span>;
  }
  if (o.refund_status === "refunded") {
    return <span className={`${base} bg-sand text-ink-soft`}>Refunded</span>;
  }
  switch (o.payment_status) {
    case "paid":
      return <span className={`${base} bg-ok-tint text-ok`}><Check className="size-3" aria-hidden /> {wallet} · paid</span>;
    case "pending_review":
      return <span className={`${base} bg-warn-tint text-warn`}><Clock className="size-3" aria-hidden /> {wallet} · check receipt</span>;
    case "problem":
      return <span className={`${base} bg-danger-tint text-danger`}><TriangleAlert className="size-3" aria-hidden /> {wallet} · problem</span>;
    default:
      return <span className={`${base} bg-sand text-ink-soft`}><Banknote className="size-3" aria-hidden /> Cash · unpaid</span>;
  }
}

export function StatusChip({ order: o }: { order: StaffOrder }) {
  const map = {
    new: ["New", "bg-brand-tint text-brand-dark"],
    preparing: ["Preparing", "bg-brand text-white"],
    ready: ["Ready", "bg-ok text-white"],
    completed: ["Completed", "bg-ok-tint text-ok"],
    rejected: ["Rejected", "bg-danger-tint text-danger"],
    cancelled: ["Cancelled by customer", "bg-sand text-ink-soft"],
  } as const;
  const [label, cls] = map[o.status];
  return <span className={`${base} ${cls}`}>{label}</span>;
}
