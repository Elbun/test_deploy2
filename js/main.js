/* Entry point */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { state } from './state.js';
import { setupLighting } from './lighting.js';
import { buildWorld } from './world.js';
import { setupKeyboard, updatePlayer, updateCameraFollow } from './player.js';
import { setupInteraction, updateHover } from './interaction.js';
import { setupUIHandlers, updateView, applyViewShift } from './ui.js';
import { setupRequest } from './request.js';
import { loadMyPosters } from './my-posters.js';
import { checkGraphics, askToFixGraphics } from './gpu-check.js';
import { setStatus, whenIdle, hide } from './loading.js';

const VIEW = 200;   // orthographic view size

async function init() {
    const gfx = checkGraphics();
    if (gfx !== 'ok') askToFixGraphics(gfx);
    if (gfx === 'none') { hide(0); return; }

    await Promise.all([
        document.fonts.load('400 40px "Bebas Neue"'),
        document.fonts.load('400 40px "Pacifico"')
    ]);

    const container = document.getElementById('webgl-container');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffc9e8);

    const aspect = window.innerWidth / window.innerHeight;
    const camera = new THREE.OrthographicCamera(-VIEW * aspect, VIEW * aspect, VIEW, -VIEW, -1000, 5000);
    camera.position.set(0, 50, 100);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.2;
    controls.minPolarAngle = Math.PI / 6;
    controls.minZoom = 2;
    controls.maxZoom = 2;
    controls.target.set(0, 50, 0);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;   // the camera follows the player

    Object.assign(state, { scene, camera, renderer, controls });
    applyViewShift();                    // start in the front view with the player lower on screen

    setupLighting(scene, renderer);
    buildWorld(scene);          // needs state.renderer for textures
    setStatus('Loading posters…');
    const postersReady = loadMyPosters().catch(console.error);   // reads the sheet, then adds the posters

    setupInteraction();
    setupKeyboard();
    setupUIHandlers();
    setupRequest();
    window.addEventListener('resize', onWindowResize);

    animate();
    waitForAssets(postersReady);
}

function animate(time = 0) {
    requestAnimationFrame(animate);

    const dt = Math.min((time - state.lastTime) / 1000, 0.05);
    state.lastTime = time;

    updatePlayer(dt);
    updateCameraFollow(dt);
    updateView(dt);
    updateHover(time);
    state.controls.update();
    state.renderer.render(state.scene, state.camera);
}

function onWindowResize() {
    const { camera, renderer } = state;
    const a = window.innerWidth / window.innerHeight;
    camera.left = -VIEW * a;
    camera.right = VIEW * a;
    camera.top = VIEW;
    camera.bottom = -VIEW;
    camera.updateProjectionMatrix();
    applyViewShift();                    // the shift is measured against the window size, so redo it
    renderer.setSize(window.innerWidth, window.innerHeight);
}

const MAX_LOAD_MS = 25000;          // never keep the loading screen longer than this
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

async function waitForAssets(postersReady) {
    const everything = (async () => {
        await postersReady;                  // the sheet is read and every poster is added (their images are now being counted)
        await whenIdle();                    // every poster image has finished, loaded or failed
        await document.fonts.ready;          // icons and fonts
        await nextFrame(); await nextFrame();   // let the scene draw a couple of frames first
    })();
    await Promise.race([everything, sleep(MAX_LOAD_MS)]);
    hide();
}

window.onload = init;
