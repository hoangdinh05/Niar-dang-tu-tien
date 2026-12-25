import { Game } from './Game.js'
import { Inputs } from './Inputs/Inputs.js'

/**
 * "!" button and its panel: what can be done here, the controls and the achievements
 */
export class Guide
{
    constructor()
    {
        this.game = Game.getInstance()

        this.modal = this.game.modals.items.get('guide')
        this.element = this.modal.element

        this.setTabs()
        this.setTrigger()
        this.setActions()
        this.setInputs()
    }

    setTabs()
    {
        this.tabs = [ ...this.element.querySelectorAll('.js-guide-tab') ].map(tabElement =>
        {
            const { name } = tabElement.dataset
            tabElement.addEventListener('click', () => { this.goTo(name) })

            return { name, tabElement, contentElement: this.element.querySelector(`#guide-${name}`) }
        })

        this.goTo(this.tabs[0].name)
    }

    goTo(name)
    {
        this.current = this.tabs.find(tab => tab.name === name)

        for(const tab of this.tabs)
        {
            const isCurrent = tab === this.current
            tab.tabElement.classList.toggle('is-active', isCurrent)
            tab.tabElement.setAttribute('aria-selected', isCurrent)
            tab.contentElement.hidden = !isCurrent
        }

        // Show the controls of the device in use
        if(name === 'controls')
        {
            const names = { [Inputs.MODE_GAMEPAD]: 'gamepad', [Inputs.MODE_MOUSEKEYBOARD]: 'mouse-keyboard', [Inputs.MODE_TOUCH]: 'touch' }
            this.modal.tabs.goTo(names[this.game.inputs.mode])
        }
    }

    open(name = 'features')
    {
        this.goTo(name)
        this.game.modals.open('guide')
    }

    setTrigger()
    {
        const element = this.game.domElement.querySelector('.js-guide-trigger')

        element.addEventListener('click', () =>
        {
            element.blur()
            this.open()
        })
    }

    // Buttons to try each feature
    setActions()
    {
        // In the world, the panel has to be closed first
        const close = (callback) =>
        {
            this.game.modals.close()
            callback()
        }

        const actions = {
            controls: () => { this.goTo('controls') },
            achievements: () => { this.goTo('achievements') },
            map: () => { this.game.modals.open('map') },
            whispers: () => { this.game.modals.open('whispers') },
            seasons: () => { this.game.menu.open('options') },
            cultivation: () => { close(() => { this.game.cultivation.setHints(true) }) },
            alignment: () => { close(() => { this.game.alignment.toggle() }) },
        }

        for(const element of this.element.querySelectorAll('.js-guide-action'))
            element.addEventListener('click', actions[element.dataset.action])
    }

    setInputs()
    {
        this.game.inputs.addActions([
            { name: 'guide', categories: [ 'wandering', 'modal' ], keys: [ 'Keyboard.KeyH' ] },
            { name: 'guideNext', categories: [ 'modal' ], keys: [ 'Gamepad.r1' ] },
            { name: 'guidePrevious', categories: [ 'modal' ], keys: [ 'Gamepad.l1' ] },
        ])

        this.game.inputs.events.on('guide', (action) =>
        {
            // Not while writing a message
            if(!action.active || document.activeElement?.matches('input, [contenteditable]'))
                return

            if(this.modal.isOpen)
                this.game.modals.close()
            else
                this.open()
        })

        const move = (action, direction) =>
        {
            if(action.active && this.modal.isOpen)
                this.goTo(this.tabs[(this.tabs.indexOf(this.current) + direction + this.tabs.length) % this.tabs.length].name)
        }
        this.game.inputs.events.on('guideNext', (action) => { move(action, 1) })
        this.game.inputs.events.on('guidePrevious', (action) => { move(action, - 1) })
    }
}
