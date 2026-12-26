-- Fix RLS infinite recursion between rooms <-> room_players (and matches <-> match_results)

create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
    select exists (
        select 1 from public.room_players
        where room_id = p_room_id and user_id = auth.uid()
    );
$$;

create or replace function public.is_public_waiting_room(p_room_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
    select exists (
        select 1 from public.rooms
        where id = p_room_id and visibility = 'public' and status = 'waiting'
    );
$$;

create or replace function public.is_match_participant(p_match_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
    select exists (
        select 1 from public.match_results
        where match_id = p_match_id and user_id = auth.uid()
    );
$$;

grant execute on function public.is_room_member(uuid) to anon, authenticated;
grant execute on function public.is_public_waiting_room(uuid) to anon, authenticated;
grant execute on function public.is_match_participant(uuid) to anon, authenticated;

-- Recreate rooms SELECT policy without mutual recursion
drop policy if exists "rooms_select_visible" on public.rooms;
create policy "rooms_select_visible" on public.rooms for select using (
    (visibility = 'public' and status = 'waiting')
    or host_id = auth.uid()
    or public.is_room_member(id)
);

-- Recreate room_players SELECT policy without mutual/self recursion
drop policy if exists "room_players_select_members" on public.room_players;
create policy "room_players_select_members" on public.room_players for select using (
    user_id = auth.uid()
    or public.is_room_member(room_id)
    or public.is_public_waiting_room(room_id)
);

-- Recreate matches & match_results SELECT policies without mutual recursion
drop policy if exists "matches_select_participants" on public.matches;
create policy "matches_select_participants" on public.matches for select using (
    status = 'finished'
    or public.is_match_participant(id)
    or public.is_room_member(room_id)
);

drop policy if exists "match_results_select_participants" on public.match_results;
create policy "match_results_select_participants" on public.match_results for select using (
    user_id = auth.uid()
    or public.is_match_participant(match_id)
    or exists (select 1 from public.matches m where m.id = match_id and m.status = 'finished')
);

