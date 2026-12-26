/**
 * Sands Arcade — In-Game Multiplayer Race Bridge
 * Activates only when a game is opened with ?match=<uuid>.
 * Leaves single-player gameplay completely untouched otherwise.
 */
(function () {
    const params = new URLSearchParams(window.location.search);
    const matchId = params.get('match');
    const gameId = params.get('game');

    if (!matchId) {
        window.SandsMP = { active: false, reportProgress() {}, reportFinish() {} };
        return;
    }

    let match = null;
    let finished = false;
    let lastReport = 0;

    // Minimal top HUD bar for live race telemetry
    const bar = document.createElement('div');
    bar.style.cssText = [
        'position:fixed', 'top:10px', 'left:50%', 'transform:translateX(-50%)',
        'z-index:999', 'display:flex', 'align-items:center', 'gap:14px',
        'padding:8px 16px', 'background:rgba(10,9,13,0.9)', 'color:#f2ead8',
        'border:1px solid rgba(233,185,73,0.55)', 'font-family:ui-monospace,Menlo,monospace',
        'font-size:12px', 'letter-spacing:0.08em', 'backdrop-filter:blur(8px)'
    ].join(';');
    bar.innerHTML = `<span style="color:#e9b949;font-weight:700;">LIVE RACE</span><span id="mpStatus">Connecting…</span><a href="multiplayer.html?match=${encodeURIComponent(matchId)}" style="color:#5eaee8;text-decoration:none;border-left:1px solid rgba(242,234,216,0.2);padding-left:12px;">Lobby / Results</a>`;
    document.addEventListener('DOMContentLoaded', () => document.body.appendChild(bar));

    async function init() {
        const sb = await window.SandsClient.getClient();
        if (!sb) {
            document.getElementById('mpStatus').textContent = 'Offline (Configure Supabase)';
            return;
        }
        const { data } = await sb.from('matches').select('*').eq('id', matchId).maybeSingle();
        if (!data) {
            document.getElementById('mpStatus').textContent = 'Match not found';
            return;
        }
        match = data;
        const cfg = match.challenge_config || {};
        const label = (gameId === 'prince' || gameId === 'breakout')
            ? `Goal: ${cfg.levelCount || 1} level(s)`
            : `Goal: ${cfg.targetScore || 100} pts`;
        const el = document.getElementById('mpStatus');
        if (el) el.textContent = label;

        // Subscribe to match winner updates
        sb.channel(`match:${matchId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` }, payload => {
                if (payload.new && payload.new.winner_id && !finished) {
                    const s = document.getElementById('mpStatus');
                    if (s) s.textContent = 'Winner decided! Finish to record rank.';
                }
            })
            .subscribe();
    }

    async function reportProgress({ score = 0, levelsCompleted = 0, currentLevel = 1, progressValue = 0 }) {
        if (!match || finished) return;
        const now = Date.now();
        if (now - lastReport < 2500) return; // Throttle: never stream frames
        lastReport = now;
        try {
            const sb = await window.SandsClient.getClient();
            if (!sb) return;
            await sb.rpc('update_match_progress', {
                p_match_id: matchId,
                p_score: Math.floor(score),
                p_levels_completed: Math.floor(levelsCompleted),
                p_current_level: Math.floor(currentLevel),
                p_progress_value: Math.floor(progressValue)
            });
        } catch {
            // Ignore transient network hiccup
        }
    }

    async function reportFinish({ score = 0, levelsCompleted = 0, levelSequence = [] }) {
        if (!match || finished) return;
        finished = true;
        const el = document.getElementById('mpStatus');
        if (el) el.textContent = 'Validating result…';
        try {
            const sb = await window.SandsClient.getClient();
            if (!sb) return;
            const { data, error } = await sb.rpc('submit_match_completion', {
                p_match_id: matchId,
                p_score: Math.floor(score),
                p_levels_completed: Math.floor(levelsCompleted),
                p_level_sequence: levelSequence
            });
            if (error) {
                finished = false;
                if (el) el.textContent = error.message;
                return;
            }
            if (data && data.validated) {
                if (el) el.textContent = data.is_winner ? 'VICTORY! Rank #1' : `Finished Rank #${data.rank}`;
                setTimeout(() => {
                    window.location.href = `multiplayer.html?match=${encodeURIComponent(matchId)}`;
                }, 1400);
            } else {
                finished = false;
                if (el) el.textContent = (data && data.validation_note) || 'Validation failed';
            }
        } catch (err) {
            finished = false;
            if (el) el.textContent = err.message;
        }
    }

    init();
    window.SandsMP = { active: true, matchId, reportProgress, reportFinish };
})();

