import { Game } from './Game.js'

/**
 * Way out when the loading ring is stuck: explains and offers to load the page again.
 * Hidden by itself if the loading finally moves on
 */
export class LoadingHelp
{
    constructor()
    {
        this.game = Game.getInstance()

        this.patience = 20 * 1000
        this.element = this.game.domElement.querySelector('.js-loading-help')
        this.element.querySelector('.js-reload').addEventListener('click', () => { location.reload() })

        this.progress()

        this.interval = setInterval(() =>
        {
            // Nothing moves in a hidden tab
            if(document.hidden)
                this.time = performance.now()

            if(performance.now() - this.time > this.patience)
                this.show()
        }, 1000)
    }

    progress()
    {
        this.time = performance.now()

        if(!this.failed)
            this.element.hidden = true
    }

    show()
    {
        this.element.hidden = false
    }

    fail(error)
    {
        console.error('Loading failed', error)
        this.failed = true
        this.show()
    }

    end()
    {
        clearInterval(this.interval)
        this.element.hidden = true
    }
}
