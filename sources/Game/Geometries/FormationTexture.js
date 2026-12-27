import * as THREE from 'three/webgpu'
import alea from 'seedrandom/lib/alea.js'

const TAU = Math.PI * 2

// Trigrams, from the inside. 1 is a full line, 0 a broken one
const trigrams = [ [ 1, 1, 1 ], [ 0, 1, 1 ], [ 1, 0, 1 ], [ 0, 0, 1 ], [ 0, 0, 0 ], [ 1, 0, 0 ], [ 0, 1, 0 ], [ 1, 1, 0 ] ]

/**
 * Formation (trận pháp) drawn in white on black, to use as an alpha
 * - core: star, trigrams and rings filling the disc
 * - band: only a ring of runes, from 0.8 to 1 of the radius. The runes are invented strokes
 */
export function createFormationTexture(type = 'core', size = 1024)
{
    const rng = new alea(`formation-${type}`)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size

    const context = canvas.getContext('2d')
    context.fillStyle = '#000000'
    context.fillRect(0, 0, size, size)
    context.translate(size * 0.5, size * 0.5)
    context.scale(size * 0.5, size * 0.5)
    context.strokeStyle = '#ffffff'
    context.fillStyle = '#ffffff'
    context.lineCap = 'round'

    const circle = (radius, width, x = 0, y = 0) =>
    {
        context.lineWidth = width
        context.beginPath()
        context.arc(x, y, radius, 0, TAU)
        context.stroke()
    }
    const polygon = (radius, sides, stride, width, offset = 0) =>
    {
        for(let start = 0; start < sides; start++)
        {
            const a = start / sides * TAU + offset
            const b = (start + stride) / sides * TAU + offset
            context.lineWidth = width
            context.beginPath()
            context.moveTo(Math.cos(a) * radius, Math.sin(a) * radius)
            context.lineTo(Math.cos(b) * radius, Math.sin(b) * radius)
            context.stroke()
        }
    }
    // Around the disc, "up" is outward
    const around = (count, radius, draw) =>
    {
        for(let i = 0; i < count; i++)
        {
            context.save()
            context.rotate(i / count * TAU)
            context.translate(0, - radius)
            draw(i)
            context.restore()
        }
    }

    if(type === 'core')
    {
        circle(0.95, 0.008)
        circle(0.74, 0.012)
        circle(0.7, 0.005)
        polygon(0.7, 8, 3, 0.008)
        polygon(0.7, 4, 1, 0.005, Math.PI * 0.25)
        circle(0.27, 0.012)
        circle(0.2, 0.005)
        polygon(0.2, 3, 1, 0.006, - Math.PI * 0.5)
        polygon(0.2, 3, 1, 0.006, Math.PI * 0.5)

        around(8, 0.7, () =>
        {
            context.fillStyle = '#000000'
            context.beginPath()
            context.arc(0, 0, 0.045, 0, TAU)
            context.fill()
            context.fillStyle = '#ffffff'
            circle(0.045, 0.008)
            circle(0.012, 0.012)
        })

        around(8, 0.845, (index) =>
        {
            trigrams[index].forEach((full, line) =>
            {
                const y = 0.045 - line * 0.045 - 0.011
                context.fillRect(- 0.085, y, full ? 0.17 : 0.07, 0.022)
                if(!full)
                    context.fillRect(0.015, y, 0.07, 0.022)
            })
        })
    }
    else
    {
        circle(0.985, 0.012)
        circle(0.955, 0.004)
        circle(0.815, 0.008)

        around(72, 0.97, () => { context.fillRect(- 0.002, - 0.012, 0.004, 0.024) })
        around(28, 0.885, () =>
        {
            const step = 0.034
            const point = () => [ (Math.floor(rng() * 3) - 1) * step, (Math.floor(rng() * 3) - 1) * step * 1.25 ]
            context.lineWidth = 0.011

            for(let i = 0; i < 4; i++)
            {
                const [ x, y ] = point()
                const isVertical = rng() < 0.45
                context.beginPath()
                context.moveTo(isVertical ? x : - step, isVertical ? - step * 1.25 : y)
                context.lineTo(isVertical ? x : step * (rng() < 0.3 ? 0 : 1), isVertical ? step * 1.25 : y)
                context.stroke()
            }
        })
    }

    const formationTexture = new THREE.CanvasTexture(canvas)
    formationTexture.anisotropy = 4

    return formationTexture
}
