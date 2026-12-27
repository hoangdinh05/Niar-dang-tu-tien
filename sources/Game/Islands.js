import * as THREE from 'three/webgpu'
import { smoothstep } from 'three/src/math/MathUtils.js'
import islandsData from '../data/islands.js'
import { bridges as bridgesData, steppingIslands } from '../data/bridges.js'

/**
 * Turns data/islands.js and data/bridges.js into the ground: a texture for the visuals and a depth function for the physics
 * Texture channels are the ones of the original terrain: r = slabs, g = grass, b = depth (0 on land, 1 under the clouds)
 */
export class Islands
{
    // "ground": the texture already computed (see scripts/ground.js), otherwise it takes about half a second
    constructor(size, ground = null)
    {
        this.size = size
        this.items = islandsData
        this.steppingItems = steppingIslands
        this.allItems = [ ...this.items, ...this.steppingItems ]
        this.resolution = 512
        this.shoreWidth = 3.5
        this.bridgeShoreWidth = 2

        this.setBridges()
        this.data = this.readData(ground) ?? this.computeData()
        this.setTexture()
    }

    // Curves cut into small segments, sorted in the cells of a grid to only look at the closest ones
    setBridges()
    {
        this.bridgeCells = new Map()
        this.bridgeCellSize = 6

        const margin = 8

        this.bridges = bridgesData.map(({ between, width, points }) =>
        {
            const curve = new THREE.CatmullRomCurve3(points.map(([ x, z ]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
            const length = curve.getLength()
            const line = curve.getSpacedPoints(Math.ceil(length / 1.5))

            for(let i = 1; i < line.length; i++)
            {
                const from = line[i - 1]
                const to = line[i]
                const segment = { x: from.x, z: from.z, directionX: to.x - from.x, directionZ: to.z - from.z, width }
                segment.squaredLength = segment.directionX ** 2 + segment.directionZ ** 2

                const reach = width + margin
                const getCell = value => Math.floor(value / this.bridgeCellSize)

                for(let cellX = getCell(Math.min(from.x, to.x) - reach); cellX <= getCell(Math.max(from.x, to.x) + reach); cellX++)
                {
                    for(let cellZ = getCell(Math.min(from.z, to.z) - reach); cellZ <= getCell(Math.max(from.z, to.z) + reach); cellZ++)
                    {
                        const key = cellX * 1000 + cellZ

                        if(!this.bridgeCells.has(key))
                            this.bridgeCells.set(key, [])

                        this.bridgeCells.get(key).push(segment)
                    }
                }
            }

            return { between, width, curve, length }
        })
    }

    // Distance to the edge of the closest bridge, positive on it. Only known near the bridges
    getBridgeDistance(x, z)
    {
        const segments = this.bridgeCells.get(Math.floor(x / this.bridgeCellSize) * 1000 + Math.floor(z / this.bridgeCellSize))
        let bridgeDistance = - Infinity

        if(!segments)
            return bridgeDistance

        for(const segment of segments)
        {
            const deltaX = x - segment.x
            const deltaZ = z - segment.z
            const progress = Math.min(1, Math.max(0, (deltaX * segment.directionX + deltaZ * segment.directionZ) / segment.squaredLength))
            const restX = deltaX - segment.directionX * progress
            const restZ = deltaZ - segment.directionZ * progress

            bridgeDistance = Math.max(bridgeDistance, segment.width - Math.sqrt(restX * restX + restZ * restZ))
        }

        return bridgeDistance
    }

    // Distance to the shore, positive on land
    getShoreDistance(x, z)
    {
        return Math.max(this.getIslandDistance(x, z), this.getBridgeDistance(x, z))
    }

    // Same without the bridges
    getIslandDistance(x, z)
    {
        let shoreDistance = - Infinity

        for(const island of this.allItems)
        {
            const deltaX = x - island.position[0]
            const deltaZ = z - island.position[1]
            const distance = Math.hypot(deltaX, deltaZ)

            // Too far for the shape of the shore to matter
            if(distance > island.radius * 1.2 + 10)
            {
                shoreDistance = Math.max(shoreDistance, island.radius - distance)
                continue
            }

            const angle = Math.atan2(deltaZ, deltaX)
            const irregularity = Math.sin(angle * 2 + island.seed) * 0.08 +
                                 Math.sin(angle * 3 + island.seed * 2.3) * 0.06 +
                                 Math.sin(angle * 7 + island.seed * 5.1) * 0.025

            shoreDistance = Math.max(shoreDistance, island.radius * (1 + irregularity) - distance)
        }

        return shoreDistance
    }

    getDepth(x, z, islandDistance = this.getIslandDistance(x, z), bridgeDistance = this.getBridgeDistance(x, z))
    {
        return Math.min(
            smoothstep(- islandDistance, 0, this.shoreWidth),
            smoothstep(- bridgeDistance, 0.2, this.bridgeShoreWidth)
        )
    }

    // 1 in the middle of a path, 0 out of it. "margin" makes paths wider
    getPath(x, z, margin = 0)
    {
        let ratio = 0

        for(const island of this.allItems)
        {
            for(const path of island.paths ?? [])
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

        return Math.max(ratio, smoothstep(this.getBridgeDistance(x, z), - margin - 0.4, - margin + 0.8))
    }

    isOnLand(position, margin = 1)
    {
        return this.getShoreDistance(position.x, position.z) > margin
    }

    readData(ground)
    {
        const count = this.resolution ** 2
        const planes = ground ? atob(ground) : ''

        if(planes.length !== count * 3)
            return null

        const data = new Uint8Array(count * 4)

        for(let i = 0; i < count; i++)
        {
            data[i * 4    ] = planes.charCodeAt(i)
            data[i * 4 + 1] = planes.charCodeAt(count + i)
            data[i * 4 + 2] = planes.charCodeAt(count * 2 + i)
            data[i * 4 + 3] = 255
        }

        return data
    }

    computeData()
    {
        const data = new Uint8Array(this.resolution * this.resolution * 4)

        for(let iZ = 0; iZ < this.resolution; iZ++)
        {
            for(let iX = 0; iX < this.resolution; iX++)
            {
                const x = ((iX + 0.5) / this.resolution - 0.5) * this.size
                const z = ((iZ + 0.5) / this.resolution - 0.5) * this.size
                const i4 = (iZ * this.resolution + iX) * 4

                const islandDistance = this.getIslandDistance(x, z)
                const bridgeDistance = this.getBridgeDistance(x, z)
                const path = Math.max(islandDistance, bridgeDistance) > 0 ? this.getPath(x, z) : 0
                const patches = (Math.sin(x * 0.9 + Math.sin(z * 0.5) * 2) + Math.sin(z * 0.8 + Math.sin(x * 0.4) * 2)) * 0.5

                data[i4    ] = path * 255
                data[i4 + 1] = smoothstep(islandDistance + patches * 0.6, 0.2, 1.8) * (1 - path) * 255
                data[i4 + 2] = this.getDepth(x, z, islandDistance, bridgeDistance) * 255
                data[i4 + 3] = 255
            }
        }

        return data
    }

    setTexture()
    {
        this.texture = new THREE.DataTexture(this.data, this.resolution, this.resolution, THREE.RGBAFormat, THREE.UnsignedByteType)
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
