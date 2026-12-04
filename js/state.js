/* Shared mutable objects, filled in by main.js / world.js */
export const state = {
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    objMesh: null,     // the movable object
    facing: 0,
    lastTime: 0
};

export const keys = {};   // pressed keys by KeyboardEvent.code