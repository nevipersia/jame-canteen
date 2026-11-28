"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumn, ListChecks, Settings, UtensilsCrossed } from "lucide-react";

const LINKS = [
  { href: "/admin", label: "Orders", icon: ListChecks },
  { href: "/admin/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/admin/today", label: "Today", icon: ChartColumn },
  { href: "/admin/settings", label: "Settings", icon: Settings },
] as const;

export function StaffNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Staff"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-md border-t border-line bg-white pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${
              active ? "text-brand-dark" : "text-muted"
            }`}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Dark header used on every staff page except the orders board. */
export function StaffHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between bg-ink px-4 py-3 text-cream print:hidden">
      <h1 className="font-medium">{title}</h1>
      {action}
    </header>
  );
}
