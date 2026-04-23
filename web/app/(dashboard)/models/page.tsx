import Link from "next/link";
import { getSession } from "@/lib/session";
import { Card, CardBody, Button, Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default async function ModelsPage() {
  const { supabase, org } = await getSession();

  const { data: models } = await supabase
    .from("models")
    .select("id, name, description, tier, status, business_use, updated_at")
    .eq("organization_id", org.id)
    .order("updated_at", { ascending: false });

  return (
    <div className="max-w-6xl mx-auto p-8">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-ink-500 mb-2">Model inventory</p>
          <h1 className="font-serif text-4xl text-ink-900">Models</h1>
          <p className="text-ink-600 mt-2">All ML models under governance.</p>
        </div>
        <Link href="/models/new"><Button>+ Register model</Button></Link>
      </div>

      {!models || models.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              title="Your model inventory is empty"
              description="Register a model to start monitoring drift, fairness, and explainability."
              action={<Link href="/models/new"><Button>Register your first model</Button></Link>}
            />
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-3">
          {models.map((m) => (
            <Link key={m.id} href={`/models/${m.id}`}>
              <Card className="hover:border-ink-400 transition-colors">
                <CardBody>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-serif text-xl text-ink-900">{m.name}</h3>
                        <Badge>{m.tier.replace("_", " ").toUpperCase()}</Badge>
                        <Badge>{m.status}</Badge>
                      </div>
                      {m.business_use && (
                        <div className="text-sm text-ink-500 mb-1">{m.business_use}</div>
                      )}
                      {m.description && (
                        <p className="text-sm text-ink-700 mt-2 line-clamp-2">{m.description}</p>
                      )}
                    </div>
                    <div className="text-xs text-ink-500 ml-4 whitespace-nowrap">
                      Updated {formatDate(m.updated_at)}
                    </div>
                  </div>
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
