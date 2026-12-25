import * as THREE from 'three/webgpu'
import { atan, color, Fn, mix, positionGeometry, smoothstep, step, texture, uniform, uv, vec2, vec4 } from 'three/tsl'
import { clamp } from 'three/src/math/MathUtils.js'
import { Game } from '../Game.js'
import { Track } from '../Tracks.js'
import { Trails } from '../Trails.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { lights as demonicLights } from '../../data/alignment.js'

// Light of the sword, unlocked with achievements (names are the ones of the rewards in index.html)
const lights = {
    jade:    { edge: '#27e0ae', trail: [ '#ffffff', '#5dffd0', '#00584f' ] },
    azure:   { edge: '#3fa9ff', trail: [ '#ffffff', '#6ec1ff', '#083a78' ] },
    gold:    { edge: '#ffb61f', trail: [ '#ffffff', '#ffd25a', '#7a4300' ] },
    crimson: { edge: '#ff3d3d', trail: [ '#ffffff', '#ff6a5a', '#6e0a18' ] },
    violet:  { edge: '#a24dff', trail: [ '#ffffff', '#c08aff', '#38107a' ] },
    divine:  { edge: '#ffe9a8', flame: '#ffa41f', trail: [ '#ffffff', '#fff0b8', '#b06a1e' ] },
    ink:     { edge: '#1c2529', trail: [ '#9fb2b6', '#33424a', '#05090b' ] },
}

/**
 * Placeholder of the player riding a flying sword, made of basic shapes
 * Forward is positive x, like the physical vehicle it follows
 */
export class SwordRider
{
    constructor()
    {
        this.game = Game.getInstance()

        this.time = 0
        this.lean = 0
        this.pitch = 0
        this.boost = 0
        this.speedRatio = 0
        this.chains = []

        this.setMaterials()
        this.setGroups()
        this.setSword()
        this.setRider()
        this.setTrails()
        this.setAura()
        this.setSwordQi()
        this.setLight()
        this.setScreenPosition()

        this.container.traverse((child) =>
        {
            if(child.isMesh)
            {
                child.castShadow = child.material instanceof MeshDefaultMaterial
                child.receiveShadow = true
            }
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 8)
    }

    setMaterials()
    {
        const create = (value, demonicValue = value) => new MeshDefaultMaterial({
            colorNode: mix(color(value), color(demonicValue), this.game.alignment.strength),
            hasLightBounce: false,
            hasWater: false,
        })

        this.materials = {
            robe: create('#f3f1e6', '#262031'),
            jade: create('#2fa58e', '#c4283f'),
            jadeDark: create('#12625a', '#640f28'),
            gold: create('#e8b64c'),
            red: create('#d8402f', '#ff3347'),
            skin: create('#ffcfae'),
            hair: create('#1d2430', '#0d0a12'),
            steel: create('#d5efe8', '#5b4f70'),
        }

        this.lightColor = uniform(color(lights.jade.edge))
        this.materials.glow = new THREE.MeshBasicNodeMaterial()
        this.materials.glow.outputNode = Fn(() => vec4(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, this.lightColor.mul(2.2)), 1))()
        this.materials.glow.fog = false
    }

    setGroups()
    {
        // Follows the physics
        this.container = new THREE.Group()
        this.game.scene.add(this.container)

        // Floating and leaning, on top of the physics
        this.floating = new THREE.Group()
        this.container.add(this.floating)
    }

    addMesh(parent, geometry, material, position = [ 0, 0, 0 ], rotation = [ 0, 0, 0 ])
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(...position)
        mesh.rotation.set(...rotation)
        parent.add(mesh)

        return mesh
    }

    // Segments following each other, for what the wind should move
    addChain(parent, material, { position, count, length, width, taper = 0, hang = 0, amplitude = 0.2 })
    {
        const chain = { segments: [], hang, amplitude, offset: this.chains.length * 1.7 }
        let segmentParent = parent

        for(let i = 0; i < count; i++)
        {
            const segment = new THREE.Group()
            
            if(i === 0)
                segment.position.set(...position)
            else
                segment.position.x = - length

            const segmentWidth = width * (1 - taper * i / count)
            this.addMesh(segment, new THREE.BoxGeometry(length * 1.08, 0.035, segmentWidth), material, [ - length * 0.5, 0, 0 ])

            segmentParent.add(segment)
            segmentParent = segment
            chain.segments.push(segment)
        }

        this.chains.push(chain)

        return chain
    }

    setSword()
    {
        this.sword = new THREE.Group()
        this.floating.add(this.sword)

        // Blade
        const shape = new THREE.Shape()
        shape.moveTo(- 1.15, - 0.34)
        shape.lineTo(1.75, - 0.29)
        shape.lineTo(2.6, 0)
        shape.lineTo(1.75, 0.29)
        shape.lineTo(- 1.15, 0.34)
        shape.closePath()

        const bladeGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 1 })
        bladeGeometry.rotateX(Math.PI * 0.5)
        this.addMesh(this.sword, bladeGeometry, this.materials.steel)

        // Glowing groove
        this.addMesh(this.sword, new THREE.BoxGeometry(3.1, 0.03, 0.1), this.materials.glow, [ 0.4, 0.035, 0 ])
        this.addMesh(this.sword, new THREE.BoxGeometry(3.1, 0.03, 0.1), this.materials.glow, [ 0.4, - 0.075, 0 ])

        // Guard, handle and pommel
        this.addMesh(this.sword, new THREE.BoxGeometry(0.16, 0.16, 1.1), this.materials.gold, [ - 1.25, - 0.02, 0 ])
        this.addMesh(this.sword, new THREE.OctahedronGeometry(0.15), this.materials.jade, [ - 1.25, 0.06, 0 ])
        this.addMesh(this.sword, new THREE.CylinderGeometry(0.075, 0.075, 0.65, 8), this.materials.jadeDark, [ - 1.62, - 0.02, 0 ], [ 0, 0, Math.PI * 0.5 ])
        this.addMesh(this.sword, new THREE.OctahedronGeometry(0.13), this.materials.gold, [ - 2, - 0.02, 0 ])

        // Tassel
        this.addChain(this.sword, this.materials.red, { position: [ - 2.05, - 0.02, 0 ], count: 4, length: 0.2, width: 0.12, hang: 0.12, amplitude: 0.22 })
    }

    setRider()
    {
        this.rider = new THREE.Group()
        this.rider.position.set(- 0.1, 0.03, 0)
        this.floating.add(this.rider)

        // Standing sideways, looking forward
        const stance = 0.65
        this.body = new THREE.Group()
        this.body.rotation.y = - stance
        this.rider.add(this.body)

        // Shoes
        this.addMesh(this.body, new THREE.BoxGeometry(0.34, 0.12, 0.17), this.materials.hair, [ 0.1, 0.06, - 0.16 ])
        this.addMesh(this.body, new THREE.BoxGeometry(0.34, 0.12, 0.17), this.materials.hair, [ 0.04, 0.06, 0.16 ])

        // Robe
        this.addMesh(this.body, new THREE.CylinderGeometry(0.22, 0.43, 0.72, 9), this.materials.robe, [ 0, 0.47, 0 ])
        this.addMesh(this.body, new THREE.CylinderGeometry(0.435, 0.455, 0.09, 9), this.materials.jade, [ 0, 0.14, 0 ])
        this.addMesh(this.body, new THREE.BoxGeometry(0.06, 0.62, 0.16), this.materials.jade, [ 0.335, 0.45, 0 ], [ 0, 0, 0.28 ])
        this.addMesh(this.body, new THREE.CylinderGeometry(0.29, 0.24, 0.42, 9), this.materials.robe, [ 0, 1.02, 0 ])
        this.addMesh(this.body, new THREE.CylinderGeometry(0.255, 0.255, 0.1, 9), this.materials.jadeDark, [ 0, 0.83, 0 ])
        this.addMesh(this.body, new THREE.OctahedronGeometry(0.075), this.materials.gold, [ 0.26, 0.83, 0 ])

        // Collar
        this.addMesh(this.body, new THREE.BoxGeometry(0.05, 0.36, 0.08), this.materials.jade, [ 0.255, 1.06, - 0.07 ], [ 0.42, 0, 0 ])
        this.addMesh(this.body, new THREE.BoxGeometry(0.05, 0.36, 0.08), this.materials.jade, [ 0.26, 1.06, 0.07 ], [ - 0.42, 0, 0 ])

        // Arms, one pointing the way and the other behind the back
        const addArm = (position, rotation) =>
        {
            const arm = new THREE.Group()
            arm.position.set(...position)
            arm.rotation.set(...rotation)
            this.body.add(arm)

            this.addMesh(arm, new THREE.CylinderGeometry(0.09, 0.19, 0.56, 8), this.materials.robe, [ 0, - 0.26, 0 ])
            this.addMesh(arm, new THREE.CylinderGeometry(0.192, 0.2, 0.06, 8), this.materials.jade, [ 0, - 0.53, 0 ])
            this.addMesh(arm, new THREE.SphereGeometry(0.085, 8, 6), this.materials.skin, [ 0, - 0.6, 0 ])

            return arm
        }
        this.frontArm = addArm([ 0.05, 1.16, - 0.26 ], [ 0.75, 0, 0.95 ])
        this.backArm = addArm([ - 0.04, 1.16, 0.26 ], [ - 0.35, 0, - 0.6 ])

        // Two fingers, the gesture guiding the sword
        this.addMesh(this.frontArm, new THREE.BoxGeometry(0.04, 0.17, 0.06), this.materials.skin, [ 0, - 0.72, 0 ])

        // Head
        this.head = new THREE.Group()
        this.head.position.y = 1.52
        this.head.rotation.y = stance * 0.85
        this.body.add(this.head)

        this.addMesh(this.head, new THREE.SphereGeometry(0.35, 14, 10), this.materials.skin)
        this.addMesh(this.head, new THREE.SphereGeometry(0.385, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), this.materials.hair, [ - 0.035, 0.03, 0 ], [ 0, 0, 0.42 ])
        this.addMesh(this.head, new THREE.BoxGeometry(0.03, 0.09, 0.055), this.materials.hair, [ 0.335, - 0.03, - 0.12 ])
        this.addMesh(this.head, new THREE.BoxGeometry(0.03, 0.09, 0.055), this.materials.hair, [ 0.335, - 0.03, 0.12 ])

        // Bun and hairpin
        this.addMesh(this.head, new THREE.SphereGeometry(0.15, 10, 8), this.materials.hair, [ - 0.08, 0.46, 0 ])
        this.addMesh(this.head, new THREE.CylinderGeometry(0.11, 0.13, 0.08, 8), this.materials.gold, [ - 0.08, 0.37, 0 ])
        this.addMesh(this.head, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), this.materials.gold, [ - 0.08, 0.45, 0 ], [ Math.PI * 0.5, 0, 0 ])

        // Hair, ribbons and sash
        this.addChain(this.head, this.materials.hair, { position: [ - 0.28, 0.08, 0 ], count: 5, length: 0.2, width: 0.42, taper: 0.7, hang: 0.24, amplitude: 0.13 })
        this.addChain(this.head, this.materials.red, { position: [ - 0.18, 0.4, - 0.07 ], count: 6, length: 0.17, width: 0.07, hang: 0.1, amplitude: 0.24 })
        this.addChain(this.head, this.materials.red, { position: [ - 0.18, 0.4, 0.07 ], count: 6, length: 0.17, width: 0.07, hang: 0.13, amplitude: 0.24 })
        this.addChain(this.body, this.materials.jade, { position: [ - 0.22, 0.8, 0 ], count: 5, length: 0.21, width: 0.26, hang: 0.17, amplitude: 0.17 })
    }

    setTrails()
    {
        // Light behind the sword when boosting
        this.trails = {}
        this.trails.instance = new Trails({
            colors: [ '#ffffff', '#5dffd0', '#00584f' ],
            emissive: 1.8,
            taper: 0.95
        })
        this.trails.items = []

        // The outer ones come with the higher realms
        for(const z of [ - 0.3, 0.3, - 0.95, 0.95 ])
        {
            const reference = new THREE.Object3D()
            reference.position.set(- 1.1, 0, z)
            this.sword.add(reference)

            this.trails.items.push({ reference, trail: this.trails.instance.create(), isOuter: Math.abs(z) > 0.5 })
        }

        // Print left in the clouds
        this.wake = this.game.tracks.add(new Track(1.9, 'g'))
    }

    // The one chosen in the achievements, otherwise the one of the realm
    getLight()
    {
        const { rewards } = this.game.achievements
        const name = rewards.current === rewards.default ? this.game.cultivation.stage.light : rewards.current.name

        if(rewards.current === rewards.default && this.game.alignment.isDemonic)
            return demonicLights[name] ?? demonicLights.jade

        return lights[name] ?? lights.jade
    }

    setLight()
    {
        const update = () =>
        {
            const light = this.getLight()

            this.lightColor.value.set(light.edge)
            this.qi.color.value.set(light.flame ?? light.edge)
            this.trails.instance.setColors(light.trail)
            this.trails.instance.thickness.value = 1 + this.game.cultivation.realm * 0.14
        }

        update()
        this.game.achievements.events.on('rewardActiveChange', update)
        this.game.alignment.events.on('change', update)
        this.game.cultivation.events.on('change', () =>
        {
            update()
            this.updateAura()
        })
    }

    // Grows with the realm: halo, golden core, then swords turning around the rider
    setAura()
    {
        this.aura = new THREE.Group()
        this.aura.position.y = 0.05
        this.floating.add(this.aura)

        // Halo under the feet
        this.aura.halo = new THREE.Group()
        this.addMesh(this.aura.halo, new THREE.TorusGeometry(1.25, 0.03, 4, 48).rotateX(Math.PI * 0.5), this.materials.glow)
        this.addMesh(this.aura.halo, new THREE.TorusGeometry(1.05, 0.015, 4, 48).rotateX(Math.PI * 0.5), this.materials.glow)
        for(let i = 0; i < 8; i++)
        {
            const angle = i / 8 * Math.PI * 2
            this.addMesh(this.aura.halo, new THREE.OctahedronGeometry(0.07), this.materials.glow, [ Math.cos(angle) * 1.15, 0, Math.sin(angle) * 1.15 ])
        }
        this.aura.add(this.aura.halo)

        // Golden core
        this.aura.core = new THREE.Group()
        this.addMesh(this.aura.core, new THREE.IcosahedronGeometry(0.15, 1), this.materials.gold)
        this.addMesh(this.aura.core, new THREE.TorusGeometry(0.25, 0.018, 4, 24).rotateX(1), this.materials.glow)
        this.aura.add(this.aura.core)

        // Swords
        const blade = new THREE.ConeGeometry(0.075, 0.75, 4).scale(1, 1, 0.35)
        this.aura.swords = []
        for(let i = 0; i < 8; i++)
        {
            const sword = new THREE.Group()
            this.addMesh(sword, blade, this.materials.glow, [ 0, 0.3, 0 ])
            this.addMesh(sword, new THREE.BoxGeometry(0.26, 0.05, 0.07), this.materials.gold, [ 0, - 0.08, 0 ])
            this.addMesh(sword, new THREE.BoxGeometry(0.05, 0.2, 0.05), this.materials.jadeDark, [ 0, - 0.2, 0 ])
            this.aura.swords.push(sword)
            this.aura.add(sword)
        }

        this.updateAura()
    }

    updateAura()
    {
        const { realm } = this.game.cultivation
        this.aura.swordsCount = [ 0, 0, 0, 3, 8 ][realm] ?? 0
        this.aura.halo.visible = realm >= 1
        this.aura.core.visible = realm >= 2
        this.aura.swords.forEach((sword, index) => { sword.visible = index < this.aura.swordsCount })
    }

    // "Kiếm khí": flames behind the sword when boosting, longer with the realm, and a crescent in front of it for the last ones
    setSwordQi()
    {
        this.qi = { group: new THREE.Group(), strength: uniform(0), color: uniform(color('#ffffff')) }
        this.qi.group.position.set(- 0.5, 0, 0)
        this.qi.group.visible = false
        this.sword.add(this.qi.group)

        const { strength } = this.qi
        const time = this.game.ticker.elapsedScaledUniform

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        material.fog = false
        material.outputNode = Fn(() =>
        {
            const progress = uv().x // From the end of the flames to the sword
            const across = uv().y.sub(0.5).abs().mul(2)
            const noise = texture(this.game.noises.perlin, vec2(progress.mul(0.55).add(time.mul(0.85)), uv().y.mul(0.7))).r.sub(0.5)
            const width = progress.pow(0.75).mul(smoothstep(1, 0.86, progress).mul(0.45).add(0.55)).mul(0.66)
            const flame = width.add(noise.mul(0.62)).sub(progress.oneMinus().pow(3).mul(0.3)).sub(across)

            // Flat steps, like ink
            const alpha = step(0, flame).mul(0.55).add(step(0.16, flame).mul(0.45))
            const finalColor = mix(this.qi.color, vec4(1).rgb, step(0.5, flame).mul(0.85)).mul(1.3)

            return vec4(finalColor, alpha.mul(smoothstep(0, 0.3, progress)).mul(strength))
        })()

        const geometry = new THREE.PlaneGeometry(1, 1).translate(- 0.5, 0, 0)
        for(const [ rotation, width ] of [ [ - Math.PI * 0.5, 1 ], [ 0, 0.55 ] ])
        {
            const mesh = new THREE.Mesh(geometry, material)
            mesh.rotation.x = rotation
            mesh.scale.y = width
            mesh.renderOrder = 2
            this.qi.group.add(mesh)
        }

        // Crescent
        const crescentMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        crescentMaterial.fog = false
        crescentMaterial.outputNode = Fn(() =>
        {
            const angle = atan(positionGeometry.y, positionGeometry.x).abs().div(1.25)
            const radius = positionGeometry.xy.length().sub(1.7).div(0.55)
            const thickness = angle.oneMinus().max(0).pow(0.7)
            const alpha = step(radius.oneMinus(), thickness) // Thin toward the ends
            return vec4(mix(this.qi.color, vec4(1).rgb, step(0.72, radius)).mul(1.5), alpha.mul(strength).mul(0.85))
        })()
        this.qi.crescent = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.25, 32, 1, - 1.25, 2.5), crescentMaterial)
        this.qi.crescent.rotation.x = - Math.PI * 0.5
        this.qi.crescent.position.x = 1.1
        this.qi.crescent.renderOrder = 2
        this.sword.add(this.qi.crescent)
    }

    updateSwordQi()
    {
        const { realm } = this.game.cultivation
        const strength = this.boost * this.speedRatio
        const isVisible = strength > 0.03

        this.qi.group.visible = isVisible
        this.qi.crescent.visible = isVisible && realm >= 3

        if(!isVisible)
            return

        this.qi.strength.value = strength
        this.qi.group.scale.set((4.2 + realm * 1.7) * strength, 1, 1.7 + realm * 0.4)
        this.qi.group.scale.y = this.qi.group.scale.z
        this.qi.crescent.scale.setScalar(0.9 + realm * 0.08 + Math.sin(this.time * 22) * 0.025)
    }

    setScreenPosition()
    {
        this.screenPosition = new THREE.Vector2(0, 0)
    }

    update()
    {
        const physicalVehicle = this.game.physicalVehicle
        const player = this.game.player
        const delta = this.game.ticker.deltaScaled
        const ease = (current, target, speed) => current + (target - current) * (1 - Math.exp(- speed * delta))

        this.time += delta

        // Values
        this.speedRatio = ease(this.speedRatio, clamp(physicalVehicle.xzSpeed / 20, 0, 1), 6)
        this.boost = ease(this.boost, player.boosting && player.accelerating > 0 ? 1 : 0, 5)
        this.lean = ease(this.lean, player.steering * (0.12 + this.speedRatio * 0.4), 5)
        this.pitch = ease(this.pitch, player.accelerating * (0.05 + this.boost * 0.05) - player.braking * 0.12, 4)

        // Follow the physics
        this.container.position.copy(physicalVehicle.position)
        this.container.quaternion.copy(physicalVehicle.quaternion)

        // Float and lean
        this.floating.position.y = - 0.42 + Math.sin(this.time * 2.1) * 0.06
        this.floating.rotation.x = - this.lean + Math.sin(this.time * 1.3) * 0.025
        this.floating.rotation.z = this.pitch

        // The rider balances: bends forward with speed, stands straighter than the sword in turns
        this.rider.rotation.x = this.lean * 0.35
        this.rider.rotation.z = - this.speedRatio * 0.14 - this.boost * 0.12 - this.pitch
        this.frontArm.rotation.z = 0.95 + this.boost * 0.45 + Math.sin(this.time * 2.1) * 0.03
        this.head.rotation.x = this.lean * 0.25

        // Fabric and hair: hanging when still, flying behind with speed
        for(const chain of this.chains)
        {
            const flying = clamp(this.speedRatio * 1.6, 0, 1)
            const frequency = 2.5 + flying * 7

            for(let i = 0; i < chain.segments.length; i++)
            {
                const segment = chain.segments[i]
                const wave = Math.sin(this.time * frequency - i * 0.9 + chain.offset)
                const base = i === 0 ? 0.75 : chain.hang

                segment.rotation.z = base * (1 - flying * 0.85) + wave * chain.amplitude * (0.35 + flying * 0.65)
                segment.rotation.y = Math.cos(this.time * frequency * 0.6 - i * 0.7 + chain.offset) * chain.amplitude * 0.5 + this.lean * 0.2
            }
        }

        // Aura
        this.aura.halo.rotation.y = this.time * 0.5
        this.aura.core.position.set(Math.cos(this.time * 1.7) * 0.85, 1.3 + Math.sin(this.time * 2.3) * 0.2, Math.sin(this.time * 1.7) * 0.85)
        this.aura.core.rotation.y = this.time * 2

        for(let i = 0; i < this.aura.swordsCount; i++)
        {
            const angle = this.time * 0.8 + i / this.aura.swordsCount * Math.PI * 2
            const sword = this.aura.swords[i]
            sword.position.set(Math.cos(angle) * 1.45, 1.05 + Math.sin(this.time * 1.8 + i * 1.3) * 0.12, Math.sin(angle) * 1.45)
            sword.rotation.set(0, - angle, - 0.25)
        }

        // Trails
        for(const item of this.trails.items)
        {
            item.reference.getWorldPosition(item.trail.position)
            item.trail.alpha = item.isOuter ? (this.game.cultivation.realm >= 2 ? this.boost * 0.7 : 0) : Math.max(this.boost, clamp(this.speedRatio * 2 - 0.4, 0, 0.35))
        }

        this.updateSwordQi()

        // Wake
        this.wake.update(physicalVehicle.position, physicalVehicle.position.y < 1.5)

        // Screen position (foliage in front of the player fades)
        const vector = new THREE.Vector3().copy(physicalVehicle.position)
        vector.project(this.game.view.camera)

        this.screenPosition.x = vector.x * 0.5 + 0.5
        this.screenPosition.y = vector.y * - 0.5 + 0.5
    }
}
