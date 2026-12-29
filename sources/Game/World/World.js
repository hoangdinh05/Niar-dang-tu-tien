import * as THREE from 'three/webgpu'
import alea from 'seedrandom/lib/alea.js'
import { Game } from '../Game.js'
import islets from '../../data/islets.js'
import { Floor } from './Floor.js'
import { Grid } from './Grid.js'
import { Grass } from './Grass.js'
import { color, float, Fn, instance, normalWorld, positionLocal, texture, vec3, vec4 } from 'three/tsl'
import { WindLines } from './WindLines.js'
import { Leaves } from './Leaves.js'
import { Lightnings } from './Lightnings.js'
import { Snow } from './Snow.js'
import { Whispers } from './Whispers.js'
import { Flowers } from './Flowers.js'
import { Trees } from './Trees.js'
import { Bushes } from './Bushes.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { Fireballs } from './Fireballs.js'
import { RainLines } from './RainLines.js'
import { Confetti } from './Confetti.js'
import { Intro } from './Intro.js'
import { SwordRider } from './SwordRider.js'
import { Companion } from './Companion.js'
import { CloudSea } from './CloudSea.js'
import { Builder } from './Builder.js'
import { IslandProps } from './IslandProps.js'
import { Ambience } from './Ambience.js'
import { Festivals } from './Festivals.js'
import { SocialLinks } from './SocialLinks.js'

export class World
{
    constructor()
    {
        this.game = Game.getInstance()

        this.step(0)

        // this.setAxesHelper()
        // this.setCollisionGroupsTest()
        // this.setNormalTest()
        // this.setTestMesh()
        // this.setTestShadow()
    }

    step(step)
    {
        if(step === 0)
        {
            this.grid = new Grid()
            this.intro = new Intro()
        }
    }

    // One piece at each frame
    async build(onProgress)
    {
        const { preparation, resources, seasons, server, weather } = this.game

        // What can't be seen at the start is prepared later
        const collectIf = (hidden, name, callback) => { hidden ? preparation.collect(name, callback) : callback() }

        const pieces = [
            () => { this.keepOnLand() },
            () => { this.scatterOnLand() },
            () => { this.swordRider = new SwordRider() },
            () => { this.companion = new Companion() },
            () => { this.floor = new Floor() },
            () => { this.cloudSea = new CloudSea() },
            () => { this.grass = new Grass() },
            () => { this.windLines = new WindLines() },
            () => { preparation.collect('effects', () => { this.confetti = new Confetti() }) },
            () => { this.leaves = new Leaves() },
            () => { collectIf(weather.rain.value === 0, 'weather', () => { this.rain = new RainLines() }) },
            () => { preparation.collect('weather', () => { this.lightnings = new Lightnings() }) },
            () => { preparation.collect('effects', () => { this.fireballs = new Fireballs() }) },
            () => { collectIf(weather.snow.value < - 0.9, 'weather', () => { this.snow = new Snow() }) },
            () => { this.bushes = new Bushes() },
            () => { this.oakTrees = new Trees('Oak Tree', resources.oakTreesVisualModel.scene, this.getTreesReferences('oak', resources.oakTreesReferencesModel), ...seasons.getWarmColors('oak')) },
            () => { this.cherryTrees = new Trees('Cherry Tree', resources.cherryTreesVisualModel.scene, this.getTreesReferences('cherry', resources.cherryTreesReferencesModel), ...seasons.getWarmColors('cherry')) },
            () => { this.flowers = new Flowers() },
            () => { this.builder = new Builder() },
            () => { this.islandProps = new IslandProps(this.builder); return this.islandProps.steps },
            () => { this.socialLinks = new SocialLinks(this.builder) },
            () => { preparation.collect('ambience', () => { this.ambience = new Ambience(this.builder) }) },
            () => { this.festivals = new Festivals(this.builder) },
            () => { if(server.enabled) preparation.collect('whispers', () => { this.whispers = new Whispers() }) },
        ]

        for(let i = 0; i < pieces.length; i++)
        {
            // Some are made of several steps
            const steps = pieces[i]() ?? []
            for(const step of steps)
            {
                await this.game.nextFrame()
                step()
            }

            onProgress((i + 1) / pieces.length)
            await this.game.nextFrame()
        }
    }

    // The models are still placed for the original map: get rid of everything out of the islands or in the middle of a path
    keepOnLand()
    {
        const names = [ 'bushesReferences', 'flowersReferencesModel', 'oakTreesReferencesModel', 'cherryTreesReferencesModel' ]

        for(const name of names)
        {
            const scene = this.game.resources[name].scene
            const margin = name === 'bushesReferences' ? 1.4 : 0

            for(const child of [...scene.children])
            {
                if(!this.game.terrain.islands.isOnLand(child.position) || this.game.terrain.islands.getPath(child.position.x, child.position.z, margin) > 0.5)
                    child.removeFromParent()
            }
        }
    }

    // Bushes and flowers of the new islands, copied from the ones of the landing
    scatterOnLand()
    {
        const islands = this.game.terrain.islands
        const rng = new alea('scatterOnLand')

        for(const [ name, density ] of [ [ 'bushesReferences', 0.022 ], [ 'flowersReferencesModel', 0.016 ] ])
        {
            const scene = this.game.resources[name].scene
            const templates = [...scene.children]

            for(const island of islands.allItems)
            {
                if(island.name === 'landing')
                    continue

                const count = Math.round(Math.PI * island.radius ** 2 * density)

                for(let i = 0; i < count; i++)
                {
                    const angle = rng() * Math.PI * 2
                    const radius = (0.45 + Math.sqrt(rng()) * 0.5) * island.radius
                    const x = island.position[0] + Math.cos(angle) * radius
                    const z = island.position[1] + Math.sin(angle) * radius

                    if(islands.getShoreDistance(x, z) < 2 || islands.getPath(x, z, 1.5) > 0)
                        continue

                    const reference = templates[Math.floor(rng() * templates.length)].clone()
                    reference.position.x = x
                    reference.position.z = z
                    reference.updateMatrix()
                    reference.updateMatrixWorld()
                    scene.add(reference)
                }
            }
        }
    }

    getTreesReferences(type, model)
    {
        // Trees of the original map only fit the first two islands
        const islands = this.game.terrain.islands.items
        const references = model.scene.children.filter(child => islands.some(island =>
            [ 'landing', 'projects' ].includes(island.name) &&
            this.game.terrain.islands.getPath(child.position.x, child.position.z, 1.5) === 0 &&
            (island.name !== 'landing' || child.position.x + child.position.z < 88) && // Not between the camera and the lobby
            Math.hypot(child.position.x - island.position[0], child.position.z - island.position[1]) < island.radius * 1.2
        ))

        for(const island of this.game.terrain.islands.allItems)
        {
            for(const tree of island.trees.filter(tree => tree.type === type))
            {
                const reference = new THREE.Object3D()
                reference.position.set(tree.position[0], 0, tree.position[1])
                reference.rotation.y = tree.position[0] * 1.7
                reference.updateMatrix()
                reference.updateMatrixWorld()
                references.push(reference)
            }
        }

        // Small ones on the floating islets
        if(type === 'cherry')
        {
            for(const islet of islets.filter(islet => islet.waterfall))
            {
                const reference = new THREE.Object3D()
                reference.position.set(islet.position[0] + (islet.kiosk ? 0.9 : - 0.5), islet.y + islet.radius * 0.18, islet.position[1] - (islet.kiosk ? 1.5 : 0.6))
                reference.rotation.y = islet.position[0]
                reference.scale.setScalar(islet.kiosk ? 0.42 : 0.55)
                reference.updateMatrix()
                reference.updateMatrixWorld()
                references.push(reference)
            }
        }

        return references
    }

    setPhysicalFloor()
    {
        this.game.objects.add(
            null,
            {
                type: 'fixed',
                friction: 0.25,
                restitution: 0,
                colliders: [
                    { shape: 'cuboid', parameters: [ 1000, 1, 1000 ], position: { x: 0, y: - 1.01, z: 0 }, category: 'floor' },
                ]
            }
        )
    }

    setTestKtx()
    {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(10, 10, 10),
            new THREE.MeshBasicNodeMaterial(),
        )
        mesh.material.outputNode = vec4(
            texture(this.game.resources.paletteTexture).rgb,
            1
        )
        mesh.position.copy(this.game.player.position)
        mesh.position.y += 2
        this.game.scene.add(mesh)
    }

    setTestShadow()
    {
        // Geometry
        const geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5)

        // Material
        const material = new THREE.MeshLambertNodeMaterial()
        material.castShadowNode = vec4(0, 0, 0, 1)

        // Mesh
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.y = 2
        mesh.receiveShadow = true
        mesh.castShadow = true
        this.game.scene.add(mesh)

        // // Receiver
        // const receiver = new THREE.Mesh(
        //     new THREE.PlaneGeometry(3, 3),
        //     new THREE.MeshLambertNodeMaterial()
        // )
        // receiver.rotation.x = - Math.PI * 0.5
        // receiver.position.y = 1
        // receiver.receiveShadow = true
        // receiver.castShadow = true
        // this.game.scene.add(receiver)
    }


    setTestMesh()
    {
        console.log(this.game.rendering.renderer.library)
        const testMesh = new THREE.Mesh(
            new THREE.SphereGeometry(1, 32, 32),
            new THREE.MeshBasicMaterial()
        )
        // console.log(testMesh.material.outputNode = vec4(1, 0, 0, 1))
        // testMesh.material.outputNode = Fn(() =>
        // {
        //     return vec4(1, 0, 0, 1)
        // })()
        // setTimeout(() =>
        // {

        //     testMesh.material.outputNode = Fn(() =>
        //     {
        //         return vec4(1, 1, 0, 1)
        //     })()
        //     testMesh.material.needsUpdate = true
        // }, 2000)
        // testMesh.receiveShadow = true
        testMesh.position.z = 3
        this.game.scene.add(testMesh)

        // const testMesh2 = new THREE.Mesh(
        //     new THREE.SphereGeometry(1, 32, 32),
        //     new MeshDefaultMaterial({
        //         colorNode: color(0xffffff),
        //         hasCoreShadows: true,
        //         hasDropShadows: true,
        //     })
        // )
        // testMesh2.receiveShadow = true
        // testMesh2.position.x = 3
        // this.game.scene.add(testMesh2)
    }

    setAxesHelper()
    {
        const axesHelper = new THREE.AxesHelper()
        axesHelper.position.y = 0.1
        this.game.scene.add(axesHelper)
    }

    setCollisionGroupsTest()
    {
        // // Left (object)
        // this.game.objects.add(
        //     {
        //         type: 'dynamic',
        //         position: { x: 4, y: 2, z: 0.1 },
        //         colliders: [ { shape: 'cuboid', parameters: [ 0.5, 0.5, 0.5 ], category: 'object' } ]
        //     }
        // )

        // Right (terrain)
        this.game.objects.add(
            null,
            {
                type: 'dynamic',
                position: { x: 4, y: 2, z: -1.1 },
                colliders: [ { shape: 'cuboid', parameters: [ 0.5, 0.5, 0.5 ], category: 'floor' } ]
            }
        )

        // // Top (bumper)
        // this.game.objects.add(
        //     {
        //         type: 'dynamic',
        //         position: { x: 4, y: 4, z: -0.5 },
        //         colliders: [ { shape: 'cuboid', parameters: [ 0.5, 0.5, 0.5 ], category: 'bumper' } ]
        //     }
        // )
    }

    // setNormalTest()
    // {
    //     const geometry = new THREE.IcosahedronGeometry(1, 2)

    //     const material = new THREE.MeshLambertNodeMaterial()

    //     material.normalNode = normalView
    //     // const newNormal = 
    //     // material.normalNode = vec3(0, 1, 0)

    //     // material.positionNode = Fn(() =>
    //     // {
    //     //     // materialNormal.assign(vec3(0, 1, 0))
    //     //     return positionGeometry
    //     // })()
    //     material.outputNode = vec4(transformedNormalWorld, 1)

    //     const mesh = new THREE.Mesh(geometry, material)
    //     mesh.position.y = 2

    //     this.game.scene.add(mesh)
    // }
}