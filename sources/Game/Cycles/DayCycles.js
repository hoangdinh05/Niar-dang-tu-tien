import * as THREE from 'three/webgpu'
import { Cycles } from './Cycles.js'
import { lerp } from '../utilities/maths.js'

const presets = {
    day:   { revealColor: new THREE.Color('#5fffd0'), revealIntensity: 12, electricField: 0, temperature: 0, lightColor: new THREE.Color('#fff6ec'), lightIntensity: 1.2, shadowColor: new THREE.Color('#527f96'), fogColorA: new THREE.Color('#c4f5ea'), fogColorB: new THREE.Color('#8ed3d6'), fogNearRatio: 0.315, fogFarRatio: 1.25 },
    dusk:  { revealColor: new THREE.Color('#ffb98a'), revealIntensity: 5.55, electricField: 0.25, temperature: 0, lightColor: new THREE.Color('#ffab7d'), lightIntensity: 1.2, shadowColor: new THREE.Color('#2b3f94'), fogColorA: new THREE.Color('#3f9fae'), fogColorB: new THREE.Color('#ffa588'), fogNearRatio: 0, fogFarRatio: 1.25 },
    night: { revealColor: new THREE.Color('#7affda'), revealIntensity: 10, electricField: 1, temperature: -5, lightColor: new THREE.Color('#4a93a8'), lightIntensity: 2.6, shadowColor: new THREE.Color('#0a3358'), fogColorA: new THREE.Color('#0b3a52'), fogColorB: new THREE.Color('#14505a'), fogNearRatio: -0.85, fogFarRatio: 1 },
    dawn:  { revealColor: new THREE.Color('#ffd0a0'), revealIntensity: 4.85, electricField: 0.25, temperature: 0, lightColor: new THREE.Color('#ffc79c'), lightIntensity: 1.2, shadowColor: new THREE.Color('#3a6fa0'), fogColorA: new THREE.Color('#ffd6c4'), fogColorB: new THREE.Color('#9adfcf'), fogNearRatio: 0.3, fogFarRatio: 1.25 },
}

export class DayCycles extends Cycles
{
    constructor()
    {
        const forcedProgress = import.meta.env.VITE_DAY_CYCLE_PROGRESS ? parseFloat(import.meta.env.VITE_DAY_CYCLE_PROGRESS) : null
        super('🕜 Day Cycles', 4 * 60, forcedProgress, false)
    }

    get presets()
    {
        return presets
    }

    getKeyframesDescriptions()
    {
        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this, 'duration', { min: 1, max: 60 * 10, step: 1 })

            for(const presetKey in presets)
            {
                const preset = presets[presetKey]
                const presetsDebugPanel = this.debugPanel.addFolder({
                    title: presetKey,
                    expanded: true,
                })

                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.revealColor, 'revealColor')
                presetsDebugPanel.addBinding(preset, 'revealIntensity', { min: 0, max: 20, step: 0.001 })
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.lightColor, 'lightColor')
                presetsDebugPanel.addBinding(preset, 'lightIntensity', { min: 0, max: 20 })
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.shadowColor, 'shadowColor')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.fogColorA, 'fogColorA')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.fogColorB, 'fogColorB')
                presetsDebugPanel.addBinding(preset, 'fogNearRatio', { label: 'near', min: -2, max: 2, step: 0.001 })
                presetsDebugPanel.addBinding(preset, 'fogFarRatio', { label: 'far', min: -2, max: 2, step: 0.001 })
            }
        }

        return [
            [
                { properties: presets.day, stop: 0.0 }, // day
                { properties: presets.day, stop: 0.15 }, // day
                { properties: presets.dusk, stop: 0.25 }, // Dusk
                { properties: presets.night, stop: 0.35 }, // Night
                { properties: presets.night, stop: 0.6 }, // Night
                { properties: presets.dawn, stop: 0.8 }, // Dawn
                { properties: presets.day, stop: 0.9 }, // day
            ]
        ]
    }

    // Always the night on the demonic path
    getIntervalProgress(progress)
    {
        return this.game.alignment.isDemonic ? 0.5 : progress
    }

    adjustProperty(key, property)
    {
        const { strength, day } = this.game.alignment
        const value = day[key]

        if(strength.value === 0 || typeof value === 'undefined')
            return

        if(property.type === 'color')
            property.value.lerp(value, strength.value)
        else
            property.value = lerp(property.value, value, strength.value)
    }

    getIntervalDescriptions()
    {
        return [
            { name: 'night', start: 0.25, end: 0.7 },
            { name: 'deepNight', start: 0.35, end: 0.6 },
        ]
    }
}