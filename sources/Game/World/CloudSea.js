import * as THREE from 'three/webgpu'
import { color, float, Fn, mix, positionLocal, positionWorld, smoothstep, texture, uniform, varying, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

/**
 * Sea of clouds, replaces the water surface
 * The sword glides on it: the physical part is a flat ground at the same elevation
 */
export class CloudSea
{
    constructor()
    {
        this.game = Game.getInstance()

        this.cellSize = 0.6

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '☁️ Cloud sea',
                expanded: false,
            })
        }

        this.setNodes()
        this.setMesh()
        this.setPhysical()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setNodes()
    {
        this.localTime = uniform(0)
        this.amplitude = uniform(0.85)
        this.wakeStrength = uniform(0.75)
        this.colorLow = uniform(color('#6fbfb1'))
        this.colorHigh = uniform(color('#ffffff'))
        this.colorLowDemonic = uniform(color('#30194a'))
        this.colorHighDemonic = uniform(color('#94597f'))

        // Trail of the sword, only known around the player
        this.wakeNode = Fn(([ position ]) =>
        {
            return texture(
                this.game.tracks.renderTarget.texture,
                position.add(this.game.tracks.halfSize).sub(this.game.terrain.tracksDelta).div(this.game.tracks.size)
            ).g
        })

        // From 0 (hollow) to 1 (top of a cloud)
        this.puffNode = Fn(([ position ]) =>
        {
            const drift = vec2(this.localTime, this.localTime.mul(0.6))

            const warp = texture(this.game.noises.perlin, position.mul(0.018).add(drift.mul(0.4))).r
            const warpedPosition = position.add(warp.sub(0.5).mul(5))

            const big = texture(this.game.noises.voronoi, warpedPosition.mul(0.017).add(drift)).r.oneMinus()
            const small = texture(this.game.noises.voronoi, warpedPosition.mul(0.045).sub(drift.mul(1.3))).r.oneMinus()

            return big.mul(0.55).add(small.mul(0.25)).add(warp.mul(0.35)).sub(0.2).clamp(0, 1)
        })

        this.heightNode = Fn(([ position ]) =>
        {
            const puff = this.puffNode(position)
            const wake = this.wakeNode(position)

            return puff.sub(0.6).mul(this.amplitude).sub(wake.mul(this.wakeStrength))
        })

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this.amplitude, 'value', { label: 'amplitude', min: 0, max: 3, step: 0.01 })
            this.debugPanel.addBinding(this.wakeStrength, 'value', { label: 'wakeStrength', min: 0, max: 2, step: 0.01 })
            this.game.debug.addThreeColorBinding(this.debugPanel, this.colorLow.value, 'colorLow')
            this.game.debug.addThreeColorBinding(this.debugPanel, this.colorHigh.value, 'colorHigh')
        }
    }

    setMesh()
    {
        const createGeometry = () =>
        {
            const size = Math.ceil(this.game.view.optimalArea.radius * 2 / this.cellSize) * this.cellSize
            const subdivisions = Math.min(220, Math.round(size / this.cellSize))
            const geometry = new THREE.PlaneGeometry(size, size, subdivisions, subdivisions)
            geometry.rotateX(- Math.PI * 0.5)

            return geometry
        }

        // The mesh follows the view, so everything depends on the world position
        this.offset = uniform(vec2(0))
        const position2 = positionLocal.xz.add(this.offset)

        // Normal from the slope
        const cloudNormal = varying(Fn(() =>
        {
            const step = float(0.5)
            const height = this.heightNode(position2)
            const heightX = this.heightNode(position2.add(vec2(step, 0)))
            const heightZ = this.heightNode(position2.add(vec2(0, step)))

            return vec3(height.sub(heightX), step, height.sub(heightZ)).normalize()
        })())

        const colorNode = Fn(() =>
        {
            const { strength } = this.game.alignment
            const colorLow = mix(this.colorLow, this.colorLowDemonic, strength)
            const colorHigh = mix(this.colorHigh, this.colorHighDemonic, strength)
            const puff = this.puffNode(positionWorld.xz)
            const wake = this.wakeNode(positionWorld.xz)
            const depth = this.game.terrain.terrainNode(positionWorld.xz).b

            // Soft steps, like the rest of the world
            const height = puff.sub(wake.mul(0.55))
            const steps = smoothstep(0.3, 0.38, height).mul(0.4)
                .add(smoothstep(0.48, 0.54, height).mul(0.35))
                .add(smoothstep(0.66, 0.7, height).mul(0.25))

            const finalColor = mix(colorLow, colorHigh, steps)

            // Brighter against the shores
            return mix(colorHigh, finalColor, smoothstep(0.3, 0.75, depth))
        })()

        const material = new MeshDefaultMaterial({
            colorNode: colorNode,
            normalNode: cloudNormal.normalize(),
            hasWater: false,
            hasLightBounce: false,
        })
        material.positionNode = Fn(() =>
        {
            return positionLocal.add(vec3(0, this.heightNode(position2), 0))
        })()

        this.mesh = new THREE.Mesh(createGeometry(), material)
        this.mesh.position.y = this.game.water.surfaceElevation
        this.mesh.receiveShadow = true
        this.mesh.frustumCulled = false
        this.game.scene.add(this.mesh)

        this.game.viewport.events.on('throttleChange', () =>
        {
            this.mesh.geometry.dispose()
            this.mesh.geometry = createGeometry()
        }, 2)
    }

    setPhysical()
    {
        const halfThickness = 0.5

        this.game.objects.add(
            null,
            {
                type: 'fixed',
                position: new THREE.Vector3(0, this.game.water.surfaceElevation - halfThickness, 0),
                friction: 0.2,
                restitution: 0.1,
                colliders: [
                    { shape: 'cuboid', parameters: [ 256, halfThickness, 256 ], category: 'floor' }
                ]
            }
        )
    }

    update()
    {
        // Slower than the wind, never still
        this.localTime.value += this.game.ticker.deltaScaled * 0.006

        const x = Math.round(this.game.view.optimalArea.position.x / this.cellSize) * this.cellSize
        const z = Math.round(this.game.view.optimalArea.position.z / this.cellSize) * this.cellSize

        this.mesh.position.x = x
        this.mesh.position.z = z
        this.offset.value.set(x, z)
    }
}
