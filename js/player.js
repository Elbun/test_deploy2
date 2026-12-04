/* Keyboard input, player movement and camera follow */
import * as THREE from 'three';
import { state, keys } from './state.js';
import { viewMode } from './ui.js';
import { isBlocked, clampRoadX, clampRoadZ } from './collision.js';
import { turnTo } from './utils.js';

const _prev = new THREE.Vector3();
const _follow = new THREE.Vector3();

export function setupKeyboard() {
    const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
    window.addEventListener('keydown', e => {
        if (typing(e.target) || document.querySelector('#request-container.open, #modal-container.open')) return;   // typing, or a modal is open
        keys[e.code] = true;
        if (e.code.startsWith('Arrow')) e.preventDefault();   // stop the page scrolling
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });  // no stuck keys
}

export function updatePlayer(dt) {
    const obj = state.objMesh;
    if (!obj) return;

    let dx = 0, dz = 0;
    if (keys.KeyW || keys.ArrowUp)    dz -= 1;
    if (keys.KeyS || keys.ArrowDown)  dz += 1;
    if (keys.KeyA || keys.ArrowLeft)  dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (viewMode == 'iso') {
        const wx = dx + dz;
        const wz = dz - dx;
        dx = wx; dz = wz;
    }

    if (dx !== 0 || dz !== 0) {
        const speed = (keys.ShiftLeft || keys.ShiftRight) ? 200 : 50;
        const len = Math.hypot(dx, dz);
        dx /= len; dz /= len;

        const nextX = clampRoadX(obj.position.x + dx * speed * dt);
        const nextZ = clampRoadZ(obj.position.z + dz * speed * dt);
        if (!isBlocked(nextX, obj.position.z)) obj.position.x = nextX;
        if (!isBlocked(obj.position.x, nextZ)) obj.position.z = nextZ;

        state.facing = turnTo(state.facing, Math.atan2(dx, dz), 1 - Math.exp(-14 * dt));
    }
    obj.rotation.y = state.facing;
}

export function updateCameraFollow(dt) {
    const { objMesh, controls, camera } = state;
    if (!objMesh) return;
    _follow.copy(objMesh.position);
    _prev.copy(controls.target);
    controls.target.lerp(_follow, 1 - Math.exp(-5 * dt));      // smoothed follow
    camera.position.add(_follow.copy(controls.target).sub(_prev));
}
