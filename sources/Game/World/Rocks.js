import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'

const upward = new THREE.Vector3(0, 1, 0)

/**
 * Rocks in the clouds. Each one is made of the 12 pieces of a dodecahedron, which can't be seen until the sword goes through:
 * they scatter, disappear in the clouds and come back together later, once the player is away
 */
export class Rocks
{
    // Each position is [ x, z, radius ]
    constructor(positions, material, rng)
    {
        this.game = Game.getInstance()

        this.breakSpeed = 0.8
        this.repairDelay = 9
        this.repairDuration = 1.6
        this.repairDistance = 8
        this.previousPosition = new THREE.Vector3().copy(this.game.physicalVehicle.position)
        this.matrix = new THREE.Matrix4()
        this.rotation = new THREE.Matrix4()

        this.setPieces()
        this.setItems(positions, rng)
        this.setMesh(material)

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 9)
    }

    // One face linked to the center, and how to turn it to get the 12 of them
    setPieces()
    {
        const { position } = new THREE.DodecahedronGeometry(1, 0).attributes // 3 triangles for each face
        const faces = []

        for(let i = 0; i < position.count; i += 9)
        {
            const points = []

            for(let j = i; j < i + 9; j++)
            {
                const point = new THREE.Vector3().fromBufferAttribute(position, j)
                if(!points.some(other => other.distanceTo(point) < 0.01))
                    points.push(point)
            }

            const center = points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(points.length)
            const normal = center.clone().normalize()
            const tangent = points[0].clone().sub(center).normalize()

            faces.push({ points, center, basis: new THREE.Matrix4().makeBasis(tangent, normal, tangent.clone().cross(normal)) })
        }

        // Geometry, with the face toward the top
        const toLocal = faces[0].basis.clone().invert()
        const top = faces[0].points.map(point => point.clone().applyMatrix4(toLocal)).sort((a, b) => Math.atan2(b.z, b.x) - Math.atan2(a.z, a.x))
        const topCenter = faces[0].center.clone().applyMatrix4(toLocal)
        const origin = new THREE.Vector3()
        const vertices = top.flatMap((point, i) =>
        {
            const next = top[(i + 1) % top.length]
            return [ topCenter, point, next, origin, next, point ]
        })

        this.geometry = new THREE.BufferGeometry().setFromPoints(vertices)
        this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length * 2), 2))
        this.geometry.computeVertexNormals()

        this.pieces = faces.map(face => ({ matrix: face.basis, center: face.center.clone().multiplyScalar(0.7) }))
    }

    setItems(positions, rng)
    {
        const y = this.game.water.surfaceElevation

        this.items = positions.map(([ x, z, radius ]) =>
        {
            const matrix = new THREE.Matrix4().compose(
                new THREE.Vector3(x, y, z),
                new THREE.Quaternion().setFromAxisAngle(upward, rng() * Math.PI * 2),
                new THREE.Vector3(radius, radius * 1.5, radius)
            )

            return {
                x,
                z,
                radius: radius * 0.85,
                state: 'whole',
                time: 0,
                pieces: this.pieces.map(piece => ({
                    matrix: matrix.clone().multiply(piece.matrix),
                    center: piece.center.clone().applyMatrix4(matrix),
                    offset: new THREE.Vector3(),
                    velocity: new THREE.Vector3(),
                    axis: new THREE.Vector3().randomDirection(),
                    angle: 0,
                    spin: 0,
                    delay: Math.random() * 0.4
                }))
            }
        })
    }

    setMesh(material)
    {
        this.mesh = new THREE.InstancedMesh(this.geometry, material, this.items.length * this.pieces.length)
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.mesh.frustumCulled = false
        this.mesh.castShadow = true
        this.mesh.receiveShadow = true
        this.game.scene.add(this.mesh)

        this.items.forEach((item, index) => { this.updateMatrices(item, index) })
    }

    updateMatrices(item, index)
    {
        item.pieces.forEach((piece, i) =>
        {
            const { center, offset } = piece

            // Around its own center
            this.matrix.makeTranslation(center.x + offset.x, center.y + offset.y, center.z + offset.z)
            this.matrix.multiply(this.rotation.makeRotationAxis(piece.axis, piece.angle))
            this.matrix.multiply(this.rotation.makeTranslation(- center.x, - center.y, - center.z))
            this.matrix.multiply(piece.matrix)

            this.mesh.setMatrixAt(index * this.pieces.length + i, this.matrix)
        })

        this.mesh.instanceMatrix.needsUpdate = true
    }

    break(item, velocity)
    {
        item.state = 'broken'
        item.time = 0

        for(const piece of item.pieces)
        {
            piece.velocity.set(piece.center.x - item.x, 0, piece.center.z - item.z).normalize().multiplyScalar(1.5 + Math.random() * 2.5)
            piece.velocity.addScaledVector(velocity, 0.2 + Math.random() * 0.35)
            piece.velocity.y = 2.5 + Math.random() * 3.5
            piece.spin = (Math.random() - 0.5) * 9
        }

        const position = new THREE.Vector3(item.x, 0, item.z)
        this.game.audio.groups.get('hitBrick').playRandomNext(20, position)
        this.game.audio.groups.get('hitDefault').playRandomNext(120, position)
    }

    updateItem(item, delta, distance)
    {
        item.time += delta

        if(item.state === 'broken')
        {
            if(item.time < 4)
            {
                for(const piece of item.pieces)
                {
                    piece.velocity.y -= 11 * delta
                    piece.offset.addScaledVector(piece.velocity, delta)
                    piece.angle += piece.spin * delta
                }
            }

            // From under the clouds
            else if(item.time > this.repairDelay && distance > this.repairDistance)
            {
                item.state = 'repairing'
                item.time = 0

                for(const piece of item.pieces)
                {
                    piece.velocity.set((Math.random() - 0.5) * 3, - 5, (Math.random() - 0.5) * 3) // Where it starts from
                    piece.spin = (Math.random() - 0.5) * 5
                }
            }
            else
            {
                return false
            }
        }

        if(item.state === 'repairing')
        {
            for(const piece of item.pieces)
            {
                const progress = Math.max(0, Math.min(1, (item.time - piece.delay) / (this.repairDuration - 0.4)))
                const left = Math.pow(1 - progress, 3)
                piece.offset.copy(piece.velocity).multiplyScalar(left)
                piece.angle = piece.spin * left
            }

            if(item.time > this.repairDuration)
                item.state = 'whole'
        }

        return true
    }

    update()
    {
        const delta = this.game.ticker.deltaScaled * 0.5 // In seconds, the world being twice as fast
        const { position, xzSpeed } = this.game.physicalVehicle
        const velocity = position.clone().sub(this.previousPosition).setY(0)

        // Neither before the arrival nor when the player is teleported
        const isFlying = this.game.reveal.step === 2 && velocity.length() < 3

        this.items.forEach((item, index) =>
        {
            const distance = Math.hypot(position.x - item.x, position.z - item.z) - item.radius

            if(item.state === 'whole')
            {
                if(!isFlying || distance > 0.9 || position.y > 5 || xzSpeed < this.breakSpeed)
                    return

                this.break(item, velocity.normalize().multiplyScalar(xzSpeed))
            }

            if(this.updateItem(item, delta, distance))
                this.updateMatrices(item, index)
        })

        this.previousPosition.copy(position)
    }
}
