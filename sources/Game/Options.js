import { Game } from './Game.js'

export class Options
{
    constructor()
    {
        this.game = Game.getInstance()
        this.element = this.game.menu.items.get('options').contentElement

        this.setSound()
        this.setSeason()
        this.setQuality()
        this.setReset()
    }

    setSound()
    {
        // In the options and on the screen, both hidden until the sounds are ready (see Audio.js)
        const elements = this.game.domElement.querySelectorAll('.js-audio-toggle')

        for(const element of elements)
            element.addEventListener('click', this.game.audio.mute.toggle)
    }

    setSeason()
    {
        const element = this.element.querySelector('.js-season')
        const text = element.querySelector('span')
        const { seasons } = this.game

        const update = () => { text.textContent = seasons.label }
        update()

        element.addEventListener('click', () => { seasons.next() })
        seasons.events.on('change', update)
    }

    setQuality()
    {
        const element = this.element.querySelector('.js-quality-toggle')
        const text = element.querySelector('span')
        const { quality } = this.game

        const update = () => { text.textContent = quality.level === 0 ? 'Cao' : 'Thấp' }
        update()

        element.addEventListener('click', () => { quality.choose(quality.level === 0 ? 1 : 0) })
        quality.events.on('change', update)
    }

    setReset()
    {
        const element = this.element.querySelector('.js-reset')

        element.addEventListener('click', () =>
        {
            this.game.reset()
            this.game.menu.close()
        })
    }
}
