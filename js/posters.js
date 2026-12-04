/* Posters on the billboards. Posters are added from code with addPoster() (see js/my-posters.js). */
import * as THREE from 'three';
import { colors, BOARD, POSTER_DEPTH, LAYER_STEP, POSTER_BORDER_COLOR, GRID_SIZE, GRID_COLS, GRID_ROWS, POSTERS_ENDPOINT  } from './config.js';
import { track } from './loading.js';

const loader = new THREE.TextureLoader();
let boards = new Map();          // billboard id -> { group, list: [poster...] }
let counter = 0;

/* ---------- poster details from the Google Sheet ("Posters" tab) ---------- */
const CACHE_KEY = 'cw-master-v2';          // v2: the saved copy now holds { posters, reserved }
let master = new Map();            // poster id -> row from the sheet
let reserved = [];                 // spaces of posters marked "soon": not on the billboard yet, but kept free for them

/* download the active posters; if that fails, use the copy saved on the last successful visit */
export async function loadMaster() {
    if (!POSTERS_ENDPOINT) { console.warn('POSTERS_ENDPOINT is empty (js/config.js): posters can only be described in the code.'); return; }
    let list = null, soon = [];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);              // do not wait forever
    try {
        const res = await fetch(`${POSTERS_ENDPOINT}?action=posters`, { signal: ctrl.signal });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || 'the sheet returned an error');
        if (!Array.isArray(data.posters)) throw new Error('the web app did not return a poster list (old deployment, or the wrong URL)');
        list = data.posters;
        soon = Array.isArray(data.reserved) ? data.reserved : [];     // an older script has no "reserved" list: that is fine
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ posters: list, reserved: soon })); } catch (e) {}
    } catch (err) {
        console.warn('Could not load the Posters sheet, using the last saved copy:', err);
        try { const saved = JSON.parse(localStorage.getItem(CACHE_KEY)); list = saved.posters; soon = saved.reserved || []; } catch (e) {}
    } finally {
        clearTimeout(timer);
    }
    master = new Map();
    (list || []).forEach(p => {
        const id = String(p.poster_id);
        if (master.has(id)) { console.warn(`Posters sheet: poster_id "${id}" appears more than once. Each poster needs its own id (extra row ignored).`); return; }
        master.set(id, p);
    });
    // the "soon" rows -> rectangles in world units (col / row count from 1 in the sheet)
    reserved = (soon || []).map(r => ({
        id: String(r.poster_id), billboard: String(r.billboard_id),
        x: (Number(r.col) - 1) * GRID_SIZE, y: (Number(r.row) - 1) * GRID_SIZE, w: Number(r.cols) * GRID_SIZE, h: Number(r.rows) * GRID_SIZE
    })).filter(r => [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0);
}

/* the active posters read from the sheet (call after loadMaster) */
export const getMasterList = () => [...master.values()];
const CONTACT_FIELDS = ['phone', 'instagram', 'facebook', 'tiktok', 'website'];

/* turn a Google Drive share link into a direct image address (1024 px wide).
   Other values, like assets/images/x.jpg or a normal image URL, are left as they are. */
function resolveImage(src) {
    if (!src) return null;
    const s = String(src).trim();
    const m = s.match(/drive\.google\.com\/file\/d\/([\w-]+)/) || s.match(/drive\.google\.com\/.*[?&]id=([\w-]+)/);
    return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w1024` : s;
}

/* ---------- registry ---------- */
export function registerBillboard(id, group) { boards.set(id, { group, list: [] }); }
export const getBillboardIds = () => [...boards.keys()];
export const getPosters = boardId => (boards.has(boardId) ? boards.get(boardId).list : []);
export function getPoster(id) {
    for (const b of boards.values()) {
        const p = b.list.find(q => q.id === id);
        if (p) return p;
    }
    return undefined;
}

/* ---------- 3D ---------- */
/* fill the poster with the image without stretching it (the extra part of the image is cropped) */
function fitCover(tex, p) {
    const iw = tex.image.naturalWidth || tex.image.width, ih = tex.image.naturalHeight || tex.image.height;
    if (!iw || !ih) return;
    const ia = iw / ih, pa = p.w / p.h;
    tex.repeat.set(1, 1); tex.offset.set(0, 0);
    if (ia > pa) { tex.repeat.x = pa / ia; tex.offset.x = (1 - tex.repeat.x) / 2; }
    else         { tex.repeat.y = ia / pa; tex.offset.y = (1 - tex.repeat.y) / 2; }
}

/* ---------- loading poster images: a few at a time, with retries ---------- */
const MAX_PARALLEL = 5;          // how many images download at the same moment
const RETRIES = 3;               // tries per image
const RETRY_MS = 2000;            // wait before the next try (doubles each time)
const imageQueue = [];
let imagesLoading = 0;

function loadTexture(url) {
    return new Promise((resolve, reject) => { imageQueue.push({ url, resolve, reject }); pumpImages(); });
}

function pumpImages() {
    while (imagesLoading < MAX_PARALLEL && imageQueue.length) {
        const job = imageQueue.shift();
        imagesLoading++;
        loadWithRetry(job.url).then(job.resolve, job.reject).finally(() => { imagesLoading--; pumpImages(); });
    }
}

async function loadWithRetry(url) {
    for (let i = 0; i < RETRIES; i++) {
        try { return await loader.loadAsync(url); }
        catch (err) {
            if (i === RETRIES - 1) throw err;
            await new Promise(r => setTimeout(r, RETRY_MS * 2 ** i));
        }
    }
}

function buildMesh(board, p) {
    const side = new THREE.MeshLambertMaterial({ color: colors.metal });
    const front = new THREE.MeshLambertMaterial({ color: colors.metal });
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(p.w, p.h, POSTER_DEPTH),
        [side, side, side, side, front, side]          // index 4 = the face that looks at the camera
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = p.id;
    mesh.userData = { type: 'ads', adId: p.id, billboardId: p.billboard };

    // thin border line around the poster
    const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(mesh.geometry),
        new THREE.LineBasicMaterial({ color: POSTER_BORDER_COLOR })
    );
    edges.raycast = () => {};                          // never block clicks
    mesh.add(edges);
    board.group.add(mesh);

    if (p.image) {
        loader.load(p.image, tex => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 8;
            fitCover(tex, p);
            front.map = tex;
            front.color.setHex(0xffffff);
            front.needsUpdate = true;
        }, undefined, () => console.warn(`Poster "${p.id}": the image "${p.image}" could not be loaded.`));
    } else {
        track(loadTexture(p.image).then(tex => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 8;
            fitCover(tex, p);
            front.map = tex;
            front.color.setHex(0xffffff);
            front.needsUpdate = true;
        }).catch(() => console.error(`Poster "${p.id}": the image could not be loaded: ${p.image}`)), 'images');
    }
    return mesh;
}

/* (x, y) is the poster's top-left corner measured from the board's top-left corner */
function place(board, p, index) {
    p.mesh.position.set(
        -BOARD.width / 2 + p.x + p.w / 2,
        BOARD.legHeight + BOARD.height - p.y - p.h / 2,
        POSTER_DEPTH / 2 + index * LAYER_STEP          // later posters sit slightly in front
    );
}

/* ---------- grid helpers (col / row here start at 0) ---------- */
/* is the block of cells free of other posters on this billboard? */
export function isFree(boardId, col, row, cols, rows) {
    const x = col * GRID_SIZE, y = row * GRID_SIZE, w = cols * GRID_SIZE, h = rows * GRID_SIZE;
    return !getPosters(boardId).some(p => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y);
}

/* first free spot (scanning from the top-left) for a cols x rows poster -> { col, row }, or null if there is no room */
export function findFreeSpot(boardId, cols, rows) {
    for (let row = 0; row <= GRID_ROWS - rows; row++) {
        for (let col = 0; col <= GRID_COLS - cols; col++) {
            if (isFree(boardId, col, row, cols, rows)) return { col, row };
        }
    }
    return null;
}

/* ---------- the request form also stays clear of the "soon" spaces ---------- */
export const getReserved = boardId => reserved.filter(r => r.billboard === boardId);

export function isFreeForRequest(boardId, col, row, cols, rows) {
    const x = col * GRID_SIZE, y = row * GRID_SIZE, w = cols * GRID_SIZE, h = rows * GRID_SIZE;
    return isFree(boardId, col, row, cols, rows)
        && !getReserved(boardId).some(r => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
}

export function findFreeSpotForRequest(boardId, cols, rows) {
    for (let row = 0; row <= GRID_ROWS - rows; row++) {
        for (let col = 0; col <= GRID_COLS - cols; col++) {
            if (isFreeForRequest(boardId, col, row, cols, rows)) return { col, row };
        }
    }
    return null;
}

/* ---------- add a poster (manually, from code) ---------- */
export function addPoster(o = {}) {
    if (!o.id) console.warn('addPoster: no id given.', o);
    const warn = msg => { console.warn(`addPoster: ${msg}`, o); return null; };
    o = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));   // image: undefined must not erase the sheet's value
    if (o.id && getPoster(String(o.id))) return warn(`the id "${o.id}" is already used (was it already added by the loop?).`);
    
    // addPoster({ id, image }): fill everything else from the sheet row with the same poster_id.
    // Anything you also write in the call wins over the sheet.
    const m = o.id ? master.get(String(o.id)) : null;
    if (m) {
        // o = { billboard: m.billboard_id, title: m.title, text: m.text, requestId: m.request_id,
        //       col: m.col, row: m.row, cols: m.cols, rows: m.rows, image: m.image, ...o };
        o = { billboard: m.billboard_id, title: m.title, text: m.text, requestId: m.request_id, image: m.image,
            ...Object.fromEntries(CONTACT_FIELDS.map(k => [k, m[k]])),
            col: m.col, row: m.row, cols: m.cols, rows: m.rows, ...o };
    } else if (o.id && o.billboard === undefined) {
        return warn(`id "${o.id}" was not found in the Posters sheet (is its status "active"? did the sheet load?).`);
    }
    
    const board = boards.get(o.billboard);
    if (!board) return warn(`unknown billboard "${o.billboard}". Known ids: ${getBillboardIds().join(', ')}`);

    const col = Math.round(o.col) - 1, row = Math.round(o.row) - 1;      // counting from 1 -> from 0
    const cols = Math.round(o.cols), rows = Math.round(o.rows);
    if (![col, row, cols, rows].every(Number.isFinite) || col < 0 || row < 0 || cols < 1 || rows < 1
        || col + cols > GRID_COLS || row + rows > GRID_ROWS) {
        return warn(`col/row/cols/rows are outside the grid (${GRID_COLS} columns x ${GRID_ROWS} rows).`);
    }
    if (!isFree(o.billboard, col, row, cols, rows)) return warn('that space overlaps another poster.');

    const p = {
        id: o.id || `${o.billboard}-poster-${++counter}`,
        billboard: o.billboard,
        title: String(o.title ?? ''), text: String(o.text ?? ''), image: resolveImage(o.image) || null, requestId: o.requestId ?? null,
        x: col * GRID_SIZE, y: row * GRID_SIZE, w: cols * GRID_SIZE, h: rows * GRID_SIZE
    };
    if (getPoster(p.id)) return warn(`the id "${p.id}" is already used.`);

    CONTACT_FIELDS.forEach(k => { p[k] = String(o[k] ?? '').trim(); });
    p.mesh = buildMesh(board, p);
    board.list.push(p);
    board.list.forEach((q, i) => place(board, q, i));
    return p;
}
