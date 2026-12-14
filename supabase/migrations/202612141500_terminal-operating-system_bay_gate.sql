-- Terminal Operating System: set which gate a bay belongs to from Devices & rules › Bays.
--
-- The Layout tabs (Terminal & roads, Gates & bays) draw each gate over the bays
-- whose public.bays.gate names it, so changing a bay's gate here redraws the
-- layout. Trip Scheduling's gate balancing (pick_balanced_bay, utilization_by_gate)
-- reads the same column, so it follows the change too.
--
-- One call sets the gate of one or more bays together (moving a run of bays from
-- one gate to the next is a single change). Blank clears the gate.

create or replace function public.tos_set_bay_gates(p_bays bigint[], p_gate text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'tos'
as $$
declare
  g text := nullif(left(trim(coalesce(p_gate, '')), 40), '');
  n int;
  names text[];
begin
  if not public.is_staff() then raise exception 'Only terminal staff can set bay gates'; end if;
  if p_bays is null or cardinality(p_bays) = 0 then raise exception 'No bays given'; end if;
  if exists (select 1 from unnest(p_bays) x(id) where not exists (select 1 from public.bays b where b.id = x.id)) then
    raise exception 'Unknown bay';
  end if;
  update public.bays set gate = g where id = any(p_bays);
  get diagnostics n = row_count;
  select array_agg(name order by name) into names from public.bays where id = any(p_bays);
  return jsonb_build_object('gate', g, 'count', n, 'names', to_jsonb(names));
end $$;

revoke all on function public.tos_set_bay_gates(bigint[], text) from public, anon;
grant execute on function public.tos_set_bay_gates(bigint[], text) to authenticated;

insert into public._schema_migrations (filename, applied_at)
select '202612141500_terminal-operating-system_bay_gate.sql', now()
where not exists (select 1 from public._schema_migrations where filename = '202612141500_terminal-operating-system_bay_gate.sql');
