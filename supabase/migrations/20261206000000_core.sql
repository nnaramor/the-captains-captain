-- The Captain's Captain — core schema (Phase 1)
-- One model, many views. Opponents are people/teams like everyone else.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ───────────────────────────── enums ─────────────────────────────
create type gender as enum ('M', 'F', 'X');
create type handedness as enum ('R', 'L');
create type court_side as enum ('deuce', 'ad', 'either');
create type rating_source as enum (
  'USTA_NTRP_YE', 'USTA_SELF', 'TENNISRECORD_EST', 'UTR_SINGLES', 'UTR_DOUBLES', 'UTR_P', 'WTN', 'MANUAL'
);
create type team_role as enum ('captain', 'co_captain', 'player');
create type league_type as enum ('adult', 'mixed', 'combo', 'tri_level', 'singles', 'doubles', 'other');
create type gender_rule as enum ('men', 'women', 'mixed', 'open');
create type line_kind as enum ('singles', 'doubles');
create type line_side as enum ('us', 'them');
create type line_outcome as enum ('played', 'retired', 'default', 'timed');
create type match_status as enum ('scheduled', 'completed', 'cancelled', 'postponed');
create type availability_status as enum ('yes', 'no', 'maybe');
create type note_subject as enum ('person', 'pairing', 'match', 'team');
create type sport as enum ('tennis', 'pickleball');
create type session_kind as enum ('quads', 'practice');
create type contact_kind as enum ('email', 'phone', 'other');

-- ───────────────────────────── people & users ─────────────────────────────
create table people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  gender gender not null default 'X',
  handedness handedness,
  preferred_side court_side,
  city text,
  user_id uuid unique references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index people_name_trgm on people using gin (full_name extensions.gin_trgm_ops);

create table app_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_admin boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  person_id uuid references people (id) on delete set null,
  invited_by uuid references auth.users (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create table person_aliases (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people (id) on delete cascade,
  alias text not null check (length(trim(alias)) > 0),
  created_at timestamptz not null default now(),
  unique (person_id, alias)
);
create index person_aliases_trgm on person_aliases using gin (alias extensions.gin_trgm_ops);

create table person_contacts (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people (id) on delete cascade,
  kind contact_kind not null,
  value text not null,
  label text,
  created_at timestamptz not null default now()
);

-- Seam for Phase 2 identity resolution (TennisRecord / TennisLink / UTR ids).
create table person_external_ids (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people (id) on delete cascade,
  source text not null,
  external_id text not null,
  url text,
  created_at timestamptz not null default now(),
  unique (source, external_id)
);

-- Append-only rating history. No UPDATE policy exists; corrections are new rows.
create table rating_snapshots (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people (id) on delete cascade,
  source rating_source not null,
  value numeric(6, 3) not null,
  as_of date not null,
  source_url text,
  entered_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index rating_snapshots_person on rating_snapshots (person_id, source, as_of desc);

-- ───────────────────────────── teams ─────────────────────────────
create table teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_ours boolean not null default false,
  league_type league_type not null default 'adult',
  age_division text not null default '18+',
  level numeric(3, 1) not null,              -- 3.5 for adult; 7.0 for mixed/combo (combined)
  season text,                               -- e.g. "2026 Spring"
  section text,
  district text,
  area text,
  gender_rule gender_rule not null default 'open',
  singles_lines smallint not null default 2 check (singles_lines between 0 and 6),
  doubles_lines smallint not null default 3 check (doubles_lines between 0 and 6),
  combined_limit numeric(3, 1),              -- doubles partners' sum must be <= this
  individual_max numeric(3, 1),              -- each player's NTRP must be <= this
  partner_gap_max numeric(3, 1),             -- |a-b| must be <= this (local rule; nullable)
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table team_members (
  team_id uuid not null references teams (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  role team_role not null default 'player',
  created_at timestamptz not null default now(),
  primary key (team_id, person_id)
);
create index team_members_person on team_members (person_id);

-- ───────────────────────────── matches ─────────────────────────────
create table matches (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete cascade,
  opponent_team_id uuid references teams (id) on delete set null,
  starts_at timestamptz not null,
  site text,
  is_home boolean,
  status match_status not null default 'scheduled',
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index matches_team on matches (team_id, starts_at);
create index matches_opponent on matches (opponent_team_id, starts_at);

create table match_lines (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches (id) on delete cascade,
  kind line_kind not null,
  line_number smallint not null check (line_number between 1 and 6),
  winner line_side,
  outcome line_outcome,
  updated_at timestamptz not null default now(),
  unique (match_id, kind, line_number)
);

create table match_line_players (
  line_id uuid not null references match_lines (id) on delete cascade,
  side line_side not null,
  slot smallint not null check (slot in (1, 2)),
  person_id uuid not null references people (id) on delete cascade,
  primary key (line_id, side, slot)
);
create index match_line_players_person on match_line_players (person_id);

create table match_line_sets (
  line_id uuid not null references match_lines (id) on delete cascade,
  set_number smallint not null check (set_number between 1 and 3),
  us_games smallint not null check (us_games >= 0),
  them_games smallint not null check (them_games >= 0),
  us_tiebreak smallint,
  them_tiebreak smallint,
  is_match_tiebreak boolean not null default false,
  primary key (line_id, set_number)
);

-- Append-only score history, written only by save_line_score().
create table score_events (
  id bigint generated always as identity primary key,
  line_id uuid not null references match_lines (id) on delete cascade,
  match_id uuid not null references matches (id) on delete cascade,
  edited_by uuid references auth.users (id) on delete set null,
  edited_at timestamptz not null default now(),
  before jsonb,
  after jsonb not null
);
create index score_events_match on score_events (match_id, edited_at desc);

create table availability (
  match_id uuid not null references matches (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  status availability_status not null,
  note text,
  updated_by uuid references auth.users (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (match_id, person_id)
);

-- ───────────────────────────── notes ─────────────────────────────
create table notes (
  id uuid primary key default gen_random_uuid(),
  subject note_subject not null,
  person_id uuid references people (id) on delete cascade,
  person2_id uuid references people (id) on delete cascade,
  match_id uuid references matches (id) on delete cascade,
  team_id uuid references teams (id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  author_id uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (to_tsvector('english', body)) stored,
  constraint notes_subject_shape check (
    (subject = 'person'  and person_id is not null and person2_id is null and match_id is null and team_id is null) or
    (subject = 'pairing' and person_id is not null and person2_id is not null and person_id < person2_id
                         and match_id is null and team_id is null) or
    (subject = 'match'   and match_id is not null and person_id is null and person2_id is null and team_id is null) or
    (subject = 'team'    and team_id is not null and person_id is null and person2_id is null and match_id is null)
  )
);
create index notes_search on notes using gin (search);
create index notes_person on notes (person_id);
create index notes_person2 on notes (person2_id);
create index notes_match on notes (match_id);
create index notes_team on notes (team_id);

-- ───────────────────────────── casual play ─────────────────────────────
create table play_sessions (
  id uuid primary key default gen_random_uuid(),
  kind session_kind not null,
  sport sport not null default 'tennis',
  title text,
  played_on date not null default current_date,
  location text,
  courts smallint not null default 1 check (courts between 1 and 20),
  rounds_planned smallint not null default 3 check (rounds_planned between 1 and 30),
  seed integer not null default floor(random() * 1000000)::int,
  balance_weight numeric not null default 1,
  allow_singles boolean not null default false,  -- use a spare court for singles instead of 2 byes
  current_round smallint not null default 0,     -- rounds <= this are in progress or done; later rounds can be re-planned
  closed boolean not null default false,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table session_players (
  session_id uuid not null references play_sessions (id) on delete cascade,
  person_id uuid not null references people (id) on delete cascade,
  rating numeric(6, 3),           -- rating used for balancing, captured at check-in
  slot smallint,                  -- quads: A/B/C/D = 1..4
  arrived_round smallint not null default 1,
  left_after_round smallint,      -- null = still here
  primary key (session_id, person_id)
);

create table session_games (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references play_sessions (id) on delete cascade,
  round smallint not null,
  court smallint not null,
  a1 uuid not null references people (id),
  a2 uuid references people (id),
  b1 uuid not null references people (id),
  b2 uuid references people (id),
  score_a smallint,
  score_b smallint,
  unique (session_id, round, court)
);

create table session_byes (
  session_id uuid not null references play_sessions (id) on delete cascade,
  round smallint not null,
  person_id uuid not null references people (id) on delete cascade,
  primary key (session_id, round, person_id)
);

-- ───────────────────────────── helper functions ─────────────────────────────
create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where user_id = auth.uid() and active);
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_users where user_id = auth.uid() and active and is_admin);
$$;

create or replace function my_person_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from people where user_id = auth.uid();
$$;

-- Captain / co-captain of the team, an admin, or anyone for opponent teams (nobody captains those here).
create or replace function can_manage_team(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and (
    is_admin()
    or exists (select 1 from teams t where t.id = p_team and not t.is_ours)
    or exists (
      select 1 from team_members tm join people p on p.id = tm.person_id
      where tm.team_id = p_team and p.user_id = auth.uid() and tm.role in ('captain', 'co_captain')
    )
  );
$$;

create or replace function is_on_team(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from team_members tm join people p on p.id = tm.person_id
    where tm.team_id = p_team and p.user_id = auth.uid()
  );
$$;

create or replace function can_score_match(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and exists (
    select 1 from matches m where m.id = p_match and (is_on_team(m.team_id) or can_manage_team(m.team_id))
  );
$$;

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger people_touch before update on people for each row execute function touch_updated_at();
create trigger notes_touch before update on notes for each row execute function touch_updated_at();

-- ───────────────────────────── score entry RPC ─────────────────────────────
-- Saves a line's sets, winner and (optionally) opponent players, and logs before/after atomically.
-- p_sets: [{"us":6,"them":4,"us_tb":null,"them_tb":null,"mtb":false}, ...]
create or replace function save_line_score(
  p_line_id uuid,
  p_sets jsonb,
  p_winner line_side,
  p_outcome line_outcome default 'played',
  p_them uuid[] default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_match uuid;
  v_before jsonb;
  v_after jsonb;
  v_set jsonb;
  i int := 0;
begin
  select match_id into v_match from match_lines where id = p_line_id;
  if v_match is null then raise exception 'line not found'; end if;
  if not can_score_match(v_match) then raise exception 'not allowed to score this match'; end if;
  if jsonb_typeof(coalesce(p_sets, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_sets, '[]'::jsonb)) > 3 then
    raise exception 'sets must be an array of at most 3';
  end if;

  select jsonb_build_object(
    'winner', l.winner, 'outcome', l.outcome,
    'sets', coalesce((select jsonb_agg(jsonb_build_object('us', s.us_games, 'them', s.them_games,
              'us_tb', s.us_tiebreak, 'them_tb', s.them_tiebreak, 'mtb', s.is_match_tiebreak) order by s.set_number)
            from match_line_sets s where s.line_id = l.id), '[]'::jsonb),
    'them', coalesce((select jsonb_agg(p.person_id order by p.slot) from match_line_players p
            where p.line_id = l.id and p.side = 'them'), '[]'::jsonb)
  ) into v_before from match_lines l where l.id = p_line_id;

  delete from match_line_sets where line_id = p_line_id;
  for v_set in select * from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) loop
    i := i + 1;
    insert into match_line_sets (line_id, set_number, us_games, them_games, us_tiebreak, them_tiebreak, is_match_tiebreak)
    values (p_line_id, i, (v_set->>'us')::smallint, (v_set->>'them')::smallint,
            nullif(v_set->>'us_tb', '')::smallint, nullif(v_set->>'them_tb', '')::smallint,
            coalesce((v_set->>'mtb')::boolean, false));
  end loop;

  update match_lines set winner = p_winner, outcome = case when p_winner is null then null else p_outcome end,
         updated_at = now()
   where id = p_line_id;

  if p_them is not null then
    delete from match_line_players where line_id = p_line_id and side = 'them';
    for i in 1 .. coalesce(array_length(p_them, 1), 0) loop
      if p_them[i] is not null then
        insert into match_line_players (line_id, side, slot, person_id) values (p_line_id, 'them', i, p_them[i]);
      end if;
    end loop;
  end if;

  v_after := jsonb_build_object('winner', p_winner, 'outcome', p_outcome, 'sets', coalesce(p_sets, '[]'::jsonb),
                                'them', coalesce(to_jsonb(p_them), v_before->'them'));
  insert into score_events (line_id, match_id, edited_by, before, after)
  values (p_line_id, v_match, auth.uid(), v_before, v_after);

  -- Mark the match completed once every line has a result.
  update matches m set status = 'completed'
   where m.id = v_match and m.status = 'scheduled'
     and not exists (select 1 from match_lines l where l.match_id = v_match and l.winner is null);
end $$;
grant execute on function save_line_score(uuid, jsonb, line_side, line_outcome, uuid[]) to authenticated;

-- ───────────────────────────── search ─────────────────────────────
create or replace function search_people(q text, max_results int default 20)
returns table (id uuid, full_name text, gender gender, matched_alias text, score real)
language sql stable security invoker set search_path = public, extensions as $$
  with cand as (
    select p.id, p.full_name, p.gender, null::text as matched_alias,
           greatest(similarity(p.full_name, q), case when p.full_name ilike '%' || q || '%' then 0.9 else 0 end) as score
      from people p
     where p.full_name ilike '%' || q || '%' or p.full_name % q
    union all
    select p.id, p.full_name, p.gender, a.alias,
           greatest(similarity(a.alias, q), case when a.alias ilike '%' || q || '%' then 0.85 else 0 end)
      from person_aliases a join people p on p.id = a.person_id
     where a.alias ilike '%' || q || '%' or a.alias % q
  )
  select * from (
    select distinct on (id) id, full_name, gender, matched_alias, score::real
      from cand order by id, score desc
  ) best order by score desc, full_name limit max_results
$$;

create or replace function search_notes(q text, max_results int default 30)
returns setof notes
language sql stable security invoker set search_path = public as $$
  select * from notes where search @@ websearch_to_tsquery('english', q)
  order by ts_rank(search, websearch_to_tsquery('english', q)) desc, created_at desc
  limit max_results
$$;

-- ───────────────────────────── views ─────────────────────────────
-- Team-points result per match (one point per line).
create view match_results with (security_invoker = true) as
select m.id as match_id,
       count(*) filter (where l.winner = 'us') as lines_won,
       count(*) filter (where l.winner = 'them') as lines_lost,
       count(*) filter (where l.winner is null) as lines_pending
  from matches m left join match_lines l on l.match_id = m.id
 group by m.id;

-- Every doubles pairing (either side) with its record together. person_a < person_b.
create view pair_records with (security_invoker = true) as
with pairs as (
  select l.id as line_id, l.match_id, l.line_number, p1.side,
         least(p1.person_id, p2.person_id) as person_a,
         greatest(p1.person_id, p2.person_id) as person_b,
         l.winner
    from match_lines l
    join match_line_players p1 on p1.line_id = l.id and p1.slot = 1
    join match_line_players p2 on p2.line_id = l.id and p2.slot = 2 and p2.side = p1.side
   where l.kind = 'doubles'
)
select person_a, person_b,
       count(*) filter (where winner is not null) as played,
       count(*) filter (where winner = side) as wins,
       count(*) filter (where winner is not null and winner <> side) as losses,
       count(*) as lined_up
  from pairs group by person_a, person_b;

-- ───────────────────────────── RLS ─────────────────────────────
alter table people enable row level security;
alter table app_users enable row level security;
alter table invites enable row level security;
alter table person_aliases enable row level security;
alter table person_contacts enable row level security;
alter table person_external_ids enable row level security;
alter table rating_snapshots enable row level security;
alter table teams enable row level security;
alter table team_members enable row level security;
alter table matches enable row level security;
alter table match_lines enable row level security;
alter table match_line_players enable row level security;
alter table match_line_sets enable row level security;
alter table score_events enable row level security;
alter table availability enable row level security;
alter table notes enable row level security;
alter table play_sessions enable row level security;
alter table session_players enable row level security;
alter table session_games enable row level security;
alter table session_byes enable row level security;

-- Read: every active member reads everything.
do $$
declare t text;
begin
  foreach t in array array['people','app_users','invites','person_aliases','person_contacts','person_external_ids',
    'rating_snapshots','teams','team_members','matches','match_lines','match_line_players','match_line_sets',
    'score_events','availability','notes','play_sessions','session_players','session_games','session_byes']
  loop
    execute format('create policy %I on %I for select to authenticated using (is_member())', t || '_read', t);
  end loop;
end $$;

-- People & their satellites: any member writes; deleting a person is admin-only.
create policy people_ins on people for insert to authenticated with check (is_member());
create policy people_upd on people for update to authenticated using (is_member()) with check (is_member());
create policy people_del on people for delete to authenticated using (is_admin());

create policy aliases_all on person_aliases for all to authenticated using (is_member()) with check (is_member());
create policy contacts_all on person_contacts for all to authenticated using (is_member()) with check (is_member());
create policy extids_all on person_external_ids for all to authenticated using (is_member()) with check (is_member());

-- Ratings: insert-only for members; no update policy (history is never overwritten); admins may delete mistakes.
create policy ratings_ins on rating_snapshots for insert to authenticated
  with check (is_member() and entered_by = auth.uid());
create policy ratings_del on rating_snapshots for delete to authenticated using (is_admin());

-- Teams
create policy teams_ins on teams for insert to authenticated with check (is_member());
create policy teams_upd on teams for update to authenticated using (can_manage_team(id)) with check (can_manage_team(id));
create policy teams_del on teams for delete to authenticated using (is_admin());

create policy tm_ins on team_members for insert to authenticated with check (can_manage_team(team_id));
create policy tm_upd on team_members for update to authenticated using (can_manage_team(team_id)) with check (can_manage_team(team_id));
create policy tm_del on team_members for delete to authenticated using (can_manage_team(team_id));

-- Matches & lineups: captains of our team. Opponent-side players and scores go through save_line_score().
create policy matches_ins on matches for insert to authenticated with check (can_manage_team(team_id));
create policy matches_upd on matches for update to authenticated using (can_manage_team(team_id)) with check (can_manage_team(team_id));
create policy matches_del on matches for delete to authenticated using (can_manage_team(team_id));

create policy lines_ins on match_lines for insert to authenticated
  with check (can_manage_team((select team_id from matches where id = match_id)));
create policy lines_del on match_lines for delete to authenticated
  using (can_manage_team((select team_id from matches where id = match_id)));

create policy mlp_us_ins on match_line_players for insert to authenticated with check (
  side = 'us' and can_manage_team((select m.team_id from match_lines l join matches m on m.id = l.match_id where l.id = line_id)));
create policy mlp_us_upd on match_line_players for update to authenticated
  using (side = 'us' and can_manage_team((select m.team_id from match_lines l join matches m on m.id = l.match_id where l.id = line_id)))
  with check (side = 'us' and can_manage_team((select m.team_id from match_lines l join matches m on m.id = l.match_id where l.id = line_id)));
create policy mlp_us_del on match_line_players for delete to authenticated using (
  side = 'us' and can_manage_team((select m.team_id from match_lines l join matches m on m.id = l.match_id where l.id = line_id)));

-- Availability: yourself, or a captain of the match's team.
create policy avail_write on availability for all to authenticated
  using (is_member() and (person_id = my_person_id() or can_manage_team((select team_id from matches where id = match_id))))
  with check (is_member() and (person_id = my_person_id() or can_manage_team((select team_id from matches where id = match_id))));

-- Notes: anyone writes, author (or admin) edits/deletes.
create policy notes_ins on notes for insert to authenticated with check (is_member() and author_id = auth.uid());
create policy notes_upd on notes for update to authenticated
  using (author_id = auth.uid() or is_admin()) with check (author_id = auth.uid() or is_admin());
create policy notes_del on notes for delete to authenticated using (author_id = auth.uid() or is_admin());

-- Casual play: any member.
create policy ps_all on play_sessions for all to authenticated using (is_member()) with check (is_member());
create policy sp_all on session_players for all to authenticated using (is_member()) with check (is_member());
create policy sg_all on session_games for all to authenticated using (is_member()) with check (is_member());
create policy sb_all on session_byes for all to authenticated using (is_member()) with check (is_member());

-- app_users / invites / score_events / match_line_sets: no client write policies (service role or RPC only).
