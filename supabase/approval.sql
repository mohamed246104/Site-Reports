create extension if not exists pgcrypto with schema extensions;

create table if not exists public.site_report_admins (
  email text primary key check (email = lower(email))
);

alter table public.site_report_admins enable row level security;
revoke all on public.site_report_admins from anon, authenticated;

create table if not exists public.site_report_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

alter table public.site_report_members enable row level security;
revoke all on public.site_report_members from anon, authenticated;
grant select on public.site_report_members to authenticated;

do $member_policy$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'site_report_members'
      and policyname = 'Users read their own membership'
  ) then
    create policy "Users read their own membership"
      on public.site_report_members
      for select
      to authenticated
      using (auth.uid() = user_id);
  end if;
end
$member_policy$;

create table if not exists public.site_report_approval_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.site_report_members (user_id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  resolved_at timestamptz,
  decision text check (decision in ('approved', 'rejected'))
);

create unique index if not exists site_report_one_pending_request_per_user
  on public.site_report_approval_requests (user_id)
  where resolved_at is null;

alter table public.site_report_approval_requests enable row level security;
revoke all on public.site_report_approval_requests from anon, authenticated;

create or replace function public.handle_new_site_report_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $new_user$
declare
  is_admin boolean;
begin
  select exists (
    select 1
    from public.site_report_admins
    where email = lower(new.email)
  ) into is_admin;

  insert into public.site_report_members (user_id, email, role, status, approved_at)
  values (
    new.id,
    lower(new.email),
    case when is_admin then 'admin' else 'member' end,
    case when is_admin then 'approved' else 'pending' end,
    case when is_admin then now() else null end
  )
  on conflict (user_id) do update
    set email = excluded.email;

  return new;
end
$new_user$;

revoke all on function public.handle_new_site_report_user() from public, anon, authenticated;

do $signup_trigger$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'on_auth_user_created_site_report'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  ) then
    create trigger on_auth_user_created_site_report
      after insert on auth.users
      for each row execute function public.handle_new_site_report_user();
  end if;
end
$signup_trigger$;

insert into public.site_report_members (user_id, email, role, status, approved_at)
select
  users.id,
  lower(users.email),
  case when admins.email is not null then 'admin' else 'member' end,
  case when admins.email is not null then 'approved' else 'pending' end,
  case when admins.email is not null then now() else null end
from auth.users as users
left join public.site_report_admins as admins
  on admins.email = lower(users.email)
where users.email is not null
on conflict (user_id) do nothing;

alter policy "Users manage their own site report draft"
  on public.site_report_drafts
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.site_report_members as members
      where members.user_id = auth.uid()
        and members.status = 'approved'
    )
  )
  with check (
    auth.uid() = user_id
    and expires_at > now()
    and expires_at <= now() + interval '24 hours'
    and exists (
      select 1
      from public.site_report_members as members
      where members.user_id = auth.uid()
        and members.status = 'approved'
    )
  );

create or replace function public.request_site_report_approval()
returns table (approval_token text, admin_email text, notification_sent boolean)
language plpgsql
security definer
set search_path = ''
as $request$
declare
  current_user_id uuid := auth.uid();
  current_email text;
  email_confirmed_at timestamptz;
  member_status text;
  owner_email text;
  raw_token text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select users.email, users.email_confirmed_at, members.status
  into current_email, email_confirmed_at, member_status
  from auth.users as users
  join public.site_report_members as members on members.user_id = users.id
  where users.id = current_user_id;

  if current_email is null or email_confirmed_at is null then
    raise exception 'Verified email required';
  end if;

  if member_status = 'approved' then
    raise exception 'Account is already approved';
  end if;

  if member_status = 'rejected' then
    raise exception 'Account request was rejected';
  end if;

  select admins.email into owner_email
  from public.site_report_admins as admins
  order by admins.email
  limit 1;

  if owner_email is null then
    raise exception 'No report administrator is configured';
  end if;

  if exists (
    select 1
    from public.site_report_approval_requests as requests
    where requests.user_id = current_user_id
      and requests.resolved_at is null
      and requests.expires_at > now()
      and requests.created_at > now() - interval '15 minutes'
  ) then
    return query select null::text, owner_email, false;
    return;
  end if;

  delete from public.site_report_approval_requests as requests
  where requests.user_id = current_user_id
    and requests.resolved_at is null;

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.site_report_approval_requests (user_id, token_hash)
  values (
    current_user_id,
    encode(extensions.digest(convert_to(raw_token, 'UTF8'), 'sha256'), 'hex')
  );

  return query select raw_token, owner_email, true;
end
$request$;

revoke all on function public.request_site_report_approval() from public, anon;
grant execute on function public.request_site_report_approval() to authenticated;

create or replace function public.inspect_site_report_approval(p_token text)
returns table (applicant_email text, requested_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $inspect$
begin
  if not exists (
    select 1
    from auth.users as users
    join public.site_report_admins as admins
      on admins.email = lower(users.email)
    where users.id = auth.uid()
  ) then
    raise exception 'Administrator access required';
  end if;

  return query
  select members.email, requests.created_at
  from public.site_report_approval_requests as requests
  join public.site_report_members as members on members.user_id = requests.user_id
  where requests.token_hash =
    encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
    and requests.expires_at > now()
    and requests.resolved_at is null;
end
$inspect$;

revoke all on function public.inspect_site_report_approval(text) from public, anon;
grant execute on function public.inspect_site_report_approval(text) to authenticated;

create or replace function public.resolve_site_report_approval(p_token text, p_decision text)
returns text
language plpgsql
security definer
set search_path = ''
as $resolve$
declare
  requester_id uuid;
  request_id uuid;
begin
  if not exists (
    select 1
    from auth.users as users
    join public.site_report_admins as admins
      on admins.email = lower(users.email)
    where users.id = auth.uid()
  ) then
    raise exception 'Administrator access required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid approval decision';
  end if;

  select requests.id, requests.user_id
  into request_id, requester_id
  from public.site_report_approval_requests as requests
  where requests.token_hash =
    encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
    and requests.expires_at > now()
    and requests.resolved_at is null
  for update;

  if request_id is null then
    raise exception 'Approval link is invalid or expired';
  end if;

  update public.site_report_members
  set status = p_decision,
      approved_at = case when p_decision = 'approved' then now() else null end
  where user_id = requester_id;

  update public.site_report_approval_requests
  set decision = p_decision,
      resolved_at = now()
  where id = request_id;

  return p_decision;
end
$resolve$;

revoke all on function public.resolve_site_report_approval(text, text) from public, anon;
grant execute on function public.resolve_site_report_approval(text, text) to authenticated;

do $approval_cleanup$
begin
  if not exists (
    select 1 from cron.job where jobname = 'site-report-approval-cleanup'
  ) then
    perform cron.schedule(
      'site-report-approval-cleanup',
      '30 * * * *',
      $$delete from public.site_report_approval_requests
        where expires_at <= now()
          or resolved_at <= now() - interval '30 days';$$
    );
  end if;
end
$approval_cleanup$;
