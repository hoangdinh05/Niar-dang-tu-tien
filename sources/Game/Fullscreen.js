import { Game } from './Game.js'

/**
 * Whole screen on phones, without the bars of the browser. iPhones don't allow it: no button there
 */
export class Fullscreen
{
    constructor()
    {
        this.game = Game.getInstance()

        this.isSupported = !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen

        this.setTrigger()
    }

    setTrigger()
    {
        this.element = this.game.domElement.querySelector('.js-fullscreen-trigger')

        const { classList } = document.documentElement
        const touch = matchMedia('(pointer: coarse)')
        const updateSupport = () => { classList.toggle('has-fullscreen', this.isSupported && touch.matches) }
        touch.addEventListener('change', updateSupport)
        updateSupport()

        // The phone can leave it by itself, with its back button
        const update = () =>
        {
            const isActive = !!document.fullscreenElement
            classList.toggle('is-fullscreen', isActive)
            this.element.setAttribute('aria-label', isActive ? 'Thoát toàn màn hình' : 'Toàn màn hình')
        }
        document.addEventListener('fullscreenchange', update)
        update()

        this.element.addEventListener('click', async () =>
        {
            this.element.blur()

            if(document.fullscreenElement)
            {
                document.exitFullscreen()
                return
            }

            // Refused by some browsers inside of an app
            if(!await this.enter())
            {
                this.isSupported = false
                updateSupport()
            }
        })
    }

    async enter()
    {
        try
        {
            await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        }
        catch
        {
            return false
        }

        // Stay lying down when the phone allows it
        try { await screen.orientation.lock('landscape') } catch {}

        return true
    }
}
