/* Procedural canvas textures */
import * as THREE from 'three';
import { state } from './state.js';
import { makeRng } from './utils.js';

export function makePavingTexture(o = {}) {
    const {
        blockW = 2, blockH = 1,
        cols = 4, rows = 8,               // rows must be even so the tile repeats cleanly
        ppu = 64,
        base = 0x8d8d8d, gap = 0x4a4a4a,
        vary = 0.07, seed = 3, joint = 0.08
    } = o;

    const rng = makeRng(seed);
    const cv = document.createElement('canvas');
    cv.width = cols * blockW * ppu;
    cv.height = rows * blockH * ppu;
    const g = cv.getContext('2d');
    g.fillStyle = '#' + new THREE.Color(gap).getHexString();
    g.fillRect(0, 0, cv.width, cv.height);

    const shade = [];
    for (let r = 0; r < rows; r++) {
        shade[r] = [];
        for (let c = 0; c < cols; c++) {
            shade[r][c] = new THREE.Color(base).offsetHSL(0, 0, (rng() - 0.5) * vary * 2).getStyle();
        }
    }

    const j = joint * ppu / 2;
    for (let r = 0; r < rows; r++) {
        const off = (r % 2) * blockW / 2;
        for (let c = -1; c <= cols; c++) {
            const cm = ((c % cols) + cols) % cols;
            g.fillStyle = shade[r][cm];
            g.fillRect((c * blockW + off) * ppu + j, r * blockH * ppu + j,
                       blockW * ppu - 2 * j, blockH * ppu - 2 * j);
        }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = state.renderer.capabilities.getMaxAnisotropy();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { tileW: cols * blockW, tileH: rows * blockH };
    return tex;
}

export function makeWoodTexture(o = {}) {
    const {
        plankLen = 3, plankW = 0.4,
        segs = 2, rows = 8,
        ppu = 80,
        seed = 5, nails = true,
        colors = ['#a8743f', '#9a6a38', '#b5834a', '#8f6234', '#a07040']
    } = o;

    const pl = plankLen * ppu, pw = plankW * ppu;
    const W = segs * pl, H = rows * pw;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#3a2410';
    g.fillRect(0, 0, W, H);

    const r0 = makeRng(seed);
    const rowOff = Array.from({ length: rows }, () => r0() * pl);

    for (let r = 0; r < rows; r++) {
        const y0 = r * pw;
        for (let s = -1; s < segs; s++) {
            const sm = ((s % segs) + segs) % segs;
            const x0 = s * pl + rowOff[r];
            const R = makeRng(seed * 1000 + r * 97 + sm * 13 + 1);

            g.save();
            g.beginPath(); g.rect(x0, y0, pl, pw); g.clip();

            g.fillStyle = new THREE.Color(colors[Math.floor(R() * colors.length)])
                .offsetHSL(0, 0, (R() - 0.5) * 0.06).getStyle();
            g.fillRect(x0, y0, pl, pw);

            // grain
            const n = Math.round(pw / 2.2);
            for (let i = 0; i < n; i++) {
                const yy = y0 + (i + R()) * pw / n;
                const amp = 0.6 + R() * 1.8, f = (Math.PI * 2 / pl) * (1 + Math.floor(R() * 3)), ph = R() * 6.28;
                g.strokeStyle = 'rgba(50,28,10,' + (0.06 + R() * 0.16).toFixed(2) + ')';
                g.lineWidth = 1;
                g.beginPath();
                for (let x = 0; x <= pl; x += 4) {
                    const y = yy + amp * Math.sin(x * f + ph) + 0.8 * Math.sin(x * f * 3.1 + ph * 2);
                    x ? g.lineTo(x0 + x, y) : g.moveTo(x0 + x, y);
                }
                g.stroke();
            }

            // occasional knot
            if (R() < 0.3) {
                const kx = x0 + pl * (0.15 + R() * 0.7), ky = y0 + pw * (0.3 + R() * 0.4);
                for (let k = 3; k >= 1; k--) {
                    g.beginPath();
                    g.ellipse(kx, ky, k * 3.4, k * 1.7, 0, 0, Math.PI * 2);
                    g.strokeStyle = 'rgba(40,20,8,0.45)'; g.lineWidth = 1; g.stroke();
                    if (k === 1) { g.fillStyle = 'rgba(40,20,8,0.7)'; g.fill(); }
                }
            }
            g.restore();

            // joints (top and left only)
            g.fillStyle = 'rgba(30,16,6,0.85)';
            g.fillRect(x0, y0, 1.6, pw);
            g.fillRect(x0, y0, pl, 1.6);

            if (nails) {
                g.fillStyle = '#2a2a2a';
                for (const nx of [x0 + 9, x0 + pl - 9]) { g.beginPath(); g.arc(nx, y0 + pw / 2, 1.7, 0, 7); g.fill(); }
            }
        }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = state.renderer.capabilities.getMaxAnisotropy();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { tileW: segs * plankLen, tileH: rows * plankW };
    return tex;
}

/* Sign face of the info kiosk (16 x 10 world units -> 512 x 320 px) */
export function makeInfoTexture(label = '') {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 320;
    const g = cv.getContext('2d');

    const bg = g.createLinearGradient(0, 0, 0, 320);
    bg.addColorStop(0, '#2563eb'); bg.addColorStop(1, '#1e3a8a');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 320);

    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 6;
    g.strokeRect(12, 12, 488, 296);

    // "i" badge
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(256, 110, 62, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1e3a8a';
    g.font = 'bold 96px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('i', 256, 114);

    g.fillStyle = '#fff';
    g.font = 'bold 44px Arial';
    g.fillText('INFORMATION', 256, 238);
    // g.fillStyle = '#bfdbfe';
    // g.font = 'bold 28px Arial';
    // g.fillText(label, 256, 246);
    // g.fillStyle = '#fff';
    // g.font = '22px Arial';
    // g.fillText('Click to request a poster', 256, 286);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = state.renderer.capabilities.getMaxAnisotropy();
    return tex;
}

export function makeBoardNameTexture(label = '', width, height, ppu = 20) {
    // width / height are in world units; ppu = canvas pixels per world unit
    const W = Math.max(1, Math.round(width * ppu)), H = Math.max(1, Math.round(height * ppu));
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');

    // background (a transparent canvas would render black)
    g.fillStyle = '#b5834a';
    g.fillRect(0, 0, W, H);

    // text, shrunk until it fits inside the board
    let size = H * 0.6;
    g.font = `bold ${size}px Pacifico`;
    const maxW = W * 0.9;
    const w = g.measureText(label).width;
    if (w > maxW) { size *= maxW / w; g.font = `bold ${size}px Pacifico`; }

    g.fillStyle = '#000';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, W / 2, H / 2);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = state.renderer.capabilities.getMaxAnisotropy();
    return tex;
}