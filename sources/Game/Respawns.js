import * as THREE from 'three/webgpu'
import { Game } from './Game.js'
import islandsData from '../data/islands.js'

export class Respawns
{
    constructor(defaultName = 'landing')
    {
        this.game = Game.getInstance()
        this.defaultName = defaultName

        this.setItems()
    }

    setItems()
    {
        this.items = new Map()

        for(const island of islandsData)
        {
            this.items.set(island.name, {
                name: island.name,
                position: new THREE.Vector3(island.respawn.position[0], 4, island.respawn.position[1]),
                rotation: island.respawn.rotation
            })
        }
    }

    getByName(name)
    {
        return this.items.get(name)
    }

    getDefault()
    {
        return this.items.get(this.defaultName)
    }

    getClosest(position)
    {
        let closestItem = null
        let closestDistance = Infinity

        this.items.forEach((item) =>
        {
            const distance = Math.hypot(item.position.x - position.x, item.position.z - position.z)

            if(distance < closestDistance)
            {
                closestDistance = distance
                closestItem = item
            }
        })

        return closestItem
    }
}
