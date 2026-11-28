"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Armchair, ShoppingBag, X } from "lucide-react";
import { MAX_NOTE, useCart } from "@/components/cart/cart-provider";
import { QtyStepper } from "@/components/menu/qty-stepper";
import { peso } from "@/lib/format";
import type { Menu } from "@/lib/menu";

export function CartView({ menu }: { menu: Menu }) {
  const cart = useCart();
  const { ready, syncWithMenu } = cart;
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (ready) syncWithMenu(menu);
  }, [ready, menu, syncWithMenu]);

  if (!ready) {
    return <div className="flex-1" aria-busy="true" />;
  }

  return (
    <div className="flex flex-1 flex-col pb-32">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        <Link href={cart.menuHref} aria-label="Back to menu" className="-m-1 p-1">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="flex-1 font-medium">Your cart</h1>
        {cart.lines.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="text-sm text-danger"
          >
            Clear
          </button>
        )}
      </header>

      {cart.notice && (
        <div role="status" className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn">
          <p className="flex-1">{cart.notice}</p>
          <button type="button" onClick={cart.dismissNotice} aria-label="Dismiss" className="p-0.5">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {cart.lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <ShoppingBag className="size-10 text-sand" aria-hidden />
          <div>
            <p className="font-medium">Your cart is empty</p>
            <p className="mt-1 text-sm text-muted">Add something from the menu to get started.</p>
          </div>
          <Link href={cart.menuHref} className="rounded-xl bg-brand px-5 py-3 font-medium text-white active:bg-brand-dark">
            Browse the menu
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-2">
            {cart.lines.map((line) => (
              <li key={line.menuItemId} className="border-b border-line px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{line.name}</p>
                    <p className="text-sm text-muted">
                      {peso(line.priceCents)} each
                    </p>
                  </div>
                  <QtyStepper
                    name={line.name}
                    quantity={line.quantity}
                    size="sm"
                    onChange={(q) => cart.setQuantity(line.menuItemId, q)}
                  />
                  <p className="w-16 text-right font-medium tabular-nums">
                    {peso(line.priceCents * line.quantity)}
                  </p>
                </div>
                <label className="mt-2 block">
                  <span className="sr-only">Note for {line.name}</span>
                  <input
                    type="text"
                    value={line.note}
                    maxLength={MAX_NOTE}
                    onChange={(e) => cart.setNote(line.menuItemId, e.target.value)}
                    placeholder="Add a note, like no onions"
                    className="h-9 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none placeholder:text-muted/70 focus:border-brand"
                  />
                </label>
              </li>
            ))}
          </ul>

          <div className="mx-4 mt-4 flex items-center justify-between rounded-xl border border-line bg-white px-4 py-3 text-sm">
            <span className="flex items-center gap-2 text-ink-soft">
              {cart.table ? (
                <>
                  <Armchair className="size-4" aria-hidden /> For {cart.table.label}
                </>
              ) : (
                <>
                  <ShoppingBag className="size-4" aria-hidden /> For pickup
                </>
              )}
            </span>
            <span className="text-xs text-muted">You can change this at checkout</span>
          </div>

          <div className="mx-4 mt-4 flex items-baseline justify-between">
            <span className="text-ink-soft">Total</span>
            <span className="text-xl font-medium tabular-nums">{peso(cart.totalCents)}</span>
          </div>

          {!menu.isOpen && (
            <p className="mx-4 mt-4 rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger">
              We&apos;re closed right now, so orders can&apos;t be placed. Your cart is saved for later.
            </p>
          )}

          <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md bg-cream/95 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {menu.isOpen ? (
              <Link
                href="/checkout"
                className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3.5 font-medium text-white active:bg-brand-dark"
              >
                <span>Checkout</span>
                <span className="tabular-nums">{peso(cart.totalCents)}</span>
              </Link>
            ) : (
              <Link
                href={cart.menuHref}
                className="flex items-center justify-center rounded-2xl border border-line bg-white px-4 py-3.5 font-medium text-ink-soft"
              >
                Back to menu
              </Link>
            )}
          </div>
        </>
      )}

      {confirmClear && (
        <ConfirmSheet
          title="Clear your cart?"
          body={`This removes all ${cart.count} ${cart.count === 1 ? "item" : "items"}.`}
          confirmLabel="Clear cart"
          cancelLabel="Keep items"
          onConfirm={() => {
            cart.clear();
            setConfirmClear(false);
          }}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}

function ConfirmSheet({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md rounded-t-2xl bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-line" />
        <h2 id="confirm-title" className="font-medium">{title}</h2>
        <p className="mt-1 text-sm text-muted">{body}</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="h-11 flex-1 rounded-xl border border-line font-medium"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-11 flex-1 rounded-xl bg-danger font-medium text-white"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
