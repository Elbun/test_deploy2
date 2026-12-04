import { ANALYTICS_ENDPOINT } from './config.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

/* an anonymous random id kept in the browser: 'local' = same visitor on later visits, 'session' = this visit */
function remember(kind, key) {
    try {
        const storage = kind === 'local' ? localStorage : sessionStorage;
        let v = storage.getItem(key);
        if (!v) { v = uid(); storage.setItem(key, v); }
        return v;
    } catch (e) { return ''; }                 // storage blocked: send an empty id
}

const lastSent = new Map();                    // poster id -> time of the last recorded click

export function trackClick(poster) {
    if (!ANALYTICS_ENDPOINT) return;                                        // not set up yet
    try { if (localStorage.getItem('cw-ignore')) return; } catch (e) {}     // your own browser (see Step 9)
    const now = Date.now();
    if (now - (lastSent.get(poster.id) || 0) < 2000) return;                // ignore double clicks
    lastSent.set(poster.id, now);

    const w = window.innerWidth;
    let referrer = '';
    try { referrer = document.referrer ? new URL(document.referrer).origin : ''; } catch (e) {}

    fetch(ANALYTICS_ENDPOINT, {
        method: 'POST', mode: 'no-cors', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
            event: 'click',
            posterId: poster.id,
            billboardId: poster.billboard,
            visitorId: remember('local', 'cw-visitor'),
            sessionId: remember('session', 'cw-session'),
            clientTime: new Date().toISOString(),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
            device: w < 768 ? 'mobile' : w < 1100 ? 'tablet' : 'desktop',
            screen: `${screen.width}x${screen.height}`,
            language: navigator.language || '',
            referrer,
            page: location.pathname
        })
    }).catch(() => {});                        // analytics must never break the app
}