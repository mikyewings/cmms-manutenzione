-- Passo 4: piani di manutenzione preventiva, scadenzario e generazione automatica degli OdL
-- Eseguire una volta nel SQL Editor di Supabase, dopo 0001 e 0002.

-- ---------------------------------------------------------------------------
-- Campi in più sui piani
-- ---------------------------------------------------------------------------
alter table plans
  add column if not exists category text,
  add column if not exists description text,
  add column if not exists priority wo_priority not null default 'media',
  add column if not exists checklist jsonb not null default '[]', -- [{text, answer_type, unit}]
  add column if not exists last_done_on date;

create index if not exists plans_next_due_idx on plans (active, next_due);
create index if not exists work_orders_plan_idx on work_orders (plan_id, status);

-- Data di oggi in Italia (il database lavora in UTC).
create or replace function today_rome() returns date
language sql stable as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- Data + n giorni/settimane/mesi/anni.
create or replace function plan_step(d date, unit freq_unit, n int) returns date
language sql immutable as $$
  select case unit
    when 'giorni' then d + n
    when 'settimane' then d + 7 * n
    when 'mesi' then (d + make_interval(months => n))::date
    else (d + make_interval(years => n))::date
  end
$$;

-- ---------------------------------------------------------------------------
-- Generazione degli OdL preventivi
-- Per ogni piano attivo senza un OdL ancora aperto, quando oggi >= scadenza - anticipo
-- crea l'OdL con la checklist del piano. Con base "data fissa" la scadenza avanza subito;
-- con base "ultimo completamento" avanza quando l'OdL viene completato (trigger sotto).
-- Restituisce gli OdL creati. Si può lanciare più volte: non crea doppioni.
-- ---------------------------------------------------------------------------
create or replace function generate_preventive_work_orders()
returns table (work_order_id uuid, plan_id uuid, assigned_to uuid)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  p plans%rowtype;
  v_wo uuid;
  v_next date;
  v_today date := today_rome();
begin
  -- Chiamata da un utente: solo il responsabile. Da pg_cron o con chiave di servizio auth.uid() è nullo.
  if auth.uid() is not null and not is_responsabile() then
    raise exception 'Operazione riservata al responsabile';
  end if;

  for p in
    select * from plans pl
    where pl.active
      and pl.next_due - pl.lead_days <= v_today
      and not exists (
        select 1 from work_orders w
        where w.plan_id = pl.id and w.status in ('aperto', 'assegnato', 'in_lavorazione', 'attesa_ricambi')
      )
    for update skip locked
  loop
    insert into work_orders (node_id, title, description, type, priority, status, due_date, assigned_to, plan_id)
    values (
      p.node_id,
      left(p.name, 200),
      nullif(concat_ws(E'\n', p.description, case when p.is_legal then 'Scadenza di legge' || coalesce(': ' || p.legal_reference, '') end), ''),
      'preventiva',
      p.priority,
      case when p.default_assignee is not null then 'assegnato'::wo_status else 'aperto'::wo_status end,
      p.next_due,
      p.default_assignee,
      p.id
    )
    returning id into v_wo;

    insert into work_order_tasks (work_order_id, position, text, answer_type, unit)
    select v_wo, i.ord::int, left(i.item ->> 'text', 300),
           coalesce((i.item ->> 'answer_type')::answer_type, 'spunta'),
           nullif(i.item ->> 'unit', '')
    from jsonb_array_elements(p.checklist) with ordinality as i(item, ord)
    where coalesce(i.item ->> 'text', '') <> '';

    if p.basis = 'data_fissa' then
      v_next := plan_step(p.next_due, p.freq_unit, p.freq_interval);
      -- se il piano era molto indietro salta i cicli già passati: l'OdL creato copre l'arretrato
      while v_next <= v_today loop
        v_next := plan_step(v_next, p.freq_unit, p.freq_interval);
      end loop;
      update plans set next_due = v_next where id = p.id;
    end if;

    work_order_id := v_wo;
    plan_id := p.id;
    assigned_to := p.default_assignee;
    return next;
  end loop;
end $$;

revoke all on function generate_preventive_work_orders() from public, anon;
grant execute on function generate_preventive_work_orders() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Quando un OdL preventivo viene completato aggiorna il piano
-- ---------------------------------------------------------------------------
create or replace function plan_on_wo_completed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_done date;
begin
  if new.plan_id is null or new.completed_at is null then return new; end if;
  if old.completed_at is not distinct from new.completed_at then return new; end if;
  v_done := (new.completed_at at time zone 'Europe/Rome')::date;
  update plans
     set last_done_on = v_done,
         next_due = case when basis = 'ultimo_completamento' then plan_step(v_done, freq_unit, freq_interval) else next_due end
   where id = new.plan_id;
  return new;
end $$;

drop trigger if exists wo_plan_completed on work_orders;
create trigger wo_plan_completed after update of completed_at on work_orders
  for each row execute function plan_on_wo_completed();

-- ---------------------------------------------------------------------------
-- Vista dello scadenzario: piano + asset + eventuale OdL aperto.
-- "due_on" è la scadenza da rispettare adesso: quella dell'OdL aperto se c'è, altrimenti la prossima del piano.
-- security_invoker: valgono i permessi (RLS) di chi legge.
-- ---------------------------------------------------------------------------
create or replace view plan_schedule with (security_invoker = true) as
select
  p.id, p.name, p.category, p.node_id, n.code as node_code, n.name as node_name,
  p.freq_unit, p.freq_interval, p.basis, p.lead_days, p.next_due, p.last_done_on,
  p.is_legal, p.legal_reference, p.default_assignee, p.active, p.priority,
  w.id as open_wo_id, w.number as open_wo_number, w.status as open_wo_status, w.due_date as open_wo_due,
  coalesce(w.due_date, p.next_due) as due_on
from plans p
join nodes n on n.id = p.node_id
left join lateral (
  select w.id, w.number, w.status, w.due_date from work_orders w
  where w.plan_id = p.id and w.status in ('aperto', 'assegnato', 'in_lavorazione', 'attesa_ricambi')
  order by w.created_at desc limit 1
) w on true;

grant select on plan_schedule to authenticated;

-- ---------------------------------------------------------------------------
-- Esecuzione automatica ogni notte con pg_cron (alle 4:00 UTC, le 5 o le 6 in Italia).
-- Se l'estensione non è disponibile la migrazione prosegue: gli OdL vengono comunque
-- generati ogni volta che il responsabile apre la Home o lo Scadenzario.
-- ---------------------------------------------------------------------------
do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.unschedule(jobid) from cron.job where jobname = 'cmms-preventiva';
  perform cron.schedule('cmms-preventiva', '0 4 * * *', 'select public.generate_preventive_work_orders()');
exception when others then
  raise notice 'pg_cron non disponibile (%): attivalo da Integrations > Cron e riesegui questo blocco', sqlerrm;
end $$;
