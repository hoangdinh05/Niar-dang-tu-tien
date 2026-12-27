import * as THREE from 'three/webgpu'

/**
 * Cut a geometry in two with a plane, both sides being closed where they were cut.
 * Only for a plane which goes through a single convex section, like the trunk of a tree.
 *
 * - "capUv": where the inside is read in the palette
 * - "center": middle of the section
 */
export function cutGeometry(geometry, plane, capUv)
{
    const { position, normal, uv } = geometry.attributes
    const count = geometry.index ? geometry.index.count : position.count
    const sides = { above: [], below: [] }
    const section = []

    const getVertex = (i) =>
    {
        const index = geometry.index ? geometry.index.getX(i) : i
        const vertex = {
            position: new THREE.Vector3().fromBufferAttribute(position, index),
            normal: new THREE.Vector3().fromBufferAttribute(normal, index),
            uv: new THREE.Vector2().fromBufferAttribute(uv, index),
        }
        vertex.distance = plane.distanceToPoint(vertex.position)

        return vertex
    }

    const getCrossing = (a, b) =>
    {
        const ratio = a.distance / (a.distance - b.distance)

        return {
            position: a.position.clone().lerp(b.position, ratio),
            normal: a.normal.clone().lerp(b.normal, ratio).normalize(),
            uv: a.uv.clone().lerp(b.uv, ratio),
        }
    }

    for(let i = 0; i < count; i += 3)
    {
        const triangle = [ getVertex(i), getVertex(i + 1), getVertex(i + 2) ]
        const polygons = { above: [], below: [] }

        for(let j = 0; j < 3; j++)
        {
            const current = triangle[j]
            const next = triangle[(j + 1) % 3]

            polygons[current.distance >= 0 ? 'above' : 'below'].push(current)

            if((current.distance >= 0) !== (next.distance >= 0))
            {
                const crossing = getCrossing(current, next)
                polygons.above.push(crossing)
                polygons.below.push(crossing)
                section.push(crossing.position)
            }
        }

        for(const side in sides)
        {
            for(let j = 2; j < polygons[side].length; j++)
                sides[side].push(polygons[side][0], polygons[side][j - 1], polygons[side][j])
        }
    }

    // Caps
    const center = section.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(section.length)
    const tangent = section[0].clone().sub(center).normalize()
    const bitangent = plane.normal.clone().cross(tangent)
    const getAngle = point => Math.atan2(point.clone().sub(center).dot(bitangent), point.clone().sub(center).dot(tangent))
    const outline = section.map(point => ({ point, angle: getAngle(point) })).sort((a, b) => a.angle - b.angle).map(item => item.point)

    outline.forEach((point, i) =>
    {
        const next = outline[(i + 1) % outline.length]

        for(const [ side, points, direction ] of [ [ 'below', [ center, point, next ], 1 ], [ 'above', [ center, next, point ], - 1 ] ])
        {
            for(const position of points)
                sides[side].push({ position, normal: plane.normal.clone().multiplyScalar(direction), uv: capUv })
        }
    })

    const create = (vertices) =>
    {
        const result = new THREE.BufferGeometry()
        result.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(vertex => vertex.position.toArray()), 3))
        result.setAttribute('normal', new THREE.Float32BufferAttribute(vertices.flatMap(vertex => vertex.normal.toArray()), 3))
        result.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(vertex => vertex.uv.toArray()), 2))

        return result
    }

    return { above: create(sides.above), below: create(sides.below), center }
}
