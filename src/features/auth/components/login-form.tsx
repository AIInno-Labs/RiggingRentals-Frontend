"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { login } from "@/features/auth/login";
import { Button } from "@/components/ui/button";
import { PendingLabel } from "@/components/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // A plain submit handler (not `<form action>`): React resets a form after an action
  // runs, which would wipe the email and password when sign-in fails.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await login({
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
      });

      if (!result.success) {
        setError(result.error.message);
        return;
      }

      router.replace(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <div className="w-full max-w-[440px] rounded-3xl border border-zinc-200 bg-white p-8 shadow-[0_8px_32px_rgba(17,17,17,0.06)] sm:p-10">
      <h2 className="font-display text-[36px] leading-tight font-semibold tracking-tight text-[#111111]">Sign in</h2>
      <p className="mt-4 text-[15px] text-zinc-600">Staff, workshop, finance and platform admin all sign in here.</p>
      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email" className="text-sm font-medium">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com.au"
            required
            disabled={pending}
            className="h-11 bg-white px-3.5 text-[15px]"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password" className="text-sm font-medium">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••••"
            required
            disabled={pending}
            className="h-11 bg-white px-3.5 text-[15px]"
          />
        </div>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={pending}
          className="mt-1 h-11 w-full rounded-lg bg-[#1a1a1a] text-[15px] font-semibold text-[#f5d400] hover:bg-black"
        >
          <PendingLabel pending={pending}>{pending ? "Signing in…" : "Sign in"}</PendingLabel>
        </Button>
      </form>
      <p className="mt-5 rounded-lg bg-[#fff7c2] px-4 py-3 text-[13px] text-[#111111]">
        Can&apos;t sign in? Ask your organization admin to check your user and role.
      </p>
    </div>
  );
}
