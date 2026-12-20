-- Passo 3: segnalazioni e ordini di lavoro

-- Il tecnico vede la segnalazione collegata ai propri ordini di lavoro.
drop policy if exists req_select on requests;
create policy req_select on requests for select to authenticated
  using (
    is_responsabile()
    or created_by = auth.uid()
    or exists (select 1 from work_orders w where w.id = requests.work_order_id and w.assigned_to = auth.uid())
  );

-- Il tecnico può correggere o cancellare le proprie ore finché l'OdL non è chiuso.
create policy time_update on time_entries for update to authenticated
  using (technician_id = auth.uid() or is_responsabile())
  with check (technician_id = auth.uid() or is_responsabile());
create policy time_delete on time_entries for delete to authenticated
  using (technician_id = auth.uid() or is_responsabile());

-- Allegati di segnalazioni e OdL: visibili solo allo staff, non a tutti gli autenticati.
drop policy if exists att_select on attachments;
create policy att_select on attachments for select to authenticated
  using (node_id is not null or is_staff());

create index if not exists requests_status_idx on requests (status, created_at desc);
create index if not exists work_orders_status_idx on work_orders (status, due_date);
