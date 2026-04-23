"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";
import { Button, Input, Label } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const redirectTo = search.get("redirect") ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.push(redirectTo);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" required value={email}
          onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" required value={password}
          onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </div>
      {error && <div className="text-sm text-accent-red bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-6">
            <div className="w-7 h-7 bg-ink-900 flex items-center justify-center rounded-sm">
              <div className="w-3 h-3 border-t-2 border-r-2 border-ink-50 transform rotate-45" />
            </div>
            <span className="font-serif text-xl text-ink-900">Parallel</span>
          </Link>
          <h1 className="font-serif text-4xl text-ink-900">Welcome back.</h1>
          <p className="text-ink-500 mt-2">Sign in to your account</p>
        </div>

        <div className="bg-white border border-ink-200 rounded-lg p-8">
          <Suspense fallback={<div className="h-48" />}>
            <LoginForm />
          </Suspense>
          <p className="text-center text-sm text-ink-500 mt-6">
            New to Parallel?{" "}
            <Link href="/signup" className="text-ink-900 underline underline-offset-4">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
