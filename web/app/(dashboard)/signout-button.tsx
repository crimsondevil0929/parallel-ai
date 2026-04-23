"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        router.push("/login");
        router.refresh();
      }}
      className="w-full mt-2 text-left px-2 py-1.5 text-xs text-ink-500 hover:text-ink-900 transition-colors"
    >
      Sign out →
    </button>
  );
}
