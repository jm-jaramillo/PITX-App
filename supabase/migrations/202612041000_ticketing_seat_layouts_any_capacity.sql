-- Ticketing entry 81: a bus with any seating capacity from 10 to 80 gets a seat map.
--
-- list_seat_trips (0051) joins public.seat_layouts on the vehicle's seating
-- capacity, so only the 8 standard layouts (26, 36, 45, 49, 53, 61, 63, 66) came
-- through. An approved trip on, say, a 47 seater (Genesis DNW9008 on 4 Dec) was
-- left out, and Ticketing showed it with 0 seats.
--
-- Fix: a seat_layouts row for every capacity from 10 to 80, with the same rule
-- Ticketing uses to draw it (seat-layouts.ts): up to 36 seats 2x1, up to 60 2x2,
-- above 60 2x3. The 8 standard rows are kept as they are. No function changes:
-- list_seat_trips, get_trip_seats and request_seats all read this table.
--
-- Safe to run more than once. To undo:
--   delete from public.seat_layouts
--    where capacity not in (26, 36, 45, 49, 53, 61, 63, 66);

insert into public.seat_layouts (capacity, config)
select n, case when n <= 36 then '2x1' when n <= 60 then '2x2' else '2x3' end
from generate_series(10, 80) as n
on conflict (capacity) do nothing;
