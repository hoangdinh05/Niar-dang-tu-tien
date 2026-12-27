// Buildings face the camera, slightly turned toward the starting island
const front = [ 0.584, 0.812 ]

// Side of the square with everything in it
export const terrainSize = 192

/**
 * Islands of the archipelago (rough map). Everything else is generated from this list:
 * ground height, grass, paths, respawns, map locations and the image of the map. The bridges are in bridges.js
 *
 * - position: center [ x, z ]. On screen, "up" is toward negative x and negative z
 * - radius:   average radius, the shore is made irregular from "seed"
 * - label:    name on the map
 * - building: middle of the main building and where its front looks (see IslandProps.js)
 * - respawn:  where the player appears, "rotation" 0 looks toward positive x
 * - paths:    ground without grass, { from, to, width } or { center, radius }
 */
export default [
    {
        name: 'landing',
        label: 'Sơn môn',
        position: [ 44, 41 ],
        radius: 26,
        seed: 3,
        respawn: { position: [ 37.5, 44.6 ], rotation: Math.PI * 0.72 },
        paths: [
            { center: [ 38, 44.5 ], radius: 7.5 },
            { from: [ 38, 44.5 ], to: [ 27, 29 ], width: 2.6 },
            { from: [ 38, 44.5 ], to: [ 53, 38 ], width: 2.4 },
        ],
        trees: [
            { type: 'cherry', position: [ 25.3, 42 ] },
            { type: 'cherry', position: [ 39, 29.5 ] },
            { type: 'oak', position: [ 64.5, 34 ] },
            { type: 'cherry', position: [ 48, 20.5 ] },
            { type: 'oak', position: [ 40, 22 ] },
            { type: 'oak', position: [ 22.5, 50 ] },
        ],
    },
    {
        name: 'projects',
        label: 'Tàng Kinh Các',
        position: [ - 36, - 34 ],
        radius: 23,
        seed: 11,
        building: { position: [ - 37, - 35 ], direction: front },
        respawn: { position: [ - 28.5, - 23.5 ], rotation: Math.PI * 0.7 },
        paths: [
            { center: [ - 37, - 35 ], radius: 7.5 },
            { from: [ - 37, - 35 ], to: [ - 25.5, - 19 ], width: 2.6 },
        ],
        trees: [
            { type: 'cherry', position: [ - 44, - 24 ] },
            { type: 'cherry', position: [ - 26, - 36 ] },
            { type: 'cherry', position: [ - 28.5, - 42 ] },
            { type: 'oak', position: [ - 49, - 34 ] },
            { type: 'oak', position: [ - 43, - 45 ] },
            { type: 'cherry', position: [ - 54, - 26 ] },
            { type: 'oak', position: [ - 33, - 51 ] },
            { type: 'cherry', position: [ - 39, - 15.5 ] },
            { type: 'cherry', position: [ - 52, - 42 ] },
        ],
    },
    {
        name: 'career',
        label: 'Đường Cảnh Giới',
        position: [ - 34, 38 ],
        radius: 22,
        seed: 5,
        building: { position: [ - 36.1, 35.9 ], direction: [ 0.707, 0.707 ] },
        respawn: { position: [ - 27.5, 31.5 ], rotation: Math.PI * 1.25 },
        paths: [
            { from: [ - 26, 30 ], to: [ - 42, 46 ], width: 2.8 },
            { from: [ - 32, 38 ], to: [ - 18, 40 ], width: 2.2 },
        ],
        trees: [
            { type: 'cherry', position: [ - 44, 32 ] },
            { type: 'oak', position: [ - 37, 26.5 ] },
            { type: 'cherry', position: [ - 24, 47 ] },
            { type: 'oak', position: [ - 50, 37 ] },
            { type: 'cherry', position: [ - 45, 22.5 ] },
            { type: 'oak', position: [ - 31, 55 ] },
        ],
    },
    {
        name: 'lab',
        label: 'Đan Phòng',
        position: [ 42, - 32 ],
        radius: 20,
        seed: 8,
        building: { position: [ 40.5, - 34 ], direction: front },
        respawn: { position: [ 46, - 26.3 ], rotation: Math.PI * 0.7 },
        paths: [
            { center: [ 40.5, - 34 ], radius: 6 },
            { from: [ 40.5, - 34 ], to: [ 48.5, - 23 ], width: 2.4 },
        ],
        trees: [
            { type: 'oak', position: [ 36, - 46.5 ] },
            { type: 'cherry', position: [ 58, - 26 ] },
            { type: 'oak', position: [ 55.5, - 41 ] },
            { type: 'oak', position: [ 45, - 42 ] },
            { type: 'cherry', position: [ 51, - 33 ] },
        ],
    },
    {
        name: 'achievements',
        label: 'Thiên Đạo Bảng',
        position: [ 2, - 68 ],
        radius: 17,
        seed: 14,
        building: { position: [ 0.5, - 70 ], direction: front },
        respawn: { position: [ 5.8, - 62.7 ], rotation: Math.PI * 0.7 },
        paths: [
            { center: [ 0.5, - 70 ], radius: 5 },
            { from: [ 0.5, - 70 ], to: [ 7.5, - 60.3 ], width: 2.2 },
        ],
        trees: [
            { type: 'cherry', position: [ - 6.5, - 68 ] },
            { type: 'cherry', position: [ 9.5, - 71 ] },
            { type: 'oak', position: [ - 5, - 79.5 ] },
            { type: 'cherry', position: [ - 11, - 73 ] },
            { type: 'oak', position: [ 14.5, - 74 ] },
        ],
    },
]
