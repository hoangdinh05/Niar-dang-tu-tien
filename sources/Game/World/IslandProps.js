import * as THREE from 'three/webgpu'
import { color, Fn, hash, instancedArray, instanceIndex, mix, sin, texture, uv, vec3, vec4 } from 'three/tsl'
import alea from 'seedrandom/lib/alea.js'
import { Game } from '../Game.js'
import { InteractivePoints } from '../InteractivePoints.js'
import { SpiritOrbs } from './SpiritOrbs.js'
import careerData, { realms } from '../../data/career.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { createGourd, createLantern, createPlate, createSteleShape, createTurtle, merge } from '../Geometries/ArchitectureGeometries.js'

/**
 * Buildings and decorations of the islands, made by code (see Builder.js)
 */
export class IslandProps
{
    constructor(builder)
    {
        this.game = Game.getInstance()
        this.builder = builder
        this.materials = builder.materials
        this.rng = new alea('islandProps')
        this.time = 0
        this.currentIsland = null
        this.readable = [] // Points where nothing should hide what is behind

        // Too long for a single frame (see World.js). The islands further away are only ready later (see Preparation.js)
        const { preparation } = this.game
        this.steps = [
            () => { this.setGate() },
            () => { this.setLobby() },
            () => { preparation.collect('projects', () => { this.setPavilion() }) },
            () => { preparation.collect('career', () => { this.setCareer() }) },
            () => { preparation.collect('lab', () => { this.setFurnace() }) },
            () => { preparation.collect('achievements', () => { this.setBoard() }) },
            () => { this.setFormation() },
            () => { this.setBridges() },
            () => { this.setLanterns() },
            () => { this.setRoutes() },
            () => { this.setRocks() },
            () => { this.setVisits() },
        ]

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    getIsland(name)
    {
        return this.game.terrain.islands.items.find(island => island.name === name)
    }

    // Point in front of a building
    getFrontPoint(building, distance, elevation = 0)
    {
        const front = new THREE.Vector3(building.direction[0], 0, building.direction[1]).normalize()
        return new THREE.Vector3(building.position[0], elevation, building.position[1]).addScaledVector(front, distance)
    }

    addInteractivePoint(position, label, callback)
    {
        const buttons = this.game.inputs.interactiveButtons

        this.game.interactivePoints.create(
            position,
            label,
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                buttons.clearItems()
                callback()
            },
            () => { buttons.addItems([ 'interact' ]) },
            () => { buttons.removeItems([ 'interact' ]) },
            () => { buttons.removeItems([ 'interact' ]) }
        )
    }

    // For what is too tall for the usual camera: step back and up when in front of it
    addFraming(building, { zone, radius, camera, target })
    {
        const item = this.game.zones.create('sphere', this.getFrontPoint(building, zone), radius)

        item.events.on('enter', () =>
        {
            this.framing = item
            this.game.view.cinematic.start(this.getFrontPoint(building, ...camera), this.getFrontPoint(building, ...target))
        })

        item.events.on('leave', () =>
        {
            // Teleported right in front of another building
            if(this.framing !== item)
                return

            this.framing = null
            this.game.view.cinematic.end()
        })
    }

    // Name of a building, standing on the edge of its roof to stay visible from above
    addPlaque(group, name, x, y, tilt = 0.12)
    {
        const plaque = new THREE.Group()
        plaque.position.set(x, y, 0)
        plaque.rotation.z = tilt
        group.add(plaque)

        this.builder.addBox(plaque, this.materials.gold, [ 0.16, 1.16, 3.6 ], [ 0, 0.5, 0 ])
        this.builder.addBox(plaque, this.materials.wood, [ 0.2, 1, 3.44 ], [ 0, 0.5, 0 ])
        this.builder.addText(plaque, [ name ], { width: 3.2, height: 0.84, position: [ 0.11, 0.5, 0 ], background: '#12403f', ink: '#ffd98a', size: 0.62 })
    }

    // Way to the clouds: three bays, the middle one is the way through
    setGate()
    {
        const { builder, materials } = this
        const group = new THREE.Group()
        const halfWidth = 3.2
        const outer = 5.9

        for(const side of [ - 1, 1 ])
        {
            for(const [ z, height ] of [ [ halfWidth, 6 ], [ outer, 4.3 ] ])
            {
                builder.addBox(group, materials.stoneDark, [ 1.2, 0.25, 1.2 ], [ 0, 0.12, side * z ])
                builder.addBox(group, materials.stone, [ 0.95, 0.5, 0.95 ], [ 0, 0.45, side * z ])
                builder.addMesh(group, new THREE.CylinderGeometry(0.27, 0.3, height - 0.6, 12), materials.wood, 0, 0.6 + (height - 0.6) * 0.5, side * z)
                builder.addMesh(group, new THREE.CylinderGeometry(0.33, 0.33, 0.18, 12), materials.gold, 0, 0.85, side * z)
                builder.addMesh(group, new THREE.CylinderGeometry(0.33, 0.33, 0.18, 12), materials.gold, 0, height - 0.5, side * z)
            }

            // Side bays
            const middle = side * (halfWidth + outer) * 0.5
            const width = outer - halfWidth
            builder.addBox(group, materials.woodDark, [ 0.3, 0.34, width ], [ 0, 3.2, middle ])
            builder.addBox(group, materials.wood, [ 0.34, 0.34, width + 0.8 ], [ 0, 4.1, middle ])
            builder.addBox(group, materials.jadeDark, [ 0.16, 0.5, width - 0.3 ], [ 0, 3.65, middle ])
            builder.addRoof(group, { bottom: [ 1, 2 ], top: [ 0.06, 1.35 ], height: 0.8, lift: 0.35, tileSpacing: 0.36 }, 0, 4.35, side * 4.75)
            builder.addLantern(group, 0.1, 3.05, middle, 1.1)
        }

        // Middle bay
        builder.addBox(group, materials.woodDark, [ 0.34, 0.4, halfWidth * 2 ], [ 0, 4.2, 0 ])
        builder.addBox(group, materials.jadeDark, [ 0.18, 0.95, halfWidth * 2 - 0.4 ], [ 0, 4.85, 0 ])
        builder.addBox(group, materials.wood, [ 0.42, 0.42, halfWidth * 2 + 1 ], [ 0, 5.55, 0 ])
        for(let i = - 4; i <= 4; i++)
            builder.addBox(group, materials.gold, [ 0.9, 0.18, 0.2 ], [ 0, 5.84, i * 0.75 ])

        builder.addBox(group, materials.gold, [ 0.2, 1.25, 3 ], [ 0.22, 4.85, 0 ])
        builder.addText(group, [ 'Sơn Môn' ], { width: 2.8, height: 1.05, position: [ 0.33, 4.85, 0 ], background: '#12403f', ink: '#ffd98a', size: 0.78 })
        builder.addRoof(group, { bottom: [ 1.4, 4.2 ], top: [ 0.06, 2.9 ], height: 1.15, lift: 0.5 }, 0, 5.95, 0)

        // Only the pillars of the way through are solid
        builder.place(group, [ 31, 34.6 ], [ 11, 15.5 ], [
            { shape: 'cylinder', parameters: [ 3, 0.42 ], position: { x: 0, y: 3, z: halfWidth }, category: 'object' },
            { shape: 'cylinder', parameters: [ 3, 0.42 ], position: { x: 0, y: 3, z: - halfWidth }, category: 'object' },
        ])
    }

    // Name, map and controls: out of the paths, the middle of the lobby stays empty
    setLobby()
    {
        const { builder, materials } = this
        const direction = [ 0.68, 0.73 ]

        // Name
        {
            const group = new THREE.Group()
            const shape = new THREE.Shape()
            const outline = [ [ - 2.9, 0 ], [ 2.9, 0 ], [ 3, 0.9 ], [ 2.75, 1.9 ], [ 2.2, 2.45 ], [ 0.9, 2.65 ], [ - 0.6, 2.95 ], [ - 1.9, 2.75 ], [ - 2.7, 2.1 ], [ - 3.05, 1.1 ] ]
            outline.forEach(([ x, y ], index) => { index ? shape.lineTo(x, y) : shape.moveTo(x, y) })

            builder.addMesh(group, createPlate(shape, 0.9, 0.16), materials.stone, 0, 0.1, 0)
            builder.addText(group, [ 'NIAR' ], { width: 4.7, height: 2.15, position: [ 0.46, 1.36, 0 ], background: '#cfd8cf', ink: '#b3261a', size: 1.7, light: 0.35 })

            for(const [ x, z, size, material ] of [ [ 0.3, - 3.1, 0.75, 'stoneDark' ], [ 0.5, 3, 0.6, 'stoneDark' ], [ - 0.3, 3.4, 0.8, 'rock' ], [ - 0.5, - 2.6, 0.9, 'rock' ], [ 0.85, - 2.4, 0.4, 'moss' ], [ 0.8, 2.35, 0.36, 'moss' ], [ 0.75, 0.7, 0.24, 'moss' ] ])
                builder.addMesh(group, new THREE.DodecahedronGeometry(size, 0), materials[material], x, size * 0.35, z).rotation.set(z, x * 3, 0)

            builder.place(group, [ 41.4, 35.3 ], direction, [
                { shape: 'cuboid', parameters: [ 0.6, 1.4, 3.1 ], position: { x: 0, y: 1.4, z: 0 }, category: 'object' },
            ])
        }

        // Map
        {
            const building = { position: [ 48.6, 35.2 ], direction }
            const group = new THREE.Group()

            for(const side of [ - 1, 1 ])
            {
                builder.addBox(group, materials.stone, [ 0.6, 0.35, 0.6 ], [ 0, 0.17, side * 1.75 ])
                builder.addMesh(group, new THREE.CylinderGeometry(0.14, 0.16, 3.1, 10), materials.wood, 0, 1.75, side * 1.75)
            }
            builder.addBox(group, materials.wood, [ 0.22, 0.24, 4.1 ], [ 0, 3.15, 0 ])
            builder.addBox(group, materials.woodDark, [ 0.16, 2.3, 3.3 ], [ 0, 1.85, 0 ])
            builder.addBox(group, materials.gold, [ 0.2, 2.2, 2.5 ], [ 0.02, 1.85, 0 ])

            const mapTexture = new THREE.CanvasTexture(this.game.terrain.islands.getMapCanvas())
            mapTexture.colorSpace = THREE.SRGBColorSpace
            const mapColor = texture(mapTexture, uv()).rgb
            const mapMaterial = new MeshDefaultMaterial({ colorNode: mapColor, hasWater: false })
            const litOutput = mapMaterial.outputNode
            mapMaterial.outputNode = vec4(mix(litOutput.rgb, mapColor, mix(0.6, 0.3, this.builder.night)), litOutput.a) // Readable in the shadow of the roof
            const map = builder.addMesh(group, new THREE.PlaneGeometry(2.3, 2), mapMaterial, 0.13, 1.85, 0)
            map.rotation.y = Math.PI * 0.5
            builder.addRoof(group, { bottom: [ 1, 2.5 ], top: [ 0.06, 1.7 ], height: 0.75, lift: 0.35, tileSpacing: 0.34 }, 0, 3.3, 0)

            builder.place(group, building.position, building.direction, [
                { shape: 'cuboid', parameters: [ 0.25, 1.6, 1.9 ], position: { x: 0, y: 1.6, z: 0 }, category: 'object' },
            ])
            this.addInteractivePoint(this.getFrontPoint(building, 1.7, 1.2), 'Bản đồ', () => { this.game.modals.open('map') })
        }

        // Controls: hanging scroll
        {
            const building = { position: [ 53.6, 33.3 ], direction }
            const group = new THREE.Group()

            for(const side of [ - 1, 1 ])
            {
                builder.addMesh(group, new THREE.CylinderGeometry(0.09, 0.11, 2.9, 8), materials.woodDark, 0, 1.45, side * 0.95)
                builder.addBox(group, materials.woodDark, [ 0.9, 0.14, 0.18 ], [ 0, 0.07, side * 0.95 ])
            }
            builder.addMesh(group, new THREE.CylinderGeometry(0.08, 0.08, 2.5, 8).rotateX(Math.PI * 0.5), materials.woodDark, 0, 2.85, 0)
            builder.addMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 1.75, 8).rotateX(Math.PI * 0.5), materials.gold, 0.12, 2.62, 0)
            builder.addMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 1.75, 8).rotateX(Math.PI * 0.5), materials.gold, 0.12, 0.62, 0)
            builder.addBox(group, materials.jade, [ 0.04, 2, 1.45 ], [ 0.12, 1.62, 0 ])
            builder.addText(group, [ 'Ngự', 'Kiếm' ], { width: 1.2, height: 1.7, position: [ 0.15, 1.62, 0 ], size: 0.5 })

            builder.place(group, building.position, building.direction, [
                { shape: 'cuboid', parameters: [ 0.2, 1.4, 1.1 ], position: { x: 0, y: 1.4, z: 0 }, category: 'object' },
            ])

            this.addInteractivePoint(this.getFrontPoint(building, 1.7, 1.2), 'Cách bay', () => { this.game.guide.open('controls') })
        }
    }

    // Square floors with columns, windows and curved roofs, returns the elevation of the top
    addFloors(group, colliders, floors, elevation)
    {
        const { builder, materials } = this

        for(const floor of floors)
        {
            const half = floor.width * 0.5
            const wall = half * 0.84
            const isLast = floor === floors[floors.length - 1]
            const roofHeight = isLast ? 2.1 : 1.05
            const { height } = floor

            builder.addBox(group, materials.wall, [ wall * 2, height, wall * 2 ], [ 0, elevation + height * 0.5, 0 ])
            builder.addBox(group, materials.woodDark, [ wall * 2 + 0.08, 0.3, wall * 2 + 0.08 ], [ 0, elevation + 0.15, 0 ])

            for(let side = 0; side < 4; side++)
            {
                const face = new THREE.Group()
                face.rotation.y = side * Math.PI * 0.5
                group.add(face)

                // Windows: paper lit at night behind a lattice
                const width = wall * 1.5
                const windowHeight = height * 0.52
                const y = elevation + height * 0.5
                builder.addBox(face, materials.paper, [ 0.06, windowHeight, width ], [ wall + 0.03, y, 0 ])

                for(let i = 0; i <= 6; i++)
                    builder.addBox(face, materials.wood, [ 0.1, windowHeight + 0.1, i % 2 ? 0.05 : 0.1 ], [ wall + 0.06, y, (i / 6 - 0.5) * width ])
                for(const ratio of [ - 0.5, - 0.18, 0.18, 0.5 ])
                    builder.addBox(face, materials.wood, [ 0.1, Math.abs(ratio) === 0.5 ? 0.12 : 0.05, width + 0.1 ], [ wall + 0.06, y + ratio * windowHeight, 0 ])

                // Columns and beam
                for(const z of [ - 1, - 0.36, 0.36 ])
                {
                    builder.addMesh(face, new THREE.CylinderGeometry(0.13, 0.15, height, 10), materials.wood, half, elevation + height * 0.5, z * half)
                    builder.addMesh(face, new THREE.CylinderGeometry(0.2, 0.22, 0.14, 10), materials.stone, half, elevation + 0.07, z * half)
                }
                builder.addBox(face, materials.jadeDark, [ 0.14, 0.26, floor.width ], [ half, elevation + height - 0.2, 0 ])

                // Brackets under the roof
                const count = Math.round(floor.width / 0.75)
                for(let i = 0; i <= count; i++)
                    builder.addBox(face, materials.gold, [ 0.55, 0.16, 0.16 ], [ half + 0.12, elevation + height + 0.02, (i / count - 0.5) * floor.width ])
            }

            const inside = isLast ? 0.08 : half * 0.72
            builder.addRoof(group, { bottom: [ floor.roof, floor.roof ], top: [ inside, inside ], height: roofHeight, lift: 0.55 }, 0, elevation + height + 0.12, 0)

            colliders.push({ shape: 'cuboid', parameters: [ half, height * 0.5, half ], position: { x: 0, y: elevation + height * 0.5, z: 0 }, category: 'object' })
            elevation += height + (isLast ? roofHeight : roofHeight * 0.8)
        }

        builder.addMesh(group, createGourd(0.75), materials.gold, 0, elevation + 0.05, 0)

        return elevation
    }

    // Tàng Kinh Các: photo albums
    setPavilion()
    {
        const { builder, materials } = this
        const { building } = this.getIsland('projects')
        const group = new THREE.Group()
        const colliders = []

        // Terrace
        const half = 4.2
        builder.addBox(group, materials.stoneDark, [ half * 2 + 0.3, 0.2, half * 2 + 0.3 ], [ 0, 0.1, 0 ])
        builder.addBox(group, materials.stone, [ half * 2, 0.5, half * 2 ], [ 0, 0.25, 0 ])
        colliders.push({ shape: 'cuboid', parameters: [ half, 0.25, half ], position: { x: 0, y: 0.25, z: 0 }, category: 'object' })

        for(let i = 0; i < 3; i++)
            builder.addBox(group, i % 2 ? materials.stone : materials.stoneDark, [ 0.4, 0.42 - i * 0.14, 3 ], [ half + 0.2 + i * 0.4, (0.42 - i * 0.14) * 0.5, 0 ])

        const edge = half - 0.15
        builder.addRailing(group, [ edge, 1.6 ], [ edge, edge ], 0.5)
        builder.addRailing(group, [ edge, - 1.6 ], [ edge, - edge ], 0.5)
        builder.addRailing(group, [ - edge, edge ], [ edge, edge ], 0.5)
        builder.addRailing(group, [ - edge, - edge ], [ edge, - edge ], 0.5)

        this.addFloors(group, colliders, [
            { width: 5.4, height: 2.7, roof: 4.2 },
            { width: 4.1, height: 2, roof: 3.4 },
            { width: 2.9, height: 1.8, roof: 2.7 },
        ], 0.5)
        this.addPlaque(group, 'Tàng Kinh Các', 4.15, 3.35)

        for(const z of [ - 3.4, - 2, 2, 3.4 ])
            builder.addLantern(group, 3.75, 3.2, z, 1.05)

        // Incense burner and piles of books in front
        for(const side of [ - 1, 1 ])
        {
            builder.addMesh(group, new THREE.CylinderGeometry(0.42, 0.5, 0.5, 8), materials.stone, 5.4, 0.25, side * 2.6)
            builder.addMesh(group, new THREE.CylinderGeometry(0.42, 0.26, 0.5, 10), materials.bronze, 5.4, 0.75, side * 2.6)
            builder.addMesh(group, new THREE.TorusGeometry(0.42, 0.05, 6, 14).rotateX(Math.PI * 0.5), materials.gold, 5.4, 1, side * 2.6)
        }

        builder.place(group, building.position, building.direction, colliders)
        this.addFraming(building, { zone: 7.5, radius: 4, camera: [ 30, 22 ], target: [ 3, 3.4 ] })
        this.addInteractivePoint(this.getFrontPoint(building, 6.9, 1.6), 'Xem album', () => { this.game.modals.open('albums') })
    }

    // Đường Cảnh Giới: one stele per realm on the back of a turtle, taller and taller
    setCareer()
    {
        const { builder, materials } = this
        const { building } = this.getIsland('career')
        const count = Math.max(realms.length, careerData.length)
        const spacing = 18 / Math.max(1, count - 1)

        for(let i = 0; i < count; i++)
        {
            const progress = i / Math.max(1, count - 1)
            const height = 2.3 + progress * 1.5
            const width = 1.6 + progress * 0.35
            const milestone = careerData[i]
            const realm = realms[Math.min(i, realms.length - 1)]

            const group = new THREE.Group()
            builder.addBox(group, materials.stoneDark, [ 3.1, 0.16, 2.5 ], [ 0.05, 0.08, 0 ])
            builder.addMesh(group, createTurtle(), materials.bronze, 0, 0.14, 0)
            builder.addBox(group, materials.stone, [ 0.7, 0.3, width + 0.2 ], [ 0, 0.9, 0 ])
            builder.addMesh(group, createPlate(createSteleShape(width, height), 0.34, 0.04), materials.gold, 0, 1, 0)
            builder.addMesh(group, createPlate(createSteleShape(width, height, 0.12), 0.42, 0.02), materials.wall, 0, 1, 0)
            builder.addMesh(group, new THREE.OctahedronGeometry(0.16 + progress * 0.16), materials.glow, 0, 1.45 + height + progress * 0.2, 0)
            builder.addText(
                group,
                milestone ? [ realm, `${milestone.from}${milestone.to === milestone.from ? '' : ` – ${milestone.to ?? 'nay'}`}` ] : realm.split(' '),
                { width: width * 0.8, height: height * 0.6, position: [ 0.22, 1 + height * 0.42, 0 ], size: 0.52 }
            )

            // Along the path, from the right to the left of the screen
            const offset = (i - (count - 1) * 0.5) * spacing
            const position = [ building.position[0] - offset * 0.707 - 0.7, building.position[1] + offset * 0.707 - 0.7 ]
            this.readable.push(this.getFrontPoint({ position, direction: building.direction }, 2))
            builder.place(
                group,
                position,
                building.direction,
                [ { shape: 'cuboid', parameters: [ 1, 2, 1 ], position: { x: 0, y: 2, z: 0 }, category: 'object' } ]
            )
        }

        this.addInteractivePoint(this.getFrontPoint(building, 2, 1.6), 'Xem hành trình', () => { this.game.modals.open('career') })
    }

    // Đan Phòng: experiments
    setFurnace()
    {
        const { builder, materials } = this
        const { building } = this.getIsland('lab')
        this.furnacePosition = new THREE.Vector3(building.position[0], 1, building.position[1])
        const group = new THREE.Group()

        builder.addMesh(group, new THREE.CylinderGeometry(3.3, 3.45, 0.22, 8), materials.stoneDark, 0, 0.11, 0)
        builder.addMesh(group, new THREE.CylinderGeometry(2.75, 2.9, 0.42, 8), materials.stone, 0, 0.21, 0)

        // Eight trigrams around
        for(let i = 0; i < 8; i++)
        {
            const mark = new THREE.Group()
            mark.rotation.y = i / 8 * Math.PI * 2 + Math.PI / 8
            group.add(mark)

            for(let line = 0; line < 3; line++)
            {
                const isBroken = (i >> line) & 1
                for(const z of isBroken ? [ - 0.2, 0.2 ] : [ 0 ])
                    builder.addBox(mark, materials.jadeDark, [ 0.08, 0.04, isBroken ? 0.28 : 0.68 ], [ 2.12 + line * 0.16, 0.43, z ])
            }
        }

        // Legs
        for(let i = 0; i < 3; i++)
        {
            const angle = i / 3 * Math.PI * 2 + Math.PI / 3
            const x = Math.cos(angle)
            const z = Math.sin(angle)
            const curve = new THREE.CatmullRomCurve3([ new THREE.Vector3(x * 1.15, 1.75, z * 1.15), new THREE.Vector3(x * 1.5, 1.35, z * 1.5), new THREE.Vector3(x * 1.3, 0.85, z * 1.3), new THREE.Vector3(x * 1.42, 0.45, z * 1.42) ])
            builder.addMesh(group, new THREE.TubeGeometry(curve, 10, 0.17, 7), materials.gold)
            builder.addMesh(group, new THREE.SphereGeometry(0.27, 8, 6), materials.gold, x * 1.44, 0.55, z * 1.44)
        }

        // Body, bands and lid
        const profile = [ [ 0, 1.2 ], [ 0.8, 1.22 ], [ 1.3, 1.5 ], [ 1.65, 1.95 ], [ 1.75, 2.45 ], [ 1.6, 2.9 ], [ 1.3, 3.2 ], [ 1.2, 3.35 ], [ 1.5, 3.5 ], [ 1.5, 3.62 ], [ 0, 3.62 ] ]
        builder.addMesh(group, new THREE.LatheGeometry(profile.map(point => new THREE.Vector2(...point)), 20), materials.bronze)
        for(const [ radius, y, thickness ] of [ [ 1.72, 2.55, 0.09 ], [ 1.6, 1.88, 0.06 ], [ 1.5, 3.56, 0.08 ] ])
            builder.addMesh(group, new THREE.TorusGeometry(radius, thickness, 6, 28).rotateX(Math.PI * 0.5), materials.gold, 0, y, 0)

        for(let i = 0; i < 12; i++)
        {
            const angle = i / 12 * Math.PI * 2 + Math.PI / 12
            builder.addMesh(group, new THREE.SphereGeometry(0.11, 6, 5), materials.jade, Math.cos(angle) * 1.68, 2.76, Math.sin(angle) * 1.68)
        }

        const lid = [ [ 1.42, 3.6 ], [ 1.35, 3.85 ], [ 0.95, 4.2 ], [ 0.5, 4.4 ], [ 0.34, 4.55 ], [ 0.42, 4.68 ], [ 0, 4.72 ] ]
        builder.addMesh(group, new THREE.LatheGeometry(lid.map(point => new THREE.Vector2(...point)), 20), materials.bronze)
        builder.addMesh(group, createGourd(0.5), materials.gold, 0, 4.66, 0)

        // Opening
        builder.addMesh(group, new THREE.CircleGeometry(0.5, 18).rotateY(Math.PI * 0.5), materials.fire, 1.76, 2.1, 0).userData.alone = true
        builder.addMesh(group, new THREE.TorusGeometry(0.55, 0.1, 7, 20).rotateY(Math.PI * 0.5), materials.gold, 1.74, 2.1, 0)
        builder.addMesh(group, new THREE.ConeGeometry(0.75, 0.75, 7), materials.fire, 0, 0.8, 0).userData.alone = true

        // Handles
        for(const side of [ - 1, 1 ])
        {
            const curve = new THREE.CatmullRomCurve3([ new THREE.Vector3(0, 2.6, side * 1.7), new THREE.Vector3(0, 2.75, side * 2.3), new THREE.Vector3(0, 3.4, side * 2.35), new THREE.Vector3(0, 3.95, side * 2.05), new THREE.Vector3(0, 4.05, side * 2.4) ])
            builder.addMesh(group, new THREE.TubeGeometry(curve, 14, 0.13, 7), materials.gold)
        }

        // Gourds and herbs around, not solid
        for(const [ x, z, scale, material ] of [ [ 3.1, 3.3, 0.95, 'gold' ], [ 2.5, 4, 0.65, 'wood' ], [ 3.1, - 3.3, 0.95, 'jade' ], [ 2.4, - 3.9, 0.6, 'gold' ] ])
        {
            builder.addMesh(group, createGourd(scale), materials[material], x, 0, z)
            builder.addMesh(group, new THREE.TorusGeometry(0.2 * scale, 0.05, 5, 10).rotateX(Math.PI * 0.5), materials.wood, x, 0.74 * scale, z)
        }
        for(const side of [ - 1, 1 ])
        {
            builder.addBox(group, materials.woodDark, [ 1, 0.45, 2.4 ], [ - 1.4, 0.22, side * 4.4 ])
            for(let i = - 1; i <= 1; i++)
            {
                builder.addMesh(group, new THREE.IcosahedronGeometry(0.36, 0), materials.moss, - 1.4, 0.65, side * 4.4 + i * 0.72).rotation.y = i
                builder.addMesh(group, new THREE.OctahedronGeometry(0.13), i ? materials.blossom : materials.glow, - 1.3, 1.08, side * 4.4 + i * 0.72)
            }
        }

        builder.place(group, building.position, building.direction, [
            { shape: 'cylinder', parameters: [ 0.21, 2.8 ], position: { x: 0, y: 0.21, z: 0 }, category: 'object' },
            { shape: 'cylinder', parameters: [ 2, 1.8 ], position: { x: 0, y: 2.4, z: 0 }, category: 'object' },
        ])

        // Smoke
        this.smokes = []

        for(let i = 0; i < 7; i++)
        {
            const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), materials.smoke)
            this.game.scene.add(mesh)
            this.smokes.push({ mesh, progress: i / 7, x: building.position[0], z: building.position[1] })
        }

        this.addFraming(building, { zone: 6, radius: 3.6, camera: [ 25, 16 ], target: [ 2, 3 ] })
        this.addInteractivePoint(this.getFrontPoint(building, 4.6, 1.6), 'Xem đan dược', () => { this.game.modals.open('lab') })
    }

    // Thiên Đạo Bảng: achievements
    setBoard()
    {
        const { builder, materials } = this
        const { building } = this.getIsland('achievements')
        const group = new THREE.Group()

        builder.addBox(group, materials.stoneDark, [ 3, 0.24, 7 ], [ 0, 0.12, 0 ])
        builder.addBox(group, materials.stone, [ 2.4, 0.5, 6.2 ], [ 0, 0.25, 0 ])
        builder.addBox(group, materials.stoneDark, [ 1.5, 0.4, 4.6 ], [ 0, 0.7, 0 ])

        // Slab
        builder.addBox(group, materials.gold, [ 0.62, 4.7, 3.5 ], [ 0, 3.2, 0 ])
        builder.addBox(group, materials.bronze, [ 0.7, 4.5, 3.3 ], [ 0, 3.2, 0 ])
        builder.addText(group, [ 'Thiên', 'Đạo', 'Bảng' ], { width: 2.7, height: 4.1, position: [ 0.36, 3.2, 0 ], background: '#12403f', ink: '#ffd98a', size: 0.92 })

        for(const side of [ - 1, 1 ])
        {
            // Pillar with a dragon like spiral
            builder.addMesh(group, new THREE.CylinderGeometry(0.26, 0.3, 4.9, 12), materials.wood, 0, 2.9, side * 2.2)
            builder.addMesh(group, new THREE.CylinderGeometry(0.42, 0.46, 0.35, 12), materials.stone, 0, 0.66, side * 2.2)
            const points = []
            for(let i = 0; i <= 26; i++)
                points.push(new THREE.Vector3(Math.cos(i * 0.62) * 0.36, 1 + i * 0.155, side * 2.2 + Math.sin(i * 0.62) * 0.36 * side))
            builder.addMesh(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 90, 0.075, 5), materials.gold)
            builder.addBox(group, materials.glow, [ 0.06, 4.1, 0.07 ], [ 0.36, 3.2, side * 1.5 ])

            // Small stone lamps
            builder.addMesh(group, new THREE.CylinderGeometry(0.16, 0.24, 0.9, 6), materials.stone, 1.5, 0.45, side * 3.9)
            builder.addMesh(group, new THREE.CylinderGeometry(0.24, 0.24, 0.42, 6), materials.paper, 1.5, 1.1, side * 3.9)
            builder.addMesh(group, new THREE.ConeGeometry(0.5, 0.42, 6), materials.stoneDark, 1.5, 1.5, side * 3.9)
        }

        builder.addBox(group, materials.wood, [ 0.5, 0.34, 5.6 ], [ 0, 5.55, 0 ])
        builder.addRoof(group, { bottom: [ 1.5, 3.5 ], top: [ 0.06, 2.2 ], height: 1.05, lift: 0.5 }, 0, 5.75, 0)
        builder.addMesh(group, new THREE.OctahedronGeometry(0.42), materials.glow, 0, 7.6, 0)

        builder.place(group, building.position, building.direction, [
            { shape: 'cuboid', parameters: [ 1.2, 3, 3 ], position: { x: 0, y: 3, z: 0 }, category: 'object' }
        ])
        this.addFraming(building, { zone: 4.8, radius: 3.4, camera: [ 25, 15 ], target: [ 2, 2.9 ] })
        this.addInteractivePoint(this.getFrontPoint(building, 3.4, 1.6), 'Xem thành tựu', () => { this.game.guide.open('achievements') })
    }

    // Eight trigrams around a yin and yang, in the middle of the archipelago. Flat: the way goes through
    setFormation()
    {
        const { builder, materials } = this
        const { position } = this.game.terrain.islands.steppingItems.find(island => island.formation)
        const group = new THREE.Group()

        const half = new THREE.Shape()
        half.absarc(0, 0, 1.7, - Math.PI * 0.5, Math.PI * 0.5, false)
        half.absarc(0, 0.85, 0.85, Math.PI * 0.5, - Math.PI * 0.5, true)
        half.absarc(0, - 0.85, 0.85, Math.PI * 0.5, Math.PI * 1.5, false)
        const halfGeometry = new THREE.ShapeGeometry(half, 24).rotateX(- Math.PI * 0.5)

        builder.addMesh(group, halfGeometry, materials.wall, 0, 0.05, 0)
        builder.addMesh(group, halfGeometry.clone(), materials.jadeDark, 0, 0.05, 0).rotation.y = Math.PI
        builder.addMesh(group, new THREE.CircleGeometry(0.26, 16).rotateX(- Math.PI * 0.5), materials.jadeDark, 0, 0.07, 0.85)
        builder.addMesh(group, new THREE.CircleGeometry(0.26, 16).rotateX(- Math.PI * 0.5), materials.wall, 0, 0.07, - 0.85)

        for(const radius of [ 1.85, 4.6 ])
            builder.addMesh(group, new THREE.RingGeometry(radius - 0.07, radius + 0.07, 48).rotateX(- Math.PI * 0.5), materials.gold, 0, 0.05, 0)

        for(let i = 0; i < 8; i++)
        {
            const mark = new THREE.Group()
            mark.rotation.y = i / 8 * Math.PI * 2 + Math.PI / 8
            group.add(mark)

            for(let line = 0; line < 3; line++)
            {
                const isBroken = (i >> line) & 1
                for(const z of isBroken ? [ - 0.45, 0.45 ] : [ 0 ])
                    builder.addBox(mark, materials.jadeDark, [ 0.26, 0.06, isBroken ? 0.65 : 1.55 ], [ 2.85 + line * 0.5, 0.03, z ])
            }
        }

        builder.place(group, position, [ 0.707, 0.707 ])
    }

    // Stone posts and curbs on both edges of the bridges, not solid. The ground itself comes from Islands.js
    setBridges()
    {
        const { islands } = this.game.terrain
        const spacing = 2.5
        this.bridgeLanterns = []

        for(const { width, curve, length } of islands.bridges)
        {
            const group = new THREE.Group()
            const count = Math.round(length / spacing)

            for(const side of [ - 1, 1 ])
            {
                let previous = null
                let rank = 0

                for(let i = 0; i <= count; i++)
                {
                    const point = curve.getPointAt(i / count)
                    const tangent = curve.getTangentAt(i / count)
                    const x = point.x - tangent.z * side * width
                    const z = point.z + tangent.x * side * width

                    // Only above the clouds, not across another bridge or path
                    const outsideX = x - tangent.z * side * 0.6
                    const outsideZ = z + tangent.x * side * 0.6

                    if(islands.getIslandDistance(x, z) > 0.4 || islands.getPath(outsideX, outsideZ) > 0.05)
                    {
                        previous = null
                        continue
                    }

                    // A lantern every four posts, alternately on both sides
                    if(rank++ % 4 === (side > 0 ? 0 : 2))
                        this.bridgeLanterns.push({ position: new THREE.Vector2(x, z), rotation: Math.atan2(tangent.x * side, tangent.z * side) })
                    else
                    {
                        this.builder.addBox(group, this.materials.stone, [ 0.3, 0.72, 0.3 ], [ x, 0.36, z ]).rotation.y = Math.atan2(- tangent.z, tangent.x)
                        this.builder.addMesh(group, new THREE.SphereGeometry(0.19, 7, 5), this.materials.stoneDark, x, 0.82, z)
                    }

                    if(previous)
                    {
                        const curb = this.builder.addBox(group, this.materials.stoneDark, [ Math.hypot(x - previous.x, z - previous.z), 0.34, 0.2 ], [ (x + previous.x) * 0.5, 0.02, (z + previous.z) * 0.5 ])
                        curb.rotation.y = Math.atan2(- (z - previous.z), x - previous.x)
                    }

                    previous = { x, z }
                }
            }

            this.builder.place(group, [ 0, 0 ], [ 1, 0 ])
        }
    }

    // Lanterns along the paths, on both sides, not solid
    setLanterns()
    {
        const islands = this.game.terrain.islands
        const places = []

        for(const island of islands.items)
        {
            for(const path of island.paths.filter(path => path.from))
            {
                const from = new THREE.Vector2(...path.from)
                const to = new THREE.Vector2(...path.to)
                const direction = to.clone().sub(from).normalize()
                const side = new THREE.Vector2(- direction.y, direction.x)
                const length = from.distanceTo(to)

                for(let i = 0; i * 5.5 + 3 < length; i++)
                {
                    const sign = i % 2 ? 1 : - 1
                    const position = from.clone().addScaledVector(direction, i * 5.5 + 3).addScaledVector(side, sign * (path.width + 0.9))

                    if(islands.getPath(position.x, position.y, 0.2) > 0 || islands.getShoreDistance(position.x, position.y) < 1.5)
                        continue

                    // Not in front of what can be read
                    if(
                        this.game.interactivePoints.items.some(item => item.position.distanceTo(position) < 3.2) ||
                        this.readable.some(point => Math.hypot(point.x - position.x, point.z - position.y) < 2.6)
                    )
                        continue

                    if(island.trees.some(tree => Math.hypot(tree.position[0] - position.x, tree.position[1] - position.y) < 2))
                        continue

                    places.push({ position, rotation: Math.atan2(side.y * sign, - side.x * sign) })
                }
            }
        }

        places.push(...this.bridgeLanterns)
        this.lanternPositions = places.map(({ position }) => [ position.x, position.y ])

        // Post with an arm toward the path
        const { paper, metal } = createLantern(1.25)
        const parts = [
            [ this.materials.woodDark, merge([
                new THREE.CylinderGeometry(0.07, 0.1, 2.5, 8).translate(0, 1.25, 0),
                new THREE.BoxGeometry(1, 0.1, 0.1).translate(0.3, 2.45, 0),
                new THREE.BoxGeometry(0.5, 0.07, 0.07).rotateZ(0.8).translate(0.2, 2.25, 0),
            ]) ],
            [ this.materials.stone, new THREE.CylinderGeometry(0.2, 0.28, 0.35, 7).translate(0, 0.17, 0) ],
            [ this.materials.lantern, paper.translate(0.68, 2.42, 0) ],
            [ this.materials.gold, metal.translate(0.68, 2.42, 0) ],
        ]
        const matrix = new THREE.Matrix4()

        for(const [ material, geometry ] of parts)
        {
            const mesh = new THREE.InstancedMesh(geometry, material, places.length)
            mesh.castShadow = true
            mesh.receiveShadow = true
            mesh.frustumCulled = false

            places.forEach(({ position, rotation }, index) =>
            {
                mesh.setMatrixAt(index, matrix.makeRotationY(rotation).setPosition(position.x, 0, position.y))
            })

            this.game.scene.add(mesh)
        }

        // Light on the ground
        const poolMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
        poolMaterial.outputNode = Fn(() =>
        {
            const strength = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1).pow(1.6).mul(this.builder.night).mul(0.55)
            return vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, vec4(color('#ff9a4d').mul(strength), 1)), strength)
        })()

        const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(3, 20).rotateX(- Math.PI * 0.5).translate(0.68, 0.05, 0), poolMaterial, places.length)
        pools.frustumCulled = false
        pools.renderOrder = 1
        places.forEach(({ position, rotation }, index) =>
        {
            pools.setMatrixAt(index, matrix.makeRotationY(rotation).setPosition(position.x, 0, position.y))
        })
        this.game.scene.add(pools)

        // Fireflies
        const countPerLantern = 5
        const positions = new Float32Array(places.length * countPerLantern * 3)

        for(let i = 0; i < positions.length / 3; i++)
        {
            const { position } = places[Math.floor(i / countPerLantern)]
            const angle = this.rng() * Math.PI * 2
            positions[i * 3 + 0] = position.x + Math.cos(angle)
            positions[i * 3 + 1] = 1 + this.rng() * 1.2
            positions[i * 3 + 2] = position.y + Math.sin(angle)
        }

        const time = this.game.ticker.elapsedScaledUniform.add(hash(instanceIndex).mul(999))
        const material = new THREE.SpriteNodeMaterial()
        material.outputNode = this.materials.fire.outputNode
        material.positionNode = instancedArray(positions, 'vec3').toAttribute().add(vec3(sin(time.mul(0.4)).mul(0.5), sin(time).mul(0.2), sin(time.mul(0.3)).mul(0.5)))
        material.scaleNode = this.builder.night

        const fireflies = new THREE.Mesh(new THREE.CircleGeometry(0.02, 8), material)
        fireflies.count = positions.length / 3
        fireflies.frustumCulled = false
        this.game.scene.add(fireflies)
    }

    // Lights above the bridges, showing the way from an island to the next ones
    setRoutes()
    {
        const { islands } = this.game.terrain
        const positions = []

        for(const { curve, length } of islands.bridges)
        {
            const count = Math.floor(length / 2.5)

            for(let i = 1; i < count; i++)
            {
                const point = curve.getPointAt(i / count)

                if(islands.getIslandDistance(point.x, point.z) < 0)
                    positions.push(new THREE.Vector2(point.x, point.z))
            }
        }

        this.spiritOrbs = new SpiritOrbs(positions, this.materials.glow)
    }

    setVisits()
    {
        for(const island of this.game.terrain.islands.items)
        {
            const zone = this.game.zones.create('cylinder', new THREE.Vector3(island.position[0], 0, island.position[1]), island.radius)

            zone.events.on('enter', () =>
            {
                this.currentIsland = island.name
                this.game.achievements.setProgress('areas', island.name)
            })

            zone.events.on('leave', () =>
            {
                if(this.currentIsland === island.name)
                    this.currentIsland = null

                if(island.name === 'landing')
                    this.game.achievements.setProgress('landingLeave', 1)
            })
        }
    }

    setRocks()
    {
        // In the clouds, to feel the speed and dodge
        const rocks = [
            [ 27, 12, 1.7 ], [ 12, 25, 2.2 ], [ 10, 0, 1.6 ], [ - 4, 12, 1.9 ], [ - 5, - 14, 2.1 ], [ - 18, 0, 1.5 ], [ 3, 7, 0.9 ],
            [ 34, - 4, 2.2 ], [ 51, - 2, 1.6 ], [ 2, 50, 1.8 ], [ - 6, 33, 1.5 ], [ 22, - 48, 1.9 ], [ - 14, - 56, 1.6 ],
            [ - 57, - 15, 1.8 ], [ - 58, 24, 2 ], [ 16, - 22, 1.4 ],
        ]

        for(const [ x, z, radius ] of rocks)
        {
            // Neither on the islands nor against the bridges
            if(this.game.terrain.islands.getShoreDistance(x, z) > - radius - 3)
                continue

            const geometry = new THREE.DodecahedronGeometry(radius, 0)
            const mesh = new THREE.Mesh(geometry, this.materials.rock)
            mesh.scale.y = 1.5

            const group = new THREE.Group()
            group.add(mesh)

            this.game.objects.add(
                {
                    model: group,
                    updateMaterials: false,
                },
                {
                    type: 'fixed',
                    position: new THREE.Vector3(x, this.game.water.surfaceElevation, z),
                    rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rng() * Math.PI * 2),
                    colliders: [ { shape: 'cylinder', parameters: [ radius * 1.3, radius * 0.85 ], category: 'object' } ],
                }
            )
        }
    }

    update()
    {
        this.time += this.game.ticker.deltaScaled

        for(const smoke of this.smokes)
        {
            smoke.progress = (smoke.progress + this.game.ticker.deltaScaled * 0.06) % 1

            smoke.mesh.position.set(
                smoke.x + this.game.wind.direction.value.x * smoke.progress * 3 + Math.sin(smoke.progress * 9) * 0.2,
                4.6 + smoke.progress * 5,
                smoke.z + this.game.wind.direction.value.y * smoke.progress * 3
            )
            smoke.mesh.scale.setScalar(Math.sin(Math.min(1, smoke.progress * 1.15) * Math.PI) * 0.9 + 0.001)
        }
    }
}
