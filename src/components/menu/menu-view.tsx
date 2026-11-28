"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Armchair, Plus, ShoppingBag, X } from "lucide-react";
import { useCart, type CartTable } from "@/components/cart/cart-provider";
import { QtyStepper } from "@/components/menu/qty-stepper";
import { RecentOrderLink } from "@/components/order/recent-order-link";
import { peso } from "@/lib/format";
import type { Menu, MenuItem } from "@/lib/menu";

export function MenuView({ menu, table }: { menu: Menu; table: CartTable | null }) {
  const cart = useCart();
  const { ready, setTable, syncWithMenu } = cart;

  // The URL decides the order type: /t/<token> is a table, / is pickup.
  useEffect(() => {
    if (ready) setTable(table);
  }, [ready, table, setTable]);

  // Drop sold-out or removed items and pick up price changes.
  useEffect(() => {
    if (ready) syncWithMenu(menu);
  }, [ready, menu, syncWithMenu]);

  const activeId = useActiveSection(menu.categories.map((c) => c.id));

  return (
    <div className="flex flex-1 flex-col pb-28">
      <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
        <div className="flex items-center justify-between px-4 pt-3">
          <Image
            src="/brand/jame-logo.svg"
            alt="J'ame, since 2014"
            width={96}
            height={60}
            priority
            unoptimized
          />
          <div className="flex flex-col items-end gap-1 text-xs">
            {menu.isOpen ? (
              <span className="rounded-full bg-ok-tint px-2 py-0.5 text-ok">Open</span>
            ) : (
              <span className="rounded-full bg-danger-tint px-2 py-0.5 text-danger">Closed</span>
            )}
            <span className="flex items-center gap-1 text-ink-soft">
              {table ? (
                <>
                  <Armchair className="size-3.5" aria-hidden /> {table.label}
                </>
              ) : (
                <>
                  <ShoppingBag className="size-3.5" aria-hidden /> Pickup
                </>
              )}
            </span>
          </div>
        </div>
        <nav aria-label="Menu categories" className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
          {menu.categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              aria-current={activeId === c.id ? "true" : undefined}
              className={
                activeId === c.id
                  ? "shrink-0 rounded-full border border-brand bg-brand px-3 py-1 text-sm text-white"
                  : "shrink-0 rounded-full border border-line bg-white px-3 py-1 text-sm text-ink-soft"
              }
            >
              {c.name}
            </a>
          ))}
        </nav>
      </header>

      <RecentOrderLink />

      {!menu.isOpen && (
        <p className="mx-4 mt-3 rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger">
          We&apos;re closed right now. You can look at the menu, but ordering is paused.
        </p>
      )}

      {cart.notice && (
        <div role="status" className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn">
          <p className="flex-1">{cart.notice}</p>
          <button type="button" onClick={cart.dismissNotice} aria-label="Dismiss" className="p-0.5">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {menu.categories.length === 0 ? (
        <p className="px-4 py-16 text-center text-sm text-muted">The menu is being updated. Check back soon.</p>
      ) : (
        menu.categories.map((c) => (
          <section key={c.id} id={`cat-${c.id}`} data-section={c.id} className="scroll-mt-32">
            <h2 className="px-4 pt-5 pb-1 text-sm font-medium text-brand-dark">{c.name}</h2>
            <ul>
              {c.items.map((item) => (
                <ItemRow key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))
      )}

      <CartBar />
    </div>
  );
}

function ItemRow({ item }: { item: MenuItem }) {
  const cart = useCart();
  const qty = cart.quantityOf(item.id);
  const soldOut = !item.isAvailable;

  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3">
      {item.imageUrl && (
        <Image
          src={item.imageUrl}
          alt=""
          width={64}
          height={64}
          className={`size-16 shrink-0 rounded-xl object-cover ${soldOut ? "opacity-40 grayscale" : ""}`}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className={`font-medium leading-snug ${soldOut ? "text-muted" : ""}`}>{item.name}</p>
        {item.description && (
          <p className={`text-sm leading-snug ${soldOut ? "text-muted/70" : "text-muted"}`}>
            {item.description}
          </p>
        )}
        {soldOut ? (
          <p className="mt-0.5 text-sm text-danger">Sold out</p>
        ) : (
          <p className="mt-0.5 text-sm font-medium">{peso(item.priceCents)}</p>
        )}
      </div>
      {!soldOut &&
        (qty > 0 ? (
          <QtyStepper name={item.name} quantity={qty} onChange={(q) => cart.setQuantity(item.id, q)} />
        ) : (
          <button
            type="button"
            onClick={() => cart.add(item)}
            aria-label={`Add ${item.name}`}
            className="flex size-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand text-brand active:bg-brand-tint"
          >
            <Plus className="size-5" aria-hidden />
          </button>
        ))}
    </li>
  );
}

function CartBar() {
  const cart = useCart();
  if (!cart.ready || cart.count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        href="/cart"
        className="flex items-center justify-between rounded-2xl bg-brand px-4 py-3.5 text-white active:bg-brand-dark"
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="size-5" aria-hidden />
          {cart.count} {cart.count === 1 ? "item" : "items"}
        </span>
        <span className="font-medium">View cart · {peso(cart.totalCents)}</span>
      </Link>
    </div>
  );
}

/** Highlights the category chip for the section currently in view. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  const visible = useRef(new Map<string, boolean>());
  const key = ids.join(",");

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-section]"));
    const map = visible.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) map.set((e.target as HTMLElement).dataset.section!, e.isIntersecting);
        const first = sections.find((s) => map.get(s.dataset.section!));
        if (first) setActive(first.dataset.section!);
      },
      { rootMargin: "-130px 0px -55% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [key]);

  return active;
}
