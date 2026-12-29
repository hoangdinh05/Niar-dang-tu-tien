import * as THREE from 'three/webgpu'
import { materialReference, mix, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from './MeshDefaultMaterial.js'

/**
 * Materials which only differ by their colours. All the ones of a family use the same shader, prepared once
 */
export class TintedMaterials
{
    constructor()
    {
        this.game = Game.getInstance()
        this.families = new Map()
    }

    // The colours and the numbers are read on each material (see "values" in MeshDefaultMaterial.js)
    create(family, values, createTemplate)
    {
        if(!this.families.has(family))
            this.families.set(family, createTemplate())

        return new MeshDefaultMaterial({ like: this.families.get(family), values })
    }

    createFlat(tint)
    {
        return this.create('flat', { tint: new THREE.Color(tint) }, () => new MeshDefaultMaterial({ colorNode: materialReference('tint', 'color'), hasWater: false }))
    }

    // White on top in winter
    createSnowy(tint, snowLow, snowHigh)
    {
        return this.create('snowy', { tint: new THREE.Color(tint), snowLow, snowHigh }, () => new MeshDefaultMaterial({
            colorNode: this.game.seasons.addSnow(materialReference('tint', 'color'), materialReference('snowLow', 'float'), materialReference('snowHigh', 'float')),
            hasWater: false,
        }))
    }

    // Another colour on the demonic path
    createPath(tint, tintDemonic = tint)
    {
        return this.create('path', { tint: new THREE.Color(tint), tintDemonic: new THREE.Color(tintDemonic) }, () => new MeshDefaultMaterial({
            colorNode: mix(materialReference('tint', 'color'), materialReference('tintDemonic', 'color'), this.game.alignment.strength),
            hasLightBounce: false,
            hasWater: false,
        }))
    }

    // Lit by itself, more at night ("night" goes from 0 to 1)
    createLit(tint, light, dayRatio, nightGain, nightRatio, night)
    {
        return this.create('lit', { tint: new THREE.Color(tint), light: new THREE.Color(light), dayRatio, nightGain, nightRatio }, () =>
        {
            const material = new MeshDefaultMaterial({ colorNode: materialReference('tint', 'color'), hasWater: false })
            const litOutput = material.outputNode
            const ratio = mix(materialReference('dayRatio', 'float'), materialReference('nightRatio', 'float'), night)
            const lightColor = materialReference('light', 'color').mul(mix(1, materialReference('nightGain', 'float'), night))
            material.outputNode = vec4(mix(litOutput.rgb, lightColor, ratio), litOutput.a)
            return material
        })
    }

    // White text on a black drawing. The ink stays readable at night and in the shadows
    createText(drawing, background, ink, inkLight)
    {
        return this.create('text', { drawing, tint: new THREE.Color(background), ink: new THREE.Color(ink), inkLight }, () =>
        {
            const mask = materialReference('drawing', 'texture').r
            const inkColor = materialReference('ink', 'color')
            const material = new MeshDefaultMaterial({ colorNode: mix(materialReference('tint', 'color'), inkColor, mask), hasWater: false })
            const litOutput = material.outputNode
            material.outputNode = vec4(mix(litOutput.rgb, inkColor, mask.mul(materialReference('inkLight', 'float'))), litOutput.a)
            return material
        })
    }
}
