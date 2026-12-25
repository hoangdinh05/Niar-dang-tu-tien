import { v4 as uuidv4 } from 'uuid'
import { Events } from './Events.js'
import { Game } from './Game.js'

const URL = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''

/**
 * Messages of the visitors, kept in Supabase (see supabase/migrations).
 * Both values above are public: the database itself decides what visitors can read and send.
 */
export class Server
{
    // Without Supabase project, everything which depends on it is hidden
    static available = !!(URL && KEY)

    constructor()
    {
        this.game = Game.getInstance()

        // Unique browser ID
        this.uuid = localStorage.getItem('uuid')
        if(!this.uuid)
        {
            this.uuid = uuidv4()
            localStorage.setItem('uuid', this.uuid)
        }

        this.enabled = Server.available
        this.connected = false
        this.initData = null
        this.whispers = new Map()
        this.count = parseInt(import.meta.env.VITE_WHISPERS_COUNT) || 30
        this.refreshInterval = 60 * 1000
        this.events = new Events()

        document.documentElement.classList.add('is-server-offline')

        if(!this.enabled)
            document.documentElement.classList.add('is-server-disabled')
    }

    start()
    {
        if(!this.enabled)
            return

        this.refresh()

        // Not while the tab is hidden, but as soon as it is back
        setInterval(() =>
        {
            if(!document.hidden)
                this.refresh()
        }, this.refreshInterval)

        document.addEventListener('visibilitychange', () =>
        {
            if(!document.hidden && performance.now() - this.refreshTime > this.refreshInterval)
                this.refresh()
        })
    }

    async request(path, body = null)
    {
        const response = await fetch(`${URL}/rest/v1/${path}`, {
            method: body ? 'POST' : 'GET',
            headers: { apikey: KEY, 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(15000)
        })

        if(!response.ok)
            throw new Error(`Supabase ${response.status}`)

        return response.json()
    }

    setConnected(connected)
    {
        if(connected === this.connected)
            return

        this.connected = connected
        document.documentElement.classList.toggle('is-server-offline', !connected)
        document.documentElement.classList.toggle('is-server-online', connected)
        this.events.trigger(connected ? 'connected' : 'disconnected')
    }

    async refresh()
    {
        this.refreshTime = performance.now()

        try
        {
            const sentCount = this.sentCount
            const list = await this.request(`whispers?select=id,created_at,message,country_code,x,y,z&order=created_at.desc&limit=${this.count}`)

            // A message was sent in the meantime: this list is already outdated
            if(sentCount === this.sentCount)
                this.apply(list)

            this.setConnected(true)
        }
        catch(error)
        {
            console.warn('Whispers cannot be loaded', error)
            this.setConnected(false)
        }
    }

    // Send only what changed
    apply(list)
    {
        const ids = new Set(list.map(whisper => whisper.id))
        const removed = [ ...this.whispers.values() ].filter(whisper => !ids.has(whisper.id))
        const changed = list.filter(whisper => this.whispers.get(whisper.id)?.created_at !== whisper.created_at)

        this.whispers = new Map(list.map(whisper => [ whisper.id, whisper ]))

        if(this.initData === null)
            this.initData = { type: 'init', whispers: list }

        if(removed.length)
            this.events.trigger('message', [ { type: 'whispersDelete', whispers: removed } ])

        if(changed.length)
            this.events.trigger('message', [ { type: 'whispersInsert', whispers: changed } ])
    }

    // Resolves to "ok", "invalid", "blocked", "too_fast", "busy" or "offline"
    async sendWhisper({ message, countryCode, x, y, z })
    {
        try
        {
            const result = await this.request('rpc/send_whisper', {
                p_visitor: this.uuid,
                p_message: message,
                p_x: x,
                p_y: y,
                p_z: z,
                p_country_code: countryCode || null
            })

            if(result.status === 'ok')
            {
                this.sentCount++

                const others = [ ...this.whispers.values() ].filter(whisper => whisper.id !== result.whisper.id)
                this.apply([ result.whisper, ...others ].slice(0, this.count))
            }

            return result.status
        }
        catch(error)
        {
            console.warn('Whisper cannot be sent', error)
            return 'offline'
        }
    }

    sentCount = 0
}
