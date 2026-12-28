import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'

/**
 * Loading ring drawn in a worker and laid on the ground above the 3D.
 * The loading keeps the main thread busy, up to a second at once: the ring of Intro.js would freeze then jump.
 * If anything goes wrong here, that one is displayed instead
 */
export class LoadingRing
{
    constructor(intro, onReady, onFail)
    {
        this.game = Game.getInstance()
        this.intro = intro
        this.onReady = onReady
        this.onFail = onFail

        this.radius = 4.7 // Of the whole drawing, on the ground
        this.size = 1000 // Before being laid on the ground
        this.ready = false
        this.transform = null
        this.colorKey = null
        this.finished = new Promise(resolve => { this.resolveFinished = resolve })

        this.setElement()
        this.setWorker()
    }

    static isSupported()
    {
        return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype
    }

    setElement()
    {
        const { height, pixelRatio } = this.game.viewport
        const resolution = Math.round(Math.min(1280, Math.max(768, height * pixelRatio)))

        this.element = document.createElement('canvas')
        this.element.className = 'loading-ring'
        this.element.width = resolution
        this.element.height = resolution
        this.element.setAttribute('aria-hidden', 'true')
        this.game.canvasElement.after(this.element)
    }

    setWorker()
    {
        this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })

        this.worker.addEventListener('error', () => { this.fail() })
        this.worker.addEventListener('message', ({ data }) =>
        {
            if(data.type === 'ready')
            {
                this.ready = true
                this.onReady()
            }
            else if(data.type === 'finished')
            {
                this.resolveFinished(data.time)
            }
        })

        const canvas = this.element.transferControlToOffscreen()
        const { line, lineWidth, core, band } = this.intro.radii
        const radii = { line: line / this.radius, lineWidth: lineWidth / this.radius, core: core / this.radius, band: band / this.radius }

        this.worker.postMessage({ type: 'setup', canvas, radii, ...this.getColor() }, [ canvas ])
    }

    getColor()
    {
        const { color, intensity } = this.game.reveal
        const { r, g, b } = color.value
        this.colorKey = [ r, g, b, intensity.value / 10 ].map(value => Math.round(value * 20)).join()

        return { color: [ r, g, b ], intensity: intensity.value }
    }

    start(value, time)
    {
        this.worker.postMessage({ type: 'start', value, time })
        this.update()
        this.element.classList.add('is-visible')
    }

    setProgress(progress)
    {
        this.worker?.postMessage({ type: 'progress', progress })
    }

    update()
    {
        if(!this.worker)
            return

        const { colorKey } = this
        const color = this.getColor()
        if(this.colorKey !== colorKey)
            this.worker.postMessage({ type: 'color', ...color })

        this.place()
    }

    // Lays the canvas on the ground, seen by the camera
    place()
    {
        const { camera } = this.game.view
        const { width, height } = this.game.viewport
        const { center } = this.intro
        const { radius, size } = this

        const project = (x, z, w) => new THREE.Vector4(x, 0, z, w)
            .applyMatrix4(camera.matrixWorldInverse)
            .applyMatrix4(camera.projectionMatrix)

        // Same orientation as the meshes of Intro.js: the right of the drawing goes to -z, its bottom to +x
        const step = radius * 2 / size
        const right = project(0, - step, 0)
        const bottom = project(step, 0, 0)
        const corner = project(center.x - radius, center.z + radius, 1)

        const toColumn = ({ x, y, w }) => [ (x + w) * width * 0.5, (w - y) * height * 0.5, 0, w ]
        const matrix = [ toColumn(right), toColumn(bottom), [ 0, 0, corner.w, 0 ], toColumn(corner) ].flat().map(value => (value / corner.w).toFixed(10))
        const transform = `matrix3d(${matrix.join()})`

        if(transform !== this.transform)
        {
            this.transform = transform
            this.element.style.transform = transform
        }
    }

    fail()
    {
        if(!this.worker)
            return

        console.warn('LoadingRing > Not available, back to the simple one')
        this.destroy()
        this.onFail()
    }

    // Fades above the one of Intro.js
    hide()
    {
        // Too late to be displayed
        if(!this.ready)
        {
            this.destroy()
            return
        }

        this.element.classList.remove('is-visible')
        setTimeout(() => { this.destroy() }, 400)
    }

    destroy()
    {
        this.worker?.terminate()
        this.worker = null
        this.element.remove()
    }
}
