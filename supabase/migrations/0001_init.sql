-- CMMS interno: schema iniziale (MVP)
-- Eseguire una volta nel SQL Editor di Supabase, oppure con `npx supabase db push`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tipi
-- ---------------------------------------------------------------------------
create type user_role as enum ('responsabile', 'tecnico', 'richiedente');
create type node_type as enum ('sito', 'edificio', 'reparto', 'impianto', 'asset', 'componente');
create type criticality as enum ('A', 'B', 'C');
create type request_status as enum ('nuova', 'approvata', 'respinta', 'chiusa');
create type urgency as enum ('bassa', 'media', 'alta');
create type wo_type as enum ('correttiva', 'preventiva');
create type wo_status as enum ('aperto', 'assegnato', 'in_lavorazione', 'attesa_ricambi', 'completato', 'chiuso');
create type wo_priority as enum ('bassa', 'media', 'alta', 'urgente');
create type answer_type as enum ('spunta', 'numero', 'ok_ko');
create type freq_unit as enum ('giorni', 'settimane', 'mesi', 'anni');
create type plan_basis as enum ('data_fissa', 'ultimo_completamento');

-- ---------------------------------------------------------------------------
-- Utenti
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  role user_role not null default 'richiedente',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Il primo utente creato diventa responsabile, gli altri richiedenti.
-- Il ruolo si cambia poi dalla pagina Utenti (mai dai metadati inviati dal client).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case
      when not exists (select 1 from profiles) then 'responsabile'::user_role
      else 'richiedente'::user_role
    end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

create or replace function current_role_app() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function is_responsabile() returns boolean
language sql stable as $$ select coalesce(current_role_app() = 'responsabile', false) $$;

create or replace function is_staff() returns boolean
language sql stable as $$ select coalesce(current_role_app() in ('responsabile', 'tecnico'), false) $$;

-- ---------------------------------------------------------------------------
-- Albero ubicazioni e asset
-- ---------------------------------------------------------------------------
create table nodes (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references nodes (id) on delete restrict,
  type node_type not null,
  code text not null unique,
  name text not null,
  serial_number text,
  model text,
  manufacturer text,
  year_built int,
  installed_on date,
  warranty_until date,
  criticality criticality,
  notes text,
  qr_token text not null unique default translate(encode(gen_random_bytes(9), 'base64'), '+/=', '-_'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index nodes_parent_idx on nodes (parent_id);

-- ---------------------------------------------------------------------------
-- Segnalazioni e ordini di lavoro (usati dal passo 3)
-- ---------------------------------------------------------------------------
create table checklist_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  items jsonb not null default '[]', -- [{text, answer_type, unit}]
  created_at timestamptz not null default now()
);

create table plans (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references nodes (id) on delete cascade,
  name text not null,
  freq_unit freq_unit not null,
  freq_interval int not null check (freq_interval > 0),
  basis plan_basis not null default 'data_fissa',
  lead_days int not null default 7,
  next_due date not null,
  is_legal boolean not null default false,
  legal_reference text,
  checklist_template_id uuid references checklist_templates (id),
  default_assignee uuid references profiles (id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table work_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  node_id uuid not null references nodes (id),
  title text not null,
  description text,
  type wo_type not null,
  priority wo_priority not null default 'media',
  status wo_status not null default 'aperto',
  due_date date,
  assigned_to uuid references profiles (id),
  plan_id uuid references plans (id) on delete set null,
  downtime_minutes int,
  completed_at timestamptz,
  closed_at timestamptz,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index work_orders_assigned_idx on work_orders (assigned_to, status);

create table requests (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references nodes (id),
  description text not null,
  urgency urgency not null default 'media',
  status request_status not null default 'nuova',
  reporter_name text,
  reporter_contact text,
  created_by uuid references profiles (id),
  work_order_id uuid references work_orders (id),
  rejection_reason text,
  created_at timestamptz not null default now()
);

create table work_order_tasks (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders (id) on delete cascade,
  position int not null,
  text text not null,
  answer_type answer_type not null,
  unit text,
  value_bool boolean,
  value_num numeric,
  done_at timestamptz
);

create table time_entries (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references work_orders (id) on delete cascade,
  technician_id uuid not null references profiles (id),
  work_date date not null default current_date,
  hours numeric(5, 2) not null check (hours > 0),
  notes text
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid references work_orders (id) on delete cascade,
  request_id uuid references requests (id) on delete cascade,
  author_id uuid references profiles (id),
  body text not null,
  created_at timestamptz not null default now(),
  check (work_order_id is not null or request_id is not null)
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  node_id uuid references nodes (id) on delete cascade,
  work_order_id uuid references work_orders (id) on delete cascade,
  request_id uuid references requests (id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(node_id, work_order_id, request_id) = 1)
);

create table settings (
  id int primary key default 1 check (id = 1),
  company_name text not null default 'La mia azienda',
  sender_email text
);
insert into settings default values;

-- ---------------------------------------------------------------------------
-- Audit log immutabile
-- ---------------------------------------------------------------------------
create table audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  actor uuid default auth.uid(),
  at timestamptz not null default now()
);

create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (table_name, record_id, action, old_data, new_data)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end), null),
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_nodes after insert or update or delete on nodes for each row execute function audit_trigger();
create trigger audit_profiles after insert or update or delete on profiles for each row execute function audit_trigger();
create trigger audit_plans after insert or update or delete on plans for each row execute function audit_trigger();
create trigger audit_work_orders after insert or update or delete on work_orders for each row execute function audit_trigger();

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger nodes_touch before update on nodes for each row execute function touch_updated_at();
create trigger wo_touch before update on work_orders for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table nodes enable row level security;
alter table checklist_templates enable row level security;
alter table plans enable row level security;
alter table work_orders enable row level security;
alter table requests enable row level security;
alter table work_order_tasks enable row level security;
alter table time_entries enable row level security;
alter table comments enable row level security;
alter table attachments enable row level security;
alter table settings enable row level security;
alter table audit_log enable row level security;

-- profiles: ognuno vede se stesso, lo staff vede tutti, solo il responsabile modifica
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or is_staff());
create policy profiles_update on profiles for update to authenticated
  using (is_responsabile()) with check (is_responsabile());

-- nodes: tutti gli utenti autenticati leggono, il responsabile scrive
create policy nodes_select on nodes for select to authenticated using (true);
create policy nodes_write on nodes for all to authenticated
  using (is_responsabile()) with check (is_responsabile());

-- modelli e piani: staff legge, responsabile scrive
create policy templates_select on checklist_templates for select to authenticated using (is_staff());
create policy templates_write on checklist_templates for all to authenticated
  using (is_responsabile()) with check (is_responsabile());
create policy plans_select on plans for select to authenticated using (is_staff());
create policy plans_write on plans for all to authenticated
  using (is_responsabile()) with check (is_responsabile());

-- ordini di lavoro: responsabile tutto, tecnico solo i propri
create policy wo_select on work_orders for select to authenticated
  using (is_responsabile() or assigned_to = auth.uid());
create policy wo_write_resp on work_orders for all to authenticated
  using (is_responsabile()) with check (is_responsabile());
create policy wo_update_tech on work_orders for update to authenticated
  using (assigned_to = auth.uid()) with check (assigned_to = auth.uid() and status <> 'chiuso');

create policy tasks_all on work_order_tasks for all to authenticated
  using (exists (select 1 from work_orders w where w.id = work_order_id and (is_responsabile() or w.assigned_to = auth.uid())))
  with check (exists (select 1 from work_orders w where w.id = work_order_id and (is_responsabile() or w.assigned_to = auth.uid())));

create policy time_select on time_entries for select to authenticated
  using (is_responsabile() or technician_id = auth.uid());
create policy time_insert on time_entries for insert to authenticated
  with check (technician_id = auth.uid() or is_responsabile());

-- segnalazioni: chi le crea le vede, il responsabile gestisce. Le anonime passano da una funzione dedicata.
create policy req_select on requests for select to authenticated
  using (is_responsabile() or created_by = auth.uid());
create policy req_insert on requests for insert to authenticated
  with check (created_by = auth.uid());
create policy req_update on requests for update to authenticated
  using (is_responsabile()) with check (is_responsabile());

create policy comments_select on comments for select to authenticated using (is_staff());
create policy comments_insert on comments for insert to authenticated with check (author_id = auth.uid());

create policy att_select on attachments for select to authenticated using (true);
create policy att_insert on attachments for insert to authenticated with check (uploaded_by = auth.uid());
create policy att_delete on attachments for delete to authenticated using (is_responsabile());

create policy settings_select on settings for select to authenticated using (true);
create policy settings_update on settings for update to authenticated
  using (is_responsabile()) with check (is_responsabile());

create policy audit_select on audit_log for select to authenticated using (is_responsabile());
-- nessuna policy di insert/update/delete: il log si scrive solo dai trigger

-- ---------------------------------------------------------------------------
-- Accesso pubblico da QR (senza login)
-- ---------------------------------------------------------------------------
create or replace function public_asset_by_token(p_token text)
returns table (id uuid, code text, name text, type node_type, path text)
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select n.id, n.parent_id, n.name, 0 as depth from nodes n where n.qr_token = p_token
    union all
    select p.id, p.parent_id, p.name, up.depth + 1 from nodes p join up on p.id = up.parent_id
  )
  select n.id, n.code, n.name, n.type,
         (select string_agg(name, ' > ' order by depth desc) from up where depth > 0)
  from nodes n where n.qr_token = p_token
$$;
grant execute on function public_asset_by_token(text) to anon, authenticated;

create or replace function submit_public_request(
  p_token text, p_description text, p_urgency urgency, p_name text, p_contact text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_node uuid; v_id uuid;
begin
  select id into v_node from nodes where qr_token = p_token;
  if v_node is null then raise exception 'QR non valido'; end if;
  if length(coalesce(p_description, '')) < 5 then raise exception 'Descrizione troppo corta'; end if;
  insert into requests (node_id, description, urgency, reporter_name, reporter_contact, created_by)
  values (v_node, left(p_description, 4000), p_urgency, left(p_name, 200), left(p_contact, 200), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
grant execute on function submit_public_request(text, text, urgency, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Archivio file
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('files', 'files', false)
  on conflict (id) do nothing;

create policy files_read on storage.objects for select to authenticated
  using (bucket_id = 'files');
create policy files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files');
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and is_responsabile());
