"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_QTY } from "@/components/cart/cart-provider";

export function QtyStepper({
  name,
  quantity,
  onChange,
  size = "md",
}: {
  name: string;
  quantity: number;
  onChange: (quantity: number) => void;
  size?: "md" | "sm";
}) {
  const btn =
    size === "sm"
      ? "size-8"
      : "size-9";
  return (
    <div className="flex items-center gap-1 rounded-full bg-brand-tint p-0.5">
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`}
        className={`${btn} flex items-center justify-center rounded-full bg-white text-brand-dark active:bg-sand`}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="min-w-6 text-center text-sm font-medium tabular-nums" aria-live="polite">
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= MAX_QTY}
        aria-label={`One more ${name}`}
        className={`${btn} flex items-center justify-center rounded-full bg-brand text-white active:bg-brand-dark disabled:opacity-50`}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
