/**
 * Sands Arcade — Site / App Opening Splash Screen + Landscape Prompt
 * Plays once per fresh session when opening the website or Android APK.
 */
(function () {
    const SEEN_KEY = 'sands_site_splash_seen_v1';
    if (sessionStorage.getItem(SEEN_KEY) === '1') return;

    async function lockLandscapeAndFullscreen() {
        try {
            if (!document.fullscreenElement) {
                const el = document.documentElement;
                if (el.requestFullscreen) await el.requestFullscreen();
                else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
            }
        } catch {
            // ignore if blocked
        }
        try {
            if (screen.orientation && screen.orientation.lock) {
                await screen.orientation.lock('landscape');
            }
        } catch {
            // unsupported on iOS/desktop
        }
    }

    function mount() {
        if (document.getElementById('sa-site-splash')) return;
        const splash = document.createElement('div');
        splash.id = 'sa-site-splash';
        splash.innerHTML = `
            <div class="sa-ss-emblem" id="saSsEmblem" aria-hidden="true">
                <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
                    <circle class="sa-ss-ring" cx="60" cy="60" r="54" fill="none" stroke="rgba(233,185,73,0.38)" stroke-width="1.5" stroke-dasharray="10 8" />
                    <path class="sa-ss-outer" d="M60 12 L108 60 L60 108 L12 60 Z" fill="rgba(18,14,26,0.84)" stroke="#f6c75b" stroke-width="4" stroke-linejoin="round" />
                    <path class="sa-ss-core" d="M60 32 L82 60 L60 88 L38 60 Z" fill="#f6c75b" />
                    <path d="M60 40 L73 60 L60 80 L47 60 Z" fill="#fff3c9" opacity="0.55" />
                </svg>
            </div>
            <div class="sa-ss-brand">Welcome to</div>
            <h1 class="sa-ss-title">Sands Arcade</h1>
            <div class="sa-ss-bar-wrap"><div class="sa-ss-bar" id="saSsBar"></div></div>
            <div class="sa-ss-status" id="saSsStatus">Starting Arcade…</div>
            <div class="sa-ss-cta" id="saSsCta">
                <button type="button" class="sa-ss-btn" id="saSsLand">↻ Open in Landscape</button>
                <button type="button" class="sa-ss-skip" id="saSsSkip">Continue in portrait</button>
            </div>
        `;
        document.body.appendChild(splash);

        const emblem = splash.querySelector('#saSsEmblem');
        const bar = splash.querySelector('#saSsBar');
        const status = splash.querySelector('#saSsStatus');
        const cta = splash.querySelector('#saSsCta');

        splash.addEventListener('pointermove', e => {
            const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
            const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
            emblem.style.transform = `perspective(520px) rotateY(${nx * 16}deg) rotateX(${-ny * 16}deg)`;
        });

        let closed = false;
        function close() {
            if (closed) return;
            closed = true;
            sessionStorage.setItem(SEEN_KEY, '1');
            splash.classList.add('sa-hide');
            setTimeout(() => splash.remove(), 600);
        }

        const steps = [
            { p: 30, msg: 'Loading Arcade Games…' },
            { p: 65, msg: 'Preparing Audio & Controls…' },
            { p: 90, msg: 'Entering Landscape Mode…' },
            { p: 100, msg: 'Ready!' }
        ];
        let i = 0;
        const timer = setInterval(() => {
            if (i >= steps.length) {
                clearInterval(timer);
                lockLandscapeAndFullscreen();
                const isMobilePortrait = window.innerHeight > window.innerWidth && window.innerWidth <= 860 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
                if (isMobilePortrait) {
                    status.textContent = 'Best experienced in landscape';
                    cta.classList.add('show');
                } else {
                    setTimeout(close, 260);
                }
                return;
            }
            bar.style.width = steps[i].p + '%';
            status.textContent = steps[i].msg;
            i++;
        }, 320);

        splash.querySelector('#saSsLand').addEventListener('click', async () => {
            await lockLandscapeAndFullscreen();
            close();
        });
        splash.querySelector('#saSsSkip').addEventListener('click', close);

        window.addEventListener('resize', () => {
            if (cta.classList.contains('show') && window.innerWidth > window.innerHeight) {
                close();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }
})();
