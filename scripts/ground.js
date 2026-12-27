/**
 * Shape of the islands, computed once here instead of on the machine of each visitor.
 * Used by vite.config.js, which gives the result to the page as "virtual:ground"
 */
import { Islands } from '../sources/Game/Islands.js'
import { terrainSize } from '../sources/data/islands.js'

const islands = new Islands(terrainSize)
const count = islands.data.length / 4
const planes = Buffer.alloc(count * 3)

// One channel after the other, a lot smaller once compressed. The last one is always full
for(let i = 0; i < count; i++)
{
    for(let channel = 0; channel < 3; channel++)
        planes[channel * count + i] = islands.data[i * 4 + channel]
}

process.stdout.write(planes.toString('base64'))
