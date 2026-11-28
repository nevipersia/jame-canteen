"use client";

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Menu } from "@/lib/menu";

export type CartLine = {
  menuItemId: string;
  name: string;
  priceCents: number; // display only; the server recomputes prices
  quantity: number;
  note: string;
};

export type CartTable = { token: string; label: string };

type Stored = {
  lines: CartLine[];
  table: (CartTable & { setAt: number }) | null;
};

const STORAGE_KEY = "jame-cart-v1";
const TABLE_TTL_MS = 3 * 60 * 60 * 1000; // a table link is remembered for 3 hours
export const MAX_QTY = 50;
export const MAX_NOTE = 120;

type CartContextValue = {
  /** False until the saved cart has been read from this phone. */
  ready: boolean;
  lines: CartLine[];
  table: CartTable | null;
  count: number;
  totalCents: number;
  /** Message about items removed or changed after a menu refresh. */
  notice: string | null;
  dismissNotice: () => void;
  quantityOf: (menuItemId: string) => number;
  add: (item: { id: string; name: string; priceCents: number }) => void;
  setQuantity: (menuItemId: string, quantity: number) => void;
  setNote: (menuItemId: string, note: string) => void;
  clear: () => void;
  setTable: (table: CartTable | null) => void;
  syncWithMenu: (menu: Menu) => void;
  /** Where "back to menu" should go: the table link or the pickup menu. */
  menuHref: string;
};

const CartContext = createContext<CartContextValue | null>(null);

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lines: [], table: null };
    const parsed = JSON.parse(raw) as Stored;
    const table =
      parsed.table && Date.now() - parsed.table.setAt < TABLE_TTL_MS ? parsed.table : null;
    const lines = Array.isArray(parsed.lines)
      ? parsed.lines.filter((l) => l && typeof l.menuItemId === "string" && l.quantity > 0)
      : [];
    return { lines, table };
  } catch {
    return { lines: [], table: null };
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Stored>({ lines: [], table: null });
  const [notice, setNotice] = useState<string | null>(null);

  // Read the saved cart once on this phone. localStorage only exists in the
  // browser, so this can't happen during server rendering.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setState(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private browsing or storage full: the cart still works for this visit.
    }
  }, [ready, state]);

  const updateLines = useCallback((fn: (lines: CartLine[]) => CartLine[]) => {
    setState((s) => ({ ...s, lines: fn(s.lines) }));
  }, []);

  const add = useCallback<CartContextValue["add"]>(
    (item) =>
      updateLines((lines) => {
        const existing = lines.find((l) => l.menuItemId === item.id);
        if (existing) {
          return lines.map((l) =>
            l.menuItemId === item.id ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + 1) } : l,
          );
        }
        return [
          ...lines,
          { menuItemId: item.id, name: item.name, priceCents: item.priceCents, quantity: 1, note: "" },
        ];
      }),
    [updateLines],
  );

  const setQuantity = useCallback<CartContextValue["setQuantity"]>(
    (menuItemId, quantity) =>
      updateLines((lines) =>
        quantity <= 0
          ? lines.filter((l) => l.menuItemId !== menuItemId)
          : lines.map((l) =>
              l.menuItemId === menuItemId ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l,
            ),
      ),
    [updateLines],
  );

  const setNote = useCallback<CartContextValue["setNote"]>(
    (menuItemId, note) =>
      updateLines((lines) =>
        lines.map((l) => (l.menuItemId === menuItemId ? { ...l, note: note.slice(0, MAX_NOTE) } : l)),
      ),
    [updateLines],
  );

  const clear = useCallback(() => updateLines(() => []), [updateLines]);

  const setTable = useCallback<CartContextValue["setTable"]>((table) => {
    setState((s) => {
      if (!table) return s.table ? { ...s, table: null } : s;
      if (s.table?.token === table.token && s.table.label === table.label) return s;
      return { ...s, table: { ...table, setAt: Date.now() } };
    });
  }, []);

  const syncWithMenu = useCallback<CartContextValue["syncWithMenu"]>((menu) => {
    const items = new Map(menu.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
    setState((s) => {
      const removed: string[] = [];
      const repriced: string[] = [];
      const lines = s.lines.flatMap((l) => {
        const item = items.get(l.menuItemId);
        if (!item || !item.isAvailable) {
          removed.push(l.name);
          return [];
        }
        if (item.priceCents !== l.priceCents) repriced.push(item.name);
        return [{ ...l, name: item.name, priceCents: item.priceCents }];
      });
      if (removed.length === 0 && repriced.length === 0) return s;

      const parts: string[] = [];
      if (removed.length) parts.push(`${removed.join(", ")} ${removed.length === 1 ? "is" : "are"} no longer available and ${removed.length === 1 ? "was" : "were"} removed from your cart.`);
      if (repriced.length) parts.push(`The price of ${repriced.join(", ")} changed.`);
      setNotice(parts.join(" "));
      return { ...s, lines };
    });
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const lines = state.lines;
    return {
      ready,
      lines,
      table: state.table ? { token: state.table.token, label: state.table.label } : null,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      totalCents: lines.reduce((n, l) => n + l.quantity * l.priceCents, 0),
      notice,
      dismissNotice: () => setNotice(null),
      quantityOf: (id) => lines.find((l) => l.menuItemId === id)?.quantity ?? 0,
      add,
      setQuantity,
      setNote,
      clear,
      setTable,
      syncWithMenu,
      menuHref: state.table ? `/t/${state.table.token}` : "/",
    };
  }, [ready, state, notice, add, setQuantity, setNote, clear, setTable, syncWithMenu]);

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart() {
  const ctx = use(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
