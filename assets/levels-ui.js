/**
 * Sands Arcade — Level Progress Resume & Level Selector Modal
 * - Automatically starts at the first unpassed (incomplete) level.
 * - Shows every level with a clear status badge: Passed / Next / Unpassed.
 * - Lets players choose and replay any level anytime.
 */
(function () {
    function getProgress(gameId) {
        if (!window.SandsStore || typeof window.SandsStore.readAll !== 'function') {
            return { completedLevels: [], bestTimes: {} };
        }
        const all = window.SandsStore.readAll();
        const g = all[gameId] || {};
        return {
            completedLevels: Array.isArray(g.completedLevels) ? g.completedLevels : [],
            bestTimes: g.bestTimes && typeof g.bestTimes === 'object' ? g.bestTimes : {}
        };
    }

    function getNextUnpassedIndex(gameId, totalLevels) {
        const { completedLevels } = getProgress(gameId);
        const done = new Set(completedLevels);
        for (let i = 0; i < totalLevels; i++) {
            if (!done.has(i + 1)) return i;
        }
        return 0; // All levels passed — default to replay from Level 1
    }

    function fmtMs(ms) {
        if (!ms || ms <= 0) return '';
        const s = ms / 1000;
        const m = Math.floor(s / 60);
        const rem = (s % 60).toFixed(1).padStart(4, '0');
        return m > 0 ? `${m}:${rem}` : `${rem}s`;
    }

    function createLevelPicker({ gameId, title, levels, onSelect }) {
        let modal = document.getElementById('sa-lvl-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'sa-lvl-modal';
            modal.innerHTML = `
                <div id="sa-lvl-box" role="dialog" aria-modal="true" aria-labelledby="saLvlTitle">
                    <div id="sa-lvl-head">
                        <div>
                            <h3 id="saLvlTitle">Choose Level</h3>
                            <div id="sa-lvl-summary"></div>
                        </div>
                        <button type="button" class="sa-tool-btn" id="saLvlClose">✕ Close</button>
                    </div>
                    <div id="sa-lvl-grid"></div>
                </div>
            `;
            document.body.appendChild(modal);
            modal.addEventListener('click', e => {
                if (e.target === modal) modal.classList.remove('open');
            });
            modal.querySelector('#saLvlClose').addEventListener('click', () => {
                modal.classList.remove('open');
            });
        }

        function render() {
            const { completedLevels, bestTimes } = getProgress(gameId);
            const done = new Set(completedLevels);
            const nextIdx = getNextUnpassedIndex(gameId, levels.length);
            const allDone = levels.length > 0 && levels.every((_, i) => done.has(i + 1));

            modal.querySelector('#saLvlTitle').textContent = title || 'Choose Level';
            modal.querySelector('#sa-lvl-summary').textContent = allDone
                ? `All ${levels.length} levels Passed! Pick any level to replay.`
                : `${completedLevels.length} / ${levels.length} Passed · Next unpassed: Level ${nextIdx + 1}`;

            const grid = modal.querySelector('#sa-lvl-grid');
            grid.innerHTML = levels.map((lv, idx) => {
                const num = idx + 1;
                const isPassed = done.has(num);
                const isNext = !isPassed && idx === nextIdx;
                const cls = isPassed ? 'passed' : (isNext ? 'next' : 'open');
                const label = isPassed ? '✓ Passed' : (isNext ? 'Next' : 'Unpassed');
                const name = typeof lv === 'string' ? lv : (lv.n || `Level ${num}`);
                const best = bestTimes[String(num)] ? `Best ${fmtMs(bestTimes[String(num)])}` : '';
                return `
                    <button type="button" class="sa-lvl-card ${cls}" data-idx="${idx}">
                        <div class="sa-lvl-top">
                            <span class="sa-lvl-num">Level ${num}</span>
                            <span class="sa-lvl-badge ${cls}">${label}</span>
                        </div>
                        <div class="sa-lvl-name">${name}</div>
                        ${best ? `<div class="sa-lvl-time">${best}</div>` : ''}
                    </button>
                `;
            }).join('');

            grid.querySelectorAll('.sa-lvl-card').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.dataset.idx);
                    modal.classList.remove('open');
                    onSelect(idx);
                });
            });
        }

        function open() {
            render();
            modal.classList.add('open');
        }

        function close() {
            modal.classList.remove('open');
        }

        // Mount a quick "Levels" button in #sa-tools when available
        function mountToolbarBtn() {
            const tools = document.getElementById('sa-tools');
            if (!tools || document.getElementById('sa-lvl-tool-btn')) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'sa-lvl-tool-btn';
            btn.className = 'sa-tool-btn';
            btn.title = 'Choose Level';
            btn.textContent = 'Lvls';
            btn.addEventListener('click', open);
            tools.insertBefore(btn, tools.firstChild);
        }

        setTimeout(mountToolbarBtn, 0);

        return {
            open,
            close,
            render,
            getNextUnpassedIndex: () => getNextUnpassedIndex(gameId, levels.length),
            getProgress: () => getProgress(gameId)
        };
    }

    window.SandsLevels = {
        getProgress,
        getNextUnpassedIndex,
        createLevelPicker
    };
})();
