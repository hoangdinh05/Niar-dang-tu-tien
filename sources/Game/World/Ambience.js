import * as THREE from 'three/webgpu'
import { attribute, color, float, Fn, hash, instanceIndex, mix, positionGeometry, positionLocal, sin, smoothstep, step, texture, uv, vec2, vec3 } from 'three/tsl'
import alea from 'seedrandom/lib/alea.js'
import { Game } from '../Game.js'
import islets from '../../data/islets.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { createLantern, merge } from '../Geometries/ArchitectureGeometries.js'

/**
 * Life around the islands: cranes, floating islets with waterfalls and sky lanterns at night. Nothing solid
 */
export class Ambience
{
    constructor(builder)
    {
        this.game = Game.getInstance()
        this.builder = builder
        this.rng = new alea('ambience')
        this.time = 0

        this.setIslets()
        this.setCranes()
        this.setSkyLanterns()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setIslets()
    {
        const { builder } = this
        const { materials } = builder
        const elevation = this.game.water.surfaceElevation

        // Water: streaks going down
        const waterMaterial = new MeshDefaultMaterial({
            colorNode: Fn(() =>
            {
                const flow = uv().mul(vec2(0.5, 0.22)).add(vec2(0, this.game.ticker.elapsedScaledUniform.mul(0.22)))
                const streaks = texture(this.game.noises.perlin, flow.mul(vec2(1.6, 0.5))).r
                return mix(color('#8fdccd'), color('#ffffff'), smoothstep(0.42, 0.5, streaks).mul(0.75).add(step(0.62, streaks).mul(0.25)))
            })(),
            alphaNode: Fn(() =>
            {
                const flow = uv().mul(vec2(0.5, 0.3)).add(vec2(0.3, this.game.ticker.elapsedScaledUniform.mul(0.2)))
                const edge = float(0.5).sub(uv().x.sub(0.5).abs())
                return step(texture(this.game.noises.perlin, flow).r.mul(0.2), edge)
            })(),
            side: THREE.DoubleSide,
            hasWater: false,
            hasLightBounce: false,
        })

        this.islets = []
        this.splashes = []

        for(const islet of islets)
        {
            const { radius } = islet
            const group = new THREE.Group()

            // Rock, thinner toward the bottom
            for(const [ size, y, x, z ] of [ [ 1, - 0.5, 0, 0 ], [ 0.72, - 1.05, 0.12, - 0.1 ], [ 0.45, - 1.6, - 0.1, 0.12 ] ])
            {
                const rock = builder.addMesh(group, new THREE.ConeGeometry(radius * size, radius * 0.85 * size, 8, 2), materials.rock, x * radius, y * radius * 0.6, z * radius)
                rock.rotation.set(Math.PI, this.rng() * 6, 0)
            }
            builder.addMesh(group, new THREE.CylinderGeometry(radius * 1.02, radius * 0.92, radius * 0.18, 9), materials.moss, 0, radius * 0.12, 0)

            const top = radius * 0.2

            if(islet.kiosk)
            {
                builder.addMesh(group, new THREE.CylinderGeometry(1.15, 1.25, 0.2, 8), materials.stone, - 0.5, top + 0.1, - 0.4)
                for(const x of [ - 1, 1 ])
                {
                    for(const z of [ - 1, 1 ])
                        builder.addMesh(group, new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8), materials.wood, - 0.5 + x * 0.7, top + 0.9, - 0.4 + z * 0.7)
                }
                builder.addRoof(group, { bottom: [ 1.4, 1.4 ], top: [ 0.04, 0.04 ], height: 0.95, lift: 0.35, tileSpacing: 0.3 }, - 0.5, top + 1.6, - 0.4)
                builder.addMesh(group, new THREE.SphereGeometry(0.13, 8, 6), materials.gold, - 0.5, top + 2.6, - 0.4)
            }

            // Moss on the small ones, the others get a real tree (see World.js)
            if(!islet.waterfall)
            {
                for(const [ x, z, size ] of [ [ 0.3, - 0.2, 0.42 ], [ - 0.35, 0.15, 0.32 ], [ 0.2, 0.45, 0.22 ] ])
                    builder.addMesh(group, new THREE.DodecahedronGeometry(radius * size, 0), size > 0.4 ? materials.stoneDark : materials.moss, x * radius, top + radius * size * 0.3, z * radius)
            }

            const model = builder.merge(group)
            builder.setShadows(model)

            if(islet.waterfall)
            {
                // Pond
                builder.addMesh(model, new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, 0.04, 14), materials.jade, radius * 0.3, top + 0.02, radius * 0.3)

                // Over the edge which faces the camera
                const width = radius * 0.62
                const height = islet.y - elevation + 0.3
                const geometry = new THREE.PlaneGeometry(width, height, 4, 12)
                const { position } = geometry.attributes

                for(let i = 0; i < position.count; i++)
                {
                    // On the ground, over the edge, then straight down
                    const row = Math.floor(i / 5)
                    const progress = Math.max(0, (row - 2) / 10)
                    const y = row < 2 ? top + 0.05 : top - 0.25 - progress * (height + top - 0.25)
                    const z = [ 0.55, 1.04 ][row] ?? 1.13
                    position.setXYZ(i, position.getX(i) * (0.85 + progress * 0.35), y, radius * z)
                }
                geometry.computeVertexNormals()
                geometry.rotateY(Math.PI * 0.25)

                const water = new THREE.Mesh(geometry, waterMaterial)
                water.receiveShadow = true
                model.add(water)

                // Foam where it falls into the clouds
                for(let i = 0; i < 5; i++)
                {
                    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), materials.smoke)
                    const spread = (i / 4 - 0.5) * width * 1.4
                    const distance = radius * 1.13
                    mesh.position.set(islet.position[0] + distance * 0.707 + spread * 0.707, elevation, islet.position[1] + distance * 0.707 - spread * 0.707)
                    this.game.scene.add(mesh)
                    this.splashes.push({ mesh, offset: i * 1.7 })
                }
            }

            model.position.set(islet.position[0], islet.y, islet.position[1])
            this.game.scene.add(model)

            // The ones with a waterfall and a tree stay still
            if(!islet.waterfall)
                this.islets.push({ model, y: islet.y, offset: this.rng() * 10 })
        }
    }

    setCranes()
    {
        const parts = []
        const addPart = (geometry, value) =>
        {
            const simple = merge([ geometry ])
            const tint = new THREE.Color(value)
            const colors = new Float32Array(simple.attributes.position.count * 3)
            for(let i = 0; i < colors.length; i += 3)
                colors.set([ tint.r, tint.g, tint.b ], i)
            parts.push({ geometry: simple, colors })
        }
        const triangles = (points) =>
        {
            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
            geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length * 2), 2))
            geometry.computeVertexNormals()
            return geometry
        }

        // Looking toward positive x
        addPart(new THREE.SphereGeometry(1, 8, 6).scale(0.5, 0.15, 0.17), '#ffffff')
        addPart(new THREE.CylinderGeometry(0.035, 0.07, 0.75, 5).rotateZ(- Math.PI * 0.5 + 0.2).translate(0.78, 0.09, 0), '#22383c')
        addPart(new THREE.SphereGeometry(0.085, 6, 5).translate(1.16, 0.17, 0), '#e2392b')
        addPart(new THREE.ConeGeometry(0.035, 0.3, 4).rotateZ(- Math.PI * 0.5).translate(1.36, 0.16, 0), '#d9b45a')
        addPart(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 4).rotateZ(Math.PI * 0.5).translate(- 0.8, - 0.03, 0), '#22383c')

        for(const side of [ - 1, 1 ])
        {
            const order = points => side === 1 ? points : [ points[0], points[2], points[1] ]
            addPart(triangles([ ...order([ [ 0.32, 0.05, side * 0.08 ], [ - 0.34, 0.05, side * 0.08 ], [ 0.3, 0.05, side * 1 ] ]), ...order([ [ - 0.34, 0.05, side * 0.08 ], [ - 0.24, 0.05, side * 1 ], [ 0.3, 0.05, side * 1 ] ]) ]), '#ffffff')
            addPart(triangles([ ...order([ [ 0.3, 0.05, side * 1 ], [ - 0.24, 0.05, side * 1 ], [ - 0.12, 0.05, side * 1.85 ] ]) ]), '#22383c')
        }

        const geometry = merge(parts.map(part => part.geometry))
        const colors = new Float32Array(geometry.attributes.position.count * 3)
        let offset = 0
        for(const part of parts)
        {
            colors.set(part.colors, offset)
            offset += part.colors.length
        }
        geometry.setAttribute('tint', new THREE.BufferAttribute(colors, 3))

        // Wings: beats, then glides ("positionLocal" already includes the place of the instance)
        const material = new MeshDefaultMaterial({ colorNode: attribute('tint', 'vec3'), side: THREE.DoubleSide, hasWater: false, hasLightBounce: false })
        material.positionNode = Fn(() =>
        {
            const time = this.game.ticker.elapsedScaledUniform.add(hash(instanceIndex).mul(20))
            const strength = smoothstep(- 0.5, 0.4, sin(time.mul(0.7))).mul(0.55).add(0.08)
            const wing = positionGeometry.z.abs()
            return positionLocal.add(vec3(0, sin(time.mul(6)).mul(strength).mul(wing.pow(1.4)).add(wing.mul(0.1)), 0))
        })()

        // Flocks turning around the islands
        const flocks = [
            { center: [ 45, 39 ], radius: 12, y: 5.8, speed: 0.17, count: 3 },
            { center: [ - 30, - 26 ], radius: 11, y: 7, speed: - 0.15, count: 4 },
            { center: [ - 27, 40 ], radius: 10, y: 6, speed: 0.16, count: 3 },
            { center: [ 44, - 26 ], radius: 10, y: 6.5, speed: - 0.17, count: 3 },
            { center: [ 10, 16 ], radius: 14, y: 5.4, speed: 0.13, count: 5 },
        ]

        this.cranes = []
        for(const flock of flocks)
        {
            for(let i = 0; i < flock.count; i++)
            {
                const rank = Math.ceil(i / 2)
                const side = i % 2 ? 1 : - 1
                this.cranes.push({ flock, delay: rank * 1.3 / flock.radius, radius: flock.radius + side * rank * 1.15, y: flock.y + this.rng() * 0.6, offset: this.rng() * 10 })
            }
        }

        this.cranesMesh = new THREE.InstancedMesh(geometry, material, this.cranes.length)
        this.cranesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.cranesMesh.castShadow = true
        this.cranesMesh.frustumCulled = false
        this.game.scene.add(this.cranesMesh)

        this.dummy = new THREE.Object3D()
        this.dummy.rotation.reorder('YXZ')
    }

    // Going up all night
    setSkyLanterns()
    {
        const count = 220 // Only a part is visible outside of autumn
        const height = 13
        const { paper } = createLantern(1.3)
        const time = this.game.ticker.elapsedScaledUniform

        const material = this.builder.createLit('#ffb35c', '#ff7d2e', 1, 2)
        material.positionNode = Fn(() =>
        {
            const random = hash(instanceIndex)
            const progress = time.mul(random.mul(0.012).add(0.018)).add(hash(instanceIndex.add(77))).fract()
            const size = smoothstep(0, 0.1, progress).mul(smoothstep(1, 0.85, progress)).mul(this.builder.night)
            const sway = vec3(sin(time.mul(0.3).add(random.mul(50))), 0, sin(time.mul(0.23).add(random.mul(90)))).mul(0.9)
            return positionLocal.add(positionGeometry.mul(size.sub(1))).add(sway).add(vec3(0, progress.mul(height), 0))
        })()

        this.skyLanterns = new THREE.InstancedMesh(paper, material, count)
        this.skyLanterns.frustumCulled = false

        const matrix = new THREE.Matrix4()
        for(let i = 0; i < count; i++)
        {
            // Not in front of the camera on the islands
            let x = 0
            let z = 0
            do
            {
                x = (this.rng() - 0.5) * 130
                z = (this.rng() - 0.5) * 150
            }
            while(this.game.terrain.islands.getShoreDistance(x, z) > - 3)

            this.skyLanterns.setMatrixAt(i, matrix.makeTranslation(x, 0, z))
        }

        this.game.scene.add(this.skyLanterns)
    }

    update()
    {
        this.time += this.game.ticker.deltaScaled
        this.skyLanterns.visible = this.builder.night.value > 0.01
        this.skyLanterns.count = this.game.seasons.name === 'autumn' ? 220 : 60

        for(const islet of this.islets)
            islet.model.position.y = islet.y + Math.sin(this.time * 0.7 + islet.offset) * 0.35

        for(const splash of this.splashes)
        {
            const scale = 0.8 + Math.sin(this.time * 2.6 + splash.offset) * 0.22
            splash.mesh.scale.set(scale, scale * 0.6, scale)
        }

        this.cranes.forEach((crane, index) =>
        {
            const { flock } = crane
            const direction = Math.sign(flock.speed)
            const angle = this.time * flock.speed - crane.delay * direction

            this.dummy.position.set(
                flock.center[0] + Math.cos(angle) * crane.radius,
                crane.y + Math.sin(this.time * 0.6 + crane.offset) * 0.35,
                flock.center[1] + Math.sin(angle) * crane.radius
            )
            this.dummy.rotation.set(- 0.18 * direction, - angle - Math.PI * 0.5 * direction, 0)
            this.dummy.scale.setScalar(0.62)
            this.dummy.updateMatrix()
            this.cranesMesh.setMatrixAt(index, this.dummy.matrix)
        })
        this.cranesMesh.instanceMatrix.needsUpdate = true
    }
}
