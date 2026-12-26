-- ============================================================================
-- SANDS ARCADE — Initial Schema, RLS Policies & Server-Authoritative RPCs
-- Migration: 20261226000001_initial_schema.sql
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    username text not null unique check (char_length(username) between 3 and 24 and username ~ '^[a-zA-Z0-9_]+$'),
    avatar_url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.player_game_progress (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    game_id text not null check (game_id in ('prince', 'snake', 'breakout', 'flappy')),
    best_score integer not null default 0 check (best_score >= 0),
    completed_levels integer[] not null default '{}',
    highest_unlocked_level integer not null default 1 check (highest_unlocked_level >= 1),
    best_times jsonb not null default '{}'::jsonb,
    total_games integer not null default 0 check (total_games >= 0),
    total_food integer not null default 0 check (total_food >= 0),
    highest_distance integer not null default 0 check (highest_distance >= 0),
    wins integer not null default 0 check (wins >= 0),
    losses integer not null default 0 check (losses >= 0),
    updated_at timestamptz not null default now(),
    unique (user_id, game_id)
);

create table if not exists public.game_scores (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    game_id text not null check (game_id in ('prince', 'snake', 'breakout', 'flappy')),
    score integer not null check (score >= 0),
    levels_completed integer not null default 0 check (levels_completed >= 0),
    distance integer not null default 0 check (distance >= 0),
    food_collected integer not null default 0 check (food_collected >= 0),
    duration_ms integer check (duration_ms is null or duration_ms >= 0),
    mode text not null default 'single' check (mode in ('single', 'multiplayer')),
    created_at timestamptz not null default now()
);

create table if not exists public.rooms (
    id uuid primary key default gen_random_uuid(),
    code text not null unique check (char_length(code) = 6 and code = upper(code)),
    host_id uuid not null references public.profiles(id) on delete cascade,
    visibility text not null default 'private' check (visibility in ('private', 'public')),
    game_id text not null default 'prince' check (game_id in ('prince', 'snake', 'breakout', 'flappy')),
    challenge_config jsonb not null default '{"startLevel":1,"levelCount":1}'::jsonb,
    max_players integer not null default 4 check (max_players between 2 and 8),
    status text not null default 'waiting' check (status in ('waiting', 'countdown', 'in_progress', 'finished', 'cancelled')),
    created_at timestamptz not null default now(),
    started_at timestamptz,
    finished_at timestamptz
);

create table if not exists public.room_players (
    id uuid primary key default gen_random_uuid(),
    room_id uuid not null references public.rooms(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    is_ready boolean not null default false,
    is_connected boolean not null default true,
    last_seen_at timestamptz not null default now(),
    joined_at timestamptz not null default now(),
    unique (room_id, user_id)
);

create table if not exists public.matches (
    id uuid primary key default gen_random_uuid(),
    room_id uuid not null references public.rooms(id) on delete cascade,
    game_id text not null check (game_id in ('prince', 'snake', 'breakout', 'flappy')),
    challenge_config jsonb not null,
    status text not null default 'countdown' check (status in ('countdown', 'in_progress', 'finished')),
    countdown_starts_at timestamptz not null,
    started_at timestamptz not null,
    finished_at timestamptz,
    winner_id uuid references public.profiles(id) on delete set null,
    disconnect_timeout_sec integer not null default 60,
    created_at timestamptz not null default now()
);

create table if not exists public.match_results (
    id uuid primary key default gen_random_uuid(),
    match_id uuid not null references public.matches(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    status text not null default 'racing' check (status in ('racing', 'finished', 'disconnected', 'dnf')),
    score integer not null default 0 check (score >= 0),
    levels_completed integer not null default 0 check (levels_completed >= 0),
    current_level integer not null default 1 check (current_level >= 1),
    progress_value integer not null default 0 check (progress_value >= 0),
    duration_ms integer check (duration_ms is null or duration_ms >= 0),
    rank integer check (rank is null or rank >= 1),
    is_winner boolean not null default false,
    started_at timestamptz,
    finished_at timestamptz,
    validated boolean not null default false,
    validation_note text,
    unique (match_id, user_id)
);

create table if not exists public.achievements (
    id text primary key,
    title text not null,
    description text not null,
    game_id text check (game_id is null or game_id in ('prince', 'snake', 'breakout', 'flappy')),
    requirement jsonb not null default '{}'::jsonb
);

create table if not exists public.player_achievements (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    achievement_id text not null references public.achievements(id) on delete cascade,
    unlocked_at timestamptz not null default now(),
    unique (user_id, achievement_id)
);

-- Indexes
create index if not exists idx_pgp_user on public.player_game_progress(user_id);
create index if not exists idx_scores_game_score on public.game_scores(game_id, score desc);
create index if not exists idx_scores_created on public.game_scores(created_at desc);
create index if not exists idx_scores_user on public.game_scores(user_id);
create index if not exists idx_rooms_code on public.rooms(code);
create index if not exists idx_rooms_public_waiting on public.rooms(visibility, status) where visibility = 'public' and status = 'waiting';
create index if not exists idx_room_players_room on public.room_players(room_id);
create index if not exists idx_matches_room on public.matches(room_id);
create index if not exists idx_match_results_match on public.match_results(match_id);
create index if not exists idx_match_results_user on public.match_results(user_id);

-- ----------------------------------------------------------------------------
-- 2. PROFILE AUTO-CREATION TRIGGER
-- ----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
    base_name text;
    final_name text;
begin
    base_name := regexp_replace(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1), 'player'), '[^a-zA-Z0-9_]', '', 'g');
    if char_length(base_name) < 3 then
        base_name := 'player_' || substring(replace(new.id::text, '-', '') from 1 for 6);
    end if;
    base_name := substring(base_name from 1 for 20);
    final_name := base_name;

    if exists (select 1 from public.profiles where lower(username) = lower(final_name)) then
        final_name := substring(base_name from 1 for 15) || '_' || substring(replace(new.id::text, '-', '') from 1 for 4);
    end if;

    insert into public.profiles (id, username, avatar_url)
    values (new.id, final_name, new.raw_user_meta_data->>'avatar_url')
    on conflict (id) do nothing;

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.player_game_progress enable row level security;
alter table public.game_scores enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.matches enable row level security;
alter table public.match_results enable row level security;
alter table public.achievements enable row level security;
alter table public.player_achievements enable row level security;

-- profiles
create policy "profiles_select_all" on public.profiles for select using (true);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- player_game_progress
create policy "pgp_select_own" on public.player_game_progress for select using (auth.uid() = user_id);
create policy "pgp_insert_own" on public.player_game_progress for insert with check (auth.uid() = user_id);
create policy "pgp_update_own" on public.player_game_progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- game_scores
create policy "scores_select_all" on public.game_scores for select using (true);
create policy "scores_insert_own" on public.game_scores for insert with check (auth.uid() = user_id);

-- rooms (public waiting rooms or participant rooms)
create policy "rooms_select_visible" on public.rooms for select using (
    (visibility = 'public' and status = 'waiting')
    or host_id = auth.uid()
    or exists (select 1 from public.room_players rp where rp.room_id = id and rp.user_id = auth.uid())
);
create policy "rooms_update_host_waiting" on public.rooms for update
    using (host_id = auth.uid() and status = 'waiting')
    with check (host_id = auth.uid());

-- room_players
create policy "room_players_select_members" on public.room_players for select using (
    user_id = auth.uid()
    or exists (select 1 from public.room_players rp where rp.room_id = room_id and rp.user_id = auth.uid())
    or exists (select 1 from public.rooms r where r.id = room_id and r.visibility = 'public' and r.status = 'waiting')
);
create policy "room_players_update_own" on public.room_players for update
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
create policy "room_players_delete_own" on public.room_players for delete using (user_id = auth.uid());

-- matches (read-only for clients; written via trusted RPCs)
create policy "matches_select_participants" on public.matches for select using (
    exists (select 1 from public.match_results mr where mr.match_id = id and mr.user_id = auth.uid())
    or exists (select 1 from public.room_players rp where rp.room_id = room_id and rp.user_id = auth.uid())
    or status = 'finished'
);

-- match_results (read-only for clients; written via trusted RPCs only!)
create policy "match_results_select_participants" on public.match_results for select using (
    user_id = auth.uid()
    or exists (select 1 from public.match_results mr where mr.match_id = match_id and mr.user_id = auth.uid())
    or exists (select 1 from public.matches m where m.id = match_id and m.status = 'finished')
);

-- achievements
create policy "achievements_select_all" on public.achievements for select using (true);
create policy "player_achievements_select_own" on public.player_achievements for select using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. HELPER FUNCTIONS & SERVER-AUTHORITATIVE RPCs
-- ----------------------------------------------------------------------------

create or replace function public.generate_room_code()
returns text
language plpgsql
as $$
declare
    chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    res text;
    i integer;
begin
    loop
        res := '';
        for i in 1..6 loop
            res := res || substr(chars, floor(random() * length(chars) + 1)::int, 1);
        end loop;
        exit when not exists (select 1 from public.rooms where code = res);
    end loop;
    return res;
end;
$$;

-- Create room
create or replace function public.create_room(
    p_game_id text,
    p_visibility text default 'private',
    p_max_players integer default 4,
    p_challenge_config jsonb default '{}'::jsonb
)
returns public.rooms
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_room public.rooms;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;
    if p_game_id not in ('prince', 'snake', 'breakout', 'flappy') then raise exception 'Invalid game'; end if;
    if p_visibility not in ('private', 'public') then raise exception 'Invalid visibility'; end if;
    if p_max_players < 2 or p_max_players > 8 then raise exception 'max_players must be 2..8'; end if;

    insert into public.rooms (code, host_id, visibility, game_id, challenge_config, max_players, status)
    values (public.generate_room_code(), v_uid, p_visibility, p_game_id, coalesce(p_challenge_config, '{}'::jsonb), p_max_players, 'waiting')
    returning * into v_room;

    insert into public.room_players (room_id, user_id, is_ready, is_connected)
    values (v_room.id, v_uid, true, true);

    return v_room;
end;
$$;

-- Join room by code
create or replace function public.join_room_by_code(p_code text)
returns public.rooms
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_room public.rooms;
    v_count integer;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;

    select * into v_room from public.rooms where code = upper(trim(p_code)) for update;
    if not found then raise exception 'Room not found'; end if;

    if exists (select 1 from public.room_players where room_id = v_room.id and user_id = v_uid) then
        update public.room_players set is_connected = true, last_seen_at = now()
        where room_id = v_room.id and user_id = v_uid;
        return v_room;
    end if;

    if v_room.status <> 'waiting' then raise exception 'Match has already started'; end if;

    select count(*) into v_count from public.room_players where room_id = v_room.id;
    if v_count >= v_room.max_players then raise exception 'Room is full'; end if;

    insert into public.room_players (room_id, user_id, is_ready, is_connected)
    values (v_room.id, v_uid, false, true);

    return v_room;
end;
$$;

-- Host updates room settings (only while waiting)
create or replace function public.update_room_settings(
    p_room_id uuid,
    p_game_id text,
    p_visibility text,
    p_max_players integer,
    p_challenge_config jsonb
)
returns public.rooms
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_room public.rooms;
    v_count integer;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;
    select * into v_room from public.rooms where id = p_room_id for update;
    if not found then raise exception 'Room not found'; end if;
    if v_room.host_id <> v_uid then raise exception 'Only the host can change room settings'; end if;
    if v_room.status <> 'waiting' then raise exception 'Settings are locked once match starts'; end if;

    select count(*) into v_count from public.room_players where room_id = p_room_id;
    if p_max_players < v_count or p_max_players < 2 or p_max_players > 8 then
        raise exception 'Invalid max_players for current lobby size';
    end if;

    update public.rooms
    set game_id = p_game_id,
        visibility = p_visibility,
        max_players = p_max_players,
        challenge_config = coalesce(p_challenge_config, '{}'::jsonb)
    where id = p_room_id
    returning * into v_room;

    return v_room;
end;
$$;

-- Toggle ready
create or replace function public.set_room_ready(p_room_id uuid, p_ready boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then raise exception 'Authentication required'; end if;
    update public.room_players
    set is_ready = p_ready, is_connected = true, last_seen_at = now()
    where room_id = p_room_id and user_id = v_uid;
end;
$$;

-- Leave room (reassigns host if host leaves waiting room)
create or replace function public.leave_room(p_room_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_room public.rooms;
    v_next_host uuid;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;
    select * into v_room from public.rooms where id = p_room_id for update;
    if not found then return; end if;

    delete from public.room_players where room_id = p_room_id and user_id = v_uid;

    select user_id into v_next_host from public.room_players
    where room_id = p_room_id order by joined_at asc limit 1;

    if v_next_host is null then
        update public.rooms set status = 'cancelled' where id = p_room_id and status = 'waiting';
    elsif v_room.host_id = v_uid then
        update public.rooms set host_id = v_next_host where id = p_room_id;
    end if;
end;
$$;

-- Start match (locks settings, requires >=2 ready players, creates shared countdown)
create or replace function public.start_match(p_room_id uuid)
returns public.matches
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_room public.rooms;
    v_total integer;
    v_not_ready integer;
    v_match public.matches;
    v_countdown_at timestamptz := now() + interval '1 second';
    v_start_at timestamptz := now() + interval '4 seconds';
begin
    if v_uid is null then raise exception 'Authentication required'; end if;
    select * into v_room from public.rooms where id = p_room_id for update;
    if not found then raise exception 'Room not found'; end if;
    if v_room.host_id <> v_uid then raise exception 'Only the host can start the match'; end if;
    if v_room.status <> 'waiting' then raise exception 'Match already started'; end if;

    select count(*), count(*) filter (where not is_ready)
    into v_total, v_not_ready
    from public.room_players where room_id = p_room_id;

    if v_total < 2 then raise exception 'Need at least 2 players to start'; end if;
    if v_not_ready > 0 then raise exception 'All players must be ready'; end if;

    update public.rooms set status = 'countdown', started_at = v_start_at where id = p_room_id;

    insert into public.matches (room_id, game_id, challenge_config, status, countdown_starts_at, started_at)
    values (p_room_id, v_room.game_id, v_room.challenge_config, 'countdown', v_countdown_at, v_start_at)
    returning * into v_match;

    insert into public.match_results (match_id, user_id, status, started_at)
    select v_match.id, rp.user_id, 'racing', v_start_at
    from public.room_players rp
    where rp.room_id = p_room_id;

    return v_match;
end;
$$;

-- Lightweight progress update (never stream every frame)
create or replace function public.update_match_progress(
    p_match_id uuid,
    p_score integer,
    p_levels_completed integer,
    p_current_level integer,
    p_progress_value integer
)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
begin
    if v_uid is null then raise exception 'Authentication required'; end if;

    update public.matches
    set status = 'in_progress'
    where id = p_match_id and status = 'countdown' and now() >= started_at;

    update public.match_results
    set score = greatest(score, coalesce(p_score, 0)),
        levels_completed = greatest(levels_completed, coalesce(p_levels_completed, 0)),
        current_level = greatest(current_level, coalesce(p_current_level, 1)),
        progress_value = greatest(progress_value, coalesce(p_progress_value, 0))
    where match_id = p_match_id and user_id = v_uid and status = 'racing';
end;
$$;

-- Server-authoritative completion & winner validation
create or replace function public.submit_match_completion(
    p_match_id uuid,
    p_score integer,
    p_levels_completed integer,
    p_level_sequence integer[] default '{}'
)
returns public.match_results
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_match public.matches;
    v_res public.match_results;
    v_target integer;
    v_duration_ms integer;
    v_next_rank integer;
    v_valid boolean := true;
    v_note text := 'validated';
    v_remaining integer;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;

    select * into v_match from public.matches where id = p_match_id for update;
    if not found then raise exception 'Match not found'; end if;

    select * into v_res from public.match_results where match_id = p_match_id and user_id = v_uid for update;
    if not found then raise exception 'Not a participant in this match'; end if;
    if v_res.status = 'finished' then return v_res; end if;

    if now() < v_match.started_at then
        raise exception 'Match has not started yet';
    end if;

    v_duration_ms := greatest(1000, floor(extract(epoch from (now() - v_match.started_at)) * 1000)::int);

    -- Validate challenge requirements server-side
    if v_match.game_id = 'prince' then
        v_target := coalesce((v_match.challenge_config->>'levelCount')::int, 1);
        if p_levels_completed < v_target then
            v_valid := false;
            v_note := 'Insufficient levels completed for Prince challenge';
        elsif v_duration_ms < (v_target * 2500) then
            v_valid := false;
            v_note := 'Completion time below minimum physical threshold';
        end if;
    elsif v_match.game_id = 'breakout' then
        v_target := coalesce((v_match.challenge_config->>'levelCount')::int, 1);
        if p_levels_completed < v_target then
            v_valid := false;
            v_note := 'Insufficient levels completed for Breaker challenge';
        elsif v_duration_ms < (v_target * 4000) then
            v_valid := false;
            v_note := 'Completion time below minimum physical threshold';
        end if;
    elsif v_match.game_id = 'snake' then
        v_target := coalesce((v_match.challenge_config->>'targetScore')::int, 100);
        if p_score < v_target then
            v_valid := false;
            v_note := 'Score below target';
        end if;
    elsif v_match.game_id = 'flappy' then
        v_target := coalesce((v_match.challenge_config->>'targetScore')::int, 10);
        if p_score < v_target then
            v_valid := false;
            v_note := 'Score below target';
        end if;
    end if;

    if not v_valid then
        update public.match_results
        set validated = false, validation_note = v_note
        where id = v_res.id
        returning * into v_res;
        return v_res;
    end if;

    select coalesce(max(rank), 0) + 1 into v_next_rank
    from public.match_results where match_id = p_match_id and validated = true;

    update public.match_results
    set status = 'finished',
        score = greatest(score, coalesce(p_score, 0)),
        levels_completed = greatest(levels_completed, coalesce(p_levels_completed, 0)),
        duration_ms = v_duration_ms,
        rank = v_next_rank,
        is_winner = (v_next_rank = 1),
        finished_at = now(),
        validated = true,
        validation_note = v_note
    where id = v_res.id
    returning * into v_res;

    -- Record score entry
    insert into public.game_scores (user_id, game_id, score, levels_completed, duration_ms, mode)
    values (v_uid, v_match.game_id, v_res.score, v_res.levels_completed, v_duration_ms, 'multiplayer');

    -- Update player aggregate progress (win/loss + best score)
    insert into public.player_game_progress (user_id, game_id, best_score, total_games, wins, losses)
    values (v_uid, v_match.game_id, v_res.score, 1, case when v_next_rank = 1 then 1 else 0 end, case when v_next_rank > 1 then 1 else 0 end)
    on conflict (user_id, game_id) do update set
        best_score = greatest(player_game_progress.best_score, excluded.best_score),
        total_games = player_game_progress.total_games + 1,
        wins = player_game_progress.wins + excluded.wins,
        losses = player_game_progress.losses + excluded.losses,
        updated_at = now();

    -- First valid finisher sets match winner
    if v_next_rank = 1 then
        update public.matches set status = 'in_progress', winner_id = v_uid where id = p_match_id;
        insert into public.player_achievements (user_id, achievement_id)
        values (v_uid, 'first_win')
        on conflict do nothing;
    end if;

    -- Check if all players finished
    select count(*) into v_remaining from public.match_results where match_id = p_match_id and status = 'racing';
    if v_remaining = 0 then
        update public.matches set status = 'finished', finished_at = now() where id = p_match_id;
        update public.rooms set status = 'finished', finished_at = now() where id = v_match.room_id;
    end if;

    return v_res;
end;
$$;

-- Idempotent guest-to-cloud progress migration (never overwrites better cloud data)
create or replace function public.merge_guest_progress(p_payload jsonb)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
    v_uid uuid := auth.uid();
    v_game text;
    v_data jsonb;
    v_best integer;
    v_highest integer;
    v_levels integer[];
    v_games integer;
    v_food integer;
    v_dist integer;
    v_existing public.player_game_progress;
    v_merged_levels integer[];
    v_merged_times jsonb;
begin
    if v_uid is null then raise exception 'Authentication required'; end if;

    for v_game in select unnest(array['prince','snake','breakout','flappy']) loop
        v_data := p_payload->v_game;
        if v_data is null then continue; end if;

        v_best := greatest(0, coalesce((v_data->>'bestScore')::int, 0));
        v_highest := greatest(1, coalesce((v_data->>'highestUnlockedLevel')::int, 1));
        v_games := greatest(0, coalesce((v_data->>'totalGames')::int, 0));
        v_food := greatest(0, coalesce((v_data->>'totalFood')::int, 0));
        v_dist := greatest(0, coalesce((v_data->>'highestDistance')::int, 0));
        v_levels := coalesce(array(select jsonb_array_elements_text(coalesce(v_data->'completedLevels', '[]'::jsonb))::int), '{}');

        select * into v_existing from public.player_game_progress where user_id = v_uid and game_id = v_game;

        if not found then
            insert into public.player_game_progress (
                user_id, game_id, best_score, completed_levels, highest_unlocked_level,
                best_times, total_games, total_food, highest_distance
            ) values (
                v_uid, v_game, v_best, v_levels, v_highest,
                coalesce(v_data->'bestTimes', '{}'::jsonb), v_games, v_food, v_dist
            );
        else
            select array_agg(distinct x order by x) into v_merged_levels
            from unnest(coalesce(v_existing.completed_levels, '{}') || v_levels) as t(x);

            v_merged_times := coalesce(v_existing.best_times, '{}'::jsonb) || coalesce(v_data->'bestTimes', '{}'::jsonb);

            update public.player_game_progress
            set best_score = greatest(best_score, v_best),
                completed_levels = coalesce(v_merged_levels, '{}'),
                highest_unlocked_level = greatest(highest_unlocked_level, v_highest),
                best_times = v_merged_times,
                total_games = greatest(total_games, v_games),
                total_food = greatest(total_food, v_food),
                highest_distance = greatest(highest_distance, v_dist),
                updated_at = now()
            where id = v_existing.id;
        end if;
    end loop;
end;
$$;

-- Leaderboard query (overall | weekly | monthly | game)
create or replace function public.get_leaderboard(
    p_scope text default 'overall',
    p_game_id text default null,
    p_limit integer default 50
)
returns table (
    rank bigint,
    user_id uuid,
    username text,
    avatar_url text,
    wins bigint,
    best_score bigint,
    matches_played bigint,
    win_rate numeric
)
language plpgsql
security definer set search_path = public
as $$
declare
    v_since timestamptz := null;
begin
    if p_scope = 'weekly' then v_since := now() - interval '7 days';
    elsif p_scope = 'monthly' then v_since := now() - interval '30 days';
    end if;

    return query
    with stats as (
        select
            p.id as uid,
            p.username as uname,
            p.avatar_url as aurl,
            coalesce(count(distinct mr.id) filter (where mr.is_winner = true and (v_since is null or mr.finished_at >= v_since)), 0) as w_cnt,
            coalesce(count(distinct mr.id) filter (where mr.validated = true and (v_since is null or mr.finished_at >= v_since)), 0) as m_cnt,
            coalesce(max(gs.score) filter (where (p_game_id is null or gs.game_id = p_game_id) and (v_since is null or gs.created_at >= v_since)), 0) as b_score
        from public.profiles p
        left join public.match_results mr on mr.user_id = p.id
            and (p_game_id is null or exists (select 1 from public.matches m where m.id = mr.match_id and m.game_id = p_game_id))
        left join public.game_scores gs on gs.user_id = p.id
        group by p.id, p.username, p.avatar_url
    )
    select
        row_number() over (order by s.w_cnt desc, s.b_score desc, s.uname asc) as rank,
        s.uid, s.uname, s.aurl, s.w_cnt, s.b_score, s.m_cnt,
        case when s.m_cnt > 0 then round((s.w_cnt::numeric / s.m_cnt::numeric) * 100, 1) else 0 end as win_rate
    from stats s
    where s.w_cnt > 0 or s.b_score > 0
    order by rank asc
    limit least(greatest(p_limit, 1), 100);
end;
$$;

