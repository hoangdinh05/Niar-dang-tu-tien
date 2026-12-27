import gsap from 'gsap'
import { uniform } from 'three/tsl'
import { Game } from './Game.js'
import { Events } from './Events.js'
import { palette, day } from '../data/alignment.js'

/**
 * "Chính đạo / Tà đạo": the same world, in jade or under a red moon. Kept in the browser
 */
export class Alignment
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()
        this.palette = palette
        this.day = day
        this.isDemonic = localStorage.getItem('alignment') === 'demonic'
        this.strength = uniform(this.isDemonic ? 1 : 0) // From jade to demonic
        this.updateClass()
    }

    // Once the inputs are there
    start()
    {
        this.element = this.game.domElement.querySelector('.js-alignment-trigger')
        this.element.addEventListener('click', () =>
        {
            this.element.blur()
            this.toggle()
        })
        this.updateElement()

        this.sound = this.game.audio.register({
            path: 'sounds/reveal/reveal-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5
        })

        this.game.inputs.addActions([
            { name: 'alignment', categories: [ 'wandering' ], keys: [ 'Keyboard.KeyY' ] },
        ])
        this.game.inputs.events.on('alignment', (action) =>
        {
            if(action.active)
                this.toggle()
        })
    }

    updateClass()
    {
        document.documentElement.classList.toggle('is-demonic', this.isDemonic)
    }

    updateElement()
    {
        this.element.setAttribute('aria-label', this.isDemonic ? 'Trở về Chính đạo' : 'Bước vào Tà đạo')
    }

    toggle()
    {
        if(this.game.reveal.step < 2 || !this.game.tribulation?.isIdle)
            return

        this.set(!this.isDemonic)
        this.sound.play()

        if(this.isDemonic)
            this.game.comic.splash({ title: 'Tà Đạo', text: 'Trời đổi sắc, trăng hóa đỏ', color: '#ff3d55' })
        else
            this.game.comic.splash({ title: 'Chính Đạo', text: 'Mây tan, ngọc sáng trở lại', color: '#27e0ae' })
    }

    set(isDemonic)
    {
        this.isDemonic = isDemonic
        localStorage.setItem('alignment', isDemonic ? 'demonic' : 'righteous')
        this.updateClass()
        this.updateElement()
        gsap.to(this.strength, { value: isDemonic ? 1 : 0, duration: 3, ease: 'power1.inOut', overwrite: true })
        this.events.trigger('change')
    }
}
