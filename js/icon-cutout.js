/* A thin 3D cut-out that follows the SHAPE of an icon (an emoji or a picture with a transparent background). */
import * as THREE from 'three';

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const isImage = s => /\.(png|jpe?g|webp|gif|svg)$/i.test(String(s));

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('could not load ' + src));
        img.src = src;
    });
}

/* draw the icon on a transparent res x res canvas */
async function drawIcon(icon, res, color, font) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = res;
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (isImage(icon)) {
        const img = await loadImage(icon);
        const s = Math.min(res / img.naturalWidth, res / img.naturalHeight);
        g.drawImage(img, (res - img.naturalWidth * s) / 2, (res - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    } else {
        const f = font.includes('{size}') ? font.replace('{size}', Math.round(res * 0.7)) : `${Math.round(res * 0.7)}px ${font}`;
        if (document.fonts) { try { await document.fonts.load(f); } catch (e) {} }     // icon fonts may load late
        g.font = f; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(icon), res / 2, res / 2);
    }
    return cv;
}

/* cut the canvas down to the visible part (with a small margin) so the shape fills the size you ask for */
function cropToContent(cv, threshold) {
    const W = cv.width, H = cv.height;
    const a = cv.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (a[(y * W + x) * 4 + 3] >= threshold) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;                                       // nothing visible
    const pad = 2;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d', { willReadFrequently: true }).drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
}

/* the outline of the biggest solid piece, as a list of [x, y] pixel points */
function traceOutline(alpha, W, H, threshold) {
    const fg = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) fg[i] = alpha[i * 4 + 3] >= threshold ? 1 : 0;

    // label the connected pieces, keep the biggest
    const label = new Int32Array(W * H), stack = [];
    let best = 0, bestSize = 0, next = 0;
    for (let s = 0; s < W * H; s++) {
        if (!fg[s] || label[s]) continue;
        next++; let size = 0; stack.push(s); label[s] = next;
        while (stack.length) {
            const p = stack.pop(); size++;
            const px = p % W, py = (p / W) | 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = px + dx, ny = py + dy;
                if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                const q = ny * W + nx;
                if (fg[q] && !label[q]) { label[q] = next; stack.push(q); }
            }
        }
        if (size > bestSize) { bestSize = size; best = next; }
    }
    if (!best) return [];
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && label[y * W + x] === best;

    // walk around the edge of that piece (Moore-neighbour tracing)
    let sx = 0, sy = 0;
    for (let s = 0; s < W * H; s++) if (label[s] === best) { sx = s % W; sy = (s / W) | 0; break; }
    const dirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];      // clockwise, starting west
    const pts = [[sx, sy]];
    let cx = sx, cy = sy, bx = sx - 1, by = sy;                                              // b = the empty pixel we came from
    for (let guard = 0; guard < W * H * 4; guard++) {
        const bi = dirs.findIndex(d => cx + d[0] === bx && cy + d[1] === by);
        if (bi < 0) break;
        let moved = false;
        for (let k = 1; k <= 8; k++) {
            const i = (bi + k) % 8;
            const nx = cx + dirs[i][0], ny = cy + dirs[i][1];
            if (inside(nx, ny)) {
                const prev = (bi + k - 1) % 8;                                               // the last empty pixel we looked at
                bx = cx + dirs[prev][0]; by = cy + dirs[prev][1];
                cx = nx; cy = ny; moved = true; break;
            }
        }
        if (!moved || (cx === sx && cy === sy)) break;                                       // single pixel, or the loop is closed
        pts.push([cx, cy]);
    }
    return pts;
}

/* fewer points, same shape (Douglas-Peucker) */
function dp(line, eps) {
    if (line.length < 3) return line;
    const [ax, ay] = line[0], [bx, by] = line[line.length - 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let maxD = 0, idx = 0;
    for (let i = 1; i < line.length - 1; i++) {
        const d = Math.abs((by - ay) * line[i][0] - (bx - ax) * line[i][1] + bx * ay - by * ax) / len;
        if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD <= eps) return [line[0], line[line.length - 1]];
    return dp(line.slice(0, idx + 1), eps).slice(0, -1).concat(dp(line.slice(idx), eps));
}
function simplifyClosed(pts, eps) {
    if (pts.length < 4 || eps <= 0) return pts;
    let far = 0, fd = -1;                                         // split the ring at the point farthest from the first one
    for (let i = 1; i < pts.length; i++) {
        const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
        if (d > fd) { fd = d; far = i; }
    }
    const a = dp(pts.slice(0, far + 1), eps), b = dp(pts.slice(far).concat([pts[0]]), eps);
    return a.slice(0, -1).concat(b.slice(0, -1));
}

/* ============ the function you call ============
   createIconCutout(worldGroup, '🍜', { x: 0, y: 8, z: 10, size: 10 })
   icon: an emoji / character, or the path of a picture with a transparent background (png, webp, svg ...)
   Returns a Promise of the mesh (pictures have to load first), or null if the icon could not be used. */
export async function createIconCutout(parent, icon, o = {}) {
    const {
        x = 0, y = 8, z = 0,                        // position of the centre
        size = 8,                                   // the longer side of the shape, in world units
        depth = 1,                                // thickness
        ry = 0,                                     // turn around the vertical axis (radians)
        rz = 0,
        res = 256,                                  // picture detail (higher = sharper, slower)
        threshold = 128,                            // how opaque a pixel must be (0-255) to count as part of the shape
        simplify = 1.2,                             // outline smoothing in pixels (lower = more detailed edge)
        edgeColor = 0x123456,                       // colour of the thin side walls
        color = '#1f2937',                          // colour for text icons (emoji keep their own)
        font = EMOJI_FONT,                          // for Font Awesome: '900 {size}px "Font Awesome 6 Free"'
        userData = null
    } = o;

    let art;
    try { art = cropToContent(await drawIcon(icon, res, color, font), threshold); }
    catch (err) { console.warn(`createIconCutout: could not draw "${icon}":`, err); return null; }
    if (!art) { console.warn(`createIconCutout: "${icon}" is empty or fully transparent.`); return null; }

    const W = art.width, H = art.height;
    const alpha = art.getContext('2d').getImageData(0, 0, W, H).data;
    const outline = simplifyClosed(traceOutline(alpha, W, H, threshold), simplify);
    if (outline.length < 3) { console.warn(`createIconCutout: no outline found for "${icon}".`); return null; }

    const scale = size / Math.max(W, H);                                   // pixels -> world units
    const shape = new THREE.Shape(outline.map(([px, py]) => new THREE.Vector2((px - W / 2) * scale, (H / 2 - py) * scale)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);

    // stretch the picture over the shape's bounding box
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (W * scale) + 0.5, pos.getY(i) / (H * scale) + 0.5);
    uv.needsUpdate = true;

    const tex = new THREE.CanvasTexture(art);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });       // alphaTest also cuts holes, like the middle of a donut
    const edge = new THREE.MeshLambertMaterial({ color: edgeColor });
    const mesh = new THREE.Mesh(geo, [face, edge]);                                 // 0 = front and back faces, 1 = the thin sides
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (userData) mesh.userData = userData;
    parent.add(mesh);
    return mesh;
}