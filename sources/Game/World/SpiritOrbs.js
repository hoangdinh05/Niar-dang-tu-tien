import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { orbGain } from '../../data/cultivation.js'

/**
 * Lights along the routes between the islands. They show the way and give some qi when the player flies through
 */
export class SpiritOrbs
{
    constructor(positions, material)
    {
        this.game = Game.getInstance()

        this.radius = 1.9
        this.delay = 50
        this.time = 0
        this.items = positions.map((position, index) => ({ index, x: position.x, z: position.y, collected: - Infinity, picking: 0, size: 1 }))
        this.dummy = new THREE.Object3D()

        this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.21), material, this.items.length)
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.mesh.frustumCulled = false
        this.game.scene.add(this.mesh)

        this.sound = this.game.audio.register({
            path: 'sounds/achievements/Money Reward 2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.12,
            antiSpam: 0.08,
            onPlay: (item) => { item.rate = 1.9 + Math.random() * 0.3 }
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    update()
    {
        const { position } = this.game.physicalVehicle
        const delta = this.game.ticker.deltaScaled
        const playing = this.game.reveal.step === 2
        this.time += delta

        for(const item of this.items)
        {
            const isThere = this.time - item.collected > this.delay

            if(isThere && playing && Math.hypot(position.x - item.x, position.z - item.z) < this.radius)
            {
                item.collected = this.time
                item.picking = 1
                this.game.cultivation.gain(orbGain, 'đốm linh khí')
                this.sound.play()
            }

            item.size += ((isThere ? 1 : 0) - item.size) * (1 - Math.exp(- 3 * delta))

            // Toward the rider
            if(item.picking > 0)
            {
                item.picking = Math.max(0, item.picking - delta * 3)
                const progress = 1 - item.picking
                this.dummy.position.set(item.x, 0.35, item.z).lerp(position, progress * progress)
                this.dummy.position.y += Math.sin(progress * Math.PI) * 1.2
                this.dummy.scale.setScalar(Math.max(0.001, 1.6 * item.picking))
                item.size = 0
            }
            else
            {
                this.dummy.position.set(item.x, 0.35 + Math.sin(this.time * 2 + item.index) * 0.12, item.z)
                this.dummy.scale.setScalar(Math.max(0.001, item.size))
            }

            this.dummy.rotation.y = this.time * 1.4 + item.index
            this.dummy.updateMatrix()
            this.mesh.setMatrixAt(item.index, this.dummy.matrix)
        }

        this.mesh.instanceMatrix.needsUpdate = true
    }
}
