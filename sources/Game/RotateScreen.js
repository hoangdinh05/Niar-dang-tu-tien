import { Game } from './Game.js'

/**
 * Phones have to lie down: covers everything as long as they are held upright (see rotateScreen.styl).
 * The button turns the page by itself where the browser allows it (Android), otherwise the steps are explained (iPhone).
 */
export class RotateScreen
{
    constructor()
    {
        this.game = Game.getInstance()

        this.element = this.game.domElement.querySelector('.js-rotate-screen')
        this.button = this.element.querySelector('.js-rotate')
        this.help = this.element.querySelector('.js-help')

        const canTurn = !!document.documentElement.requestFullscreen && !!screen.orientation?.lock
        this.button.hidden = !canTurn
        this.help.hidden = canTurn
        this.button.addEventListener('click', () => { this.turn() })

        // The world waits behind. Same condition as in the styles
        const media = matchMedia('(orientation: portrait) and (max-width: 520px) and (pointer: coarse)')
        const update = () => { this.active = media.matches }
        media.addEventListener('change', update)
        update()
    }

    async turn()
    {
        try
        {
            await document.documentElement.requestFullscreen()
            await screen.orientation.lock('landscape')
        }
        catch
        {
            if(document.fullscreenElement)
                document.exitFullscreen()

            this.button.hidden = true
            this.help.hidden = false
        }
    }
}
