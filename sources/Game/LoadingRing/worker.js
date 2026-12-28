import { drawFormation } from '../Geometries/drawFormation.js'
import { RingMotion } from './RingMotion.js'

/**
 * Draws the loading ring seen from above, away from the main thread which is busy with the loading.
 * Same look as the one of Intro.js
 */
const TAU = Math.PI * 2
const motion = new RingMotion()

let context = null
let radii = null // Of the parts, 1 being half of the canvas
let formations = null
let layers = null
let time = 0
let finished = false

const createCanvas = size => new OffscreenCanvas(size, size)

// Color multiplied by an intensity, as displayed on the screen
const getColor = (color, intensity) => color.map(channel => Math.round(255 * Math.pow(Math.min(1, channel * intensity), 1 / 2.2)))

// The white strokes become the alpha
const tint = (formation, [ r, g, b ]) =>
{
    const canvas = createCanvas(formation.width)
    const image = formation.getContext('2d').getImageData(0, 0, formation.width, formation.height)
    const { data } = image

    for(let i = 0; i < data.length; i += 4)
    {
        data[i + 3] = data[i]
        data[i] = r
        data[i + 1] = g
        data[i + 2] = b
    }

    canvas.getContext('2d').putImageData(image, 0, 0)
    return canvas
}

// Glow around a line, from its center to the outside
const addGlow = (gradient, position, spread, [ r, g, b ]) =>
{
    for(let i = - 8; i <= 8; i++)
    {
        const distance = Math.abs(i) / 8
        gradient.addColorStop(Math.min(1, Math.max(0, position + i / 8 * spread)), `rgba(${r}, ${g}, ${b}, ${0.75 * Math.pow(1 - distance, 2)})`)
    }
}

const setLayers = (color, intensity) =>
{
    const size = context.canvas.width
    const half = size * 0.5
    const glow = getColor(color, 1)

    // Line of the ring and its glow
    const ring = createCanvas(size)
    const ringContext = ring.getContext('2d')
    const spread = 0.11
    const gradient = ringContext.createRadialGradient(half, half, 0, half, half, half)
    addGlow(gradient, radii.line, spread, glow)
    ringContext.fillStyle = gradient
    ringContext.arc(half, half, half * (radii.line + spread), 0, TAU)
    ringContext.arc(half, half, half * (radii.line - spread), 0, TAU, true)
    ringContext.fill()
    ringContext.strokeStyle = `rgb(${getColor(color, intensity)})`
    ringContext.lineWidth = half * radii.lineWidth
    ringContext.beginPath()
    ringContext.arc(half, half, half * radii.line, 0, TAU)
    ringContext.stroke()

    layers = {
        ring,
        core: tint(formations.core, getColor(color, intensity * 0.16)),
        band: tint(formations.band, getColor(color, intensity * 0.13)),
    }
}

const draw = () =>
{
    const { canvas } = context
    const half = canvas.width * 0.5

    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.translate(half, half)

    // Same start and same direction for all the parts
    const clip = (progress) =>
    {
        context.save()

        if(progress < 1)
        {
            context.beginPath()
            context.moveTo(0, 0)
            context.arc(0, 0, half, - Math.PI, - Math.PI + TAU * progress)
            context.closePath()
            context.clip()
        }
    }

    if(motion.value <= 0)
        return

    clip(motion.value / 0.96) // The end is never fully reached
    for(const [ name, radius, speed ] of [ [ 'core', radii.core, 0.12 ], [ 'band', radii.band, - 0.07 ] ])
    {
        context.save()
        context.rotate(motion.time * speed)
        context.drawImage(layers[name], - half * radius, - half * radius, half * radius * 2, half * radius * 2)
        context.restore()
    }
    context.restore()

    clip(motion.value)
    context.drawImage(layers.ring, - half, - half)
    context.restore()
}

const next = globalThis.requestAnimationFrame?.bind(globalThis) ?? (callback => setTimeout(() => { callback(performance.now()) }, 16))

const update = (now) =>
{
    next(update)

    // Enough for the eye, the rest of the power goes to the loading
    if(now - time < 14)
        return

    const delta = Math.min(0.1, Math.max(0, (now - time) / 1000))
    time = now

    motion.update(delta)
    draw()

    if(motion.finished && !finished)
    {
        finished = true
        postMessage({ type: 'finished', time: motion.time })
    }
}

const actions = {
    setup({ canvas, radii: _radii, color, intensity })
    {
        context = canvas.getContext('2d')
        radii = _radii

        const size = Math.min(1024, canvas.width)
        formations = { core: createCanvas(size), band: createCanvas(size) }
        for(const name in formations)
            drawFormation(formations[name], name)

        setLayers(color, intensity)
        postMessage({ type: 'ready' })
    },

    start({ value, time: _time })
    {
        motion.value = value
        motion.time = _time
        next((now) =>
        {
            time = now
            update(now)
        })
    },

    progress({ progress })
    {
        motion.progress = progress
    },

    color({ color, intensity })
    {
        setLayers(color, intensity)
    },
}

addEventListener('message', ({ data }) => { actions[data.type](data) })
