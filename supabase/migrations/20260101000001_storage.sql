-- Storage: create the 'datasets' bucket and set tenant-isolated policies.
-- Objects are stored under: {organization_id}/{model_id}/{dataset_id}/{filename}

insert into storage.buckets (id, name, public)
values ('datasets', 'datasets', false)
on conflict (id) do nothing;

-- A user can read/write only within folders whose top-level segment matches
-- an organization they belong to.
create policy "datasets_org_read"
  on storage.objects for select
  using (
    bucket_id = 'datasets'
    and auth.uid() is not null
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.organization_id::text = (storage.foldername(name))[1]
    )
  );

create policy "datasets_org_write"
  on storage.objects for insert
  with check (
    bucket_id = 'datasets'
    and auth.uid() is not null
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.organization_id::text = (storage.foldername(name))[1]
    )
  );

create policy "datasets_org_delete"
  on storage.objects for delete
  using (
    bucket_id = 'datasets'
    and auth.uid() is not null
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.organization_id::text = (storage.foldername(name))[1]
    )
  );
