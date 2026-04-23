import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { SignOutButton } from "./signout-button";

const NAV_ITEMS = [
  { label: "Overview", href: "/dashboard" },
  { label: "Models", href: "/models" },
  { label: "Analyses", href: "/analyses" },
  { label: "Reports", href: "/reports" },
  { label: "AI assistant", href: "/chat" },
  { label: "Audit log", href: "/audit" },
  { label: "Settings", href: "/settings" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("memberships")
    .select("role, organizations(id, name, slug, plan)")
    .eq("user_id", user.id)
    .limit(1);

  type M = { role: string; organizations: { name: string; plan: string } };
  const m = memberships?.[0] as unknown as M | undefined;

  if (!m) {
    // No org yet — send to onboarding
    return (
      <div className="min-h-screen flex items-center justify-center">
        <form action="/api/onboarding" method="POST">
          <p>No organization found. Please complete signup.</p>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-60 border-r border-ink-200 bg-ink-50 flex flex-col">
        <div className="px-5 py-5 border-b border-ink-200">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="w-6 h-6 bg-ink-900 flex items-center justify-center rounded-sm">
              <div className="w-2.5 h-2.5 border-t-2 border-r-2 border-ink-50 transform rotate-45" />
            </div>
            <span className="font-serif text-lg text-ink-900">Parallel</span>
          </Link>
        </div>
        <div className="px-3 py-3 border-b border-ink-200">
          <div className="text-xs text-ink-500 uppercase tracking-wider px-2 mb-1">Organization</div>
          <div className="px-2 py-1.5">
            <div className="text-sm font-medium text-ink-900 truncate">{m.organizations.name}</div>
            <div className="text-xs text-ink-500 capitalize">{m.organizations.plan} plan</div>
          </div>
        </div>
        <nav className="flex-1 py-3">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center px-5 py-2 text-sm text-ink-700 hover:bg-ink-100 hover:text-ink-900 transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="p-3 border-t border-ink-200">
          <div className="px-2 py-1">
            <div className="text-xs text-ink-500 truncate">{user.email}</div>
            <div className="text-xs text-ink-400 capitalize">{m.role}</div>
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
