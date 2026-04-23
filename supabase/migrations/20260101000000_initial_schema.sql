-- Parallel AI: Initial schema
-- Multi-tenant model risk management platform for fintech lenders
-- All tenant data is isolated via Row Level Security (RLS)

-- =============================================================================
-- EXTENSIONS
-- =============================================================================
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- =============================================================================
-- ORGANIZATIONS (TENANTS)
-- =============================================================================
create table organizations (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text not null unique,
  plan text not null default 'starter' check (plan in ('starter', 'growth', 'enterprise')),
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index organizations_slug_idx on organizations (slug);

-- =============================================================================
-- USERS & MEMBERSHIPS
-- =============================================================================
-- Supabase manages auth.users. We mirror needed data in `profiles`.
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index memberships_user_idx on memberships (user_id);
create index memberships_org_idx on memberships (organization_id);

-- =============================================================================
-- MODELS (the core entity — each row is an ML model under governance)
-- =============================================================================
create table models (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  description text,
  -- SR 11-7 tiering (Tier 1 = material impact, strictest validation)
  tier text not null default 'tier_2' check (tier in ('tier_1', 'tier_2', 'tier_3')),
  model_type text not null default 'classification' check (
    model_type in ('classification', 'regression', 'llm', 'ranking', 'clustering')
  ),
  business_use text, -- e.g., "Credit underwriting", "Fraud detection", "Adverse action"
  owner_name text,   -- the person responsible at the customer bank
  owner_email text,
  status text not null default 'development' check (
    status in ('development', 'validation', 'production', 'retired')
  ),
  -- Compliance regimes this model must satisfy (e.g., ['ECOA', 'FCRA', 'Reg B', 'Colorado AI Act'])
  compliance_regimes text[] default array[]::text[],
  -- Protected attributes to monitor (e.g., ['race', 'gender', 'age'])
  protected_attributes text[] default array[]::text[],
  -- The positive outcome label (e.g., 'approved', 'paid') for fairness calcs
  favorable_outcome text default 'approved',
  threshold numeric default 0.5,
  feature_names text[] default array[]::text[],
  metadata jsonb default '{}'::jsonb,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index models_org_idx on models (organization_id);
create index models_status_idx on models (status);
create index models_tier_idx on models (tier);

-- =============================================================================
-- DATASETS (uploaded training / scoring / predictions data)
-- =============================================================================
create table datasets (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  model_id uuid not null references models (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('training', 'validation', 'scoring', 'baseline', 'current')),
  -- File info: we upload to Supabase Storage and store the key
  storage_path text,
  file_size_bytes bigint,
  row_count integer,
  column_count integer,
  -- Column schema stored as JSON: [{"name": "age", "dtype": "int", "role": "feature"}, ...]
  schema_json jsonb default '[]'::jsonb,
  -- Quick stats for display without re-reading file
  summary_stats jsonb default '{}'::jsonb,
  uploaded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index datasets_model_idx on datasets (model_id);
create index datasets_org_idx on datasets (organization_id);

-- =============================================================================
-- ANALYSES (the outputs of drift / fairness / explainability jobs)
-- =============================================================================
create table analyses (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  model_id uuid not null references models (id) on delete cascade,
  analysis_type text not null check (
    analysis_type in ('drift', 'fairness', 'explainability', 'llm_eval', 'performance')
  ),
  status text not null default 'pending' check (
    status in ('pending', 'running', 'completed', 'failed')
  ),
  -- Inputs: which datasets were used
  baseline_dataset_id uuid references datasets (id),
  current_dataset_id uuid references datasets (id),
  -- Results (structured output from the analytics API)
  results jsonb default '{}'::jsonb,
  -- Overall verdict for this run — used for dashboards
  verdict text check (verdict in ('pass', 'warn', 'fail', null)),
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create index analyses_model_idx on analyses (model_id);
create index analyses_type_idx on analyses (analysis_type);
create index analyses_status_idx on analyses (status);

-- =============================================================================
-- REPORTS (generated SR 11-7 / fair lending / quarterly reports)
-- =============================================================================
create table reports (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  model_id uuid references models (id) on delete cascade,
  report_type text not null check (
    report_type in ('sr_11_7_validation', 'fair_lending_quarterly', 'adverse_action', 'model_inventory', 'ai_act_conformity')
  ),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'final', 'archived')),
  -- The actual rendered content (markdown for now; HTML / PDF are derived)
  content_markdown text,
  storage_path text, -- optional: a PDF upload path
  period_start date,
  period_end date,
  generated_by uuid references auth.users (id),
  generated_at timestamptz not null default now()
);

create index reports_model_idx on reports (model_id);
create index reports_type_idx on reports (report_type);

-- =============================================================================
-- AUDIT LOG (SR 11-7 requires full traceability)
-- =============================================================================
create table audit_logs (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid references auth.users (id),
  user_email text, -- denormalized so log survives user deletion
  action text not null, -- e.g., 'model.create', 'dataset.upload', 'report.generate'
  entity_type text not null, -- 'model' | 'dataset' | 'analysis' | 'report' | 'member'
  entity_id uuid,
  -- Before / after snapshot for critical changes
  changes jsonb default '{}'::jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index audit_logs_org_idx on audit_logs (organization_id, created_at desc);
create index audit_logs_entity_idx on audit_logs (entity_type, entity_id);

-- =============================================================================
-- AI AGENT CHAT (for the "regulator-ready" Q&A assistant)
-- =============================================================================
create table chat_sessions (
  id uuid primary key default uuid_generate_v4(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid references auth.users (id),
  title text not null default 'New conversation',
  model_id uuid references models (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table chat_messages (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references chat_sessions (id) on delete cascade,
  organization_id uuid not null references organizations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  metadata jsonb default '{}'::jsonb, -- tool calls, citations, token counts
  created_at timestamptz not null default now()
);

create index chat_messages_session_idx on chat_messages (session_id, created_at);

-- =============================================================================
-- KNOWLEDGE BASE (for RAG over regulatory text)
-- =============================================================================
create table kb_documents (
  id uuid primary key default uuid_generate_v4(),
  regime text not null, -- 'SR_11_7', 'ECOA', 'Colorado_AI_Act', etc.
  title text not null,
  source_url text,
  chunk_text text not null,
  chunk_index integer not null,
  embedding vector(1536), -- OpenAI text-embedding-3-small dim
  created_at timestamptz not null default now()
);

create index kb_documents_regime_idx on kb_documents (regime);
create index kb_documents_embedding_idx on kb_documents
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- =============================================================================
-- ROW LEVEL SECURITY (critical — tenant isolation at DB level)
-- =============================================================================
alter table organizations enable row level security;
alter table profiles enable row level security;
alter table memberships enable row level security;
alter table models enable row level security;
alter table datasets enable row level security;
alter table analyses enable row level security;
alter table reports enable row level security;
alter table audit_logs enable row level security;
alter table chat_sessions enable row level security;
alter table chat_messages enable row level security;

-- Helper: does the current user belong to this org?
create or replace function current_user_belongs_to(org_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from memberships
    where organization_id = org_id
      and user_id = auth.uid()
  );
$$;

-- Helper: is the current user an admin/owner of this org?
create or replace function current_user_is_admin(org_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from memberships
    where organization_id = org_id
      and user_id = auth.uid()
      and role in ('owner', 'admin')
  );
$$;

-- Profiles: a user can see & edit their own profile
create policy "profiles_self_select" on profiles for select using (id = auth.uid());
create policy "profiles_self_update" on profiles for update using (id = auth.uid());
create policy "profiles_self_insert" on profiles for insert with check (id = auth.uid());

-- Organizations: members can read, admins can update
create policy "orgs_member_select" on organizations for select
  using (current_user_belongs_to(id));
create policy "orgs_admin_update" on organizations for update
  using (current_user_is_admin(id));
create policy "orgs_authenticated_insert" on organizations for insert
  with check (auth.uid() is not null);

-- Memberships: a user can see memberships in orgs they belong to
create policy "memberships_member_select" on memberships for select
  using (current_user_belongs_to(organization_id));
create policy "memberships_admin_write" on memberships for insert
  with check (current_user_is_admin(organization_id) or user_id = auth.uid());
create policy "memberships_admin_update" on memberships for update
  using (current_user_is_admin(organization_id));
create policy "memberships_admin_delete" on memberships for delete
  using (current_user_is_admin(organization_id));

-- Models: members read, members write
create policy "models_member_all" on models for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));

-- Datasets: members read & write
create policy "datasets_member_all" on datasets for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));

-- Analyses
create policy "analyses_member_all" on analyses for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));

-- Reports
create policy "reports_member_all" on reports for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));

-- Audit logs: append-only from app layer; members can read their org
create policy "audit_member_select" on audit_logs for select
  using (current_user_belongs_to(organization_id));
create policy "audit_member_insert" on audit_logs for insert
  with check (current_user_belongs_to(organization_id));

-- Chat
create policy "chat_sessions_member_all" on chat_sessions for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));
create policy "chat_messages_member_all" on chat_messages for all
  using (current_user_belongs_to(organization_id))
  with check (current_user_belongs_to(organization_id));

-- KB is global (no RLS needed — all tenants read the same regulatory text)
-- Note: write access is restricted at the API layer via service role key.

-- =============================================================================
-- TRIGGERS: automatic updated_at
-- =============================================================================
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_organizations_updated_at before update on organizations
  for each row execute function set_updated_at();
create trigger trg_profiles_updated_at before update on profiles
  for each row execute function set_updated_at();
create trigger trg_models_updated_at before update on models
  for each row execute function set_updated_at();
create trigger trg_chat_sessions_updated_at before update on chat_sessions
  for each row execute function set_updated_at();

-- =============================================================================
-- AUTO-PROVISION a profile row when a new auth user signs up
-- =============================================================================
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- =============================================================================
-- STORAGE BUCKET for dataset uploads (created via Supabase dashboard or CLI)
-- Policy: authenticated users can upload/read under their org prefix
-- We set bucket policy in a separate storage migration.
-- =============================================================================
