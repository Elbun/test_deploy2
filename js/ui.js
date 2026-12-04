import * as THREE from 'three';
import { state } from './state.js';
import { DEFAULT_COUNTRY_CODE, FRONT_VIEW_SHIFT  } from './config.js';

/* Modal window */
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function openModal(htmlContent) {
    document.getElementById('modal-content').innerHTML = htmlContent;
    document.getElementById('modal-container').classList.add('open');
}

export function closeModal() {
    document.getElementById('modal-container').classList.remove('open');
}

export function setupUIHandlers() {
    document.getElementById('close-modal').addEventListener('click', closeModal);
    document.getElementById('modal-container').addEventListener('click', e => {
        if (e.target === e.currentTarget) closeModal();
    });
    
    const viewBtn = document.getElementById('view-setting');
    const icon = document.getElementById('theme-icon');

    viewBtn.addEventListener('click', () => {
        const mode = toggleView();
        icon.classList.toggle('fa-cube', mode === 'front');           // in front view: show "go isometric"
        icon.classList.toggle('fa-vector-square', mode === 'iso');    // in isometric: show "go front"
        viewBtn.title = mode === 'iso' ? 'Switch to front view' : 'Switch to isometric view';
        viewBtn.blur();                                               // so Space / Enter don't toggle it again
    });
}

/* ---------- contact / social buttons in the poster pop-up ---------- */
const clean = v => String(v == null ? '' : v).trim();
const handle = v => clean(v).replace(/^@/, '').replace(/\s+/g, '');

/* returns the address only if it is a normal web address (blocks things like javascript:) */
function safeHttp(s) {
    try { const u = new URL(s); return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null; }
    catch (e) { return null; }
}

/* a phone number -> call link + WhatsApp link. A number starting with 0 gets DEFAULT_COUNTRY_CODE. */
function phoneLinks(value) {
    const raw = clean(value);
    const plus = raw.startsWith('+');
    let n = raw.replace(/\D/g, '');
    if (n.length < 6) return null;                                  // too short to be a phone number
    if (!plus) {
        if (n.startsWith('00')) n = n.slice(2);                     // 0062... -> 62...
        else if (n.startsWith('0')) n = DEFAULT_COUNTRY_CODE + n.slice(1);
    }
    return { tel: 'tel:+' + n, wa: 'https://wa.me/' + n };
}

/* a handle (@name, name) or a link -> the profile address */
function socialUrl(value, site) {
    const v = clean(value);
    if (!v) return null;
    if (/^https?:\/\//i.test(v)) return safeHttp(v);                // a full link was given
    if (site === 'website' || /\//.test(v) || /^www\./i.test(v) || /(instagram|facebook|tiktok)\.com/i.test(v)) {
        return safeHttp('https://' + v);                            // a link written without https://
    }
    const h = encodeURIComponent(handle(v));
    if (!h) return null;
    if (site === 'instagram') return safeHttp('https://www.instagram.com/' + h);
    if (site === 'tiktok')    return safeHttp('https://www.tiktok.com/@' + h);
    if (site === 'facebook')  return safeHttp('https://www.facebook.com/' + h);
    return null;
}

const SITES = [
    ['instagram', 'fa-brands fa-instagram', 'Instagram'],
    ['tiktok',    'fa-brands fa-tiktok',    'TikTok'],
    ['facebook',  'fa-brands fa-facebook',  'Facebook'],
    ['website',   'fa-solid fa-globe',      'Website']
];

/* one button per contact the poster has; nothing at all if it has none */
function linkButtons(p) {
    const items = [];
    const ph = phoneLinks(p.phone);
    if (ph) items.push({ href: ph.wa, icon: 'fa-brands fa-whatsapp', label: 'WhatsApp', cls: 'whatsapp' });
    SITES.forEach(([key, icon, label]) => {
        const href = socialUrl(p[key], key);
        if (href) items.push({ href, icon, label, cls: key });
    });
    if (!items.length) return '';
    return '<div class="pop-links">' + items.map(i =>
        `<a class="pop-link ${i.cls}" href="${esc(i.href)}"${i.href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>`
        + `<i class="${i.icon}" aria-hidden="true"></i><span>${i.label}</span></a>`).join('') + '</div>';
}

/* poster text is typed by people, so it is escaped */
export function adsHtml(p) {
    return `<h3>${esc(p.title)}</h3>`
        + (p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)}">` : '')
        + `<p>${esc(p.text)}</p>`
        + linkButtons(p);
}

/* direction from the player to the camera (does not need to be normalized) */
const VIEWS = {
    front: new THREE.Vector3(0, 25, 100),   // original view
    iso:   new THREE.Vector3(1, 1, 1)       // true isometric: 45° around, 35.26° up
};
export let viewMode = 'front';
let tween = null;                           // the move in progress

export function toggleView() {
    const { camera, controls } = state;
    viewMode = viewMode === 'front' ? 'iso' : 'front';

    const offset = camera.position.clone().sub(controls.target);   // where the camera is now, relative to the player
    tween = {
        from: offset.clone().normalize(),
        to: VIEWS[viewMode].clone().normalize(),
        dist: offset.length() || 100,               // keep the same distance
        t: 0,
        shiftFrom: shift,                                           
        shiftTo: viewMode === 'front' ? FRONT_VIEW_SHIFT : 0   
    };
    controls.enabled = false;               // no mouse dragging while the camera moves
    return viewMode;
}

export function updateView(dt) {
    if (!tween) return;
    const { camera, controls } = state;

    tween.t = Math.min(1, tween.t + dt / 0.6);               // takes 0.6 seconds
    const e = tween.t * tween.t * (3 - 2 * tween.t);         // ease in and out
    shift = tween.shiftFrom + (tween.shiftTo - tween.shiftFrom) * e;
    applyViewShift();
    const dir = tween.from.clone().lerp(tween.to, e).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, tween.dist);

    if (tween.t === 1) { tween = null; controls.enabled = true; }
}

let shift = FRONT_VIEW_SHIFT;        // the current shift; the page starts in the front view
/* move the picture up so the player sits lower on the screen (0 = player in the centre) */
export function applyViewShift() {
    const cam = state.camera, w = window.innerWidth, h = window.innerHeight;
    if (Math.abs(shift) < 0.001) cam.clearViewOffset();
    else cam.setViewOffset(w, h, 0, -shift * h, w, h);
}