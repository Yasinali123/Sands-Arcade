/**
 * Sands Arcade — Unified API Wrapper (Auth, Progress, Rooms, Matches, Leaderboards)
 */
(function () {
    const GAMES = {
        prince: { id: 'prince', name: 'Prince of the Sands', file: 'main.html', maxLevels: 10, type: 'levels' },
        snake: { id: 'snake', name: 'Desert Viper', file: 'game1-snake.html', type: 'score', presets: [100, 250, 500] },
        breakout: { id: 'breakout', name: 'Sapphire Breaker', file: 'game2-breakout.html', maxLevels: 3, type: 'levels' },
        flappy: { id: 'flappy', name: 'Sky Carpet', file: 'game3-flappy.html', type: 'score', presets: [10, 25, 50] }
    };

    async function requireClient() {
        const sb = await window.SandsClient.getClient();
        if (!sb) {
            throw new Error('Supabase is not configured yet. Copy assets/config.example.js to assets/config.js and add your project keys.');
        }
        return sb;
    }

    async function getCurrentUser() {
        const sb = await window.SandsClient.getClient();
        if (!sb) return null;
        const { data } = await sb.auth.getUser();
        return data ? data.user : null;
    }

    async function getProfile(userId) {
        const sb = await requireClient();
        const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
        if (error) throw error;
        return data;
    }

    async function updateProfile(patch) {
        const sb = await requireClient();
        const user = await getCurrentUser();
        if (!user) throw new Error('Not signed in');
        const { data, error } = await sb
            .from('profiles')
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq('id', user.id)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    async function signUp({ username, email, password }) {
        const sb = await requireClient();
        const { data, error } = await sb.auth.signUp({
            email,
            password,
            options: {
                data: { username },
                emailRedirectTo: `${window.location.origin}/auth.html?verified=1`
            }
        });
        if (error) throw error;
        if (data && data.user && data.session && window.SandsStore) {
            await window.SandsStore.migrateToCloud(data.user.id, sb);
        }
        return data;
    }

    async function signIn({ email, password }) {
        const sb = await requireClient();
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data && data.user && window.SandsStore) {
            await window.SandsStore.migrateToCloud(data.user.id, sb);
        }
        return data;
    }

    async function signOut() {
        const sb = await window.SandsClient.getClient();
        if (sb) await sb.auth.signOut();
    }

    async function resetPassword(email) {
        const sb = await requireClient();
        const { error } = await sb.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/auth.html?reset=1`
        });
        if (error) throw error;
    }

    async function syncProgressBackground(gameId, localGameData, update) {
        try {
            const sb = await window.SandsClient.getClient();
            if (!sb) return;
            const { data } = await sb.auth.getUser();
            if (!data || !data.user) return;
            await sb.rpc('merge_guest_progress', {
                p_payload: { [gameId]: localGameData }
            });
            if (update && update.gameFinished && typeof update.score === 'number') {
                await sb.from('game_scores').insert({
                    user_id: data.user.id,
                    game_id: gameId,
                    score: Math.floor(update.score),
                    levels_completed: update.levelCompleted || 0,
                    distance: update.distance || 0,
                    food_collected: update.food || 0,
                    duration_ms: update.durationMs || null,
                    mode: 'single'
                });
            }
        } catch {
            // Non-blocking background sync
        }
    }

    async function createRoom(params) {
        const sb = await requireClient();
        const { data, error } = await sb.rpc('create_room', {
            p_game_id: params.gameId,
            p_visibility: params.visibility || 'private',
            p_max_players: params.maxPlayers || 4,
            p_challenge_config: params.challengeConfig || {}
        });
        if (error) throw error;
        return data;
    }

    async function joinRoomByCode(code) {
        const sb = await requireClient();
        const { data, error } = await sb.rpc('join_room_by_code', { p_code: code });
        if (error) throw error;
        return data;
    }

    async function updateRoomSettings(roomId, params) {
        const sb = await requireClient();
        const { data, error } = await sb.rpc('update_room_settings', {
            p_room_id: roomId,
            p_game_id: params.gameId,
            p_visibility: params.visibility,
            p_max_players: params.maxPlayers,
            p_challenge_config: params.challengeConfig
        });
        if (error) throw error;
        return data;
    }

    async function setRoomReady(roomId, ready) {
        const sb = await requireClient();
        const { error } = await sb.rpc('set_room_ready', { p_room_id: roomId, p_ready: ready });
        if (error) throw error;
    }

    async function leaveRoom(roomId) {
        const sb = await requireClient();
        const { error } = await sb.rpc('leave_room', { p_room_id: roomId });
        if (error) throw error;
    }

    async function startMatch(roomId) {
        const sb = await requireClient();
        const { data, error } = await sb.rpc('start_match', { p_room_id: roomId });
        if (error) throw error;
        return data;
    }

    async function getLeaderboard(scope = 'overall', gameId = null, limit = 50) {
        const sb = await requireClient();
        const { data, error } = await sb.rpc('get_leaderboard', {
            p_scope: scope,
            p_game_id: gameId || null,
            p_limit: limit
        });
        if (error) throw error;
        return data || [];
    }

    window.SandsAPI = {
        GAMES,
        requireClient,
        getCurrentUser,
        getProfile,
        updateProfile,
        signUp,
        signIn,
        signOut,
        resetPassword,
        syncProgressBackground,
        createRoom,
        joinRoomByCode,
        updateRoomSettings,
        setRoomReady,
        leaveRoom,
        startMatch,
        getLeaderboard
    };
})();

