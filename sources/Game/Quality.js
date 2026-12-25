import { Events } from './Events.js'
import { Game } from './Game.js'

export class Quality
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()

        const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
        const chosen = localStorage.getItem('quality')
        this.level = chosen !== null ? (chosen === '0' ? 0 : 1) : (isMobile ? 1 : 0) // 0 = highest quality
        this.automatic = chosen === null
        this.pixelRatioMaxes = [ 1.5, 1.25, 1 ] // In low quality, from the sharpest
        this.step = 0

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.game.debug.panel.addFolder({
                title: '⚙️ Quality',
                expanded: false,
            })

            this.game.debug.addButtons(
                debugPanel,
                {
                    low: () =>
                    {
                        this.changeLevel(1)
                    },
                    high: () =>
                    {
                        this.changeLevel(0)
                    },
                },
                'change'
            )
        }
    }

    // Once the viewport and the ticker are there
    start()
    {
        this.updatePixelRatio()
        this.setAutomatic()
    }

    updatePixelRatio()
    {
        this.game.viewport.setPixelRatioMax(this.level === 0 ? 2 : this.pixelRatioMaxes[this.step])
    }

    // Measure the frame rate and go lower while it is too slow. Never goes back up by itself
    setAutomatic()
    {
        const duration = 3000
        const target = 40
        let ignoreUntil = 0
        let lastTime = null
        let elapsed = 0
        let frames = 0
        let slowCount = 0
        let fpsBefore = null // Before the last change

        const restart = (delay = 0) =>
        {
            ignoreUntil = performance.now() + delay
            lastTime = null
            elapsed = 0
            frames = 0
        }

        this.game.ticker.events.on('tick', () =>
        {
            if(!this.automatic)
                return

            const time = performance.now()

            // Not during the intro, in the menus or when the page was in the background
            if(this.game.reveal?.step !== 2 || document.hidden || !this.game.inputs.filters.has('wandering'))
            {
                restart(4000)
                return
            }

            if(time < ignoreUntil)
                return

            if(lastTime !== null)
            {
                const delta = time - lastTime

                if(delta > 500)
                {
                    restart(1000)
                    return
                }

                elapsed += delta
                frames++
            }
            lastTime = time

            if(elapsed < duration)
                return

            const fps = frames / elapsed * 1000
            restart()

            // The last change did not help (the browser may limit the frame rate to save the battery): keep the image as it is
            if(fpsBefore !== null)
            {
                if(fps < fpsBefore * 1.05)
                    this.automatic = false

                fpsBefore = null
                return
            }

            // Twice in a row, to ignore the hiccups
            slowCount = fps < target ? slowCount + 1 : 0

            if(slowCount >= 2)
            {
                slowCount = 0

                if(this.lower())
                {
                    fpsBefore = fps
                    restart(4000)
                }
                else
                    this.automatic = false
            }
        }, 999)
    }

    lower()
    {
        if(this.level === 0)
        {
            this.changeLevel(1)
            return true
        }

        // Skip the steps which change nothing on this screen
        while(this.step < this.pixelRatioMaxes.length - 1)
        {
            const { pixelRatio } = this.game.viewport
            this.step++
            this.updatePixelRatio()

            if(this.game.viewport.pixelRatio < pixelRatio)
                return true
        }

        return false
    }

    // By the visitor, from the options. Kept for the next visits
    choose(level)
    {
        this.automatic = false
        this.step = 0
        localStorage.setItem('quality', level)
        this.changeLevel(level)
        this.updatePixelRatio()
    }

    changeLevel(level = 0)
    {
        // Same
        if(level === this.level)
            return
            
        this.level = level
        this.updatePixelRatio()
        this.events.trigger('change', [ this.level ])
    }
}