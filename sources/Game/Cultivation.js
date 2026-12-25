import { Game } from './Game.js'
import { Events } from './Events.js'
import { stages, gains, orbGain, flight, failureLoss } from '../data/cultivation.js'
import achievementsData from '../data/achievements.js'
import albumsData from '../data/albums.js'
import labData from '../data/lab.js'
import islandsData from '../data/islands.js'

/**
 * "Tu vi": the visitor gathers qi by exploring, then goes through a trial (see Tribulation.js) to reach the next realm.
 * Kept in the browser only
 */
export class Cultivation
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()
        this.checkDelay = 0
        this.flightDistance = 0
        this.shownQi = 0

        this.setStorage()
        this.setSources()
        this.setElement()
        this.setInputs()
        this.updateElement()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 11)
    }

    get stage()
    {
        return stages[this.realm]
    }

    get isLast()
    {
        return this.realm === stages.length - 1
    }

    get isReady()
    {
        return !this.isLast && this.qi >= this.stage.need
    }

    setStorage()
    {
        this.realm = 0
        this.qi = 0
        this.flightGain = 0
        this.done = new Set()

        try
        {
            const data = JSON.parse(localStorage.getItem('cultivation')) ?? {}
            this.realm = Math.min(Math.max(Math.floor(data.realm) || 0, 0), stages.length - 1)
            this.qi = Math.max(Number(data.qi) || 0, 0)
            this.flightGain = Math.max(Number(data.flightGain) || 0, 0)
            this.done = new Set(Array.isArray(data.done) ? data.done : [])
        }
        catch(error)
        {
            console.warn('Cultivation cannot be read', error)
        }
    }

    save()
    {
        localStorage.setItem('cultivation', JSON.stringify({
            realm: this.realm,
            qi: this.qi,
            flightGain: this.flightGain,
            done: [ ...this.done ]
        }))
    }

    // Everything which gives qi once. New albums and experiments are added by themselves
    setSources()
    {
        const progressHas = (name, id) =>
        {
            const progress = this.game.achievements.groups.get(name)?.progress
            return progress instanceof Set && progress.has(id)
        }

        this.sources = []

        for(const island of islandsData)
            this.sources.push({ id: `island:${island.name}`, label: `Ghé đảo ${island.label}`, amount: gains.island, isDone: () => progressHas('areas', island.name) })

        for(const [ name, label ] of [ [ 'albums', 'Mở Tàng Kinh Các' ], [ 'career', 'Đọc bia Đường Cảnh Giới' ], [ 'lab', 'Xem lò ở Đan Phòng' ] ])
        {
            const source = { id: `scroll:${name}`, label, amount: gains.scroll, opened: false, isDone: () => source.opened }
            this.game.modals.items.get(name).events.on('open', () => { source.opened = true })
            this.sources.push(source)
        }

        for(const album of albumsData)
            this.sources.push({ id: `album:${album.title}`, label: `Xem album ${album.title}`, amount: gains.album, isDone: () => progressHas('projects', album.title) })

        for(const experiment of labData)
        {
            if(experiment.url)
                this.sources.push({ id: `experiment:${experiment.title}`, label: `Xem ${experiment.title}`, amount: gains.experiment, isDone: () => progressHas('lab', experiment.title) })
        }

        for(const [ name, title, description, total ] of achievementsData)
        {
            // Would give back what the trial just took
            if(name === 'realm')
                continue

            const { items } = this.game.achievements.groups.get(name)
            const item = items.find(_item => _item.total === total)
            this.sources.push({ id: `achievement:${name}:${total}`, label: `Thành tựu ${title}`, amount: gains.achievement, isDone: () => item.achieved })
        }
    }

    setElement()
    {
        const element = this.game.domElement.querySelector('.js-cultivation')
        this.element = element
        this.panelElement = element.querySelector('.js-panel')
        this.realmElement = element.querySelector('.js-realm')
        this.fillElement = element.querySelector('.js-fill')
        this.countElement = element.querySelector('.js-count')
        this.gainsElement = element.querySelector('.js-gains')
        this.hintsElement = element.querySelector('.js-hints')
        this.breakthroughElement = element.querySelector('.js-breakthrough')

        this.panelElement.addEventListener('click', () =>
        {
            this.setHints(this.hintsElement.hidden)
            this.panelElement.blur()
        })

        this.breakthroughElement.addEventListener('click', () =>
        {
            this.breakthroughElement.blur()
            this.breakThrough()
        })
    }

    setInputs()
    {
        this.game.inputs.addActions([
            { name: 'breakthrough', categories: [ 'wandering' ], keys: [ 'Keyboard.KeyX' ] },
        ])

        this.game.inputs.events.on('breakthrough', (action) =>
        {
            if(action.active)
                this.breakThrough()
        })
    }

    // What is left to do
    setHints(visible)
    {
        this.hintsElement.hidden = !visible
        this.panelElement.setAttribute('aria-expanded', visible)

        if(!visible)
            return

        const line = (label, value = '') =>
        {
            const element = document.createElement('li')
            element.textContent = label

            if(value)
            {
                const strong = document.createElement('strong')
                strong.textContent = value
                element.append(strong)
            }

            return element
        }

        const left = this.sources.filter(source => !this.done.has(source.id))
        const list = this.isLast ? [ line('Đã chạm tới cảnh giới cao nhất') ] : left.slice(0, 4).map(source => line(source.label, `+${source.amount}`))

        if(!this.isLast)
            list.push(line('Nhặt đốm linh khí trên biển mây', `+${orbGain}`))

        this.hintsElement.replaceChildren(...list)
    }

    gain(amount, label = '')
    {
        if(this.isLast)
            return

        const wasReady = this.isReady
        this.qi += amount
        this.save()
        this.updateElement()

        if(label)
            this.showGain(`+${amount} linh khí`, label)

        if(!wasReady && this.isReady)
        {
            this.events.trigger('ready')
            this.game.notifications.show(
                /* html */`
                    <div class="top"><div class="title">Linh khí đã đầy</div></div>
                    <div class="bottom"><div class="description">Bấm “Đột phá” khi bạn sẵn sàng độ kiếp</div></div>
                `,
                'coming-soon',
                6,
                () => { this.breakThrough() },
                'cultivation-ready'
            )
        }
    }

    showGain(amount, label)
    {
        const element = document.createElement('div')
        const strong = document.createElement('strong')
        strong.textContent = amount
        element.className = 'gain'
        element.append(strong, ` ${label}`)
        element.addEventListener('animationend', () => { element.remove() })
        this.gainsElement.prepend(element)

        while(this.gainsElement.children.length > 3)
            this.gainsElement.lastElementChild.remove()
    }

    breakThrough()
    {
        if(!this.isReady || this.game.reveal.step < 2)
            return

        this.setHints(false)
        this.game.tribulation.start()
    }

    succeed()
    {
        this.qi = Math.max(0, this.qi - this.stage.need)
        this.realm++
        this.flightGain = 0
        this.save()
        this.updateElement()
        this.game.achievements.setProgress('realm', this.realm)
        this.events.trigger('change')
    }

    // Returns what was lost
    fail()
    {
        const loss = Math.round(this.stage.need * failureLoss)
        this.qi = Math.max(0, Math.min(this.qi, this.stage.need) - loss)
        this.save()
        this.updateElement()

        return loss
    }

    reset()
    {
        this.realm = 0
        this.qi = 0
        this.flightGain = 0
        this.done.clear()
        for(const source of this.sources)
            source.opened = false

        this.save()
        this.updateElement()
        this.events.trigger('change')
    }

    updateElement()
    {
        const { name, need } = this.stage
        const ratio = this.isLast ? 1 : Math.min(1, this.qi / need)

        this.realmElement.textContent = name
        this.fillElement.style.transform = `scaleX(${ratio})`
        this.countElement.textContent = this.isLast ? 'Viên mãn' : `${Math.min(this.qi, need)} / ${need}`
        this.element.classList.toggle('is-ready', this.isReady)
        this.breakthroughElement.hidden = !this.isReady

        if(!this.hintsElement.hidden)
            this.setHints(true)
    }

    update()
    {
        if(this.game.reveal.step < 2)
            return

        // Flight
        if(!this.isLast && this.flightGain < flight.max)
        {
            this.flightDistance += Math.min(this.game.physicalVehicle.xzSpeed || 0, 40) * this.game.ticker.deltaScaled

            if(this.flightDistance > flight.distance)
            {
                this.flightDistance = 0
                this.flightGain++
                this.gain(1)
            }
        }

        // Things done since last time
        this.checkDelay -= this.game.ticker.delta
        if(this.checkDelay > 0)
            return

        this.checkDelay = 0.5

        for(const source of this.sources)
        {
            if(!this.done.has(source.id) && source.isDone())
            {
                this.done.add(source.id)
                this.save()
                this.gain(source.amount, source.label)
            }
        }
    }
}
