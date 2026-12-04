/* Mouse: click-to-open and hover highlight */
import * as THREE from 'three';
import { state } from './state.js';
import { openModal, adsHtml } from './ui.js';
import { getPoster } from './posters.js';
import { openInfo } from './request.js';
import { trackClick } from './analytics.js';

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tip = document.getElementById('hover-tip');
const mouse = { x: 0, y: 0, inside: false };
let hoverObj = null, lastHoverCheck = 0;
let downX = 0, downY = 0;

/* userData.type -> what happens on click, and the hover label */
const clickHandlers = {
    ads: function (data) {
        const p = getPoster(data.adId);
        if (p) { openModal(adsHtml(p)); trackClick(p); }
    },
    info: function (data) { openInfo(data.billboardId); }
};
const tipText = { ads: 'Click to view', info: 'Click for info' };

function firstHit(clientX, clientY) {
    const rect = state.renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, state.camera);
    return raycaster.intersectObjects(state.scene.children, true)[0];
}

export function setupInteraction() {
    const el = state.renderer.domElement;
    el.addEventListener('pointerdown', e => { downX = e.clientX; downY = e.clientY; });
    el.addEventListener('pointerup', e => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;   // it was a camera drag
        const first = firstHit(e.clientX, e.clientY);
        const type = first && first.object.userData.type;
        if (type && clickHandlers[type]) clickHandlers[type](first.object.userData);
    });
    el.addEventListener('pointermove', e => {
        mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
        tip.style.left = e.clientX + 'px';
        tip.style.top = e.clientY + 'px';
    });
    el.addEventListener('pointerleave', () => { mouse.inside = false; });
}

function setGlow(obj, hex) {
    [].concat(obj.material).forEach(m => { if (m.emissive) m.emissive.setHex(hex); });
}

export function updateHover(time) {
    if (time - lastHoverCheck < 80) return;      // ~12 checks per second
    lastHoverCheck = time;

    let target = null, type = null;
    if (mouse.inside) {
        const first = firstHit(mouse.x, mouse.y);
        type = first && first.object.userData.type;
        if (type && clickHandlers[type]) target = first.object;
    }

    if (target === hoverObj) return;
    if (hoverObj) setGlow(hoverObj, 0x000000);
    if (target) setGlow(target, 0x333333);
    hoverObj = target;
    state.renderer.domElement.style.cursor = target ? 'pointer' : '';
    if (target) tip.textContent = tipText[type];
    tip.style.display = target ? 'block' : 'none';
}
