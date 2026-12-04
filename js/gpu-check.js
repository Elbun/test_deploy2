/* Detects software rendering (hardware acceleration off) and asks the visitor if they want to fix it.
   A web page is NOT allowed to open browser settings (chrome:// and edge:// addresses are blocked for pages),
   so the pop-up shows the steps and a button that copies the settings address. */
import { openModal, closeModal } from './ui.js';

/* 'ok' | 'software' (drawn by the CPU) | 'none' (no WebGL at all) */
export function checkGraphics() {
    const make = opts => {
        const c = document.createElement('canvas');
        try { return c.getContext('webgl2', opts) || c.getContext('webgl', opts); } catch (e) { return null; }
    };
    const strict = make({ failIfMajorPerformanceCaveat: true });      // fails when the browser would have to use the CPU
    if (!strict) return make({}) ? 'software' : 'none';

    const info = strict.getExtension('WEBGL_debug_renderer_info');    // some browsers report the software renderer by name
    const name = info ? String(strict.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = strict.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(name) ? 'software' : 'ok';
}

/* settings steps for the visitor's browser */
export function helpFor(ua = navigator.userAgent) {
    if (/Edg\//.test(ua)) return { browser: 'Edge', address: 'edge://settings/system', steps: [
        'Open <b>System and performance</b>.',
        'Turn on <b>Use graphics acceleration when available</b>.',
        'Click <b>Restart</b>.'] };
    if (/Firefox\//.test(ua)) return { browser: 'Firefox', address: 'about:preferences', steps: [
        'Open <b>General</b>, then <b>Performance</b>.',
        'Untick <b>Use recommended performance settings</b>.',
        'Tick <b>Use hardware acceleration when available</b>, then restart Firefox.'] };
    if (/Chrome\/|Chromium\//.test(ua)) return { browser: 'Chrome', address: 'chrome://settings/system', steps: [
        'Open <b>System</b>.',
        'Turn on <b>Use graphics acceleration when available</b> (older versions: <i>Use hardware acceleration when available</i>).',
        'Click <b>Relaunch</b>.'] };
    return { browser: '', address: '', steps: ['Open your browser settings, turn on hardware (graphics) acceleration, then restart the browser.'] };
}

/* the pop-up: ask first, then show how */
export function askToFixGraphics(kind) {
    try { if (sessionStorage.getItem('cw-gpu-asked')) return; } catch (e) {}
    const remember = () => { try { sessionStorage.setItem('cw-gpu-asked', '1'); } catch (e) {} };
    const h = helpFor();
    const $ = id => document.getElementById(id);

    openModal(`
        <h3>Graphics acceleration is off</h3>
        <p>${kind === 'none'
            ? 'Your browser cannot draw the 3D scene.'
            : 'This page may be slow or choppy, because your browser is not using your graphics card.'}</p>
        <p>Do you want to change this setting?</p>
        <div class="rq-actions">
            <button id="gpu-no" type="button" class="btn ghost">Not now</button>
            <button id="gpu-yes" type="button" class="btn primary">Yes, show me how</button>
        </div>`);
    $('gpu-no').addEventListener('click', () => { remember(); closeModal(); });
    $('gpu-yes').addEventListener('click', () => {
        remember();
        openModal(`
            <h3>Turn on graphics acceleration${h.browser ? ' in ' + h.browser : ''}</h3>
            <p>Websites are not allowed to open the browser settings, so please open them yourself:</p>
            <ol>
                ${h.address ? `<li>Click <b>Copy settings address</b> below.</li>
                <li>Open a new tab, press <b>Ctrl + L</b> (Mac: <b>Cmd + L</b>), paste, and press <b>Enter</b>.</li>` : ''}
                ${h.steps.map(s => `<li>${s}</li>`).join('')}
            </ol>
            <div class="rq-actions">
                <button id="gpu-close" type="button" class="btn ghost">Close</button>
                ${h.address ? '<button id="gpu-copy" type="button" class="btn primary">Copy settings address</button>' : ''}
            </div>`);
        $('gpu-close').addEventListener('click', closeModal);
        if (h.address) $('gpu-copy').addEventListener('click', async () => {
            const btn = $('gpu-copy');
            try { await navigator.clipboard.writeText(h.address); btn.textContent = 'Copied! Paste it in the address bar'; }
            catch (e) { btn.textContent = h.address; }                 // clipboard blocked: show the address instead
        });
    });
}