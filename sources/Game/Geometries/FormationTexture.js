import * as THREE from 'three/webgpu'
import { drawFormation } from './drawFormation.js'

// To use as an alpha (see drawFormation.js)
export function createFormationTexture(type = 'core', size = 1024)
{
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    drawFormation(canvas, type)

    const formationTexture = new THREE.CanvasTexture(canvas)
    formationTexture.anisotropy = 4

    return formationTexture
}
