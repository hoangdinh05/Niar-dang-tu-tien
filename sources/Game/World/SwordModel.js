import * as THREE from 'three/webgpu'
import { color, float, Fn, mix, smoothstep, texture, uv, vec4 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

/**
 * Jade sword of an immortal: vines of gold on the blade, a moon held by the guard, ivory handle and jade rings
 * Flat on the xz plane, tip toward positive x. The rider stands around x = 0
 */
const blade = { start: - 1.24, end: 2.85, width: 0.17, thickness: 0.045 }
const moonX = - 1.34

// The guard and the handle are drawn large, then reduced to fit the thin blade
const guardScale = 0.5
const handle = { from: - 1.64, to: - 1.49, scale: 0.68 }
export const pommelX = handle.to + (- 2.8 - handle.from) * handle.scale

export class SwordModel
{
    constructor(lightColor)
    {
        this.game = Game.getInstance()
        this.lightColor = lightColor
        this.group = new THREE.Group()

        this.setMaterials()
        this.setBlade()
        this.setGuard()
        this.setHandle()
    }

    setMaterials()
    {
        const { strength } = this.game.alignment
        const create = (value, demonicValue) => this.game.materials.tinted.createPath(value, demonicValue)

        this.materials = {
            gold: create('#ecbd57', '#c98a45'),
            jade: create('#1f9c80', '#a01c3c'),
            jadeLight: create('#9fe6cf', '#7d4a68'),
            ivory: create('#fbf3df', '#4a3d55'),
            silk: create('#e9fbf2', '#c23a52'),
        }

        // Moon, with a bit of the light of the sword
        this.materials.moon = new THREE.MeshBasicNodeMaterial()
        this.materials.moon.outputNode = Fn(() =>
        {
            const moonColor = mix(color('#fff3bd'), this.lightColor, 0.3).mul(1.35)
            return vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, moonColor), 1)
        })()
        this.materials.moon.fog = false

        // Blade, drawing in the three channels: gold, light flows, glow
        const drawing = texture(this.getDrawing(), uv())
        const bladeColor = Fn(() =>
        {
            const jade = mix(color('#16a88a'), color('#7a1533'), strength)
            const jadeTip = mix(color('#74e0c2'), color('#b32a48'), strength)
            const pale = mix(color('#d9fff0'), color('#6d5a80'), strength)
            const gold = mix(color('#f2c460'), color('#d9954a'), strength)

            const result = mix(jade, jadeTip, uv().x.smoothstep(0.1, 1)).toVar()
            result.assign(mix(result, pale, drawing.g.mul(0.6)))
            result.assign(mix(result, pale, smoothstep(0.7, 0.74, uv(1).y)))
            result.assign(mix(result, gold, drawing.r.smoothstep(0.35, 0.65)))
            return result
        })()

        this.materials.blade = new MeshDefaultMaterial({ colorNode: bladeColor, hasLightBounce: false, hasWater: false })
        const base = this.materials.blade.outputNode
        this.materials.blade.outputNode = Fn(() =>
        {
            const output = vec4(base).toVar()
            const glow = drawing.b.smoothstep(0.3, 0.7).mul(drawing.r.oneMinus())
            return vec4(mix(output.rgb, this.lightColor.mul(2.2), glow), float(1))
        })()
    }

    // Vines and flows drawn once on a canvas, nothing to download
    getDrawing()
    {
        const width = 2750 // Same proportions as the blade, squeezed in the canvas
        const height = 256
        const canvas = document.createElement('canvas')
        canvas.width = 2048
        canvas.height = height
        const context = canvas.getContext('2d')
        context.scale(canvas.width / width, 1)
        context.fillStyle = '#000000'
        context.fillRect(0, 0, width, height)
        context.globalCompositeOperation = 'lighter'
        context.lineCap = 'round'

        // Line getting thinner toward its end
        const stroke = (strokeStyle, points, thickness, endThickness = 0) =>
        {
            context.fillStyle = strokeStyle
            const curve = new THREE.CatmullRomCurve3(points.map(([ x, y ]) => new THREE.Vector3(x, y, 0)))
            curve.arcLengthDivisions = points.length * 6
            const count = Math.max(16, Math.ceil(curve.getLength() / 10))
            const { centers, tangents } = this.sample(curve, count)
            const left = []
            const right = []
            for(let i = 0; i <= count; i++)
            {
                const point = centers[i]
                const tangent = tangents[i]
                const half = (thickness + (endThickness - thickness) * Math.pow(i / count, 1.3)) * 0.5
                left.push([ point.x - tangent.y * half, point.y + tangent.x * half ])
                right.unshift([ point.x + tangent.y * half, point.y - tangent.x * half ])
            }
            context.beginPath()
            for(const [ x, y ] of [ ...left, ...right ])
                context.lineTo(x, y)
            context.closePath()
            context.fill()
        }

        const spiral = (x, y, radius, angle, direction, turns = 1.35) =>
        {
            const points = []
            for(let i = 0; i <= 18; i++)
            {
                const progress = i / 18
                const r = radius * (1 - progress * 0.85)
                const a = angle + direction * progress * Math.PI * 2 * turns
                points.push([ x + Math.cos(a) * r, y + Math.sin(a) * r ])
            }
            return points
        }

        const gold = '#ff0000'
        const pale = '#00ff00'
        const glow = '#0000ff'
        const middle = height * 0.5

        // Light flows, like silk in the jade
        for(const side of [ - 1, 1 ])
        {
            for(let i = 0; i < 7; i++)
            {
                const x = 60 + i * 350 + (side > 0 ? 170 : 0)
                stroke(pale, [ [ x, middle + side * 82 ], [ x + 150, middle + side * 66 ], [ x + 300, middle + side * 22 ], [ x + 470, middle + side * 34 ] ], 20)
                stroke(pale, [ [ x + 70, middle + side * 84 ], [ x + 210, middle + side * 76 ], [ x + 330, middle + side * 50 ] ], 9)
            }
        }

        // Main vine, from side to side then along the light
        const vine = []
        for(let i = 0; i <= 56; i++)
        {
            const progress = i / 56
            vine.push([ progress * 2100, middle + Math.sin(progress * Math.PI * 7) * 52 * (1 - progress * 0.75) ])
        }
        stroke(gold, vine, 24, 5)

        // Curls in the hollows of the vine
        for(let i = 0; i < 7; i++)
        {
            const progress = (i + 0.5) / 7
            const side = i % 2 === 0 ? 1 : - 1
            const x = progress * 2100
            const radius = 40 * (1 - progress * 0.6)
            const y = middle - side * radius * 0.75
            stroke(gold, [ [ x - radius * 2.6, middle + side * 14 ], ...spiral(x, y, radius, side > 0 ? Math.PI * 0.85 : - Math.PI * 0.85, side) ], 16 * (1 - progress * 0.45), 5)
        }

        // Light in the middle, up to the tip
        stroke(glow, [ [ 0, middle ], [ 900, middle ], [ 1800, middle ], [ 2700, middle ] ], 24, 12)

        const drawing = new THREE.CanvasTexture(canvas)
        drawing.colorSpace = THREE.NoColorSpace
        drawing.anisotropy = 8

        return drawing
    }

    // Points at the same distance from each other, with their directions
    sample(curve, count)
    {
        const centers = curve.getSpacedPoints(count)
        const tangents = centers.map((center, i) => centers[Math.min(i + 1, count)].clone().sub(centers[Math.max(i - 1, 0)]).normalize())

        return { centers, tangents }
    }

    add(material, geometries, scale, from, to)
    {
        // Same attributes for all of them, then a single draw call
        const list = geometries.map((geometry) =>
        {
            const result = geometry.index ? geometry.toNonIndexed() : geometry
            for(const name of Object.keys(result.attributes))
            {
                if(name !== 'position' && name !== 'normal')
                    result.deleteAttribute(name)
            }
            return result
        })
        const mesh = new THREE.Mesh(mergeGeometries(list), material)
        mesh.scale.setScalar(scale)
        mesh.position.set(to - from * scale, - 0.02 + 0.02 * scale, 0)
        this.group.add(mesh)

        return mesh
    }

    // Tube getting thinner toward its ends, on the xz plane
    getVine(points, radius, { start = 1, end = 0.15, flatness = 1, y = 0 } = {})
    {
        const curve = new THREE.CatmullRomCurve3(points.map(([ x, z, height = 0 ]) => new THREE.Vector3(x, y + height, z)))
        curve.arcLengthDivisions = points.length * 6
        const segments = points.length * 4
        const sides = 6
        const { centers, tangents } = this.sample(curve, segments)
        const positions = []
        const normals = []
        const indices = []
        const up = new THREE.Vector3(0, 1, 0)
        const sideways = new THREE.Vector3()
        const upward = new THREE.Vector3()
        const normal = new THREE.Vector3()

        for(let i = 0; i <= segments; i++)
        {
            const center = centers[i]
            const scale = radius * (start + (end - start) * i / segments)
            sideways.crossVectors(tangents[i], up).normalize()
            upward.crossVectors(sideways, tangents[i])

            for(let j = 0; j <= sides; j++)
            {
                const angle = j / sides * Math.PI * 2
                normal.copy(sideways).multiplyScalar(Math.cos(angle)).addScaledVector(upward, Math.sin(angle))
                normals.push(normal.x, normal.y, normal.z)
                positions.push(center.x + normal.x * scale, center.y + normal.y * scale * flatness, center.z + normal.z * scale)

                if(i < segments && j < sides)
                {
                    const a = i * (sides + 1) + j
                    const b = a + sides + 1
                    indices.push(a, b, a + 1, b, b + 1, a + 1)
                }
            }
        }

        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
        geometry.setIndex(indices)

        return geometry
    }

    getSpiral(x, z, radius, angle, direction, turns)
    {
        const points = []
        for(let i = 0; i <= 10; i++)
        {
            const progress = i / 10
            const r = radius * (1 - progress * 0.8)
            const a = angle + direction * progress * Math.PI * 2 * turns
            points.push([ x + Math.cos(a) * r, z + Math.sin(a) * r ])
        }
        return points
    }

    // Flat shape drawn on the xz plane
    getPlate(shape, depth, bevel)
    {
        return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 })
            .translate(0, 0, - depth * 0.5)
            .rotateX(Math.PI * 0.5)
    }

    setBlade()
    {
        const { start, end, width, thickness } = blade
        const count = 44
        const y = - 0.02

        // Narrower in the middle, then a long pointed tip
        const getWidth = (progress) =>
        {
            const body = width * (1 - 0.16 * Math.sin(Math.min(progress / 0.75, 1) * Math.PI)) * (1 - progress * 0.12)
            const tip = Math.min(1, (1 - progress) / 0.24)
            return body * Math.pow(tip, 0.72)
        }

        const positions = []
        const uvs = []
        const profiles = []
        // Across the blade: edge, bevel, ridge, bevel, edge
        const across = [ [ - 1, 0 ], [ - 0.72, 0.72 ], [ 0, 1 ], [ 0.72, 0.72 ], [ 1, 0 ] ]

        const getVertex = (i, j, side) =>
        {
            const progress = i / count
            const half = getWidth(progress)
            const [ z, height ] = across[j]
            return {
                position: [ start + (end - start) * progress, y + side * height * thickness * Math.min(1, half / width * 1.4), z * half ],
                uv: [ progress, 0.5 + z * half / width * 0.5 ],
                profile: [ progress, Math.abs(z) ],
            }
        }

        for(const side of [ 1, - 1 ])
        {
            for(let i = 0; i < count; i++)
            {
                for(let j = 0; j < across.length - 1; j++)
                {
                    const a = getVertex(i, j, side)
                    const b = getVertex(i + 1, j, side)
                    const c = getVertex(i + 1, j + 1, side)
                    const d = getVertex(i, j + 1, side)
                    for(const vertex of side > 0 ? [ a, c, b, a, d, c ] : [ a, b, c, a, c, d ])
                    {
                        positions.push(...vertex.position)
                        uvs.push(...vertex.uv)
                        profiles.push(...vertex.profile)
                    }
                }
            }
        }

        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
        geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(profiles, 2))
        geometry.computeVertexNormals()
        this.group.add(new THREE.Mesh(geometry, this.materials.blade))
    }

    setGuard()
    {
        const jadeLight = []
        const jade = []
        const gold = []

        for(const side of [ - 1, 1 ])
        {
            // Jade flames rising from the blade around the moon
            const flame = new THREE.Shape()
            flame.moveTo(- 0.1, side * 0.33)
            flame.bezierCurveTo(- 0.45, side * 0.36, - 0.62, side * 0.4, - 0.92, side * 0.64)
            flame.bezierCurveTo(- 0.86, side * 0.52, - 0.84, side * 0.46, - 0.86, side * 0.41)
            flame.bezierCurveTo(- 1.08, side * 0.42, - 1.3, side * 0.56, - 1.52, side * 0.86)
            flame.bezierCurveTo(- 1.5, side * 0.6, - 1.4, side * 0.4, - 1.18, side * 0.3)
            flame.bezierCurveTo(- 0.95, side * 0.2, - 0.6, side * 0.22, - 0.1, side * 0.33)
            jadeLight.push(this.getPlate(flame, 0.05, 0.022).translate(0, - 0.02, 0))

            // Gold following the flames, ending in a cloud
            gold.push(this.getVine([ [ 0.1, side * 0.32 ], [ - 0.3, side * 0.29 ], [ - 0.72, side * 0.28 ], [ - 1.02, side * 0.31 ], [ - 1.26, side * 0.43 ], [ - 1.45, side * 0.7 ] ], 0.042, { start: 0.25, end: 0.35, y: 0.035 }))
            gold.push(this.getVine([ [ - 0.45, side * 0.25 ], [ - 0.66, side * 0.2 ], ...this.getSpiral(- 0.9, side * 0.15, 0.11, side * 0.9, side, 1.2) ], 0.03, { start: 0.1, end: 0.9, y: 0.062 }))

            // Clouds next to the handle
            gold.push(this.getVine([ [ - 1.72, side * 0.03 ], [ - 1.7, side * 0.16 ], [ - 1.6, side * 0.27 ], ...this.getSpiral(- 1.62, side * 0.37, 0.11, - side * 1.2, side, 1.1) ], 0.045, { end: 0.75, y: - 0.02 }))

            // Halo of the moon, open in front and behind
            const halo = []
            for(let i = 0; i <= 10; i++)
            {
                const angle = side * (0.75 + i / 10 * 1.75)
                halo.push([ moonX + Math.cos(angle) * 0.62, Math.sin(angle) * 0.62 ])
            }
            gold.push(this.getVine(halo, 0.024, { start: 0.3, end: 1, y: - 0.02 }))
            gold.push(new THREE.OctahedronGeometry(0.045).translate(halo[10][0], - 0.02, halo[10][1]))
        }

        // Crescent holding the moon
        const crescent = new THREE.Shape()
        crescent.absarc(moonX, 0, 0.33, 0.75, Math.PI * 2 - 0.75, false)
        crescent.absarc(moonX + 0.075, 0, 0.232, Math.PI * 2 - 1.3, 1.3, true)
        crescent.closePath()
        gold.push(this.getPlate(crescent, 0.09, 0.02).translate(0, - 0.02, 0))

        jade.push(new THREE.SphereGeometry(0.21, 20, 8).scale(1, 0.24, 1).translate(moonX + 0.05, - 0.02, 0))

        const moon = [ new THREE.IcosahedronGeometry(0.15, 3).scale(1, 0.65, 1).translate(moonX + 0.05, - 0.02, 0) ]
        for(const [ material, geometries ] of [ [ 'jadeLight', jadeLight ], [ 'jade', jade ], [ 'gold', gold ], [ 'moon', moon ] ])
            this.add(this.materials[material], geometries, guardScale, moonX, moonX)
    }

    setHandle()
    {
        const lathe = (points) => new THREE.LatheGeometry(points.map(([ radius, x ]) => new THREE.Vector2(radius, x)), 12)
            .rotateZ(Math.PI * 0.5)
            .translate(0, - 0.02, 0)
        const ring = (radius, tube, x) => new THREE.TorusGeometry(radius, tube, 6, 16).rotateY(Math.PI * 0.5).translate(x, - 0.02, 0)

        // From the guard to the pommel
        const { scale, from, to } = handle
        this.add(this.materials.jade, [
            lathe([ [ 0.06, 1.64 ], [ 0.105, 1.69 ], [ 0.105, 1.77 ], [ 0.06, 1.82 ] ]),
            new THREE.TorusGeometry(0.1, 0.032, 6, 20).rotateX(Math.PI * 0.5).translate(- 2.7, - 0.02, 0),
        ], scale, from, to)
        this.add(this.materials.ivory, [ lathe([ [ 0.062, 1.8 ], [ 0.07, 1.9 ], [ 0.08, 2.1 ], [ 0.094, 2.3 ], [ 0.1, 2.38 ], [ 0.02, 2.42 ] ]) ], scale, from, to)
        this.add(this.materials.gold, [
            ring(0.075, 0.024, - 1.64),
            ring(0.07, 0.022, - 1.83),
            ring(0.1, 0.022, - 2.36),
            new THREE.TorusGeometry(0.085, 0.026, 6, 20).translate(- 2.51, - 0.02, 0),
        ], scale, from, to)
    }
}
