import { PLAYER_SIZE, ROAD } from './config.js';

const BLOCKS = [];

export function addBlock(x, z, length, depth) {
    BLOCKS.push({
        minX: x - length / 2, maxX: x + length / 2,
        minZ: z - depth / 2,  maxZ: z + depth / 2
    });
}

export function isBlocked(x, z) {
    const h = PLAYER_SIZE / 2;
    for (let i = 0; i < BLOCKS.length; i++) {
        const b = BLOCKS[i];
        if (x + h > b.minX && x - h < b.maxX &&
            z + h > b.minZ && z - h < b.maxZ) return true;
    }
    return false;
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export function clampRoadX(x) {
    const h = PLAYER_SIZE / 2;
    return clamp(x, ROAD.x - ROAD.length / 2 + h, ROAD.x + ROAD.length / 2 - h);
}
export function clampRoadZ(z) {
    const h = PLAYER_SIZE / 2;
    return clamp(z, ROAD.z - ROAD.width / 2 + h, ROAD.z + ROAD.width / 2 - h);
}