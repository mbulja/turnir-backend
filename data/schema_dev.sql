-- ============================================================
-- PODSTRANA KICKOFF TRACKER — SCHEMA
-- Korak 1: Pokreni ovo PRVO u dev Supabase SQL editoru
-- ============================================================

-- Sequences moraju biti kreirane PRIJE tablica koje ih koriste
CREATE SEQUENCE IF NOT EXISTS admins_admin_id_seq;
CREATE SEQUENCE IF NOT EXISTS match_players_match_player_id_seq;
CREATE SEQUENCE IF NOT EXISTS news_id_seq;
CREATE SEQUENCE IF NOT EXISTS bracket_slots_slot_id_seq;

CREATE TABLE public.admins (
  admin_id integer NOT NULL DEFAULT nextval('admins_admin_id_seq'::regclass),
  username character varying NOT NULL,
  password_hash character varying NOT NULL,
  CONSTRAINT admins_pkey PRIMARY KEY (admin_id)
);

CREATE TABLE public.card_types (
  card_type_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  name character varying NOT NULL,
  CONSTRAINT card_types_pkey PRIMARY KEY (card_type_id)
);

CREATE TABLE public.categories (
  category_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  name character varying NOT NULL,
  CONSTRAINT categories_pkey PRIMARY KEY (category_id)
);

CREATE TABLE public.rounds (
  round_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  round_name character varying,
  CONSTRAINT rounds_pkey PRIMARY KEY (round_id)
);

CREATE TABLE public.players (
  player_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  first_name character varying NOT NULL,
  last_name character varying NOT NULL,
  birth_date date NOT NULL,
  is_dummy_player boolean DEFAULT false,
  CONSTRAINT players_pkey PRIMARY KEY (player_id)
);

-- tournaments.year je plain integer (bez IDENTITY) — namjerno
CREATE TABLE public.tournaments (
  year integer NOT NULL,
  name character varying,
  start_date date,
  end_date date,
  status character varying DEFAULT 'pending'::character varying,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT tournaments_pkey PRIMARY KEY (year)
);

CREATE TABLE public.sponsors (
  sponsor_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  name character varying,
  logo_url character varying,
  tier character varying,
  CONSTRAINT sponsors_pkey PRIMARY KEY (sponsor_id)
);

CREATE TABLE public.tournament_sponsors (
  year integer NOT NULL,
  sponsor_id integer NOT NULL,
  tournament_year integer,
  CONSTRAINT tournament_sponsors_pkey PRIMARY KEY (year, sponsor_id),
  CONSTRAINT tournament_sponsors_year_fkey FOREIGN KEY (year) REFERENCES public.tournaments(year),
  CONSTRAINT tournament_sponsors_sponsor_id_fkey FOREIGN KEY (sponsor_id) REFERENCES public.sponsors(sponsor_id)
);

CREATE TABLE public.teams (
  team_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  year integer NOT NULL,
  category_id integer NOT NULL,
  team_name character varying NOT NULL,
  team_photo character varying,
  CONSTRAINT teams_pkey PRIMARY KEY (team_id),
  CONSTRAINT fk_category FOREIGN KEY (category_id) REFERENCES public.categories(category_id)
);

CREATE TABLE public.player_teams (
  player_id integer NOT NULL,
  team_id integer NOT NULL,
  CONSTRAINT player_teams_pkey PRIMARY KEY (player_id, team_id),
  CONSTRAINT player_teams_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(player_id),
  CONSTRAINT player_teams_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(team_id)
);

CREATE TABLE public.matches (
  match_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  year integer NOT NULL,
  round_id integer,
  match_date date NOT NULL,
  match_time time without time zone NOT NULL,
  status character varying NOT NULL,
  category_id integer,
  duration integer NOT NULL,
  current_minute integer NOT NULL DEFAULT 0,
  penalty_home integer,
  penalty_away integer,
  tournament_year integer,
  CONSTRAINT matches_pkey PRIMARY KEY (match_id),
  CONSTRAINT matches_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(category_id)
);

CREATE TABLE public.match_teams (
  match_id integer NOT NULL,
  team_id integer NOT NULL,
  score integer,
  winner_yn boolean,
  team_order integer,
  CONSTRAINT match_teams_pkey PRIMARY KEY (match_id, team_id),
  CONSTRAINT match_teams_match_id_fkey FOREIGN KEY (match_id) REFERENCES public.matches(match_id),
  CONSTRAINT match_teams_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(team_id)
);

CREATE TABLE public.goals (
  goal_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  match_id integer NOT NULL,
  player_id integer,
  goal_minute integer NOT NULL,
  is_own_goal boolean DEFAULT false,
  team_id integer,
  CONSTRAINT goals_pkey PRIMARY KEY (goal_id)
);

CREATE TABLE public.cards (
  card_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  match_id integer NOT NULL,
  player_id integer NOT NULL,
  card_type_id integer NOT NULL,
  minute integer NOT NULL,
  CONSTRAINT cards_pkey PRIMARY KEY (card_id)
);

CREATE TABLE public.match_players (
  match_player_id bigint NOT NULL DEFAULT nextval('match_players_match_player_id_seq'::regclass),
  match_id bigint NOT NULL,
  player_id bigint NOT NULL,
  CONSTRAINT match_players_pkey PRIMARY KEY (match_player_id)
);

CREATE TABLE public.simple_brackets (
  bracket_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  category_id integer,
  bracket_name character varying,
  bracket_data jsonb,
  tournament_year integer,
  CONSTRAINT simple_brackets_pkey PRIMARY KEY (bracket_id),
  CONSTRAINT simple_brackets_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(category_id)
);

CREATE TABLE public.news (
  id integer NOT NULL DEFAULT nextval('news_id_seq'::regclass),
  title character varying NOT NULL,
  content text NOT NULL,
  description text,
  author character varying NOT NULL,
  image character varying,
  date timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
  created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
  tournament_year integer,
  CONSTRAINT news_pkey PRIMARY KEY (id)
);

CREATE TABLE public.tournament_entries (
  entry_id integer GENERATED ALWAYS AS IDENTITY NOT NULL,
  tournament_year integer,
  team_id integer,
  category_id integer,
  registered_at timestamp with time zone DEFAULT now(),
  CONSTRAINT tournament_entries_pkey PRIMARY KEY (entry_id),
  CONSTRAINT fk_tournament_entries_tournament_year FOREIGN KEY (tournament_year) REFERENCES public.tournaments(year),
  CONSTRAINT fk_tournament_entries_team FOREIGN KEY (team_id) REFERENCES public.teams(team_id),
  CONSTRAINT fk_tournament_entries_category FOREIGN KEY (category_id) REFERENCES public.categories(category_id)
);

CREATE TABLE public.bracket_slots (
  slot_id integer NOT NULL DEFAULT nextval('bracket_slots_slot_id_seq'::regclass),
  tournament_year integer,
  category_id integer,
  round_number integer NOT NULL,
  position integer NOT NULL,
  team_id integer,
  match_id integer,
  source_slot_a integer,
  source_slot_b integer,
  status character varying DEFAULT 'pending'::character varying,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT bracket_slots_pkey PRIMARY KEY (slot_id),
  CONSTRAINT fk_bracket_slots_tournament_year FOREIGN KEY (tournament_year) REFERENCES public.tournaments(year),
  CONSTRAINT fk_bracket_slots_category FOREIGN KEY (category_id) REFERENCES public.categories(category_id),
  CONSTRAINT fk_bracket_slots_team FOREIGN KEY (team_id) REFERENCES public.teams(team_id),
  CONSTRAINT fk_bracket_slots_match FOREIGN KEY (match_id) REFERENCES public.matches(match_id),
  CONSTRAINT fk_bracket_slots_source_a FOREIGN KEY (source_slot_a) REFERENCES public.bracket_slots(slot_id),
  CONSTRAINT fk_bracket_slots_source_b FOREIGN KEY (source_slot_b) REFERENCES public.bracket_slots(slot_id)
);

