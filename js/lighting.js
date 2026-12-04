import * as THREE from 'three';
import { DEBUG_SHADOW_HELPER } from './config.js';

export function setupLighting(scene, renderer) {
    scene.add(new THREE.HemisphereLight(0xcccccc, 0xbbbbbb, 1.5 * Math.PI));

    const dirLight = new THREE.DirectionalLight(0xeeeeee, 1 * Math.PI);
    dirLight.position.set(-100, 100, 100);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024 * 3;
    dirLight.shadow.mapSize.height = 1024 * 3;
    dirLight.shadow.camera.near = 0.1;
    dirLight.shadow.camera.far = 700;
    const d = 320;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = 0;
    dirLight.shadow.normalBias = 0;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    scene.add(dirLight);

    if (DEBUG_SHADOW_HELPER) {
        const helper = new THREE.CameraHelper(dirLight.shadow.camera);
        helper.raycast = () => {};          // never block clicks
        scene.add(helper);
    }
}
