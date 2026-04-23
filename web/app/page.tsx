import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-ink-50 relative">
      {/* Nav */}
      <nav className="relative z-10 border-b border-ink-200 bg-ink-50/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-ink-900 flex items-center justify-center rounded-sm">
              <div className="w-3 h-3 border-t-2 border-r-2 border-ink-50 transform rotate-45" />
            </div>
            <span className="font-serif text-xl text-ink-900">Parallel</span>
          </div>
          <div className="flex items-center gap-6 text-sm">
            <Link href="/login" className="text-ink-700 hover:text-ink-900">Sign in</Link>
            <Link href="/signup" className="bg-ink-900 text-ink-50 px-4 py-2 rounded-md hover:bg-ink-800">
              Start free
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 pt-24 pb-32">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-widest text-ink-500 mb-6">
            Model risk management for modern lenders
          </p>
          <h1 className="font-serif text-6xl md:text-7xl leading-[1.05] text-ink-900 mb-8">
            Exam-ready in weeks,
            <br />
            <em className="text-ink-600">not quarters.</em>
          </h1>
          <p className="text-lg text-ink-600 max-w-2xl leading-relaxed mb-10">
            Parallel is the model governance platform built for fintech lenders, community banks,
            and sponsor banks. Upload your models — we produce SR 11-7 validation reports,
            continuous fair-lending monitoring, and regulator-ready evidence for ECOA, HMDA,
            Colorado AI Act, and the EU AI Act.
          </p>
          <div className="flex gap-4">
            <Link href="/signup"
              className="bg-ink-900 text-ink-50 px-6 py-3 rounded-md hover:bg-ink-800 text-sm font-medium">
              Start free trial
            </Link>
            <Link href="#features"
              className="border border-ink-300 text-ink-900 px-6 py-3 rounded-md hover:bg-ink-100 text-sm font-medium">
              See how it works
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="relative z-10 max-w-6xl mx-auto px-6 py-20 border-t border-ink-200">
        <div className="grid md:grid-cols-2 gap-12">
          {[
            {
              kicker: "01 — DRIFT",
              title: "Population stability, automated.",
              body: "PSI and KS on every feature. Score-distribution monitoring. Cohort-level drill-downs that match the tables your regulators already expect.",
            },
            {
              kicker: "02 — FAIR LENDING",
              title: "AIR, SMD, and BISG proxies.",
              body: "Four-fifths rule enforcement with standardized mean differences. Pre-built templates for ECOA, Reg B adverse action, HMDA, and 1071.",
            },
            {
              kicker: "03 — EXPLAINABILITY",
              title: "SHAP for every denial.",
              body: "Regulator-defensible adverse-action reasons in plain English. Per-applicant attribution that actually explains the decision.",
            },
            {
              kicker: "04 — AI ACT & LLM EVALS",
              title: "Hallucination, jailbreak, PII.",
              body: "Purpose-built evaluations for LLMs in regulated workflows. Colorado AI Act (2026) and EU AI Act conformity documentation out of the box.",
            },
          ].map((f) => (
            <div key={f.kicker} className="border-t border-ink-300 pt-6">
              <p className="text-xs tracking-widest text-ink-500 mb-2">{f.kicker}</p>
              <h3 className="font-serif text-3xl text-ink-900 mb-3">{f.title}</h3>
              <p className="text-ink-600 leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 py-20 border-t border-ink-200">
        <h2 className="font-serif text-4xl text-ink-900 mb-12 text-center">
          Priced for your stage.
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            { name: "Starter", price: "$499", rows: ["5 models", "Quarterly reports", "1 user", "Community Slack"] },
            { name: "Growth", price: "$1,999", rows: ["20 models", "Continuous monitoring", "Fair lending module", "5 users", "Email support"], featured: true },
            { name: "Enterprise", price: "Custom", rows: ["Unlimited models", "SOC 2 evidence", "SSO + audit logs", "Named CSM", "Audit-support hours"] },
          ].map((p) => (
            <div
              key={p.name}
              className={`bg-white border rounded-lg p-6 ${
                p.featured ? "border-ink-900 shadow-[0_8px_24px_rgba(26,24,20,0.08)]" : "border-ink-200"
              }`}
            >
              <h3 className="font-serif text-2xl text-ink-900">{p.name}</h3>
              <p className="mt-2">
                <span className="font-serif text-4xl text-ink-900">{p.price}</span>
                {p.price.startsWith("$") && <span className="text-ink-500 text-sm">/month</span>}
              </p>
              <ul className="mt-6 space-y-2 text-sm text-ink-700">
                {p.rows.map((r) => (
                  <li key={r} className="flex gap-2">
                    <span className="text-ink-400">—</span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative z-10 border-t border-ink-200 py-8">
        <div className="max-w-6xl mx-auto px-6 text-sm text-ink-500">
          © 2026 Parallel · Model risk management for fintech lenders
        </div>
      </footer>
    </div>
  );
}
