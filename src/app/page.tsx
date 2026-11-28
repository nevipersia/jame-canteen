import Image from "next/image";

// Placeholder home page until the menu (phase 2) is built.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <Image
        src="/brand/jame-logo.svg"
        alt="J'ame, since 2014"
        width={240}
        height={150}
        priority
        unoptimized
      />
      <div>
        <h1 className="text-xl font-medium">Online ordering is coming soon</h1>
        <p className="mt-1 text-sm text-muted">
          Order from your table or ahead for pickup.
        </p>
      </div>
    </main>
  );
}
