-- Plan 72: esquema
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
create table if not exists public.checkins (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  peso numeric, cintura numeric, foto text,
  created_at timestamptz not null default now()
);
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  sub jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.feed (
  id bigserial primary key,
  user_id uuid references auth.users on delete cascade,
  kind text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.app_secrets (k text primary key, v text not null);

alter table public.days enable row level security;
alter table public.checkins enable row level security;
alter table public.push_subs enable row level security;
alter table public.feed enable row level security;
alter table public.app_secrets enable row level security;

drop policy if exists own_days on public.days;
create policy own_days on public.days for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_checkins on public.checkins;
create policy own_checkins on public.checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_subs on public.push_subs;
create policy own_subs on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists own_feed on public.feed;
create policy own_feed on public.feed for select to authenticated using (user_id = auth.uid());

revoke all on public.app_secrets from anon, authenticated;
grant select, insert, update, delete on public.days, public.checkins, public.push_subs to authenticated;
grant select on public.feed to authenticated;
grant usage, select on sequence public.checkins_id_seq to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;

-- Solo una cuenta: después del primer registro, nadie más puede crear cuenta
create or replace function public.only_one_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'Registro cerrado';
  end if;
  return new;
end $$;
drop trigger if exists only_one_user on auth.users;
create trigger only_one_user before insert on auth.users for each row execute function public.only_one_user();

-- Fotos privadas: cada usuario solo su carpeta
insert into storage.buckets (id, name, public) values ('fotos','fotos', false) on conflict (id) do nothing;
drop policy if exists fotos_own on storage.objects;
create policy fotos_own on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Llave interna para que solo el cron llame a la función de notificaciones
insert into public.app_secrets (k, v) values ('cron_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (k) do nothing;

create or replace function public.p72_tick(kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://xjwivjrnfdbmgaqoljkt.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-key',(select v from public.app_secrets where k='cron_key')),
    body := jsonb_build_object('kind', kind),
    timeout_milliseconds := 60000
  );
end $$;
revoke all on function public.p72_tick(text) from public, anon, authenticated;

-- Horarios en UTC (Ciudad de México = UTC-6, sin horario de verano)
select cron.unschedule(jobname) from cron.job where jobname like 'p72-%';
select cron.schedule('p72-plan',    '28 10 * * *',            $$select public.p72_tick('plan')$$);    -- 4:28 am
select cron.schedule('p72-frase',   '28 1,13,16,19,22 * * *', $$select public.p72_tick('frase')$$);   -- 7:28 10:28 13:28 16:28 19:28
select cron.schedule('p72-checkin', '12 13 * * 0',            $$select public.p72_tick('checkin')$$); -- domingo 7:12 am
