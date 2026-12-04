/* Loading screen: shows progress until everything the page needs has loaded. */
const el = id => document.getElementById(id);
const startedAt = performance.now();
let total = 0, done = 0, shown = 0;
let label = '', status = 'Starting…';
let waiters = [];
let hidden = false;

function render() {
    shown = Math.max(shown, total ? done / total : 0);              // the bar never goes backwards when more items are added
    const fill = el('loader-fill');
    if (fill) fill.style.width = Math.round(shown * 100) + '%';
    const text = el('loader-text');
    if (text) text.textContent = label && total ? `Loading ${label} (${done}/${total})…` : status;
}

/* a message for the steps that have no count, like "Building the world…" */
export function setStatus(msg) { status = msg; label = ''; render(); }

/* count one thing the page has to wait for. A failure also counts as finished, so one broken image never blocks the page. */
export function track(promise, what = '') {
    total++;
    if (what) label = what;
    render();
    const finish = () => {
        done++;
        render();
        if (done >= total) { const w = waiters; waiters = []; w.forEach(f => f()); }
    };
    Promise.resolve(promise).then(finish, finish);
    return promise;
}

/* resolves when nothing tracked is pending (loops, in case more items are added meanwhile) */
export async function whenIdle() {
    while (done < total) await new Promise(r => waiters.push(r));
}

/* fade the screen out (after at least minMs, so a very fast load does not just flash) */
export async function hide(minMs = 600) {
    if (hidden) return;
    hidden = true;
    const wait = minMs - (performance.now() - startedAt);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    const fill = el('loader-fill');
    if (fill) fill.style.width = '100%';
    window.__cwReady = true;                                          // tells the "taking too long" timer in index.html to stay quiet
    const box = el('loader');
    if (!box) return;
    box.classList.add('done');
    setTimeout(() => box.remove(), 600);                              // after the fade
}