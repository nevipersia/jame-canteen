import Image from "next/image";
import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6 px-6 py-12">
      <Image
        src="/brand/jame-logo.svg"
        alt="J'ame, since 2014"
        width={180}
        height={112}
        priority
        unoptimized
      />
      <h1 className="text-lg font-medium">Staff sign in</h1>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
