# The Captain's Captain — Plan

Invite-only web app for a small group of USTA league friends: captaining, scouting, casual play.
Next.js 16 (App Router, TS) · Tailwind 4 · Supabase (Postgres, magic-link auth, RLS). Mobile-first.

## Architecture in one paragraph

One normalized Postgres schema (below) behind Supabase RLS. Every screen is a view over the same
people / teams / matches / ratings / notes. Server Components read through the user's session (RLS
applies); mutations are Server Actions, also under the user's session. The service-role key is used in
exactly two places: sending invites and the seed script. All league logic (lineup validation, rating
resolution, quads rotation, practice scheduling) lives in pure TypeScript modules under `src/lib/domain`
with unit tests, so the rules can be checked without a database and reused by Phase 3's lineup
suggester.

## Data model

| Table | Purpose |
|---|---|
| `app_users` | auth user → Person link, `is_admin`. Created when an admin invites. |
| `invites` | who invited whom, when, accepted_at. |
| `people` | name, gender, handedness, preferred side, optional `user_id`. Most rows never log in (opponents). |
| `person_aliases` | nicknames; trigram-indexed with names for search. |
| `person_contacts` | email / phone / other. |
| `person_external_ids` | (source, external id, url) — the seam Phase 2 identity resolution writes to. |
| `rating_snapshots` | append-only history: source enum, value, as_of, source_url, entered_by. No UPDATE policy; deletes admin-only. |
| `notes` | first-class: subject is exactly one of person / pairing (canonical a<b) / match / team. Full-text indexed. |
| `teams` | `is_ours`, league_type, age division, level, season, section/district, line format (# singles, # doubles), rule parameters (combined limit, individual max, partner gap, gender rule). Opponent teams use the same table. |
| `team_members` | person × team with role (captain, co_captain, player). A person can be on many teams. |
| `matches` | our team vs opponent team, starts_at, site, home/away, status. |
| `match_lines` | kind (singles/doubles), line number, winner, retired/default flags. |
| `match_line_players` | line × side (us/them) × slot × person. Used for both our lineup and their players. |
| `match_line_sets` | set scores incl. tiebreaks / match tiebreak. |
| `score_events` | append-only edit history: who, when, before/after JSON. Written by a `save_line_score` RPC so the change and its history are atomic. |
| `availability` | person × match: yes / no / maybe + note. |
| `play_sessions`, `session_players`, `session_games`, `session_byes` | casual play: quads or multi-court practice; arrival/leave rounds per player; per-court games and scores. |

### Authorization (RLS)
- Read: any signed-in member (`app_users` row) reads everything. It's a friends group; scouting needs it.
- Create people, aliases, contacts, ratings, notes, sessions: any member.
- Teams/roster/schedule/lineups: the team's captain or co-captain, or an admin.
- Scores: any member of either the team or an admin (spec: "any team member"). Every change is logged.
- Availability: yourself, or a captain of that team.
- Notes: anyone may write; only the author (or an admin) may edit/delete.
- Invites: admins only, via a server action using the service role. Public signup is disabled in
  Supabase auth config, and sign-in uses `shouldCreateUser: false`, so an uninvited email cannot get in.

## League rules (as encoded)

Rules are parameters on the team, defaulted from league type + level, editable because sections differ.

- **Effective NTRP for validation**: latest `USTA_NTRP_YE`; else latest `USTA_SELF`; else `MANUAL`
  (flagged "unofficial"). TennisRecord/UTR/WTN are shown, never used for eligibility.
- **Adult / singles / doubles leagues**: each player ≤ team level; gender per team (men/women).
- **Mixed (e.g. 7.0)**: each doubles line is one man + one woman; partners' sum ≤ combined level;
  each player ≤ level/2 + 0.5.
- **Combo (e.g. 7.0)**: partners' sum ≤ combined level; each player ≤ level/2 + 0.5; optional
  max partner gap (default 1.0 — this is a local rule in many sections; toggleable).
- **Every format**: a player appears on at most one line; players must be on the roster; unavailable
  players are a warning, not an error; incomplete lines are warnings.
- Validation returns errors vs warnings per line; the lineup builder shows them inline.

## Casual play algorithms

- **Quads**: 4 players, 3 games: AB–CD, AC–BD, AD–BC. Individual points = games won across the three.
- **Multi-court practice** (N players, M courts, R rounds, tennis or pickleball): rounds are generated
  from the *current* active roster plus the history of played rounds. Per round: choose byes
  (fewest byes so far first, random tiebreak), then search for court groupings and team splits that
  minimize a cost = repeat-partner penalty (heavy, quadratic) + repeat-opponent penalty + rating
  imbalance between the two teams on a court (+ small weight for mixing levels across courts).
  Search = seeded random restarts + pairwise-swap hill climbing; deterministic for a given seed.
  Late arrival / early leave marks the player and regenerates only unplayed rounds.

## Screens (Phase 1)

Bottom tab bar: **Home** (next matches, my availability prompts, recent results) · **Teams** · **People**
· **Play** · **Admin** (admins).

- Team: roster (roles), schedule, availability grid, CSV schedule import, team notes.
- Match: details, availability, lineup builder (drag or tap-to-place, live validation, partner history
  inline), opponent players per line, score entry per line, edit history, match notes.
- Person: ratings history + add, aliases, contacts, notes (person + pairings), teams, match history.
- Play: create quads or practice session, check in players, generate rounds, enter scores, standings.

## Phase 2 — importers (not built yet)

`Importer` interface: `{ id, canHandle(url|html), parse(html, ctx) → NormalizedImport }` where
`NormalizedImport = { persons[], teams[], matches[], ratings[] }` carrying source IDs. A fetcher wraps
importers with an on-disk/DB cache, a per-host rate limit, and an identifying user agent. Parsers are
tested only against `/fixtures`. Identity resolution: candidate scoring by external ID, then name +
aliases + team overlap; exact external-ID hits auto-link, everything else goes to a review queue.
Nothing merges silently. `person_external_ids` exists in Phase 1 so imports have somewhere to land.

## Phase 3 — scouting & suggestions (not built yet)

Scouting report per upcoming match from `match_line_players` + `rating_snapshots` + `notes`. Predicted
opponent lineup = frequency × recency model per line with confidence. Lineup suggester = search over
legal lineups using the Phase 1 validator, scored on rating, pair chemistry (record + notes), and the
predicted opponent lineup, with the score breakdown shown as the reasoning.

## Build order for Phase 1

1. Schema + RLS migration; seed script.
2. Domain modules + tests: ratings, lineup validation, quads, practice scheduler, CSV parsing.
3. Auth (magic link + code), proxy session refresh, invites/admin.
4. People, Teams, Matches, Availability, Lineup builder, Scores.
5. Sessions UI.
6. Verify against a local Supabase stack end to end.
