import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Low poly generic icons for the social area, standing on y = 0 and centered on x and z
 */
const polygon = (points, holes = []) =>
{
    const shape = new THREE.Shape(points.map(([ x, y ]) => new THREE.Vector2(x, y)))
    shape.holes = holes
    return shape
}

const circle = (x, y, radius) =>
{
    const shape = new THREE.Shape()
    shape.absarc(x, y, radius, 0, Math.PI * 2)
    return shape
}

const heart = (x, y, size) =>
{
    const shape = new THREE.Shape()
    shape.moveTo(x, y - size)
    shape.bezierCurveTo(x - size * 1.6, y + size * 0.1, x - size * 0.9, y + size * 1.3, x, y + size * 0.45)
    shape.bezierCurveTo(x + size * 0.9, y + size * 1.3, x + size * 1.6, y + size * 0.1, x, y - size)
    return shape
}

const person = (x, scale) =>
{
    const shoulders = new THREE.Shape()
    shoulders.moveTo(x - 0.42 * scale, 0)
    shoulders.lineTo(x - 0.42 * scale, 0.3 * scale)
    shoulders.quadraticCurveTo(x - 0.4 * scale, 0.72 * scale, x, 0.72 * scale)
    shoulders.quadraticCurveTo(x + 0.4 * scale, 0.72 * scale, x + 0.42 * scale, 0.3 * scale)
    shoulders.lineTo(x + 0.42 * scale, 0)

    return [ shoulders, circle(x, 1.06 * scale, 0.27 * scale) ]
}

// Each part: [ shapes, depth, z ]
const icons = {
    people: () => [
        [ person(-0.3, 1), 0.28, 0 ],
        [ person(0.5, 0.8), 0.22, -0.16 ],
    ],
    camera: () => [
        [ polygon([ [-0.85, 0], [0.85, 0], [0.85, 0.85], [0.42, 0.92], [0.27, 1.16], [-0.27, 1.16], [-0.42, 0.92], [-0.85, 0.85] ]), 0.34, 0 ],
        [ polygon([ [-0.74, 0.8], [-0.5, 0.8], [-0.5, 1], [-0.74, 1] ]), 0.18, 0 ],
        [ polygon([ ...circle(0, 0.47, 0.38).getPoints(10).slice(0, -1).map(point => [ point.x, point.y ]) ], [ circle(0, 0.47, 0.25) ]), 0.34, 0.26 ],
        [ circle(0, 0.47, 0.25), 0.1, 0.2 ],
    ],
    frame: () => [
        [ polygon([ [-0.68, 0], [0.68, 0], [0.68, 1.36], [-0.68, 1.36] ], [ polygon([ [-0.5, 0.18], [-0.5, 1.18], [0.5, 1.18], [0.5, 0.18] ]) ]), 0.3, 0 ],
        [ polygon([ [-0.5, 0.18], [0.5, 0.18], [0.5, 1.18], [-0.5, 1.18] ]), 0.06, -0.1 ],
        [ heart(0, 0.66, 0.32), 0.24, 0 ],
    ],
    music: () => [
        [ circle(-0.42, 0.24, 0.25), 0.26, 0 ],
        [ circle(0.42, 0.36, 0.25), 0.26, 0 ],
        [ polygon([ [-0.33, 0.24], [-0.17, 0.24], [-0.17, 1.05], [0.51, 1.18], [0.51, 0.36], [0.67, 0.36], [0.67, 1.55], [-0.33, 1.36] ]), 0.2, 0 ],
    ],
    // Phone with a play button
    video: () => [
        [ polygon([ [-0.42, 0], [0.42, 0], [0.5, 0.08], [0.5, 1.46], [0.42, 1.54], [-0.42, 1.54], [-0.5, 1.46], [-0.5, 0.08] ], [ polygon([ [-0.39, 0.2], [-0.39, 1.4], [0.39, 1.4], [0.39, 0.2] ]) ]), 0.26, 0 ],
        [ polygon([ [-0.39, 0.2], [0.39, 0.2], [0.39, 1.4], [-0.39, 1.4] ]), 0.12, -0.04 ],
        [ polygon([ [-0.2, 0.52], [0.27, 0.8], [-0.2, 1.08] ]), 0.24, 0.04 ],
    ],
    mail: () => [
        [ polygon([ [-0.8, 0], [0.8, 0], [0.8, 1.1], [-0.8, 1.1] ]), 0.18, 0 ],
        [ polygon([ [-0.8, 1.1], [0, 0.38], [0.8, 1.1], [0.62, 1.1], [0, 0.56], [-0.62, 1.1] ]), 0.12, 0.1 ],
    ],
    code: () => [
        [ polygon([ [-0.85, 0.6], [-0.42, 0.14], [-0.3, 0.27], [-0.62, 0.6], [-0.3, 0.93], [-0.42, 1.06] ]), 0.24, 0 ],
        [ polygon([ [0.85, 0.6], [0.42, 1.06], [0.3, 0.93], [0.62, 0.6], [0.3, 0.27], [0.42, 0.14] ]), 0.24, 0 ],
        [ polygon([ [-0.22, 0], [-0.05, 0], [0.22, 1.2], [0.05, 1.2] ]), 0.24, 0 ],
    ],
    star: () => [
        [ polygon(Array.from({ length: 10 }, (_, i) =>
        {
            const angle = Math.PI * 0.5 + i * Math.PI / 5
            const radius = i % 2 ? 0.34 : 0.78
            return [ Math.cos(angle) * radius, 0.63 + Math.sin(angle) * radius ]
        })), 0.26, 0 ],
    ],
}

export function createSocialIconGeometry(name)
{
    const parts = (icons[name] ?? icons.star)()

    const geometry = mergeGeometries(parts.map(([ shapes, depth, z ]) =>
    {
        const part = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 6 })
        part.translate(0, 0, z - depth * 0.5)
        return part
    }))

    // Center
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    geometry.translate(- (min.x + max.x) * 0.5, - min.y, - (min.z + max.z) * 0.5)
    geometry.computeBoundingBox()

    // Every vertex on the same color of the palette (stone)
    const uv = geometry.attributes.uv
    for(let i = 0; i < uv.count; i++)
        uv.setXY(i, 0.421, 0.5)

    return geometry
}
