-- Follow-up migration: explicit role grants & get_leaderboard bigint cast

grant usage on schema public to anon, authenticated;

-- Public read tables (RLS still filters rows)
grant select on public.achievements, public.profiles, public.game_scores, public.rooms, public.room_players, public.matches, public.match_results to anon, authenticated;

-- Authenticated write grants (RLS restricts to own rows; match results stay RPC-only)
grant insert, update on public.profiles, public.player_game_progress to authenticated;
grant insert on public.game_scores to authenticated;
grant update, delete on public.room_players to authenticated;
grant update on public.rooms to authenticated;
grant select on public.player_game_progress, public.player_achievements to authenticated;

-- Grant execute on RPC functions
grant execute on function public.get_leaderboard(text, text, integer) to anon, authenticated;
grant execute on function public.create_room(text, text, integer, jsonb) to authenticated;
grant execute on function public.join_room_by_code(text) to authenticated;
grant execute on function public.update_room_settings(uuid, text, text, integer, jsonb) to authenticated;
grant execute on function public.set_room_ready(uuid, boolean) to authenticated;
grant execute on function public.leave_room(uuid) to authenticated;
grant execute on function public.start_match(uuid) to authenticated;
grant execute on function public.update_match_progress(uuid, integer, integer, integer, integer) to authenticated;
grant execute on function public.submit_match_completion(uuid, integer, integer, integer[]) to authenticated;
grant execute on function public.merge_guest_progress(jsonb) to authenticated;

-- Fix integer -> bigint return type mismatch in get_leaderboard column 6 (best_score)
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
            coalesce(count(distinct mr.id) filter (where mr.is_winner = true and (v_since is null or mr.finished_at >= v_since)), 0)::bigint as w_cnt,
            coalesce(count(distinct mr.id) filter (where mr.validated = true and (v_since is null or mr.finished_at >= v_since)), 0)::bigint as m_cnt,
            coalesce(max(gs.score) filter (where (p_game_id is null or gs.game_id = p_game_id) and (v_since is null or gs.created_at >= v_since)), 0)::bigint as b_score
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

