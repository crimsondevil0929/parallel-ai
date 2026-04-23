"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";
import { Button, Input, Label } from "@/components/ui";

export default function SignupPage() {
  const router = useRouter();
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();

    // 1. Sign up
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${location.origin}/dashboard` },
    });

    if (signUpError) {
      setLoading(false);
      setError(signUpError.message);
      return;
    }

    // 2. If email confirmation is disabled, the user is already authenticated.
    //    Create the org + membership via API route (server-side, to use service role).
    if (signUpData.session) {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgName }),
      });
      if (!res.ok) {
        setLoading(false);
        setError("Failed to provision organization");
        return;
      }
      router.push("/dashboard");
      router.refresh();
      return;
    }

    // 3. Email confirmation is enabled — show a message.
    setLoading(false);
    setError("Check your email to confirm your account, then sign in.");
  }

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
          <h1 className="font-serif text-4xl text-ink-900">Start free.</h1>
          <p className="text-ink-500 mt-2">Up to 5 models. No credit card.</p>
        </div>

        <div className="bg-white border border-ink-200 rounded-lg p-8">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="orgName">Organization name</Label>
              <Input id="orgName" required value={orgName}
                onChange={(e) => setOrgName(e.target.value)} placeholder="Acme Lending" />
            </div>
            <div>
              <Label htmlFor="email">Work email</Label>
              <Input id="email" type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required minLength={8} value={password}
                onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <p className="text-xs text-ink-500 mt-1">At least 8 characters</p>
            </div>
            {error && <div className="text-sm text-accent-red bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Creating account…" : "Create account"}
            </Button>
          </form>
          <p className="text-center text-sm text-ink-500 mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-ink-900 underline underline-offset-4">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
