import { Game } from './Game.js'

/**
 * Shaders and textures, prepared before anything is seen. Otherwise the page freezes each time something appears for the first time.
 *
 * - The lobby, the bridges and everything shared by the islands are ready before the end of the loading ring
 * - The rest is split into areas, prepared one by one while the visitor flies, starting with the closest one.
 *   What belongs to an area is not drawn until it is ready
 */
export class Preparation
{
    constructor()
    {
        this.game = Game.getInstance()

        this.areas = new Map()
        this.waiting = new Set() // Objects of the areas which are not ready
        this.priority = null
        this.complete = false
        this.compileTimeout = 15000
    }

    // Everything added to the scene by the callback belongs to the area
    collect(name, callback)
    {
        const { scene, terrain } = this.game
        const before = new Set(scene.children)

        callback()

        if(!this.areas.has(name))
        {
            const area = { name, objects: [], ready: false, position: terrain.islands.items.find(island => island.name === name)?.position ?? null }
            area.promise = new Promise(resolve => { area.resolve = resolve })
            this.areas.set(name, area)
        }

        for(const child of scene.children)
        {
            if(!before.has(child))
            {
                this.areas.get(name).objects.push(child)
                this.waiting.add(child)
            }
        }
    }

    // During the loading ring
    async prepareStart(onProgress)
    {
        const objects = this.game.scene.children.filter(child => !this.waiting.has(child))

        await this.compile(objects, (progress) => { onProgress(progress * 0.75) })
        await this.draw(objects, (progress) => { onProgress(0.75 + progress * 0.25) })
    }

    // While the visitor reads the intro, then flies
    async prepareRest()
    {
        // Red moon of the demonic path
        this.collect('effects', () => { this.game.world.festivals.prepare() })

        let area = null

        while(area = this.getNextArea())
        {
            await this.waitForReveal()
            await this.prepareArea(area)
        }

        // Messages of the visitors, then the sounds, once the visitor is in
        while(this.game.reveal.step !== 2)
            await this.pause(200)

        this.game.server.start()

        await this.run(() => this.game.audio.load())
        this.complete = true
    }

    getNextArea()
    {
        const left = [ ...this.areas.values() ].filter(area => !area.ready)

        const prioritized = left.find(area => area.name === this.priority)
        if(prioritized)
            return prioritized

        // Closest island first, then what is not on an island in this order
        const others = [ 'weather', 'ambience', 'whispers', 'effects' ]
        const { position } = this.game.player
        const getDistance = area => area.position ? Math.hypot(area.position[0] - position.x, area.position[1] - position.z) : 1000 + others.indexOf(area.name)
        return left.sort((a, b) => getDistance(a) - getDistance(b))[0] ?? null
    }

    async prepareArea(area)
    {
        await this.run(async () =>
        {
            await this.compile(area.objects)
            await this.draw(area.objects)
        })

        this.release(area.name)
        area.ready = true
        area.resolve()
    }

    // Drawn from now on, even if it is not ready
    release(name)
    {
        for(const object of this.areas.get(name)?.objects ?? [])
            this.waiting.delete(object)
    }

    isReady(name)
    {
        return this.areas.get(name)?.ready ?? true
    }

    // Goes before the others. Never waits for too long: what is missing will be prepared while it is displayed
    async waitFor(name, timeout = 8000)
    {
        if(this.isReady(name))
            return

        this.priority = name

        await Promise.race([
            this.areas.get(name).promise,
            this.pause(timeout)
        ])

        this.release(name)
    }

    // A failure must not stop what follows
    async run(callback)
    {
        try
        {
            await callback()
        }
        catch(error)
        {
            console.warn('Preparation failed', error)
        }
    }

    pause(duration)
    {
        return new Promise(resolve => setTimeout(resolve, duration))
    }

    // Nothing heavy during the opening of the world
    async waitForReveal()
    {
        while(this.game.reveal.step === 1)
            await this.pause(100)
    }

    // The scene is reduced to some objects during the callback, wherever the camera looks. What is hidden will be needed later
    isolate(objects, callback)
    {
        const { scene } = this.game
        const { children } = scene
        const hidden = []
        const culled = []

        for(const object of objects)
        {
            object.traverse((child) =>
            {
                if(child.visible === false && typeof child.userData.preventPreRender === 'undefined')
                {
                    child.visible = true
                    hidden.push(child)
                }

                if(child.frustumCulled)
                {
                    child.frustumCulled = false
                    culled.push(child)
                }
            })
        }

        // The shaders depend on the lights
        scene.children = [ ...new Set([ ...children.filter(child => child.isLight), ...objects ]) ]

        const result = callback()

        scene.children = children

        for(const child of hidden)
            child.visible = false

        for(const child of culled)
            child.frustumCulled = true

        return result
    }

    // Shaders, a bit at each frame
    async compile(objects, onProgress = () => {})
    {
        // The list of objects is made right now, the work is done later
        const promise = this.isolate(objects, () => this.game.rendering.compile(onProgress))

        await Promise.race([ promise, this.pause(this.compileTimeout) ])
    }

    // Trial renders for what can't be done in advance: shadows, geometries and textures. Never displayed
    async draw(objects, onProgress = () => {})
    {
        let count = 1

        for(let i = 0; i < objects.length;)
        {
            await this.game.nextFrame()

            const time = performance.now()
            this.isolate(objects.slice(i, i + count), () => this.game.rendering.renderOffscreen())
            const duration = performance.now() - time

            i += count
            onProgress(Math.min(1, i / objects.length))

            // As many as possible without freezing
            if(duration < 8)
                count = Math.min(16, count * 2)
            else if(duration > 24)
                count = Math.max(1, Math.floor(count / 2))
        }
    }
}
