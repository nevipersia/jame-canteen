import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { MenuSkeleton } from "@/components/menu/menu-skeleton";
import { MenuView } from "@/components/menu/menu-view";
import { getMenu, getTableByToken } from "@/lib/menu";

export const metadata: Metadata = { title: "Menu" };

// Each NFC tag / QR code on a table opens /t/<token>.
export default function TableMenuPage({ params }: PageProps<"/t/[token]">) {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <TableMenu params={params} />
    </Suspense>
  );
}

async function TableMenu({ params }: { params: PageProps<"/t/[token]">["params"] }) {
  const { token } = await params;
  const [table, menu] = await Promise.all([getTableByToken(token), getMenu()]);
  if (!table) return <UnknownTable />;
  return <MenuView menu={menu} table={{ token, label: table.label }} />;
}

function UnknownTable() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-16 text-center">
      <Image src="/brand/jame-logo.svg" alt="J'ame, since 2014" width={160} height={100} unoptimized />
      <div>
        <h1 className="text-lg font-medium">This table link isn&apos;t working</h1>
        <p className="mt-1 text-sm text-muted">
          Ask the staff for help, or order for pickup instead.
        </p>
      </div>
      <Link href="/" className="rounded-xl bg-brand px-5 py-3 font-medium text-white active:bg-brand-dark">
        Order for pickup
      </Link>
    </main>
  );
}
