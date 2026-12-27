import * as THREE from 'three/webgpu'
import { color, mix, normalWorld, smoothstep, uniform, vec3 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from './Game.js'
import { Events } from './Events.js'
import seasons, { getSeasonName } from '../data/seasons.js'
import { remapClamp } from './utilities/maths.js'

/**
 * Season of the world: the one of today, or the one chosen in the options
 */
export class Seasons
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()
        this.names = Object.keys(seasons)
        this.automaticName = getSeasonName()
        this.snow = uniform(0) // On the trees and the roofs
        this.warmth = uniform(0) // Nights of spring and autumn
        this.colors = {}

        const saved = localStorage.getItem('season')
        this.forcedName = this.names.includes(saved) ? saved : null
        this.name = this.forcedName ?? this.automaticName

        for(const name in this.palette)
        {
            const value = this.palette[name]
            this.colors[name] = Array.isArray(value) ? value.map(_value => uniform(color(_value))) : uniform(color(value))
        }

        this.game.yearCycles.override.start(this.current.year, 0)
        this.game.alignment.events.on('change', () => { this.updateColors() })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 11)
    }

    get current()
    {
        return seasons[this.name]
    }

    get palette()
    {
        return this.game.alignment.isDemonic ? this.game.alignment.palette : this.current.colors
    }

    get label()
    {
        return this.forcedName ? this.current.label : `Tự động (${this.current.label})`
    }

    // Today, then each season
    next()
    {
        const index = this.forcedName ? this.names.indexOf(this.forcedName) : - 1
        this.set(this.names[index + 1] ?? null)
    }

    set(name = null)
    {
        this.forcedName = name
        this.name = name ?? this.automaticName

        if(name)
            localStorage.setItem('season', name)
        else
            localStorage.removeItem('season')

        this.game.yearCycles.override.start(this.current.year, 0)

        this.updateColors()

        // Do not wait for the weather
        const { snow } = this.game.world
        if(snow)
            gsap.to(snow.elevation, { value: this.current.snow, duration: 2, overwrite: true })

        this.events.trigger('change')
    }

    updateColors()
    {
        for(const colorName in this.colors)
        {
            const uniforms = [ this.colors[colorName] ].flat()
            const values = [ this.palette[colorName] ].flat()

            uniforms.forEach((_uniform, index) =>
            {
                const { r, g, b } = new THREE.Color(values[index])
                gsap.to(_uniform.value, { r, g, b, duration: 2, overwrite: true })
            })
        }
    }

    // White on what looks up
    addSnow(baseNode, low = 0.1, high = 0.5)
    {
        return mix(baseNode, color('#f3fbff'), smoothstep(low, high, normalWorld.y).mul(this.snow))
    }

    // The blue light of the night turns pink into purple and gold into black: keep the blossoms and the autumn leaves warm
    getWarmColors(name, gain = 1)
    {
        return this.colors[name].map(_uniform => _uniform.mul(mix(vec3(1), vec3(3.4, 1.25, 1.1).mul(gain), this.warmth)))
    }

    update()
    {
        if(this.game.world?.builder) // The world comes after the loading
            this.warmth.value = [ 'spring', 'autumn' ].includes(this.name) && !this.game.alignment.isDemonic ? this.game.world.builder.night.value : 0

        if(this.game.world?.snow)
            this.snow.value = remapClamp(this.game.world.snow.elevation.value, - 0.6, 0, 0, 0.95)
    }
}
