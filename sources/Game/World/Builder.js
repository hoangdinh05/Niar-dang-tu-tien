import * as THREE from 'three/webgpu'
import { color, mix, texture, uniform, uv, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { createLantern, createRoof, merge } from '../Geometries/ArchitectureGeometries.js'

/**
 * Tools shared by everything that is built by code: materials, carved texts and merged buildings
 */
export class Builder
{
    constructor()
    {
        this.game = Game.getInstance()

        this.setNight()
        this.setMaterials()
    }

    // From 0 (day) to 1 (night), for the lanterns and the windows
    setNight()
    {
        this.night = uniform(0)

        const change = (isNight) =>
        {
            gsap.to(this.night, { value: isNight ? 1 : 0, duration: 4, overwrite: true })
        }

        this.game.dayCycles.events.on('night', change)
        change(this.game.dayCycles.intervalEvents.get('night').inInterval)
    }

    setMaterials()
    {
        const create = value => new MeshDefaultMaterial({ colorNode: color(value), hasWater: false })
        const createSnowy = (value, low = 0.45, high = 0.8) => new MeshDefaultMaterial({ colorNode: this.game.seasons.addSnow(color(value), low, high), hasWater: false })

        this.materials = {
            stone: create('#cfd8cf'),
            stoneDark: create('#9db3aa'),
            rock: createSnowy('#7fa39b'),
            moss: createSnowy('#3f9f7c'),
            wood: create('#c9452f'),
            woodDark: create('#7c3b2c'),
            wall: create('#f0e6cf'),
            roof: createSnowy('#1f8a78'),
            roofDark: createSnowy('#12605a'),
            gold: create('#e8b64c'),
            bronze: create('#4f8f7c'),
            jade: create('#5cc9a7'),
            jadeDark: create('#12605a'),
            smoke: create('#e4f4ee'),
            blossom: create('#ff9fb4'),
            paper: this.createLit('#f3dfae', '#ffb74d', 0, 1.7),
            lantern: this.createLit('#e2452f', '#ff6a30', 0.25, 1.9),
            goldLit: this.createLit('#e8b64c', '#ffcf73', 0.1, 1, 0.65),
            glow: this.game.materials.createEmissiveGradient('emissiveIslandsRadialGradient', '#d8fff2', '#27e0ae', 1.8),
            fire: this.game.materials.getFromName('emissiveOrangeRadialGradient'),
        }
    }

    // Lit by itself, more at night
    createLit(base, light, day, night, nightRatio = 1)
    {
        const material = new MeshDefaultMaterial({ colorNode: color(base), hasWater: false })
        const litOutput = material.outputNode
        const ratio = mix(day, nightRatio, this.night)
        material.outputNode = vec4(mix(litOutput.rgb, color(light).mul(mix(1, night, this.night)), ratio), litOutput.a)

        return material
    }

    addMesh(group, geometry, material, x = 0, y = 0, z = 0)
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(x, y, z)
        group.add(mesh)

        return mesh
    }

    addBox(group, material, size, position)
    {
        return this.addMesh(group, new THREE.BoxGeometry(...size), material, ...position)
    }

    addRoof(group, parameters, x, y, z)
    {
        const { tiles, ridges } = createRoof(parameters)
        this.addMesh(group, tiles, this.materials.roof, x, y, z)
        this.addMesh(group, ridges, this.materials.roofDark, x, y, z)
    }

    addLantern(group, x, y, z, scale = 1)
    {
        const { paper, metal } = createLantern(scale)
        this.addMesh(group, paper, this.materials.lantern, x, y, z)
        this.addMesh(group, metal, this.materials.gold, x, y, z)
    }

    // Stone fence between two points [ x, z ]
    addRailing(group, from, to, y, height = 0.75)
    {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1])
        const count = Math.max(1, Math.round(length / 1.4))
        const rotation = Math.atan2(- (to[1] - from[1]), to[0] - from[0])
        const middle = [ (from[0] + to[0]) * 0.5, (from[1] + to[1]) * 0.5 ]

        for(let i = 0; i <= count; i++)
        {
            const x = from[0] + (to[0] - from[0]) * i / count
            const z = from[1] + (to[1] - from[1]) * i / count
            this.addBox(group, this.materials.stone, [ 0.2, height, 0.2 ], [ x, y + height * 0.5, z ])
            this.addMesh(group, new THREE.SphereGeometry(0.14, 7, 5), this.materials.stone, x, y + height + 0.08, z)
        }

        this.addBox(group, this.materials.stone, [ length, 0.12, 0.13 ], [ middle[0], y + height * 0.82, middle[1] ]).rotation.y = rotation
        this.addBox(group, this.materials.stoneDark, [ length, height * 0.36, 0.08 ], [ middle[0], y + height * 0.36, middle[1] ]).rotation.y = rotation
    }

    // Carved text, the plane looks toward positive x. The ink stays readable at night and in the shadows
    addText(group, lines, { width, height, position, background = '#f0e6cf', ink = '#12625a', size = 0.42, light = 0.6 })
    {
        const density = 128
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(width * density)
        canvas.height = Math.round(height * density)

        const context = canvas.getContext('2d')
        context.fillStyle = '#000000'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.fillStyle = '#ffffff'
        context.textAlign = 'center'
        context.textBaseline = 'middle'

        // Reduce until everything fits
        let fontSize = size * density
        const setFont = () => { context.font = `700 ${fontSize}px "Charm"` }
        setFont()

        while(fontSize > 10 && (lines.some(line => context.measureText(line).width > canvas.width * 0.88) || fontSize * 1.4 * lines.length > canvas.height))
        {
            fontSize -= 2
            setFont()
        }

        for(let i = 0; i < lines.length; i++)
            context.fillText(lines[i], canvas.width * 0.5, canvas.height * 0.5 + (i - (lines.length - 1) * 0.5) * fontSize * 1.4)

        const textTexture = new THREE.CanvasTexture(canvas)
        textTexture.anisotropy = 4

        const mask = texture(textTexture, uv()).r
        const material = new MeshDefaultMaterial({
            colorNode: mix(color(background), color(ink), mask),
            hasWater: false
        })
        const litOutput = material.outputNode
        material.outputNode = vec4(mix(litOutput.rgb, color(ink), mask.mul(light)), litOutput.a)

        const mesh = this.addMesh(group, new THREE.PlaneGeometry(width, height), material, ...position)
        mesh.rotation.y = Math.PI * 0.5

        return mesh
    }

    // One mesh per material, whatever the number of pieces. Meshes with "userData.alone" are kept as they are
    merge(group)
    {
        const lists = new Map()
        const alone = []

        group.updateMatrixWorld(true)
        const inverse = group.matrixWorld.clone().invert()

        group.traverse((child) =>
        {
            if(!child.isMesh)
                return

            if(child.userData.alone)
            {
                alone.push(child)
                return
            }

            if(!lists.has(child.material))
                lists.set(child.material, [])

            lists.get(child.material).push(child.geometry.clone().applyMatrix4(inverse.clone().multiply(child.matrixWorld)))
        })

        const merged = new THREE.Group()

        for(const [ material, geometries ] of lists)
            merged.add(new THREE.Mesh(merge(geometries), material))

        for(const mesh of alone)
            merged.add(mesh)

        return merged
    }

    getRotation(direction)
    {
        return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(- direction[1], direction[0]))
    }

    // "direction" is where the front (local positive x) looks
    place(group, position, direction, colliders = [])
    {
        const model = this.merge(group)

        if(colliders.length)
        {
            this.game.objects.add(
                {
                    model,
                    updateMaterials: false,
                },
                {
                    type: 'fixed',
                    position: new THREE.Vector3(position[0], 0, position[1]),
                    rotation: this.getRotation(direction),
                    friction: 0.2,
                    colliders,
                }
            )
        }
        else
        {
            model.position.set(position[0], 0, position[1])
            model.quaternion.copy(this.getRotation(direction))
            this.setShadows(model)
            this.game.scene.add(model)
        }

        return model
    }

    setShadows(object)
    {
        object.traverse((child) =>
        {
            if(child.isMesh)
            {
                child.castShadow = true
                child.receiveShadow = true
            }
        })
    }
}
