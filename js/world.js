/* Builds every object in the scene */
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { state } from './state.js';
import { colors, BOARD, BILLBOARDS, KIOSK_OFFSET, ROAD } from './config.js';
import { addBlock } from './collision.js';
import { makePavingTexture, makeWoodTexture, makeInfoTexture, makeBoardNameTexture } from './textures.js';
import { registerBillboard } from './posters.js';
import { createIconCutout } from './icon-cutout.js';

export function buildWorld(scene) {
    const worldGroup = new THREE.Group();

    createTerrain(worldGroup);
    createRoad(worldGroup, ROAD.x, ROAD.z, ROAD.length);

    createBillboard(worldGroup, BILLBOARDS[0], 'Food and Beverage', '🍜', '🧋');
    createInfoKiosk(worldGroup, BILLBOARDS[0].x + KIOSK_OFFSET.x, BILLBOARDS[0].z + KIOSK_OFFSET.z, BILLBOARDS[0].id);

    createBillboard(worldGroup, BILLBOARDS[1], 'Beauty', '💄', '🧴');
    createInfoKiosk(worldGroup, BILLBOARDS[1].x + KIOSK_OFFSET.x, BILLBOARDS[1].z + KIOSK_OFFSET.z, BILLBOARDS[1].id);

    createBillboard(worldGroup, BILLBOARDS[2], 'Lifestyle', '👕', '📷');
    createInfoKiosk(worldGroup, BILLBOARDS[2].x + KIOSK_OFFSET.x, BILLBOARDS[2].z + KIOSK_OFFSET.z, BILLBOARDS[2].id);

    createTestObject(worldGroup);
    createPlayer(scene);

    scene.add(worldGroup);
}

function createTerrain(parent) {
    const geo = new THREE.PlaneGeometry(10000, 10000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colors.base }));
    terrain.castShadow = true;
    terrain.receiveShadow = true;
    parent.add(terrain);
}

function createRoad(parent, px, pz, length) {
    const height = 0.1, width = ROAD.width;
    const side = new THREE.MeshLambertMaterial({ color: colors.road });
    const tex = makePavingTexture();
    tex.repeat.set(length / tex.userData.tileW / 5, width / tex.userData.tileH / 5);
    const top = new THREE.MeshLambertMaterial({ map: tex });
    const road = new THREE.Mesh(
        new THREE.BoxGeometry(length, height, width),
        [side, side, top, side, side, side]
    );
    road.position.set(px, height / 2, pz);
    road.castShadow = true;
    road.receiveShadow = true;
    parent.add(road);
}

/* A billboard: two legs + a wooden board. Posters are attached to it by posters.js (by id). */
function createBillboard(parent, cfg, board_name, left_icon, right_icon) {
    const billboard = new THREE.Group();
    billboard.name = cfg.id;
    billboard.userData = { billboardId: cfg.id };
    const { width: boardWidth, height: boardHeight, legHeight, legRadius, legSpace } = BOARD;
    const evaluator = new Evaluator();
    evaluator.useGroups = false;
    
    // frame
    const frameWidth = 5;
    const baseHeight = boardHeight+frameWidth, baseLength = boardWidth+frameWidth, baseWidth = 6;            // height and width is from BOARD
    const baseGeo = new THREE.BoxGeometry(baseLength, baseHeight, baseWidth);
    const tex = makeWoodTexture();
    tex.needsUpdate = true;
    tex.repeat.set(2, 4);
    const baseMat = new THREE.MeshLambertMaterial({ map: tex })
    let base = new Brush(baseGeo, baseMat);
    base.position.set(0, legHeight + baseHeight/2 - frameWidth/2, 0);
    base.updateMatrixWorld();

    // base hole for board
    const holeHeight = boardHeight, holeDepth = 6, holeWidth = boardWidth;
    const holeGeo = new THREE.BoxGeometry(holeWidth, holeHeight, holeDepth);
    holeGeo.translate(0, legHeight + baseHeight/2 - frameWidth/2, 0);
    let hole = new Brush(holeGeo);
    hole.updateMatrixWorld();
    base = evaluator.evaluate(base, hole, SUBTRACTION);

    baseGeo.dispose();
    holeGeo.dispose();
    base.castShadow = true;
    base.receiveShadow = true;

    // leg
    const legOffset = frameWidth/4;
    const legGeo = new THREE.CylinderGeometry(legRadius, legRadius, legHeight-legOffset, 8);
    const legMat = new THREE.MeshLambertMaterial({ color: colors.metal });
    const leg1 = new THREE.Mesh(legGeo, legMat);
    const leg2 = leg1.clone();
    leg1.castShadow = leg1.receiveShadow = true;
    leg2.castShadow = leg2.receiveShadow = true;
    leg1.position.set(-legSpace / 2, legHeight / 2 - legOffset, 0);
    leg2.position.set(legSpace / 2, legHeight / 2 - legOffset, 0);

    const board = new THREE.Mesh(
        new THREE.BoxGeometry(boardWidth, boardHeight, 1),
        new THREE.MeshLambertMaterial({ color: colors.boardBG })
    );
    board.castShadow = true;
    board.receiveShadow = true;
    board.position.set(0, legHeight + boardHeight / 2, 0);

    // board name
    const boardName = new THREE.Group();  
    const nameWidth = 80, nameHeight = 13;
    const namebaseMat = new THREE.MeshLambertMaterial({ map: makeBoardNameTexture(board_name, nameWidth, nameHeight) });
    const nameboardMat = new THREE.MeshLambertMaterial({ color: 0x8f6234 });
    const name = new THREE.Mesh(
        new THREE.BoxGeometry(nameWidth, nameHeight, 3), 
        [nameboardMat, nameboardMat, nameboardMat, nameboardMat, namebaseMat, nameboardMat]);
    name.castShadow = name.receiveShadow = true;
    name.position.set(0, legHeight + baseHeight + 8, 0);
    const nameLeg1 = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 5, 8), 
        new THREE.MeshLambertMaterial({ color: colors.metal }));
    const nameLeg2 = nameLeg1.clone();
    nameLeg1.castShadow = nameLeg1.receiveShadow = true;
    nameLeg2.castShadow = nameLeg2.receiveShadow = true;
    nameLeg1.position.set(-20, legHeight + baseHeight, 0);
    nameLeg2.position.set(20, legHeight + baseHeight, 0);
    boardName.add(name, nameLeg1, nameLeg2);
    createIconCutout(boardName, left_icon, { x: -(nameWidth/2 + 5), y: legHeight + baseHeight + 12, z: 2, size: 20, rz: Math.PI/8 });
    createIconCutout(boardName, right_icon, { x: (nameWidth/2 + 5), y: legHeight + baseHeight + 12, z: 2, size: 20, rz: -Math.PI/8 });

    billboard.add(base, leg1, leg2, board, boardName);
    billboard.position.set(cfg.x, 0, cfg.z);
    parent.add(billboard);
    addBlock(cfg.x, cfg.z, legSpace + legRadius, legRadius * 2);

    registerBillboard(cfg.id, billboard);
}

/* Info sign next to a billboard. Clicking its panel (type 'info') opens the info modal for that billboard. */
function createInfoKiosk(parent, px, pz, billboardId) {
    const kiosk = new THREE.Group();

    const post = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 8, 8),
        new THREE.MeshLambertMaterial({ color: colors.metal })
    );
    post.rotation.set(0, 0, Math.PI/2);
    post.position.set(11, 13, 0);
    post.castShadow = post.receiveShadow = true;

    const edge = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
    const face = new THREE.MeshLambertMaterial({ map: makeInfoTexture(billboardId) });
    const panel = new THREE.Mesh(
        new THREE.BoxGeometry(16, 10, 1),
        [edge, edge, edge, edge, face, edge]
    );
    panel.position.set(0, 13, 1);
    panel.castShadow = panel.receiveShadow = true;
    panel.userData = { type: 'info', billboardId };

    kiosk.add(post, panel);
    kiosk.position.set(px, 0, pz);
    parent.add(kiosk);
    addBlock(px, pz, 16, 2);
}

function createTestObject(parent) {
    const tex = makeWoodTexture();
    tex.needsUpdate = true;
    const obj = new THREE.Mesh(
        new THREE.CylinderGeometry(4, 4, 20, 8),
        new THREE.MeshLambertMaterial({ map: tex })
    );
    obj.position.set(60, 10, -30);
    parent.add(obj);
}

/* The movable object (the player) */
function createPlayer(parent, px = 0, pz = 0) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(3, 10, 3),
        new THREE.MeshLambertMaterial({ color: 0x444444 })
    );
    mesh.position.set(px, 5, pz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    state.objMesh = mesh;
}
