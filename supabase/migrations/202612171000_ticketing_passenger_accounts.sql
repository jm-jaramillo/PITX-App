-- Ticketing entry 119: passenger account with an emergency contact.
--
-- Passengers create an account once, then sign in to book. The account holds their
-- name, mobile, optional email and an emergency contact, and fills in every booking.
--
-- Changes:
--   1. ticketing.passengers gets an optional email.
--   2. New table ticketing.passenger_emergency_contacts, one row per passenger.
--      It is kept apart from ticketing.passengers on purpose: "members can read"
--      lets Ticketing staff (tellers included) read passengers, but the emergency
--      contact is for the passenger only until PITX decides which staff may see it.
--      It is never joined into tickets, passes, manifests or reports.
--   3. ticketing_register_passenger gains a 6-argument overload that saves the
--      account and the emergency contact together. The 2-argument version stays.
--   4. ticketing_my_account() returns the signed-in passenger's own account.
--
-- NOT applied yet: run it in the Supabase SQL editor. Safe to run more than once.
-- To undo:
--   drop function if exists public.ticketing_my_account();
--   drop function if exists public.ticketing_register_passenger(text, text, text, text, text, text);
--   drop table if exists ticketing.passenger_emergency_contacts;
--   alter table ticketing.passengers drop column if exists email;

alter table ticketing.passengers
  add column if not exists email text
    check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

create table if not exists ticketing.passenger_emergency_contacts (
  user_id       uuid primary key references ticketing.passengers(user_id) on delete cascade,
  full_name     text not null check (length(trim(full_name)) between 2 and 120),
  relationship  text not null check (length(trim(relationship)) between 2 and 40),
  contact_no    text not null check (length(trim(contact_no)) between 7 and 20),
  updated_at    timestamptz not null default now()
);
alter table ticketing.passenger_emergency_contacts enable row level security;
-- The passenger reads their own row only. Writes go through the functions below.
drop policy if exists "own row" on ticketing.passenger_emergency_contacts;
create policy "own row" on ticketing.passenger_emergency_contacts for select to authenticated
  using (user_id = (select auth.uid()));
grant select on ticketing.passenger_emergency_contacts to authenticated;

create or replace function public.ticketing_register_passenger(
  p_full_name text,
  p_contact_no text,
  p_email text,
  p_emergency_name text,
  p_emergency_relationship text,
  p_emergency_contact_no text
)
returns jsonb
language plpgsql
security definer
set search_path = public, ticketing
as $$
declare
  p ticketing.passengers;
  e ticketing.passenger_emergency_contacts;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if regexp_replace(coalesce(p_emergency_contact_no, ''), '\D', '', 'g')
     = regexp_replace(coalesce(p_contact_no, ''), '\D', '', 'g') then
    raise exception 'Your emergency contact needs a different mobile number from yours.' using errcode = '22023';
  end if;

  insert into ticketing.passengers as x (user_id, full_name, contact_no, email)
  values (auth.uid(), trim(p_full_name), trim(p_contact_no), nullif(lower(trim(p_email)), ''))
  on conflict (user_id) do update
    set full_name = excluded.full_name, contact_no = excluded.contact_no, email = excluded.email
  returning * into p;

  insert into ticketing.passenger_emergency_contacts as x (user_id, full_name, relationship, contact_no)
  values (auth.uid(), trim(p_emergency_name), trim(p_emergency_relationship), trim(p_emergency_contact_no))
  on conflict (user_id) do update
    set full_name = excluded.full_name, relationship = excluded.relationship,
        contact_no = excluded.contact_no, updated_at = now()
  returning * into e;

  return to_jsonb(p) || jsonb_build_object('emergency', to_jsonb(e) - 'user_id');
end $$;

create or replace function public.ticketing_my_account()
returns jsonb
language sql
stable
security definer
set search_path = public, ticketing
as $$
  select to_jsonb(p) || jsonb_build_object('emergency', to_jsonb(e) - 'user_id')
  from ticketing.passengers p
  left join ticketing.passenger_emergency_contacts e on e.user_id = p.user_id
  where p.user_id = auth.uid();
$$;

revoke all on function public.ticketing_register_passenger(text, text, text, text, text, text) from public, anon;
revoke all on function public.ticketing_my_account() from public, anon;
grant execute on function public.ticketing_register_passenger(text, text, text, text, text, text) to authenticated;
grant execute on function public.ticketing_my_account() to authenticated;
