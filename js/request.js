/* Info modal + "Request a poster" modal.
   The visitor places a poster on a miniature copy of the billboard (snapped to the grid, empty space only),
   adds contact details, and the request is sent to a Google Sheet (see google-apps-script/Code.gs).
   Nothing is added to the billboard here: approved posters are added by you with addPoster() in js/my-posters.js. */
import { BOARD, GRID_SIZE, GRID_COLS, GRID_ROWS, REQUEST_ENDPOINT,
    PRICE_PER_CELL_DAY, MIN_DAYS, MAX_DAYS, CURRENCY, LOCALE, START_MIN_DAYS_AHEAD, START_MAX_DAYS_AHEAD } from './config.js';
import { openModal, closeModal, esc } from './ui.js';
import { getPosters, getReserved, isFreeForRequest as isFree, findFreeSpotForRequest as findFreeSpot } from './posters.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEFAULT_CELLS = 4;                                        // starting size: 4 x 4 cells
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* cell units -> % of the miniature board */
const cx = v => (v * GRID_SIZE / BOARD.width * 100) + '%';
const cy = v => (v * GRID_SIZE / BOARD.height * 100) + '%';
/* world units -> % of the miniature board (posters already on the billboard) */
const wx = v => (v / BOARD.width * 100) + '%';
const wy = v => (v / BOARD.height * 100) + '%';

let container, board, newEl, els, draft, boardId = null, busy = false;

/* ------------------------------------------------ info modal ------------------------------------------------ */
export function openInfo(id) {
    openModal(`
        <h3>Billboard info</h3>
        <p class="rq-sub">Billboard ID: <b>${esc(id)}</b></p>
        <p>This billboard shows posters from the community. Click any poster to read more about it.</p>
        <p>Want to show yours? Send a poster request and we will get in touch.</p>
        <div class="rq-actions">
            <button id="info-request" type="button" class="btn primary">Request a poster</button>
        </div>`);
    document.getElementById('info-request').addEventListener('click', () => openRequest(id));
}

/* ------------------------------------------------ image helpers ------------------------------------------------ */
function fileToImage(file) {
    return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onerror = reject;
        fr.onload = () => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = fr.result;
        };
        fr.readAsDataURL(file);
    });
}

/* shrink to max 1024px and save as JPEG so the request stays small */
function toJpeg(img) {
    const max = 1024, s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return { url: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height };
}

/* ------------------------------------------------ request modal ------------------------------------------------ */
export function setupRequest() {
    container = document.getElementById('request-container');
    container.innerHTML = `
        <div id="request-box" role="dialog" aria-modal="true" aria-label="Request a poster">
            <button id="request-close" type="button" aria-label="Close">×</button>

            <div id="rq-form">
                <h3>Request a poster</h3>
                <p class="rq-sub">Billboard ID: <b id="rq-board-id"></b></p>
                <p class="rq-hint">Choose your image, then drag the poster to where you want it and drag its corner to set the size.
                    It snaps to the grid (${GRID_COLS} × ${GRID_ROWS} cells) and can only go in empty space.
                    This sends a request: we review it before the poster goes on the billboard.</p>

                <div id="rq-board"></div>

                <div class="rq-fields">
                    <label>Image *<input id="rq-file" type="file" accept="image/*"></label>
                    <label>Poster title<input id="rq-title" type="text" maxlength="60"></label>
                    <label class="wide">Poster text<textarea id="rq-text" rows="2" maxlength="200" placeholder="Shown when someone clicks the poster"></textarea></label>
                </div>
                <div class="rq-nums">
                    <label>Column<input type="number" data-k="col" step="1"></label>
                    <label>Row<input type="number" data-k="row" step="1"></label>
                    <label>Width <small>(cells)</small><input type="number" data-k="cols" step="1"></label>
                    <label>Height <small>(cells)</small><input type="number" data-k="rows" step="1"></label>
                </div>
                <div id="rq-warn" role="status"></div>

                <div class="rq-start">
                    <label>Start date
                        <input id="rq-start" type="date" required>
                    </label>
                </div>
                
                <div class="rq-charge">
                    <label>Duration <small>(days)</small>
                        <input id="rq-days" type="number" step="1" min="1" max="365" value="1">
                    </label>
                    <div id="rq-price" class="rq-price" role="status"></div>
                </div>

                <h4 class="rq-section">Contact</h4>
                <div class="rq-fields">
                    <label>Name *<input id="rq-name" type="text" maxlength="80" autocomplete="name"></label>
                    <label>Email *<input id="rq-email" type="email" maxlength="120" autocomplete="email"></label>
                    <label class="wide">WhatsApp<input id="rq-phone" type="tel" maxlength="40" autocomplete="tel"></label>
                </div>

                <h4 class="rq-section">Social media <small>(optional)</small></h4>
                <div class="rq-fields">
                    <label>Instagram<input id="rq-instagram" type="text" maxlength="100" placeholder="@yourname"></label>
                    <label>TikTok<input id="rq-tiktok" type="text" maxlength="100" placeholder="@yourname"></label>
                    <label>Facebook<input id="rq-facebook" type="text" maxlength="100"></label>
                    <label>Website / other link<input id="rq-website" type="text" maxlength="200"></label>
                </div>

                <div class="rq-hp" aria-hidden="true"><label>Leave this empty<input id="rq-hp" type="text" tabindex="-1" autocomplete="off"></label></div>

                <div id="rq-status" role="status"></div>
                <div class="rq-actions">
                    <button id="rq-cancel" type="button" class="btn ghost">Cancel</button>
                    <button id="rq-send" type="button" class="btn primary">Send request</button>
                </div>
            </div>

            <div id="rq-done" hidden>
                <h3>Request sent ✓</h3>
                <p>Thank you! We received your poster request and will contact you using the details you gave.</p>
                <div class="rq-actions"><button id="rq-done-close" type="button" class="btn primary">Close</button></div>
            </div>
        </div>`;

    const $ = s => container.querySelector(s);
    board = $('#rq-board');
    els = { num: {} };
    ['file', 'title', 'text', 'name', 'email', 'phone', 'instagram', 'facebook', 'tiktok', 'website', 'hp',
     'warn', 'status', 'send', 'form', 'done', 'board-id', 'days', 'price', 'start'].forEach(k => { els[k] = $('#rq-' + k); });
    container.querySelectorAll('[data-k]').forEach(el => { els.num[el.dataset.k] = el; });

    /* the requested poster: a draggable box on the miniature board */
    newEl = document.createElement('div');
    newEl.id = 'rq-new';
    newEl.innerHTML = '<span class="rq-label">Your poster</span><div class="rq-handle" title="Drag to resize"></div>';
    board.appendChild(newEl);
    const handle = newEl.querySelector('.rq-handle');

    /* transparent grid lines, drawn on top of everything (clicks pass through) */
    const NS = 'http://www.w3.org/2000/svg';
    const grid = document.createElementNS(NS, 'svg');
    grid.id = 'rq-grid';
    grid.setAttribute('viewBox', `0 0 ${GRID_COLS} ${GRID_ROWS}`);
    grid.setAttribute('preserveAspectRatio', 'none');
    grid.style.width = cx(GRID_COLS);
    grid.style.height = cy(GRID_ROWS);
    for (let i = 0; i <= GRID_COLS; i++) grid.insertAdjacentHTML('beforeend', `<line x1="${i}" y1="0" x2="${i}" y2="${GRID_ROWS}"/>`);
    for (let j = 0; j <= GRID_ROWS; j++) grid.insertAdjacentHTML('beforeend', `<line x1="0" y1="${j}" x2="${GRID_COLS}" y2="${j}"/>`);
    board.appendChild(grid);

    /* ---- drag to move / resize (snaps to whole cells, empty space only) ---- */
    let g = null;
    newEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        g = { mode: e.target === handle ? 'resize' : 'move', sx: e.clientX, sy: e.clientY,
              cell: board.clientWidth * GRID_SIZE / BOARD.width,          // one cell in screen pixels
              col: draft.col, row: draft.row, cols: draft.cols, rows: draft.rows };
        newEl.setPointerCapture(e.pointerId);
    });
    newEl.addEventListener('pointermove', e => {
        if (!g) return;
        const dx = (e.clientX - g.sx) / g.cell, dy = (e.clientY - g.sy) / g.cell;
        if (g.mode === 'move') {
            const col = clamp(Math.round(g.col + dx), 0, GRID_COLS - draft.cols);
            const row = clamp(Math.round(g.row + dy), 0, GRID_ROWS - draft.rows);
            // if the target is taken, slide along one axis instead of stopping dead
            tryApply({ col, row }) || tryApply({ col, row: draft.row }) || tryApply({ col: draft.col, row });
        } else {
            const cols = clamp(Math.round(g.cols + dx), 1, GRID_COLS - draft.col);
            const rows = clamp(Math.round(g.rows + dy), 1, GRID_ROWS - draft.row);
            tryApply({ cols, rows }) || tryApply({ cols }) || tryApply({ rows });
        }
        render();
    });
    const endDrag = () => { g = null; };
    newEl.addEventListener('pointerup', endDrag);
    newEl.addEventListener('pointercancel', endDrag);

    /* ---- number fields (column / row are shown starting from 1) ---- */
    container.addEventListener('input', e => {
        const k = e.target.dataset && e.target.dataset.k;
        if (!k) return;
        const v = parseInt(e.target.value, 10);
        if (Number.isNaN(v)) return;
        if (k === 'col') tryApply({ col: clamp(v - 1, 0, GRID_COLS - draft.cols) });
        else if (k === 'row') tryApply({ row: clamp(v - 1, 0, GRID_ROWS - draft.rows) });
        else if (k === 'cols') tryApply({ cols: clamp(v, 1, GRID_COLS - draft.col) });
        else tryApply({ rows: clamp(v, 1, GRID_ROWS - draft.row) });
        render();                                   // a taken spot is ignored; the field snaps back on blur
    });
    container.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.k) render(true); });

    /* ---- image ---- */
    els.file.addEventListener('change', async e => {
        const f = e.target.files[0];
        if (!f) return;
        try {
            const s = toJpeg(await fileToImage(f));
            draft.image = s.url;
            draft.fileName = (f.name.replace(/\.[^.]+$/, '') || 'poster') + '.jpg';
            // suggest a size that matches the image's shape (the image is cropped to fill the poster),
            // made smaller if needed so it fits in empty space
            const fit = fitSize(draft.cols, s.h / s.w);
            if (fit) Object.assign(draft, fit);
            setStatus('');
            render(true);
        } catch (err) { setStatus('Could not read that image.'); }
    });

    /* ---- buttons ---- */
    els.send.addEventListener('click', send);
    els.days.addEventListener('input', renderPrice);
    els.days.addEventListener('change', () => { els.days.value = getDays(); renderPrice(); });
    $('#rq-cancel').addEventListener('click', closeRequest);
    $('#request-close').addEventListener('click', closeRequest);
    $('#rq-done-close').addEventListener('click', closeRequest);
    container.addEventListener('click', e => { if (e.target === container) closeRequest(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) closeRequest(); });
}

const isOpen = () => container.classList.contains('open');
function setStatus(msg) { els.status.textContent = msg; }
const money = n => new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 }).format(n);
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;   // the LOCAL date (toISOString would give the UTC date)
const dayFromNow = (n, base = new Date()) => { const d = new Date(base); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return ymd(d); };

function getDays() {
    const n = parseInt(els.days.value, 10);
    return Number.isFinite(n) ? clamp(n, MIN_DAYS, MAX_DAYS) : MIN_DAYS;   // empty or silly values become 1..365
}

function totalPrice() {
    return PRICE_PER_CELL_DAY * draft.cols * draft.rows * getDays();       // base x cells x days
}

function priceLine(...parts) {
    const row = document.createElement('div');
    parts.forEach(p => {
        if (typeof p === 'string') row.append(p);                       // plain text (a safe text node)
        else { const b = document.createElement('strong'); b.textContent = p.b; row.append(b); }   // bold part
    });
    return row;
}

function renderPrice() {
    const cells = draft.cols * draft.rows, days = getDays();
    els.price.replaceChildren(
        priceLine(`The charge is ${money(PRICE_PER_CELL_DAY)} per cell per day`),
        priceLine(`Your request : ${cells} cell${cells === 1 ? '' : 's'} × ${days} day${days === 1 ? '' : 's'}`),
        priceLine('You will be charged : ', { b: money(totalPrice()) })
    );
}

/* apply a change to the draft only if the result is inside the board and in empty space */
function tryApply(patch) {
    const n = { col: draft.col, row: draft.row, cols: draft.cols, rows: draft.rows, ...patch };
    if (n.col < 0 || n.row < 0 || n.cols < 1 || n.rows < 1 || n.col + n.cols > GRID_COLS || n.row + n.rows > GRID_ROWS) return false;
    if (!isFree(boardId, n.col, n.row, n.cols, n.rows)) return false;
    Object.assign(draft, n);
    return true;
}

/* biggest size <= cols wide with the given height/width ratio that fits somewhere (prefers the current spot) */
function fitSize(cols, ratioHW) {
    for (let c = Math.min(cols, GRID_COLS); c >= 1; c--) {
        const r = clamp(Math.round(c * ratioHW), 1, GRID_ROWS);
        if (draft.col + c <= GRID_COLS && draft.row + r <= GRID_ROWS && isFree(boardId, draft.col, draft.row, c, r)) {
            return { cols: c, rows: r, col: draft.col, row: draft.row };
        }
        const spot = findFreeSpot(boardId, c, r);
        if (spot) return { cols: c, rows: r, col: spot.col, row: spot.row };
    }
    return null;
}

/* redraw the requested poster and the number fields */
function render(force) {
    newEl.style.left = cx(draft.col);
    newEl.style.top = cy(draft.row);
    newEl.style.width = cx(draft.cols);
    newEl.style.height = cy(draft.rows);
    newEl.style.backgroundImage = draft.image ? `url(${JSON.stringify(draft.image)})` : '';
    newEl.classList.toggle('empty', !draft.image);

    const vals = { col: draft.col + 1, row: draft.row + 1, cols: draft.cols, rows: draft.rows };
    const maxs = { col: GRID_COLS - draft.cols + 1, row: GRID_ROWS - draft.rows + 1,
                   cols: GRID_COLS - draft.col, rows: GRID_ROWS - draft.row };
    for (const k in vals) {
        const el = els.num[k];
        el.min = 1; el.max = maxs[k];
        if (force || document.activeElement !== el) el.value = vals[k];
    }
    renderPrice();
}

function openRequest(id) {
    closeModal();                                       // close the info modal
    boardId = id;
    els['board-id'].textContent = id;
    els.form.hidden = false;
    els.done.hidden = true;
    els.start.min = dayFromNow(START_MIN_DAYS_AHEAD);
    els.start.max = dayFromNow(START_MAX_DAYS_AHEAD);
    els.start.value = els.start.min;           // the earliest possible start

    // start with a DEFAULT_CELLS square in the first empty spot (smaller if the billboard is crowded)
    draft = null;
    for (let n = DEFAULT_CELLS; n >= 1 && !draft; n--) {
        const cols = Math.min(n, GRID_COLS), rows = Math.min(n, GRID_ROWS);
        const spot = findFreeSpot(id, cols, rows);
        if (spot) draft = { col: spot.col, row: spot.row, cols, rows, image: null, fileName: '' };
    }
    const full = !draft;                                // not even one free cell
    if (full) draft = { col: 0, row: 0, cols: 1, rows: 1, image: null, fileName: '' };
    newEl.hidden = full;
    els.file.disabled = full;
    els.send.disabled = full;
    els.warn.textContent = full ? 'This billboard is full, so there is no space for a new poster.' : '';

    ['file', 'title', 'text', 'name', 'email', 'phone', 'instagram', 'facebook', 'tiktok', 'website', 'hp']
        .forEach(k => { els[k].value = ''; });
    setStatus('');

    // the posters already on this billboard, shown faded for reference
    board.querySelectorAll('.rq-old, .rq-reserved').forEach(n => n.remove());
    getPosters(id).forEach(p => {
        const d = document.createElement('div');
        d.className = 'rq-old';
        d.style.left = wx(p.x); d.style.top = wy(p.y);
        d.style.width = wx(p.w); d.style.height = wy(p.h);
        if (p.image) d.style.backgroundImage = `url(${JSON.stringify(p.image)})`;
        board.insertBefore(d, newEl);
    });
    // spaces reserved for posters that start soon (status "soon" in the sheet): shown hatched, and kept free
    getReserved(id).forEach(r => {
        const d = document.createElement('div');
        d.className = 'rq-reserved';
        d.style.left = wx(r.x); d.style.top = wy(r.y);
        d.style.width = wx(r.w); d.style.height = wy(r.h);
        d.title = 'Reserved: a poster starts here soon';
        board.insertBefore(d, newEl);
    });

    els.days.value = MIN_DAYS;
    render(true);
    container.classList.add('open');
}

function closeRequest() { container.classList.remove('open'); }

function showDone() { els.form.hidden = true; els.done.hidden = false; }

/* check the form, then send the request to the Google Sheet */
async function send() {
    if (busy) return;
    const v = k => els[k].value.trim();
    if (!draft.image) return setStatus('Please choose an image first.');
    if (!isFree(boardId, draft.col, draft.row, draft.cols, draft.rows)) return setStatus('That space is taken.');
    if (!v('name')) return setStatus('Please enter your name.');
    if (!EMAIL_RE.test(v('email'))) return setStatus('Please enter a valid email address.');
    if (els.hp.value) { showDone(); return; }          // hidden field filled in = a bot; pretend it worked
    if (!REQUEST_ENDPOINT) return setStatus('Requests are not set up yet (REQUEST_ENDPOINT is empty in config.js).');
    els.days.value = getDays();
    const start = els.start.value;             // always YYYY-MM-DD, whatever the visitor's language
    if (!start || start < els.start.min || start > els.start.max) {
        return setStatus(`Please choose a start date between ${els.start.min} and ${els.start.max}.`);
    }

    busy = true; els.send.disabled = true; setStatus('Sending…');
    try {
        await fetch(REQUEST_ENDPOINT, {
            method: 'POST',
            mode: 'no-cors',                                           // Apps Script does not allow cross-origin reads
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // a "simple" type, so no preflight
            body: JSON.stringify({
                billboard: boardId,
                col: draft.col + 1, 
                row: draft.row + 1, 
                cols: draft.cols, 
                rows: draft.rows,   // same numbers addPoster() uses
                title: v('title'), 
                text: v('text'),
                name: v('name'), email: v('email'), phone: v('phone'),
                instagram: v('instagram'), facebook: v('facebook'), tiktok: v('tiktok'), website: v('website'),
                imageName: draft.fileName, imageMime: 'image/jpeg', imageData: draft.image.split(',')[1],
                days: getDays(),
                total: totalPrice(),
                startDate: start
            })
        });
        showDone();
    } catch (err) {
        setStatus('Could not send your request. Check your connection and try again.');
    } finally {
        busy = false; els.send.disabled = false;
    }
}
