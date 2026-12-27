import * as THREE from 'three/webgpu'
import { hash, instanceIndex, mix, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

/**
 * Leaves thrown by the trees when they are hit, with the colors of the tree
 */
export class LeavesBurst
{
    constructor(colorANode, colorBNode, count = 140)
    {
        this.game = Game.getInstance()

        this.dummy = new THREE.Object3D()
        this.next = 0
        this.active = false
        this.items = []

        for(let i = 0; i < count; i++)
        {
            this.items.push({
                life: 0,
                size: 0.15 + Math.random() * 0.13,
                position: new THREE.Vector3(),
                velocity: new THREE.Vector3(),
                rotation: new THREE.Euler(),
                spin: new THREE.Vector3()
            })
        }

        const geometry = new THREE.PlaneGeometry(1, 1)
        const positions = geometry.attributes.position.array
        positions[0] += 0.35 // Pointed
        positions[9] -= 0.35

        const material = new MeshDefaultMaterial({
            side: THREE.DoubleSide,
            colorNode: vec3(mix(colorANode, colorBNode, hash(instanceIndex))),
            hasWater: false
        })

        this.mesh = new THREE.InstancedMesh(geometry, material, count)
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.mesh.frustumCulled = false
        this.mesh.receiveShadow = true
        this.mesh.visible = false
        this.game.scene.add(this.mesh)

        this.hideAll()
    }

    hideAll()
    {
        this.dummy.scale.setScalar(0.0001)
        this.dummy.updateMatrix()

        for(let i = 0; i < this.items.length; i++)
            this.mesh.setMatrixAt(i, this.dummy.matrix)

        this.mesh.instanceMatrix.needsUpdate = true
    }

    // "push" is a speed given to all of them
    emit(position, radius, push, count)
    {
        for(let i = 0; i < count; i++)
        {
            const item = this.items[this.next]
            this.next = (this.next + 1) % this.items.length

            const direction = new THREE.Vector3().randomDirection()
            item.life = 2.2 + Math.random() * 1.4
            item.position.copy(position).addScaledVector(direction, radius * Math.random())
            item.velocity.copy(direction).multiplyScalar(1 + Math.random() * 2).addScaledVector(push, 0.5 + Math.random() * 0.8)
            item.velocity.y += 1 + Math.random() * 1.5
            item.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
            item.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(10)
        }

        this.active = true
        this.mesh.visible = true
    }

    update(delta)
    {
        if(!this.active)
            return

        this.active = false

        const drag = Math.exp(- 1.6 * delta)

        for(let i = 0; i < this.items.length; i++)
        {
            const item = this.items[i]

            if(item.life > 0)
            {
                item.life = Math.max(0, item.life - delta)
                item.velocity.multiplyScalar(drag)
                item.velocity.y -= 4.5 * delta

                if(item.position.y > 0.05)
                {
                    item.position.addScaledVector(item.velocity, delta)
                    item.position.x += Math.sin(item.life * 5 + i) * delta * 0.6
                    item.rotation.x += item.spin.x * delta
                    item.rotation.y += item.spin.y * delta
                    item.rotation.z += item.spin.z * delta
                }
                else
                {
                    // Lying on the ground
                    item.position.y = 0.05
                    item.rotation.set(- Math.PI * 0.5, 0, item.rotation.z)
                }

                this.active = true
            }

            this.dummy.position.copy(item.position)
            this.dummy.rotation.copy(item.rotation)
            this.dummy.scale.setScalar(Math.max(0.0001, item.size * Math.min(1, item.life * 2)))
            this.dummy.updateMatrix()
            this.mesh.setMatrixAt(i, this.dummy.matrix)
        }

        this.mesh.instanceMatrix.needsUpdate = true

        if(!this.active)
            this.mesh.visible = false
    }
}
