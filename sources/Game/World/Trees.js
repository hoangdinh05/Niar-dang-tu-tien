import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Foliage } from './Foliage.js'
import { LeavesBurst } from './LeavesBurst.js'
import { cutGeometry } from '../Geometries/CutGeometry.js'

const upward = new THREE.Vector3(0, 1, 0)

/**
 * Nothing solid: the sword goes through.
 *
 * - Slowly, the tree shakes and loses a few leaves
 * - Faster, it is cut and falls. Later, it grows again from the stump, once the player is away
 */
export class Trees
{
    constructor(name, visual, references, colorANode, colorBNode)
    {
        this.game = Game.getInstance()

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: `🌳 ${name}`,
                expanded: false,
            })
        }

        this.visual = visual
        this.references = references
        this.colorANode = colorANode
        this.colorBNode = colorBNode

        this.cutSpeed = 4.5
        this.hitRadius = 1.15
        this.lyingDuration = 5
        this.regrowDelay = 9
        this.regrowDistance = 7

        this.setModelParts()
        this.setBodies()
        this.setLeaves()
        this.setItems()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 9)
    }

    setModelParts()
    {
        this.modelParts = {}
        this.modelParts.leaves = []
        this.modelParts.body = null
        
        this.visual.traverse((_child) =>
        {
            if(_child.isMesh)
            {
                if(_child.name.startsWith('treeLeaves'))
                    this.modelParts.leaves.push(_child)
                else if(_child.name.startsWith('treeBody'))
                    this.modelParts.body = _child
            }
        })
    }

    // Each trunk is already in two pieces, which can't be seen until the top one falls
    setBodies()
    {
        this.game.materials.updateObject(this.modelParts.body)

        // Leaning like a strike of the sword
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(- 0.45, 1, 0.3).normalize(), new THREE.Vector3(0, 0.75, 0))
        const lightWood = new THREE.Vector2(1.5 / 32, 0.5)
        const { above, below, center } = cutGeometry(this.modelParts.body.geometry, plane, lightWood)

        this.cutCenter = center
        this.bodies = this.createInstancedMesh(above)
        this.stumps = this.createInstancedMesh(below)
        this.bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

        // Not cut away while it falls out of its initial place
        this.bodies.computeBoundingSphere()
        this.bodies.boundingSphere.radius += 10
    }

    createInstancedMesh(geometry)
    {
        const mesh = new THREE.InstancedMesh(geometry, this.modelParts.body.material, this.references.length)
        mesh.castShadow = true
        mesh.receiveShadow = true

        this.references.forEach((reference, i) => { mesh.setMatrixAt(i, reference.matrix) })
        this.game.scene.add(mesh)

        return mesh
    }

    setLeaves()
    {
        const references = []
        
        for(const treeReference of this.references)
        {
            for(const leaves of this.modelParts.leaves)
            {
                const finalMatrix = leaves.matrix.clone().premultiply(treeReference.matrixWorld)
                const reference = new THREE.Object3D()
                reference.applyMatrix4(finalMatrix)

                references.push(reference)
            }
        }

        const leavesColorANode = this.colorANode
        const leavesColorBNode = this.colorBNode
        this.leaves = new Foliage(references, leavesColorANode, leavesColorBNode, true)

        // Debug
        if(this.game.debug.active)
        {
            this.game.debug.addThreeColorBinding(this.debugPanel, leavesColorANode.value, 'leavesColorA')
            this.game.debug.addThreeColorBinding(this.debugPanel, leavesColorBNode.value, 'leavesColorB')
            this.debugPanel.addBinding(this.leaves.material.shadowOffset, 'value', { label: 'shadowOffset', min: 0, max: 2, step: 0.001 })
            this.debugPanel.addBinding(this.leaves.material.threshold, 'value', { label: 'threshold', min: 0, max: 1, step: 0.001 })
            this.debugPanel.addBinding(this.leaves.material.seeThroughEdgeMin, 'value', { label: 'seeThroughEdgeMin', min: 0, max: 1, step: 0.001 })
            this.debugPanel.addBinding(this.leaves.material.seeThroughEdgeMax, 'value', { label: 'seeThroughEdgeMax', min: 0, max: 1, step: 0.001 })
        }
    }

    setItems()
    {
        this.leavesBurst = new LeavesBurst(this.colorANode, this.colorBNode)
        this.previousPosition = new THREE.Vector3().copy(this.game.physicalVehicle.position)
        this.transform = new THREE.Matrix4()
        this.matrix = new THREE.Matrix4()
        this.quaternion = new THREE.Quaternion()
        this.position = new THREE.Vector3()
        this.sizes = new THREE.Vector3()

        const leavesCount = this.modelParts.leaves.length

        this.items = this.references.map((reference, index) =>
        {
            const item = {
                index,
                matrix: reference.matrix.clone(),
                pivot: this.cutCenter.clone().applyMatrix4(reference.matrix),
                leaves: [],
                crown: new THREE.Vector3(),
                breakable: reference.position.y < 2, // The others are on the floating islets, out of reach
                touched: false,
                state: 'standing',
                time: 0,
                axis: new THREE.Vector3(1, 0, 0),
                direction: new THREE.Vector3(),
                angle: 0,
                angularSpeed: 0,
                shake: 0,
                landed: false,
                slide: 0,
                sink: 0,
                scale: 1
            }

            for(let i = 0; i < leavesCount; i++)
            {
                const leavesIndex = index * leavesCount + i
                const matrix = this.leaves.transformMatrices[leavesIndex]
                const position = new THREE.Vector3().setFromMatrixPosition(matrix)
                item.leaves.push({ index: leavesIndex, matrix, position, size: this.sizes.setFromMatrixScale(matrix).x })
                item.crown.addScaledVector(position, 1 / leavesCount)
            }

            return item
        })
    }

    // Apply the state of a tree to its trunk and its leaves
    updateMatrices(item)
    {
        const drop = Math.max(0, item.angle - 0.5) * (item.pivot.y - 0.2) / (Math.PI * 0.5 - 0.5) // The trunk slips from the stump
        this.quaternion.setFromAxisAngle(item.axis, item.angle + item.shake)
        this.position.copy(item.pivot).addScaledVector(item.direction, item.slide)
        this.position.y -= Math.min(drop, item.pivot.y - 0.2) + item.sink * 1.4

        this.transform.compose(this.position, this.quaternion, this.sizes.setScalar(item.scale))
        this.transform.multiply(this.matrix.makeTranslation(- item.pivot.x, - item.pivot.y, - item.pivot.z))

        this.bodies.setMatrixAt(item.index, this.matrix.multiplyMatrices(this.transform, item.matrix))

        const leavesScale = Math.max(0.0001, item.scale * (1 - item.sink))

        for(const leaves of item.leaves)
        {
            // Always toward the camera, and crushed on the ground instead of going under it
            this.position.copy(leaves.position).applyMatrix4(this.transform)
            this.position.y = Math.max(this.position.y, leaves.size * 0.45)

            this.matrix.copy(leaves.matrix).scale(this.sizes.setScalar(leavesScale)).setPosition(this.position)
            this.leaves.setMatrixAt(leaves.index, this.matrix)
        }

        this.bodies.instanceMatrix.needsUpdate = true
    }

    // Middle of the leaves, wherever the tree is
    getCrown(item)
    {
        this.quaternion.setFromAxisAngle(item.axis, item.angle)
        return item.crown.clone().sub(item.pivot).applyQuaternion(this.quaternion).add(item.pivot).addScaledVector(item.direction, item.slide)
    }

    cut(item, velocity)
    {
        const forward = new THREE.Vector3(velocity.x, 0, velocity.z).normalize()
        const { position } = this.game.physicalVehicle

        // Forward, and toward its own side of the way to not fall on the player
        const side = forward.clone().cross(upward)
        side.multiplyScalar(side.x * (item.pivot.x - position.x) + side.z * (item.pivot.z - position.z) < 0 ? - 1 : 1)

        item.state = 'falling'
        item.time = 0
        item.direction.copy(forward).addScaledVector(side, 0.9).normalize()
        item.axis.crossVectors(upward, item.direction).normalize()
        item.angularSpeed = 0.7 + Math.min(velocity.length(), 18) * 0.03
        item.landed = false
        item.shake = 0

        const push = velocity.clone().multiplyScalar(0.25)
        this.leavesBurst.emit(item.crown, 1.5, push, 26)
        this.game.audio.groups.get('treeCut').play(item.pivot)
    }

    land(item)
    {
        const crown = this.getCrown(item)
        crown.y = 0.6

        item.landed = true
        this.leavesBurst.emit(crown, 1.6, new THREE.Vector3(), 22)
        this.game.world.leaves?.explode(crown, 5)
        this.game.audio.groups.get('treeFall').playRandomNext(crown)
    }

    touch(item, velocity)
    {
        if(item.state !== 'standing' && item.state !== 'shaking')
            return

        const speed = velocity.length()

        if(speed > this.cutSpeed)
        {
            this.cut(item, velocity)
        }
        else if(!item.touched && speed > 0.3)
        {
            item.state = 'shaking'
            item.time = 0
            item.direction.set(velocity.x, 0, velocity.z).normalize()
            item.axis.crossVectors(upward, item.direction).normalize()
            this.leavesBurst.emit(item.crown, 1.3, new THREE.Vector3(), 5)
        }
    }

    // Returns true if the tree has moved
    updateItem(item, delta, distance)
    {
        if(item.state === 'standing')
            return false

        item.time += delta

        if(item.state === 'shaking')
        {
            item.shake = Math.sin(item.time * 20) * Math.exp(- item.time * 3.5) * 0.045

            if(item.time > 1.6)
            {
                item.shake = 0
                item.state = 'standing'
            }
        }
        else if(item.state === 'falling')
        {
            const limit = Math.PI * 0.49

            item.angularSpeed += Math.sin(item.angle + 0.12) * 4.5 * delta
            item.angle += item.angularSpeed * delta
            item.slide += (0.9 - item.slide) * (1 - Math.exp(- 1.5 * delta))

            if(item.angle > limit)
            {
                if(!item.landed)
                    this.land(item)

                item.angle = limit
                item.angularSpeed *= - 0.22
            }

            if(item.time > this.lyingDuration)
            {
                item.sink = Math.min(1, item.sink + delta / 1.2)

                if(item.sink === 1)
                {
                    item.state = 'gone'
                    item.scale = 0.0001
                }
            }
        }
        else if(item.state === 'gone')
        {
            if(item.time < this.regrowDelay || distance < this.regrowDistance)
                return false

            item.state = 'growing'
            item.time = 0
            item.angle = 0
            item.angularSpeed = 0
            item.slide = 0
            item.sink = 0
        }
        else if(item.state === 'growing')
        {
            const progress = Math.min(1, item.time / 1.6)

            // A bit too big, then back to its size
            item.scale = Math.max(0.0001, 1 + 2.2 * Math.pow(progress - 1, 3) + 1.2 * Math.pow(progress - 1, 2))

            if(progress === 1)
                item.state = 'standing'
        }

        return true
    }

    update()
    {
        const delta = this.game.ticker.deltaScaled * 0.5 // In seconds, the world being twice as fast
        const { position, xzSpeed } = this.game.physicalVehicle
        const velocity = position.clone().sub(this.previousPosition).setY(0)
        const length = velocity.length()

        // Neither before the arrival nor when the player is teleported
        const isFlying = this.game.reveal.step === 2 && length < 3
        velocity.normalize()

        let changed = false

        for(const item of this.items)
        {
            if(!item.breakable)
                continue

            // From the closest point of the way made since the last frame
            const x = item.pivot.x - this.previousPosition.x
            const z = item.pivot.z - this.previousPosition.z
            const along = Math.max(0, Math.min(length, x * velocity.x + z * velocity.z))
            const distance = Math.hypot(x - velocity.x * along, z - velocity.z * along)
            const touched = isFlying && distance < this.hitRadius && position.y < 5

            if(touched && length > 0)
                this.touch(item, velocity.clone().multiplyScalar(xzSpeed))

            item.touched = touched

            if(this.updateItem(item, delta, distance))
            {
                this.updateMatrices(item)
                changed = true
            }
        }

        if(changed)
            this.leaves.instanceMatrix.needsUpdate = true

        this.leavesBurst.update(delta)
        this.previousPosition.copy(position)
    }
}
