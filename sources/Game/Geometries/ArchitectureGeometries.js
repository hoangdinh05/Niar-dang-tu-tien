import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Pieces of the buildings, all made by code. "Front" is positive x and everything stands on y = 0
 */

// Merge geometries of any kind
export function merge(geometries)
{
    return mergeGeometries(geometries.map((geometry) =>
    {
        const simple = geometry.index ? geometry.toNonIndexed() : geometry

        for(const name of Object.keys(simple.attributes))
        {
            if(![ 'position', 'normal', 'uv' ].includes(name))
                simple.deleteAttribute(name)
        }

        return simple
    }))
}

function createFromPositions(positions, smoothRows = null)
{
    let geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2))

    if(smoothRows)
        geometry.setIndex(smoothRows)

    geometry.computeVertexNormals()

    if(geometry.index)
        geometry = geometry.toNonIndexed()

    return geometry
}

/**
 * Curved roof with tiles and raised corners
 * "bottom" and "top" are half sizes [ x, z ]. Returns { tiles, ridges }
 */
export function createRoof({ bottom, top, height, lift = 0.4, tileSpacing = 0.4 })
{
    const curve = 1.7
    const tiles = []
    const ridges = []

    const sides = [
        { out: [ 1, 0 ], bottomOut: bottom[0], topOut: top[0], bottomLateral: bottom[1], topLateral: top[1] },
        { out: [ 0, 1 ], bottomOut: bottom[1], topOut: top[1], bottomLateral: bottom[0], topLateral: top[0] },
        { out: [ - 1, 0 ], bottomOut: bottom[0], topOut: top[0], bottomLateral: bottom[1], topLateral: top[1] },
        { out: [ 0, - 1 ], bottomOut: bottom[1], topOut: top[1], bottomLateral: bottom[0], topLateral: top[0] },
    ]

    for(const side of sides)
    {
        const lateral = [ side.out[1], - side.out[0] ]

        const getHalfWidth = v => side.topLateral + (side.bottomLateral - side.topLateral) * Math.pow(1 - v, curve)
        const getPoint = (ratio, v, up = 0) =>
        {
            const corner = Math.pow(Math.abs(ratio), 6) * Math.pow(1 - v, 2)
            const distance = (side.topOut + (side.bottomOut - side.topOut) * Math.pow(1 - v, curve)) * (1 + corner * 0.06)
            const offset = getHalfWidth(v) * ratio * (1 + corner * 0.06)

            return [
                side.out[0] * distance + lateral[0] * offset,
                height * v + lift * corner + up,
                side.out[1] * distance + lateral[1] * offset,
            ]
        }

        // Slope
        const columns = 14
        const rows = 7
        const positions = []
        const indices = []

        for(let row = 0; row <= rows; row++)
        {
            for(let column = 0; column <= columns; column++)
                positions.push(...getPoint(column / columns * 2 - 1, row / rows))
        }

        for(let row = 0; row < rows; row++)
        {
            for(let column = 0; column < columns; column++)
            {
                const a = row * (columns + 1) + column
                const b = a + columns + 1
                indices.push(a, a + 1, b, a + 1, b + 1, b)
            }
        }
        tiles.push(createFromPositions(positions, indices))

        // Thickness of the edge, then the underside
        const edges = []
        for(let column = 0; column < columns; column++)
        {
            const ratioA = column / columns * 2 - 1
            const ratioB = (column + 1) / columns * 2 - 1
            const a = getPoint(ratioA, 0)
            const b = getPoint(ratioB, 0)
            const c = getPoint(ratioB, 0, - 0.14)
            const d = getPoint(ratioA, 0, - 0.14)
            const e = [ b[0] * 0.4, 0, b[2] * 0.4 ]
            const f = [ a[0] * 0.4, 0, a[2] * 0.4 ]
            edges.push(...a, ...d, ...b, ...b, ...d, ...c)
            edges.push(...d, ...f, ...c, ...c, ...f, ...e)
        }
        ridges.push(createFromPositions(edges))

        // Rows of tiles
        const ribs = []
        const count = Math.floor(side.bottomLateral * 2 / tileSpacing)
        const steps = 6

        for(let i = 0; i <= count; i++)
        {
            const offset = (i - count * 0.5) * tileSpacing
            const distance = Math.abs(offset)
            let end = 1

            if(distance > side.topLateral)
                end = 1 - Math.pow((distance - side.topLateral) / Math.max(0.001, side.bottomLateral - side.topLateral), 1 / curve)

            if(end < 0.06)
                continue

            const getSection = (v) =>
            {
                const point = getPoint(Math.max(- 1, Math.min(1, offset / Math.max(0.001, getHalfWidth(v)))), v)
                const extension = v === 0 ? 0.05 : 0
                const x = point[0] + side.out[0] * extension
                const z = point[2] + side.out[1] * extension
                const half = tileSpacing * 0.2

                return [
                    [ x - lateral[0] * half, point[1] - 0.02, z - lateral[1] * half ],
                    [ x + side.out[0] * 0.03, point[1] + tileSpacing * 0.24, z + side.out[1] * 0.03 ],
                    [ x + lateral[0] * half, point[1] - 0.02, z + lateral[1] * half ],
                ]
            }

            let previous = getSection(0)
            ribs.push(...previous[0], ...previous[2], ...previous[1])

            for(let step = 1; step <= steps; step++)
            {
                const next = getSection(end * step / steps)
                ribs.push(...previous[0], ...previous[1], ...next[0], ...previous[1], ...next[1], ...next[0])
                ribs.push(...previous[1], ...previous[2], ...next[1], ...previous[2], ...next[2], ...next[1])
                previous = next
            }
        }
        tiles.push(createFromPositions(ribs))

        // Corner, with a raised tip
        const start = getPoint(1, 0, 0.1)
        const points = [
            new THREE.Vector3(start[0] * 1.09, start[1] + lift * 0.75, start[2] * (1 + 0.09 * bottom[0] / bottom[1])),
            new THREE.Vector3(...start),
        ]
        for(let step = 1; step <= 5; step++)
            points.push(new THREE.Vector3(...getPoint(1, step / 5, 0.08)))

        ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.1, 5))
    }

    // Top
    const long = top[0] > top[1] ? 0 : 1
    if(Math.max(...top) > 0.4)
    {
        const length = top[long]
        const points = [ - 1.12, - 1, - 0.8, 0, 0.8, 1, 1.12 ].map((ratio, index) =>
        {
            const y = height + [ 0.55, 0.2, 0.1, 0.06, 0.1, 0.2, 0.55 ][index]
            return long === 0 ? new THREE.Vector3(ratio * length, y, 0) : new THREE.Vector3(0, y, ratio * length)
        })
        ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, 0.15, 6))
    }

    return { tiles: merge(tiles), ridges: merge(ridges) }
}

// Outline facing positive x, centered on its thickness
export function createPlate(shape, depth, bevel = 0)
{
    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: depth - bevel * 2,
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 1,
        curveSegments: 8,
    })
    geometry.translate(0, 0, - depth * 0.5 + bevel)
    geometry.rotateY(Math.PI * 0.5)

    return geometry
}

// Stele with round shoulders
export function createSteleShape(width, height, inset = 0)
{
    const half = width * 0.5 - inset
    const top = height - inset
    const shoulder = width * 0.42

    const shape = new THREE.Shape()
    shape.moveTo(- half, inset)
    shape.lineTo(half, inset)
    shape.lineTo(half, top - shoulder)
    shape.bezierCurveTo(half, top - shoulder * 0.35, half * 0.5, top, 0, top)
    shape.bezierCurveTo(- half * 0.5, top, - half, top - shoulder * 0.35, - half, top - shoulder)
    shape.lineTo(- half, inset)

    return shape
}

// Sect token: cloud shaped top and pointed bottom
export function createTokenShape(width, height, inset = 0)
{
    const half = width * 0.5 - inset
    const top = height - inset
    const shape = new THREE.Shape()

    shape.moveTo(0, inset * 1.2)
    shape.lineTo(half * 0.62, height * 0.1 + inset * 0.6)
    shape.lineTo(half, height * 0.22 + inset * 0.5)
    shape.lineTo(half, height * 0.72)
    shape.quadraticCurveTo(half * 1.08, height * 0.9 - inset, half * 0.6, height * 0.89 - inset)
    shape.quadraticCurveTo(half * 0.5, top, 0, top)
    shape.quadraticCurveTo(- half * 0.5, top, - half * 0.6, height * 0.89 - inset)
    shape.quadraticCurveTo(- half * 1.08, height * 0.9 - inset, - half, height * 0.72)
    shape.lineTo(- half, height * 0.22 + inset * 0.5)
    shape.lineTo(- half * 0.62, height * 0.1 + inset * 0.6)
    shape.lineTo(0, inset * 1.2)

    return shape
}

export function createLotus(radius, height)
{
    const parts = [
        new THREE.CylinderGeometry(radius * 0.62, radius * 0.8, height * 0.4, 10).translate(0, height * 0.2, 0),
        new THREE.CylinderGeometry(radius * 0.72, radius * 0.5, height * 0.4, 12).translate(0, height * 0.75, 0),
    ]

    for(let ring = 0; ring < 2; ring++)
    {
        for(let i = 0; i < 8; i++)
        {
            const angle = (i + ring * 0.5) / 8 * Math.PI * 2
            const petal = new THREE.SphereGeometry(1, 6, 5)
            petal.scale(radius * 0.13, height * 0.42, radius * 0.3)
            petal.rotateZ(- 0.6 - ring * 0.35)
            petal.translate(radius * (0.72 + ring * 0.12), height * (0.62 - ring * 0.14), 0)
            petal.rotateY(angle)
            parts.push(petal)
        }
    }

    return merge(parts)
}

export function createTurtle()
{
    const ball = (x, y, z, sizeX, sizeY, sizeZ) => new THREE.SphereGeometry(1, 10, 7).scale(sizeX, sizeY, sizeZ).translate(x, y, z)

    return merge([
        ball(0, 0.32, 0, 1.25, 0.5, 1.02),
        new THREE.CylinderGeometry(1.08, 1.2, 0.18, 14).scale(1.12, 1, 0.94).translate(0, 0.22, 0),
        ball(1.3, 0.5, 0, 0.36, 0.28, 0.27),
        new THREE.CylinderGeometry(0.17, 0.25, 0.6, 7).rotateZ(- 1.05).translate(1.05, 0.38, 0),
        ...[ [ 0.8, 0.85 ], [ 0.8, - 0.85 ], [ - 0.75, 0.85 ], [ - 0.75, - 0.85 ] ].map(([ x, z ]) => ball(x, 0.14, z, 0.36, 0.17, 0.27)),
        new THREE.ConeGeometry(0.13, 0.5, 6).rotateZ(Math.PI * 0.55).translate(- 1.4, 0.2, 0),
    ])
}

export function createGourd(scale = 1)
{
    const profile = [ [ 0, 0 ], [ 0.3, 0.02 ], [ 0.46, 0.22 ], [ 0.46, 0.42 ], [ 0.3, 0.64 ], [ 0.17, 0.74 ], [ 0.27, 0.9 ], [ 0.27, 1.05 ], [ 0.12, 1.2 ], [ 0.07, 1.36 ], [ 0, 1.38 ] ]
    return new THREE.LatheGeometry(profile.map(([ x, y ]) => new THREE.Vector2(x * scale, y * scale)), 12)
}

// Hanging from y = 0. Returns { paper, metal }
export function createLantern(scale = 1)
{
    const profile = [ new THREE.Vector2(0, - 0.62) ]
    for(let i = 0; i <= 8; i++)
    {
        const angle = i / 8 * Math.PI
        profile.push(new THREE.Vector2(0.12 + Math.sin(angle) * 0.24, - 0.62 + (1 - Math.cos(angle)) * 0.24))
    }
    profile.push(new THREE.Vector2(0, - 0.14))

    return {
        paper: new THREE.LatheGeometry(profile, 10).scale(scale, scale, scale),
        metal: merge([
            new THREE.CylinderGeometry(0.15, 0.15, 0.07, 8).translate(0, - 0.12, 0),
            new THREE.CylinderGeometry(0.15, 0.15, 0.07, 8).translate(0, - 0.63, 0),
            new THREE.CylinderGeometry(0.015, 0.015, 0.14, 4).translate(0, - 0.04, 0),
            new THREE.CylinderGeometry(0.03, 0.07, 0.3, 6).translate(0, - 0.82, 0),
        ]).scale(scale, scale, scale),
    }
}
