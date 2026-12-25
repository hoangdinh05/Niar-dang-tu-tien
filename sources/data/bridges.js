/**
 * What links the islands of islands.js together: small islands on the way and stone bridges, forming a ring with a way through the middle.
 * The ground, the map, the lights and the lanterns follow this list.
 */

/**
 * - position: center [ x, z ]
 * - radius, seed: same as in islands.js
 * - paths:        same as in islands.js, optional
 * - formation:    eight trigrams on the ground
 */
export const steppingIslands = [
    {
        name: 'center',
        position: [ 3, 3 ],
        radius: 10.5,
        seed: 6,
        formation: true,
        paths: [ { center: [ 3, 3 ], radius: 5.4 } ],
        trees: [
            { type: 'cherry', position: [ - 3.6, 9 ] },
            { type: 'cherry', position: [ 8, - 4 ] },
        ],
    },
    {
        name: 'south',
        position: [ 3, 39 ],
        radius: 7,
        seed: 9,
        trees: [ { type: 'cherry', position: [ 1, 34.6 ] } ],
    },
    {
        name: 'west',
        position: [ - 36, 1 ],
        radius: 7,
        seed: 2,
        trees: [ { type: 'oak', position: [ - 40.4, 0 ] } ],
    },
    {
        name: 'east',
        position: [ 50, 1 ],
        radius: 7,
        seed: 12,
        trees: [ { type: 'cherry', position: [ 45.8, - 0.5 ] } ],
    },
    {
        name: 'north',
        position: [ 23, - 53 ],
        radius: 5.5,
        seed: 4,
        trees: [ { type: 'cherry', position: [ 21.4, - 56.2 ] } ],
    },
]

/**
 * - between: names in islands.js
 * - points:  the curve goes through them, from the path of an island to the path of the other one
 * - width:   half of the width
 */
export const bridges = [
    { between: [ 'landing', 'projects' ], width: 2.4, points: [ [ 27, 29 ], [ 14, 17 ], [ 3, 3 ], [ - 11, - 7 ], [ - 25.5, - 19 ] ] },
    { between: [ 'landing', 'career' ], width: 2.1, points: [ [ 27, 29 ], [ 17, 36 ], [ 3, 39 ], [ - 8, 41.5 ], [ - 18, 40 ] ] },
    { between: [ 'career', 'projects' ], width: 2.1, points: [ [ - 26, 30 ], [ - 31, 16 ], [ - 36, 1 ], [ - 32, - 10 ], [ - 25.5, - 19 ] ] },
    { between: [ 'projects', 'achievements' ], width: 2.1, points: [ [ - 25.5, - 19 ], [ - 17, - 31 ], [ - 15, - 45 ], [ - 7, - 56 ], [ 7.5, - 60.3 ] ] },
    { between: [ 'achievements', 'lab' ], width: 2.1, points: [ [ 7.5, - 60.3 ], [ 23, - 53 ], [ 28.5, - 41 ], [ 34, - 27 ], [ 48.5, - 23 ] ] },
    { between: [ 'lab', 'landing' ], width: 2.1, points: [ [ 48.5, - 23 ], [ 53, - 11 ], [ 50, 1 ], [ 54, 15 ], [ 59.5, 28 ], [ 53, 38 ] ] },
]
