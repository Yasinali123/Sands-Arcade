/**
 * Sands Arcade — Mobile Fullscreen, Landscape & Customizable Controls Helper
 * Saves user button Size, Shape, Opacity, and Offset in localStorage across all 4 games.
 */
(function () {
    const PREF_KEY = 'sands_pad_prefs_v1';
    const DEFAULTS = {
        scale: 0.82,
        shape: 'rounded', // 'rounded' | 'square' | 'circle'
        opacity: 0.62,
        offset: 10,
        side: 12,
        swap: false
    };
    const SHAPES = {
        rounded: '12px',
        square: '4px',
        circle: '999px'
    };

    function loadPrefs() {
        try {
            return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}) };
        } catch {
            return { ...DEFAULTS };
        }
    }

    function savePrefs(p) {
        try {
            localStorage.setItem(PREF_KEY, JSON.stringify(p));
        } catch {
            // ignore storage errors
        }
    }

    function applyPrefs(p) {
        const root = document.documentElement.style;
        root.setProperty('--sa-btn-scale', String(p.scale));
        root.setProperty('--sa-btn-radius', SHAPES[p.shape] || SHAPES.rounded);
        root.setProperty('--sa-btn-opacity', String(p.opacity));
        root.setProperty('--sa-btn-offset', p.offset + 'px');
        root.setProperty('--sa-btn-side', (p.side ?? 12) + 'px');
        if (document.body) {
            document.body.classList.toggle('sa-swap-pad', Boolean(p.swap));
        }
    }

    // Apply immediately to avoid flash of unstyled controls
    let prefs = loadPrefs();
    applyPrefs(prefs);

    function mountTools() {
        applyPrefs(prefs);
        if (document.getElementById('sa-tools')) return;
        const bar = document.createElement('div');
        bar.id = 'sa-tools';

        const hasPad = Boolean(document.getElementById('pad'));
        let panel = null;

        // Quick 1-tap Sound On/Off button in toolbar
        const sndBtn = document.createElement('button');
        sndBtn.type = 'button';
        sndBtn.className = 'sa-tool-btn';
        sndBtn.title = 'Toggle Sound / Music';
        function syncSndBtn() {
            const on = window.SandsAudio ? window.SandsAudio.getPrefs().enabled : false;
            sndBtn.textContent = on ? '🔊' : '🔇';
            sndBtn.classList.toggle('off', !on);
        }
        sndBtn.addEventListener('click', () => {
            if (!window.SandsAudio) return;
            window.SandsAudio.toggle();
            syncSndBtn();
            if (panel) syncAudioUI();
        });
        syncSndBtn();
        bar.appendChild(sndBtn);

        let syncAudioUI = () => {};

        if (hasPad) {
            const padBtn = document.createElement('button');
            padBtn.type = 'button';
            padBtn.className = 'sa-tool-btn';
            padBtn.title = 'Show / Hide On-Screen Controls';
            padBtn.textContent = 'Pad';

            padBtn.addEventListener('click', () => {
                const hidden = document.body.classList.toggle('sa-hide-pad');
                if (!hidden) document.body.classList.add('sa-force-pad');
                else document.body.classList.remove('sa-force-pad');
                padBtn.classList.toggle('off', hidden);
            });
            bar.appendChild(padBtn);

            const cfgBtn = document.createElement('button');
            cfgBtn.type = 'button';
            cfgBtn.className = 'sa-tool-btn';
            cfgBtn.title = 'Customize Button Size & Shape';
            cfgBtn.textContent = '⚙';
            bar.appendChild(cfgBtn);

            panel = document.createElement('div');
            panel.id = 'sa-pad-panel';
            panel.innerHTML = `
                <h4><span>Control Settings</span></h4>
                <div class="sa-ctrl-row">
                    <label><span>Button Size</span><span id="saValSize"></span></label>
                    <input id="saSize" type="range" min="0.55" max="1.30" step="0.05">
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Button Shape</span></label>
                    <div class="sa-shapes">
                        <button type="button" class="sa-shape-btn" data-shape="rounded">Rounded</button>
                        <button type="button" class="sa-shape-btn" data-shape="square">Square</button>
                        <button type="button" class="sa-shape-btn" data-shape="circle">Circle</button>
                    </div>
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Opacity</span><span id="saValOp"></span></label>
                    <input id="saOp" type="range" min="0.25" max="1.0" step="0.05">
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Bottom Offset</span><span id="saValOff"></span></label>
                    <input id="saOff" type="range" min="0" max="42" step="2">
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Side Shift</span><span id="saValSide"></span></label>
                    <input id="saSide" type="range" min="0" max="64" step="2">
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Position / Hand</span></label>
                    <div class="sa-shapes" style="grid-template-columns:repeat(2,1fr);">
                        <button type="button" class="sa-shape-btn" data-swap="0">Normal</button>
                        <button type="button" class="sa-shape-btn" data-swap="1">Swap L/R</button>
                    </div>
                </div>
                <div class="sa-ctrl-row" style="border-top:1px solid rgba(233,185,73,0.22);padding-top:10px;margin-top:6px;">
                    <label><span>Sound / Music</span></label>
                    <div class="sa-shapes" style="grid-template-columns:repeat(2,1fr);">
                        <button type="button" class="sa-shape-btn" data-snd="1">On</button>
                        <button type="button" class="sa-shape-btn" data-snd="0">Off</button>
                    </div>
                </div>
                <div class="sa-ctrl-row">
                    <label><span>Volume</span><span id="saValVol"></span></label>
                    <input id="saVol" type="range" min="0" max="1" step="0.05">
                    <div style="display:flex;justify-content:space-between;font-size:10px;color:#9a9082;margin-top:2px;"><span>Min</span><span>Max</span></div>
                </div>
                <div class="sa-panel-foot">
                    <button type="button" class="sa-mini-btn" id="saResetPad">Reset</button>
                    <button type="button" class="sa-mini-btn primary" id="saClosePad">Done</button>
                </div>
            `;
            document.body.appendChild(panel);

            const sizeEl = panel.querySelector('#saSize');
            const opEl = panel.querySelector('#saOp');
            const offEl = panel.querySelector('#saOff');
            const sideEl = panel.querySelector('#saSide');
            const valSize = panel.querySelector('#saValSize');
            const valOp = panel.querySelector('#saValOp');
            const valOff = panel.querySelector('#saValOff');
            const valSide = panel.querySelector('#saValSide');
            const shapeBtns = panel.querySelectorAll('.sa-shape-btn[data-shape]');
            const swapBtns = panel.querySelectorAll('.sa-shape-btn[data-swap]');
            const sndBtns = panel.querySelectorAll('.sa-shape-btn[data-snd]');
            const volEl = panel.querySelector('#saVol');
            const valVol = panel.querySelector('#saValVol');

            syncAudioUI = function () {
                const ap = window.SandsAudio ? window.SandsAudio.getPrefs() : { enabled: false, volume: 0.6 };
                volEl.value = String(ap.volume);
                valVol.textContent = ap.enabled ? Math.round(ap.volume * 100) + '%' : 'Off';
                sndBtns.forEach(b => b.classList.toggle('active', (b.dataset.snd === '1') === Boolean(ap.enabled)));
                syncSndBtn();
            };

            function syncUI() {
                sizeEl.value = String(prefs.scale);
                opEl.value = String(prefs.opacity);
                offEl.value = String(prefs.offset);
                sideEl.value = String(prefs.side ?? 12);
                valSize.textContent = Math.round(prefs.scale * 100) + '%';
                valOp.textContent = Math.round(prefs.opacity * 100) + '%';
                valOff.textContent = prefs.offset + 'px';
                valSide.textContent = (prefs.side ?? 12) + 'px';
                shapeBtns.forEach(b => b.classList.toggle('active', b.dataset.shape === prefs.shape));
                swapBtns.forEach(b => b.classList.toggle('active', (b.dataset.swap === '1') === Boolean(prefs.swap)));
                syncAudioUI();
            }

            sizeEl.addEventListener('input', () => {
                prefs.scale = Number(sizeEl.value);
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            });
            opEl.addEventListener('input', () => {
                prefs.opacity = Number(opEl.value);
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            });
            offEl.addEventListener('input', () => {
                prefs.offset = Number(offEl.value);
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            });
            sideEl.addEventListener('input', () => {
                prefs.side = Number(sideEl.value);
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            });
            swapBtns.forEach(b => b.addEventListener('click', () => {
                prefs.swap = b.dataset.swap === '1';
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            }));
            shapeBtns.forEach(b => b.addEventListener('click', () => {
                prefs.shape = b.dataset.shape;
                applyPrefs(prefs);
                savePrefs(prefs);
                syncUI();
            }));
            sndBtns.forEach(b => b.addEventListener('click', () => {
                if (!window.SandsAudio) return;
                window.SandsAudio.setEnabled(b.dataset.snd === '1');
                syncAudioUI();
            }));
            volEl.addEventListener('input', () => {
                if (!window.SandsAudio) return;
                window.SandsAudio.setVolume(Number(volEl.value));
                syncAudioUI();
            });
            panel.querySelector('#saResetPad').addEventListener('click', () => {
                prefs = { ...DEFAULTS };
                applyPrefs(prefs);
                savePrefs(prefs);
                if (window.SandsAudio) window.SandsAudio.reset();
                syncUI();
            });
            panel.querySelector('#saClosePad').addEventListener('click', () => {
                panel.classList.remove('open');
            });

            cfgBtn.addEventListener('click', () => {
                // Force controls visible so player can preview adjustments live
                document.body.classList.remove('sa-hide-pad');
                document.body.classList.add('sa-force-pad');
                syncUI();
                panel.classList.toggle('open');
            });

            syncUI();
        }

        const rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.className = 'sa-tool-btn';
        rotBtn.title = 'Switch Landscape / Portrait';
        rotBtn.textContent = '↻';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'sa-tool-btn';
        fsBtn.title = 'Toggle Fullscreen';
        fsBtn.textContent = '⛶';

        async function toggleFs() {
            try {
                if (!document.fullscreenElement) {
                    const el = document.documentElement;
                    if (el.requestFullscreen) await el.requestFullscreen();
                    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
                } else {
                    if (document.exitFullscreen) await document.exitFullscreen();
                }
            } catch {
                // Fullscreen may be blocked in some webviews
            }
        }

        async function toggleRotate() {
            try {
                if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen();
                }
                if (screen.orientation && screen.orientation.lock) {
                    const isLand = window.innerWidth > window.innerHeight;
                    await screen.orientation.lock(isLand ? 'portrait' : 'landscape');
                }
            } catch {
                // Orientation lock unsupported on iOS/desktop
            }
        }

        document.addEventListener('fullscreenchange', () => {
            fsBtn.textContent = document.fullscreenElement ? '✕' : '⛶';
        });

        rotBtn.addEventListener('click', toggleRotate);
        fsBtn.addEventListener('click', toggleFs);

        bar.appendChild(rotBtn);
        bar.appendChild(fsBtn);
        document.body.appendChild(bar);
    }

    async function enterLandscapeAndFullscreen() {
        try {
            if (!document.fullscreenElement) {
                const el = document.documentElement;
                if (el.requestFullscreen) await el.requestFullscreen();
                else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
            }
        } catch {
            // Fullscreen may be blocked outside user gesture or in some webviews
        }
        try {
            if (screen.orientation && screen.orientation.lock) {
                await screen.orientation.lock('landscape');
            }
        } catch {
            // Orientation lock unsupported on iOS/desktop
        }
    }

    function mountSplash() {
        if (document.getElementById('sa-splash')) return;
        const splash = document.createElement('div');
        splash.id = 'sa-splash';
        const gameTitle = (document.title || 'Sands Arcade').replace(/\s*[-—].*$/, '');

        splash.innerHTML = `
            <div class="sa-splash-emblem" id="saEmblem" aria-hidden="true">
                <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
                    <circle class="sa-splash-ring" cx="60" cy="60" r="54" fill="none" stroke="rgba(233,185,73,0.35)" stroke-width="1.5" stroke-dasharray="10 8" />
                    <path class="sa-splash-outer" d="M60 12 L108 60 L60 108 L12 60 Z" fill="rgba(18,14,26,0.8)" stroke="#f6c75b" stroke-width="4" stroke-linejoin="round" />
                    <path class="sa-splash-core" d="M60 32 L82 60 L60 88 L38 60 Z" fill="#f6c75b" />
                    <path d="M60 40 L73 60 L60 80 L47 60 Z" fill="#fff3c9" opacity="0.55" />
                </svg>
            </div>
            <div class="sa-splash-brand">Sands Arcade</div>
            <h2 class="sa-splash-title">${gameTitle}</h2>
            <div class="sa-splash-bar-wrap"><div class="sa-splash-bar" id="saSplashBar"></div></div>
            <div class="sa-splash-status" id="saSplashStatus">Initializing…</div>
            <div class="sa-splash-cta" id="saSplashCta">
                <button type="button" class="sa-splash-btn" id="saLaunchLand">↻ Play in Landscape</button>
                <button type="button" class="sa-splash-skip" id="saSkipLand">Continue in current view</button>
            </div>
        `;
        document.body.appendChild(splash);

        const emblem = splash.querySelector('#saEmblem');
        const bar = splash.querySelector('#saSplashBar');
        const status = splash.querySelector('#saSplashStatus');
        const cta = splash.querySelector('#saSplashCta');

        // Interactive parallax tilt on pointer/touch move
        splash.addEventListener('pointermove', e => {
            const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
            const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
            emblem.style.transform = `perspective(500px) rotateY(${nx * 16}deg) rotateX(${-ny * 16}deg)`;
        });

        let dismissed = false;
        function dismiss() {
            if (dismissed) return;
            dismissed = true;
            splash.classList.add('sa-splash-hide');
            setTimeout(() => splash.remove(), 600);
        }

        // Smooth staged progress bar
        const stages = [
            { p: 28, msg: 'Loading Palace Assets…' },
            { p: 62, msg: 'Preparing Controls & Audio…' },
            { p: 88, msg: 'Optimizing Landscape View…' },
            { p: 100, msg: 'Ready!' }
        ];
        let step = 0;
        const timer = setInterval(() => {
            if (step >= stages.length) {
                clearInterval(timer);
                // Best-effort auto landscape (works natively in APK & Android browsers when allowed)
                enterLandscapeAndFullscreen();
                const isMobilePortrait = window.innerHeight > window.innerWidth && window.innerWidth <= 860 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
                if (isMobilePortrait) {
                    status.textContent = 'Rotate device for best experience';
                    cta.classList.add('show');
                } else {
                    setTimeout(dismiss, 260);
                }
                return;
            }
            bar.style.width = stages[step].p + '%';
            status.textContent = stages[step].msg;
            step++;
        }, 300);

        splash.querySelector('#saLaunchLand').addEventListener('click', async () => {
            await enterLandscapeAndFullscreen();
            dismiss();
        });
        splash.querySelector('#saSkipLand').addEventListener('click', dismiss);

        // If user physically rotates into landscape while prompt is shown, enter immediately
        window.addEventListener('resize', () => {
            if (cta.classList.contains('show') && window.innerWidth > window.innerHeight) {
                dismiss();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            mountSplash();
            mountTools();
        });
    } else {
        mountSplash();
        mountTools();
    }
})();
