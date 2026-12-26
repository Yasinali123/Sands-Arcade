/**
 * Sands Arcade — Guest Local Progress Store & Cloud Migration
 * Preserves existing single-player localStorage keys and merges safely with Supabase.
 */
(function () {
    const PROGRESS_KEY = 'sands_arcade_guest_progress_v1';
    const MIGRATED_KEY = 'sands_arcade_migrated_for_user_v1';
    const LEGACY_KEYS = {
        snake: 'desert_viper_best_v1',
        breakout: 'sapphire_breaker_best_v1',
        flappy: 'sky_carpet_best_v1'
    };

    const EMPTY_GAME = () => ({
        bestScore: 0,
        completedLevels: [],
        highestUnlockedLevel: 1,
        bestTimes: {},
        totalGames: 0,
        totalFood: 0,
        highestDistance: 0
    });

    function readAll() {
        let data = {};
        try {
            data = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
        } catch {
            data = {};
        }
        const out = {
            prince: { ...EMPTY_GAME(), ...(data.prince || {}) },
            snake: { ...EMPTY_GAME(), ...(data.snake || {}) },
            breakout: { ...EMPTY_GAME(), ...(data.breakout || {}) },
            flappy: { ...EMPTY_GAME(), ...(data.flappy || {}) }
        };

        // Always stay in sync with legacy single-player best score keys
        for (const [game, key] of Object.entries(LEGACY_KEYS)) {
            const legacy = Number(localStorage.getItem(key) || 0);
            if (legacy > out[game].bestScore) out[game].bestScore = legacy;
        }
        return out;
    }

    function writeAll(all) {
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
        for (const [game, key] of Object.entries(LEGACY_KEYS)) {
            const prev = Number(localStorage.getItem(key) || 0);
            if (all[game] && all[game].bestScore > prev) {
                localStorage.setItem(key, String(all[game].bestScore));
            }
        }
    }

    function recordGameResult(gameId, update = {}) {
        const all = readAll();
        if (!all[gameId]) return all;
        const g = all[gameId];

        if (typeof update.score === 'number' && update.score > g.bestScore) {
            g.bestScore = Math.floor(update.score);
        }
        if (typeof update.levelCompleted === 'number') {
            if (!g.completedLevels.includes(update.levelCompleted)) {
                g.completedLevels.push(update.levelCompleted);
                g.completedLevels.sort((a, b) => a - b);
            }
            const nextUnlock = update.levelCompleted + 1;
            const cap = gameId === 'prince' ? 10 : (gameId === 'breakout' ? 3 : 1);
            g.highestUnlockedLevel = Math.max(g.highestUnlockedLevel, Math.min(cap, nextUnlock));
            if (typeof update.durationMs === 'number' && update.durationMs > 0) {
                const k = String(update.levelCompleted);
                if (!g.bestTimes[k] || update.durationMs < g.bestTimes[k]) {
                    g.bestTimes[k] = Math.floor(update.durationMs);
                }
            }
        }
        if (update.gameFinished) g.totalGames += 1;
        if (typeof update.food === 'number') g.totalFood += Math.max(0, Math.floor(update.food));
        if (typeof update.distance === 'number' && update.distance > g.highestDistance) {
            g.highestDistance = Math.floor(update.distance);
        }

        writeAll(all);

        // Best-effort cloud sync if signed in
        if (window.SandsAPI && typeof window.SandsAPI.syncProgressBackground === 'function') {
            window.SandsAPI.syncProgressBackground(gameId, g, update);
        }
        return all;
    }

    function hasMigratedFor(userId) {
        return localStorage.getItem(MIGRATED_KEY) === userId;
    }

    function markMigratedFor(userId) {
        localStorage.setItem(MIGRATED_KEY, userId);
    }

    async function migrateToCloud(userId, sb) {
        if (!userId || !sb) return { ok: false, reason: 'not_signed_in' };
        const payload = readAll();
        const { error } = await sb.rpc('merge_guest_progress', { p_payload: payload });
        if (error) return { ok: false, error: error.message };
        markMigratedFor(userId);
        return { ok: true, payload };
    }

    window.SandsStore = {
        readAll,
        writeAll,
        recordGameResult,
        hasMigratedFor,
        migrateToCloud,
        LEGACY_KEYS
    };
})();

