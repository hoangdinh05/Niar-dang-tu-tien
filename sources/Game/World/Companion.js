import * as THREE from 'three/webgpu'
import { attribute, float, Fn, instanceIndex, mix, positionGeometry, positionLocal, sin, uniform, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { merge } from '../Geometries/ArchitectureGeometries.js'
import { smallestAngle } from '../utilities/maths.js'

const maxTails = 9

/**
 * Spirit fox flying next to the sword. Two more tails with each realm, nine at the last one
 * Forward is positive x, like the sword
 */
export class Companion
{
    constructor()
    {
        this.game = Game.getInstance()

        this.time = 0
        this.idle = 0
        this.spin = 0
        this.angle = 0
        this.position = new THREE.Vector3()
        this.velocity = new THREE.Vector3()
        this.target = new THREE.Vector3()
        this.flying = uniform(0)

        this.setModel()
        this.updateTails()
        this.reset()

        this.game.cultivation.events.on('change', () =>
        {
            this.updateTails()
            this.spin = 1
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 9)
    }

    // One geometry, with the colors of both paths in the vertices
    createGeometry(parts)
    {
        const geometries = parts.map(([ geometry ]) => merge([ geometry ]))
        const geometry = merge(geometries.map(_geometry => _geometry.clone()))

        for(const [ name, index ] of [ [ 'tint', 1 ], [ 'tintDemonic', 2 ] ])
        {
            const colors = []
            parts.forEach((part, partIndex) =>
            {
                const { r, g, b } = new THREE.Color(part[index])
                for(let i = 0; i < geometries[partIndex].attributes.position.count; i++)
                    colors.push(r, g, b)
            })
            geometry.setAttribute(name, new THREE.Float32BufferAttribute(colors, 3))
        }

        return geometry
    }

    createMaterial()
    {
        return new MeshDefaultMaterial({
            colorNode: mix(attribute('tint', 'vec3'), attribute('tintDemonic', 'vec3'), this.game.alignment.strength),
            hasWater: false,
            hasLightBounce: false,
        })
    }

    setModel()
    {
        const fur = [ '#ffffff', '#2b2436' ]
        const jade = [ '#35c2a2', '#ff3b50' ]
        const dark = [ '#1d2430', '#ffd24a' ]
        const gold = [ '#e8b64c', '#c9a24a' ]

        this.model = new THREE.Group()
        this.model.rotation.reorder('YZX')
        this.model.scale.setScalar(0.92)
        this.game.scene.add(this.model)

        // Body
        const parts = [
            [ new THREE.SphereGeometry(1, 12, 8).scale(0.4, 0.21, 0.2), ...fur ],
            [ new THREE.SphereGeometry(1, 10, 8).scale(0.2, 0.22, 0.2).translate(0.26, 0.04, 0), ...fur ],
            [ new THREE.TorusGeometry(0.17, 0.035, 5, 14).rotateY(Math.PI * 0.5).rotateZ(- 0.5).translate(0.38, 0.13, 0), ...jade ],
            [ new THREE.OctahedronGeometry(0.06).translate(0.47, - 0.04, 0), ...gold ],
        ]

        // Legs, running in the air
        for(const side of [ - 1, 1 ])
        {
            parts.push([ new THREE.CylinderGeometry(0.06, 0.045, 0.34, 6).rotateZ(1.05).translate(0.45, - 0.17, side * 0.11), ...fur ])
            parts.push([ new THREE.SphereGeometry(0.06, 6, 5).translate(0.6, - 0.25, side * 0.11), ...jade ])
            parts.push([ new THREE.CylinderGeometry(0.045, 0.07, 0.36, 6).rotateZ(- 1.05).translate(- 0.42, - 0.16, side * 0.11), ...fur ])
            parts.push([ new THREE.SphereGeometry(0.06, 6, 5).translate(- 0.58, - 0.25, side * 0.11), ...jade ])
        }
        this.body = new THREE.Mesh(this.createGeometry(parts), this.createMaterial())

        // Head
        const headParts = [
            [ new THREE.SphereGeometry(0.235, 12, 9), ...fur ],
            [ new THREE.ConeGeometry(0.125, 0.26, 8).rotateZ(- Math.PI * 0.5).translate(0.27, - 0.05, 0), ...fur ],
            [ new THREE.SphereGeometry(0.035, 6, 5).translate(0.4, - 0.045, 0), '#1d2430', '#08060c' ],
            [ new THREE.OctahedronGeometry(0.055).scale(0.5, 1.4, 0.8).translate(0.2, 0.13, 0), ...jade ],
        ]
        for(const side of [ - 1, 1 ])
        {
            headParts.push([ new THREE.ConeGeometry(0.1, 0.34, 4).scale(0.6, 1, 1).rotateX(side * 0.28).translate(- 0.05, 0.3, side * 0.14), ...fur ])
            headParts.push([ new THREE.ConeGeometry(0.055, 0.2, 4).scale(0.6, 1, 1).rotateX(side * 0.28).translate(0.0, 0.28, side * 0.14), ...jade ])
            headParts.push([ new THREE.SphereGeometry(0.036, 6, 5).scale(0.6, 1.3, 1).translate(0.205, 0.02, side * 0.1), ...dark ])
        }
        this.head = new THREE.Mesh(this.createGeometry(headParts), this.createMaterial())
        this.head.position.set(0.47, 0.25, 0)

        // Tails: thin, wide, then a colored tip
        const length = 1.05
        const profile = [ [ 0, 0.035 ], [ 0.3, 0.085 ], [ 0.68, 0.135 ], [ 0.86, 0.1 ] ]
        const lathe = points => new THREE.LatheGeometry(points.map(([ x, radius ]) => new THREE.Vector2(radius, x * length)), 8).rotateZ(Math.PI * 0.5)
        const tailGeometry = this.createGeometry([
            [ lathe(profile.slice(0, 3)), ...fur ],
            [ lathe([ profile[2], profile[3], [ 1, 0.001 ] ]), ...jade ],
        ])

        const tailMaterial = this.createMaterial()
        tailMaterial.positionNode = Fn(() =>
        {
            const time = this.game.ticker.elapsedScaledUniform
            const progress = positionGeometry.x.negate().div(length)
            const phase = time.mul(mix(float(2.2), float(6), this.flying)).sub(progress.mul(2.4)).add(float(instanceIndex).mul(0.8))
            const strength = progress.pow(1.6).mul(0.17)
            return positionLocal.add(vec3(0, sin(phase).mul(strength), sin(phase.mul(0.7).add(1)).mul(strength)))
        })()

        this.tails = new THREE.InstancedMesh(tailGeometry, tailMaterial, maxTails)
        this.tails.frustumCulled = false
        this.tails.position.set(- 0.34, 0.05, 0)

        this.model.add(this.body, this.head, this.tails)

        for(const mesh of this.model.children)
        {
            mesh.castShadow = true
            mesh.receiveShadow = true
        }
    }

    // Opened like a fan
    updateTails()
    {
        const count = Math.min(maxTails, 1 + this.game.cultivation.realm * 2)
        const dummy = new THREE.Object3D()
        dummy.rotation.reorder('YZX')

        for(let i = 0; i < count; i++)
        {
            const ratio = count === 1 ? 0 : i / (count - 1) * 2 - 1 // From one side to the other
            const spread = Math.min(1.15, 0.3 + count * 0.1)
            dummy.rotation.set(0, ratio * spread, - 0.75 + Math.abs(ratio) * 0.45)
            dummy.scale.setScalar(count === 1 ? 1.15 : 1 - Math.abs(ratio) * 0.12)
            dummy.updateMatrix()
            this.tails.setMatrixAt(i, dummy.matrix)
        }

        this.tails.count = count
        this.tails.instanceMatrix.needsUpdate = true
    }

    // Beside the rider, turning around when nothing happens
    updateTarget()
    {
        const { position, forward, xzSpeed } = this.game.physicalVehicle
        const heading = Math.atan2(forward.z, forward.x)
        const boost = this.game.world.swordRider.boost

        this.idle = xzSpeed > 1 || this.game.reveal.step < 2 ? 0 : this.idle + this.game.ticker.deltaScaled

        let angle = heading + 2.05 + boost * 0.35
        let radius = 1.75
        if(this.idle > 5)
        {
            angle += (this.idle - 5) * 0.55
            radius += Math.min(1, (this.idle - 5) * 0.2) * 0.5
        }

        this.target.set(
            position.x + Math.cos(angle) * radius,
            position.y + 0.55 + Math.sin(this.time * 1.7) * 0.14,
            position.z + Math.sin(angle) * radius
        )

        return heading
    }

    reset()
    {
        this.angle = this.updateTarget()
        this.position.copy(this.target)
        this.velocity.set(0, 0, 0)
    }

    update()
    {
        const delta = Math.min(this.game.ticker.deltaScaled, 1 / 15)
        this.time += delta

        const heading = this.updateTarget()

        // Teleported
        if(this.position.distanceTo(this.target) > 14)
            this.reset()

        // Late, then catching up
        const previous = this.position.clone()
        this.position.lerp(this.target, 1 - Math.exp(- 5.5 * delta))
        if(delta > 0)
            this.velocity.copy(this.position).sub(previous).divideScalar(delta)

        const speed = Math.hypot(this.velocity.x, this.velocity.z)
        const angle = speed > 0.6 ? Math.atan2(this.velocity.z, this.velocity.x) : heading
        const turn = smallestAngle(this.angle, angle)
        this.angle += turn * (1 - Math.exp(- 6 * delta))
        this.flying.value += (Math.min(1, speed / 9) - this.flying.value) * (1 - Math.exp(- 4 * delta))

        // Loops of joy
        this.spin = Math.max(0, this.spin - delta * 0.35)

        this.model.position.copy(this.position)
        this.model.position.y += Math.sin(this.spin * Math.PI) * 0.9
        this.model.rotation.set(
            Math.max(- 0.6, Math.min(0.6, turn * 0.8)),
            - this.angle,
            Math.sin(this.time * 1.7 + 1) * 0.08 + this.spin * Math.PI * 6
        )

        // Looks around when it waits
        const curiosity = 1 - this.flying.value
        this.head.rotation.y = Math.sin(this.time * 0.6) * Math.sin(this.time * 0.23) * 0.9 * curiosity
        this.head.rotation.x = Math.sin(this.time * 0.41) * 0.25 * curiosity
    }
}
