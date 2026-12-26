/**
 * Sands Arcade — Supabase Client Loader
 * Reads credentials from window.SANDS_CONFIG (defined in assets/config.js).
 * Falls back cleanly to offline/guest mode when unconfigured.
 */
(function () {
    const cfg = window.SANDS_CONFIG || {};
    const url = (cfg.SUPABASE_URL || '').trim();
    const anonKey = (cfg.SUPABASE_ANON_KEY || '').trim();
    const isConfigured = Boolean(
        url &&
        anonKey &&
        !url.includes('YOUR_PROJECT_ID') &&
        !anonKey.includes('YOUR_SUPABASE_ANON')
    );

    let clientPromise = null;

    function getClient() {
        if (!isConfigured) return Promise.resolve(null);
        if (clientPromise) return clientPromise;

        clientPromise = new Promise((resolve, reject) => {
            if (window.supabase && typeof window.supabase.createClient === 'function') {
                resolve(window.supabase.createClient(url, anonKey, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: true
                    }
                }));
                return;
            }
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
            script.async = true;
            script.onload = () => {
                if (window.supabase && typeof window.supabase.createClient === 'function') {
                    resolve(window.supabase.createClient(url, anonKey, {
                        auth: {
                            persistSession: true,
                            autoRefreshToken: true,
                            detectSessionInUrl: true
                        }
                    }));
                } else {
                    resolve(null);
                }
            };
            script.onerror = () => resolve(null);
            document.head.appendChild(script);
        });

        return clientPromise;
    }

    async function getSession() {
        const sb = await getClient();
        if (!sb) return null;
        const { data } = await sb.auth.getSession();
        return data ? data.session : null;
    }

    window.SandsClient = {
        isConfigured,
        url,
        getClient,
        getSession
    };
})();

