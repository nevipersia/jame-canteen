"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, type SignInState } from "../actions";

export function LoginForm() {
  const params = useSearchParams();
  const [state, formAction, pending] = useActionState<SignInState, FormData>(
    signIn,
    {},
  );

  const error =
    state.error ??
    (params.get("error") === "not-staff"
      ? "This account isn't set up as staff."
      : undefined);

  return (
    <form action={formAction} className="flex w-full flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">Email</span>
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className="h-11 rounded-lg border border-line bg-white px-3 text-base outline-none focus:border-brand"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-11 rounded-lg border border-line bg-white px-3 text-base outline-none focus:border-brand"
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-tint px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 h-12 rounded-xl bg-brand font-medium text-white active:bg-brand-dark disabled:opacity-70"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
