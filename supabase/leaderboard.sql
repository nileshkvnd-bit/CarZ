-- Riders' Diary leaderboard. Paste all of this into the Supabase SQL editor and press Run. It is safe to run again.
-- Players sign in anonymously. They can read their own rows but never write one: everything goes through the functions
-- below, which work out by the clock how far a bike can have gone since the last report and believe no more than that.

create table if not exists public.bikes (id text primary key, top real not null);                 -- top = metres a second at the rev limit
create table if not exists public.places (id text primary key, x real not null, z real not null);  -- where to stop, in metres on the game's map
create table if not exists public.riders (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16), country text check (country ~ '^[A-Z]{2}$'),
  metres bigint not null default 0 check (metres >= 0), places int not null default 0 check (places >= 0), trips int not null default 0 check (trips >= 0),
  joined timestamptz not null default now(), seen timestamptz not null default now());
create table if not exists public.visits (rider uuid references public.riders (id) on delete cascade, place text references public.places (id), at timestamptz not null default now(), primary key (rider, place));
-- The ride going on now: one for each rider.
create table if not exists public.trips (
  rider uuid primary key references public.riders (id) on delete cascade, id uuid not null default gen_random_uuid(), bike text not null references public.bikes (id),
  told timestamptz not null default now(), metres int not null default 0,          -- last report, and metres believed so far
  leg_metres int not null default 0, leg_places text[] not null default '{}',      -- since the last trip that was counted
  at_place text references public.places (id), at_time timestamptz);              -- last stop believed
create index if not exists riders_metres on public.riders (metres desc);
create index if not exists riders_places on public.riders (places desc, metres desc);
create index if not exists riders_trips on public.riders (trips desc, metres desc);

insert into public.bikes (id, top) values
  ('fmj', 86),
  ('sentinel', 82),
  ('evx', 84),
  ('sultan', 72),
  ('futo', 70),
  ('blista', 62),
  ('issi', 57),
  ('dilettante', 52),
  ('buffalo', 75),
  ('dominator', 76),
  ('vigero', 65),
  ('phoenix', 67),
  ('emperor', 62),
  ('tailgater', 71),
  ('schafter', 75),
  ('oracle', 72)
on conflict (id) do update set top = excluded.top;
insert into public.places (id, x, z) values
  ('f-town', 11, -132),
  ('f-beach', 673, -190),
  ('f-village', 7, 550),
  ('t-town', -11, -188),
  ('t-beach', 660, 183),
  ('t-village', 20, 804),
  ('c-town', -16, -216),
  ('e-town', -8, -255),
  ('e-town2', 29, -382),
  ('e-beach', 692, 22),
  ('e-track', 85, 558),
  ('e-village', -5, 619),
  ('g-town', 68, -395),
  ('g-beach', 691, 140),
  ('v-tea', -29, 320),
  ('v-coast', 439, -443),
  ('v-light', 874, -112),
  ('v-summit', -164, 1636)
on conflict (id) do update set x = excluded.x, z = excluded.z;

alter table public.bikes enable row level security;
alter table public.places enable row level security;
alter table public.riders enable row level security;
alter table public.visits enable row level security;
alter table public.trips enable row level security;
revoke all on public.bikes, public.places, public.riders, public.visits, public.trips from public, anon, authenticated;
grant select on public.riders, public.visits, public.trips to authenticated;
drop policy if exists "own row" on public.riders; create policy "own row" on public.riders for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "own row" on public.visits; create policy "own row" on public.visits for select to authenticated using ((select auth.uid()) = rider);
drop policy if exists "own row" on public.trips; create policy "own row" on public.trips for select to authenticated using ((select auth.uid()) = rider);

-- Same rule as cleanName in js/room.js: no control or invisible characters, single spaces, 16 characters.
create or replace function public.clean_name(p text) returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(btrim(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069]', '', 'g'), '\s+', ' ', 'g')), 16)), ''), 'Rider') $$;

-- A known two-letter country code, or nothing. The same list is in js/flags.js.
create or replace function public.clean_country(p text) returns text language sql immutable set search_path = '' as $$
  select case when p = any (string_to_array('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW', ' ')) then p end $$;

-- A ride begins. The first one puts the rider on the board. The last stop is remembered, so starting again does not make far places near.
create or replace function public.start_trip(p_name text, p_bike text, p_country text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t uuid;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not exists (select 1 from public.bikes where id = p_bike) then raise exception 'Unknown bike' using errcode = '22023'; end if;
  insert into public.riders (id, name, country) values (me, public.clean_name(p_name), public.clean_country(p_country)) on conflict (id) do update set name = excluded.name, country = excluded.country, seen = now();
  insert into public.trips (rider, bike) values (me, p_bike)
    on conflict (rider) do update set id = gen_random_uuid(), bike = excluded.bike, told = now(), metres = 0, leg_metres = 0, leg_places = '{}' returning id into t;
  return t;
end $$;

-- Change the name or the flag without touching the ride going on.
create or replace function public.set_rider(p_name text, p_country text) returns void language sql security definer set search_path = '' as $$
  update public.riders set name = public.clean_name(p_name), country = public.clean_country(p_country), seen = now() where id = auth.uid() $$;

-- A report from the ride: metres since it began, and stops not confirmed yet, oldest first.
create or replace function public.log_trip(p_trip uuid, p_metres int, p_places text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t public.trips; top real; gap float8; add int; q public.places; w public.places; need float8; took text[] := '{}'; k text; fresh int := 0; n int; won int := 0;
begin
  if me is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into t from public.trips where rider = me for update;
  if not found or t.id is distinct from p_trip then return jsonb_build_object('gone', true); end if; -- a newer ride, perhaps in another tab
  gap := extract(epoch from now() - t.told); if gap < 5 then return jsonb_build_object('wait', true, 'took', took); end if;
  select b.top into top from public.bikes b where b.id = t.bike;
  -- no more than this bike can do at the rev limit since the last report, and ten minutes at most
  add := greatest(0, least(coalesce(p_metres, 0)::bigint - t.metres, floor(top * least(gap, 600))::bigint))::int;
  t.metres := t.metres + add; t.leg_metres := t.leg_metres + add;
  -- a stop counts when there was time to get there in a straight line; one that comes too early can be sent again later
  foreach k in array coalesce(p_places[1:12], '{}') loop
    select * into q from public.places where id = k; if not found then took := took || k; continue; end if;
    if t.at_place is not null and t.at_place <> k then
      select * into w from public.places where id = t.at_place; need := greatest(0, sqrt((q.x - w.x) ^ 2 + (q.z - w.z) ^ 2) - 25) / 45;
      exit when t.at_time + make_interval(secs => need) > now(); t.at_time := t.at_time + make_interval(secs => need);
    elsif t.at_place is null then t.at_time := now() - interval '1 second'; end if;
    t.at_place := k; took := took || k; if not k = any (t.leg_places) then t.leg_places := t.leg_places || k; end if;
    insert into public.visits (rider, place) values (me, k) on conflict do nothing; get diagnostics n = row_count; fresh := fresh + n;
  end loop;
  if cardinality(took) > 0 then t.at_time := now(); end if;
  if t.leg_metres >= 3000 and cardinality(t.leg_places) >= 2 then won := 1; t.leg_metres := 0; t.leg_places := '{}'; end if;
  update public.trips set told = now(), metres = t.metres, leg_metres = t.leg_metres, leg_places = t.leg_places, at_place = t.at_place, at_time = t.at_time where rider = me;
  update public.riders r set metres = r.metres + add, places = r.places + fresh, trips = r.trips + won, seen = now() where r.id = me;
  return jsonb_build_object('took', took, 'added', add);
end $$;

-- The best 20 by 'metres', 'places' or 'trips', and the caller's own place. No ids are given out.
create or replace function public.board(p_by text default 'metres') returns jsonb language sql stable security definer set search_path = '' as $$
  with v as (select r.id, r.name, r.country, r.metres, r.places, r.trips, case p_by when 'places' then r.places when 'trips' then r.trips else r.metres end as value from public.riders r),
  o as (select *, rank() over (order by value desc) as rank from v where value > 0)
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', x.rank, 'name', x.name, 'country', x.country, 'value', x.value, 'me', x.id is not distinct from auth.uid()) order by x.rank, x.metres desc) from (select * from o order by rank, metres desc limit 20) x), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', (select o.rank from o where o.id = v.id), 'name', v.name, 'country', v.country, 'metres', v.metres, 'places', v.places, 'trips', v.trips) from v where v.id = auth.uid())) $$;

-- Take my name and everything recorded about me off the board.
create or replace function public.leave_board() returns void language sql security definer set search_path = '' as $$ delete from public.riders where id = auth.uid() $$;

revoke all on function public.clean_name(text), public.clean_country(text), public.set_rider(text, text), public.start_trip(text, text, text), public.log_trip(uuid, int, text[]), public.board(text), public.leave_board() from public, anon, authenticated;
grant execute on function public.start_trip(text, text, text), public.set_rider(text, text), public.log_trip(uuid, int, text[]), public.leave_board() to authenticated;
grant execute on function public.board(text) to anon, authenticated;
