create table if not exists public.site_report_drafts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  draft jsonb not null,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.site_report_drafts enable row level security;

do $policy$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'site_report_drafts'
      and policyname = 'Users manage their own site report draft'
  ) then
    create policy "Users manage their own site report draft"
      on public.site_report_drafts
      for all
      to authenticated
      using (auth.uid() = user_id)
      with check (
        auth.uid() = user_id
        and expires_at > now()
        and expires_at <= now() + interval '24 hours'
      );
  end if;
end
$policy$;

grant select, insert, update, delete on public.site_report_drafts to authenticated;

create extension if not exists pg_cron with schema pg_catalog;

do $cleanup$
begin
  if not exists (
    select 1 from cron.job where jobname = 'site-report-draft-cleanup'
  ) then
    perform cron.schedule(
      'site-report-draft-cleanup',
      '15 * * * *',
      $$delete from public.site_report_drafts where expires_at <= now();$$
    );
  end if;
end
$cleanup$;
