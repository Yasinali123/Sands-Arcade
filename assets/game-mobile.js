/**
 * Sands Arcade — Mobile Fullscreen, Landscape & Controls Helper
 * Adds compact floating Controls / Rotate / Fullscreen buttons without touching game logic.
 */
(function () {
    function mountTools() {
        if (document.getElementById('sa-tools')) return;
        const bar = document.createElement('div');
        bar.id = 'sa-tools';

        const hasPad = Boolean(document.getElementById('pad'));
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
        }

        const rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.className = 'sa-tool-btn';
        rotBtn.title = 'Switch Landscape / Portrait';
        rotBtn.textContent = '↻ Rotate';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'sa-tool-btn';
        fsBtn.title = 'Toggle Fullscreen';
        fsBtn.textContent = '⛶ Full';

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
                // Orientation lock unsupported on iOS/desktop; browser still handles physical rotation
            }
        }

        document.addEventListener('fullscreenchange', () => {
            fsBtn.textContent = document.fullscreenElement ? '✕ Exit' : '⛶ Full';
        });

        rotBtn.addEventListener('click', toggleRotate);
        fsBtn.addEventListener('click', toggleFs);

        bar.appendChild(rotBtn);
        bar.appendChild(fsBtn);
        document.body.appendChild(bar);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountTools);
    } else {
        mountTools();
    }
})();
