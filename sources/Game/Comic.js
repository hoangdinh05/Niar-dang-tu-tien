import alea from 'seedrandom/lib/alea.js'
import { Game } from './Game.js'

/**
 * Drawn like the pages of a comic, on top of the world: speed lines when boosting and big titles for the strong moments
 */
export class Comic
{
    constructor()
    {
        this.game = Game.getInstance()

        this.isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches
        this.rng = new alea('comic')
        this.element = this.game.domElement.querySelector('.js-comic')
        this.panelElement = this.element.querySelector('.js-panel')
        this.titleElement = this.element.querySelector('.js-title')
        this.textElement = this.element.querySelector('.js-text')
        this.brushElement = this.element.querySelector('.js-brush')
        this.panelLines = [ ...this.element.querySelectorAll('.js-panel-line') ]

        this.speed = {}
        this.speed.element = this.game.domElement.querySelector('.js-speed-lines')
        this.speed.canvases = [ ...this.speed.element.children ]
        this.speed.color = null
        this.speed.opacity = 0

        for(const canvas of this.panelLines)
            this.drawLines(canvas, '#ffffff', { count: 90, inner: 0.25 })

        this.panelElement.addEventListener('animationend', (event) =>
        {
            if(event.target === this.panelElement)
                this.element.classList.remove('is-visible')
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 12)
    }

    // Wedges pointing at the center
    drawLines(canvas, color, { count, inner })
    {
        const size = 512
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')
        context.translate(size * 0.5, size * 0.5)
        context.fillStyle = color

        for(let i = 0; i < count; i++)
        {
            const angle = this.rng() * Math.PI * 2
            const width = 0.004 + this.rng() ** 2 * 0.022
            const start = (inner + this.rng() * (1 - inner) * 0.8) * size * 0.5
            const end = size * 0.75

            context.beginPath()
            context.moveTo(Math.cos(angle) * start, Math.sin(angle) * start)
            context.lineTo(Math.cos(angle - width) * end, Math.sin(angle - width) * end)
            context.lineTo(Math.cos(angle + width) * end, Math.sin(angle + width) * end)
            context.fill()
        }
    }

    // One dry stroke of a large brush
    drawBrush(color)
    {
        const canvas = this.brushElement
        const width = 1024
        const height = 256
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        context.strokeStyle = color
        context.lineCap = 'round'

        for(let i = 0; i < 110; i++)
        {
            const ratio = this.rng() * 2 - 1
            const y = height * 0.5 + ratio * height * 0.32
            const start = width * (0.02 + this.rng() * 0.07 + ratio * ratio * 0.05)
            const end = width * (0.98 - this.rng() ** 2 * 0.4 - ratio * ratio * 0.1)

            context.globalAlpha = 0.35 + this.rng() * 0.6
            context.lineWidth = 1 + this.rng() * 7
            context.beginPath()
            context.moveTo(start, y + 26)
            context.quadraticCurveTo(width * 0.45, y - 34, end, y + 8 + this.rng() * 8)
            context.stroke()
        }
    }

    splash({ title, text = '', color = '#27e0ae', broken = false })
    {
        this.titleElement.textContent = title
        this.textElement.textContent = text
        this.element.style.setProperty('--comic-color', color)
        this.element.classList.toggle('is-broken', broken)
        this.drawBrush(color)

        this.element.classList.remove('is-visible')
        void this.element.offsetWidth
        this.element.classList.add('is-visible')

        if(!this.isCalm)
            this.game.view.roll.kick(0.5)
    }

    update()
    {
        const rider = this.game.world.swordRider

        if(this.isCalm || !rider)
            return

        // Stronger with the realm
        const { speed } = this
        const strength = this.game.reveal.step === 2 && this.game.inputs.filters.has('wandering') ? rider.boost * rider.speedRatio : 0
        const opacity = Math.round(strength * (0.4 + this.game.cultivation.realm * 0.12) * 20) / 20

        if(opacity === speed.opacity)
            return

        // Ink by day, light in the dark
        if(speed.opacity === 0)
        {
            const isDark = this.game.alignment.isDemonic || this.game.dayCycles.intervalEvents.get('night').inInterval
            const color = isDark ? '#ffffff' : '#0b3b40'

            if(color !== speed.color)
            {
                speed.color = color
                for(const canvas of speed.canvases)
                    this.drawLines(canvas, color, { count: 70, inner: 0.62 })
            }
        }

        speed.opacity = opacity
        speed.element.style.opacity = opacity
        speed.element.classList.toggle('is-visible', opacity > 0)
    }
}
