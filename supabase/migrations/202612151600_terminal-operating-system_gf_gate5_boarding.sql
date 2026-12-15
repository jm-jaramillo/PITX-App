-- TOS: ground floor bays 31-37 (Gate 5) are provincial departure bays (15 Dec 2026)
--
-- The redevelopment layout (202612091000_..._redevelopment_bays.sql) loaded GF 31-37
-- as an "Arrival" gate with bay kind 'arrival'. PITX uses Gate 5 for provincial
-- departures only, so these bays become kind 'boarding', like GF 29-30 in the same
-- gate. Effect: the Operations tabs label and draw them as provincial, and the bay
-- cameras run the provincial checks there (trip matched, wrong bay, not cleared,
-- no trip today) instead of only logging bus in / bus out.
-- Service stays 'provincial'. 2F 12-14 stay arrival bays.

update tos.bay_floor
   set kind = 'boarding', updated_at = now()
 where floor = 'GF' and pos between 31 and 37 and kind = 'arrival' and service = 'provincial';

insert into public._schema_migrations (filename, applied_at)
select '202612151600_terminal-operating-system_gf_gate5_boarding.sql', now()
where not exists (select 1 from public._schema_migrations where filename = '202612151600_terminal-operating-system_gf_gate5_boarding.sql');
