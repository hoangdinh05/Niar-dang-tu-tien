import * as THREE from 'three/webgpu'
import { smoothstep } from 'three/src/math/MathUtils.js'
import islandsData from '../data/islands.js'

/**
 * Turns data/islands.js into the ground: a texture for the visuals and a depth function for the physics
 * Texture channels are the ones of the original terrain: r = slabs, g = grass, b = depth (0 on land, 1 under the clouds)
 */
export class Islands
{
    constructor(size)
    {
        this.size = size
        this.items = islandsData
        this.resolution = 512
        this.shoreWidth = 3.5

        this.setTexture()
    }

    // Distance to the shore, positive on land
    getShoreDistance(x, z)
    {
        let shoreDistance = - Infinity

        for(const island of this.items)
        {
            const deltaX = x - island.position[0]
            const deltaZ = z - island.position[1]
            const angle = Math.atan2(deltaZ, deltaX)
            const irregularity = Math.sin(angle * 2 + island.seed) * 0.08 +
                                 Math.sin(angle * 3 + island.seed * 2.3) * 0.06 +
                                 Math.sin(angle * 7 + island.seed * 5.1) * 0.025

            shoreDistance = Math.max(shoreDistance, island.radius * (1 + irregularity) - Math.hypot(deltaX, deltaZ))
        }

        return shoreDistance
    }

    getDepth(x, z)
    {
        return smoothstep(- this.getShoreDistance(x, z), 0, this.shoreWidth)
    }

    // 1 in the middle of a path, 0 out of it. "margin" makes paths wider
    getPath(x, z, margin = 0)
    {
        let ratio = 0

        for(const island of this.items)
        {
            for(const path of island.paths)
            {
                let distance = 0
                let radius = 0

                if(path.center)
                {
                    distance = Math.hypot(x - path.center[0], z - path.center[1])
                    radius = path.radius + margin
                }
                else
                {
                    const segmentX = path.to[0] - path.from[0]
                    const segmentZ = path.to[1] - path.from[1]
                    const progress = Math.min(1, Math.max(0, ((x - path.from[0]) * segmentX + (z - path.from[1]) * segmentZ) / (segmentX ** 2 + segmentZ ** 2)))
                    distance = Math.hypot(x - path.from[0] - segmentX * progress, z - path.from[1] - segmentZ * progress)
                    radius = path.width + margin
                }

                ratio = Math.max(ratio, 1 - smoothstep(distance, radius - 0.8, radius + 0.4))
            }
        }

        return ratio
    }

    isOnLand(position, margin = 1)
    {
        return this.getShoreDistance(position.x, position.z) > margin
    }

    setTexture()
    {
        const data = new Uint8Array(this.resolution * this.resolution * 4)

        for(let iZ = 0; iZ < this.resolution; iZ++)
        {
            for(let iX = 0; iX < this.resolution; iX++)
            {
                const x = ((iX + 0.5) / this.resolution - 0.5) * this.size
                const z = ((iZ + 0.5) / this.resolution - 0.5) * this.size
                const i4 = (iZ * this.resolution + iX) * 4

                const shoreDistance = this.getShoreDistance(x, z)
                const path = shoreDistance > 0 ? this.getPath(x, z) : 0
                const patches = (Math.sin(x * 0.9 + Math.sin(z * 0.5) * 2) + Math.sin(z * 0.8 + Math.sin(x * 0.4) * 2)) * 0.5

                data[i4    ] = path * 255
                data[i4 + 1] = smoothstep(shoreDistance + patches * 0.6, 0.2, 1.8) * (1 - path) * 255
                data[i4 + 2] = this.getDepth(x, z) * 255
                data[i4 + 3] = 255
            }
        }

        this.data = data
        this.texture = new THREE.DataTexture(data, this.resolution, this.resolution, THREE.RGBAFormat, THREE.UnsignedByteType)
        this.texture.minFilter = THREE.LinearFilter
        this.texture.magFilter = THREE.LinearFilter
        this.texture.needsUpdate = true
    }

    // Rough image for the map
    getMapCanvas(night = false)
    {
        const palette = night ?
            { clouds: [ 52, 92, 104 ], shore: [ 34, 66, 78 ], ground: [ 92, 106, 116 ], grass: [ 30, 92, 84 ] } :
            { clouds: [ 226, 243, 237 ], shore: [ 143, 199, 188 ], ground: [ 226, 214, 184 ], grass: [ 73, 170, 134 ] }

        const canvas = document.createElement('canvas')
        canvas.width = this.resolution
        canvas.height = this.resolution

        const context = canvas.getContext('2d')
        const image = context.createImageData(this.resolution, this.resolution)

        for(let i4 = 0; i4 < this.data.length; i4 += 4)
        {
            const grass = this.data[i4 + 1] / 255
            const depth = this.data[i4 + 2] / 255
            
            for(let channel = 0; channel < 3; channel++)
            {
                const land = palette.ground[channel] + (palette.grass[channel] - palette.ground[channel]) * grass
                const outside = palette.shore[channel] + (palette.clouds[channel] - palette.shore[channel]) * smoothstep(depth, 0.3, 1)
                image.data[i4 + channel] = depth > 0.05 ? outside : land
            }

            image.data[i4 + 3] = 255
        }

        context.putImageData(image, 0, 0)

        return canvas
    }

    getMapUrl(night = false)
    {
        return this.getMapCanvas(night).toDataURL('image/png')
    }
}
