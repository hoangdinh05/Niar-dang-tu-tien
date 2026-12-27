import * as THREE from 'three/webgpu'
import { Howl, Howler } from 'howler'
import { Game } from './Game.js'
import { remap, remapClamp, clamp } from './utilities/maths.js'
import gsap from 'gsap'
import { Events } from './Events.js'
import songs from '../data/songs.js'

/**
 * Silent until everything else is loaded: the sounds come last (see Preparation.js), then the music fades in and the button appears
 */
export class Audio
{
    constructor()
    {
        this.game = Game.getInstance()

        this.ready = false
        this.fadeDuration = 4
        this.loadTimeout = 30 * 1000
        this.groups = new Map()
        this.events = new Events()

        this.setMute()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 14)
    }

    // Starting the sound of the browser takes a while: hidden by the loading ring. It only wakes up with the first touch of the visitor
    start()
    {
        this.silence = new Howl({ src: [ 'silence.mp3' ], preload: false })
    }

    // The files, a few at a time. The ones which fail are skipped
    async load()
    {
        this.setAmbiants()
        this.setOneOffs()

        const loadNext = async () =>
        {
            const item = [ ...this.groups.values() ].flatMap(group => group.items).find(item => !item.requested)
            if(!item)
                return

            await this.loadItem(item)
            await this.game.nextFrame()
            await loadNext()
        }

        await Promise.all([ loadNext(), loadNext(), loadNext() ])

        this.setPlaylist()

        // No need for the music while it is off
        if(!this.mute.active)
            await this.playlist.load()

        this.ready = true

        for(const group of this.groups.values())
        {
            for(const item of group.items)
            {
                if(item.autoplay)
                    item.play()
            }
        }

        // Everything fades in
        const master = { volume: 0 }
        Howler.volume(0)
        this.updateSilence()
        gsap.to(master, { volume: 1, duration: this.fadeDuration, ease: 'power1.in', onUpdate: () => { Howler.volume(master.volume) } })

        document.documentElement.classList.add('is-audio-ready')
        this.events.trigger('ready')
    }

    // Resolves to null if the file can't be loaded
    loadHowl(options)
    {
        return new Promise((resolve) =>
        {
            const fail = () =>
            {
                clearTimeout(timeout)
                console.warn(`Audio > Couldn't load file ${options.src[0]}`)
                howl.unload()
                resolve(null)
            }

            const timeout = setTimeout(() => { fail() }, this.loadTimeout)
            const howl = new Howl({
                ...options,
                preload: false,
                onload: () =>
                {
                    clearTimeout(timeout)
                    resolve(howl)
                },
                onloaderror: () => { fail() }
            })
            howl.load()
        })
    }

    async loadItem(item)
    {
        item.requested = true
        item.howl = await this.loadHowl({
            src: [ item.path ],
            pool: 2,
            loop: item.loop,
            volume: item.volume,
        })
    }

    register(options = {})
    {
        // Group
        const groupName = options.group ?? 'all'
        let group = this.groups.get(groupName)

        if(!group)
        {
            group = {}
            group.items = []
            group.lastPlayedId = -1
            group.playRandomNext = (...parameters) =>
            {
                const delta = 1 + Math.floor(Math.random() * (group.items.length - 2))
                const id = (group.lastPlayedId + delta) % group.items.length

                const item = group.items[id]
                item.play(...parameters)
            }
            group.play = (...parameters) =>
            {
                const id = (group.lastPlayedId + 1) % group.items.length

                const item = group.items[id]
                item.play(...parameters)
            }
            this.groups.set(groupName, group)
        }

        const item = {}
        item.howl = null // Until it is loaded
        item.path = options.path
        item.loop = options.loop ?? false
        item.positions = options.positions ?? null
        if(item.positions !== null && !(item.positions instanceof Array))
            item.positions = [ item.positions ]
        item.distanceFade = options.distanceFade ?? null
        item.rate = options.rate ?? 1
        item.volume = options.volume ?? 0.5
        item.antiSpam = options.antiSpam ?? 0.1
        item.lastPlay = -Infinity
        item.onPlaying = options.onPlaying ?? null
        item.onPlay = options.onPlay ?? null
        item.autoplay = options.autoplay ?? false
        item.id = group.items.length

        item.play = (...parameters) =>
        {
            if(!this.ready || !item.howl)
                return

            // Anti spam
            if(item.antiSpam)
            {
                if(this.game.ticker.elapsed - item.lastPlay < item.antiSpam)
                    return
            }

            // Play binding
            if(typeof item.onPlay === 'function')
                item.onPlay(item, ...parameters)
                
            // Play
            item.howl.play()

            // Save last play for anti spam
            item.lastPlay = this.game.ticker.elapsed

            // Save for group
            group.lastPlayedId = item.id
        }

        group.items.push(item)

        // Added late
        if(this.ready)
        {
            this.loadItem(item).then(() =>
            {
                if(item.autoplay)
                    item.play()
            })
        }

        return item
    }

    // Songs of data/songs.js, only one in memory at a time
    setPlaylist()
    {
        this.playlist = {}
        this.playlist.songs = import.meta.env.VITE_MUSIC ? songs : []
        this.playlist.index = Math.floor(Date.now() / 1000 / 60 / 3) % Math.max(1, songs.length) // Different music every X minutes
        this.playlist.howl = null
        this.playlist.soundId = null
        this.playlist.loading = null
        this.playlist.started = false

        const loadSong = async () =>
        {
            // The ones which fail are skipped
            for(let i = 0; i < this.playlist.songs.length && !this.playlist.howl; i++)
            {
                if(i > 0)
                    this.playlist.index = (this.playlist.index + 1) % this.playlist.songs.length

                this.playlist.howl = await this.loadHowl({
                    src: [ `sounds/musics/${encodeURIComponent(this.playlist.songs[this.playlist.index].file)}` ],
                    pool: 0,
                    volume: 0.2,
                    onend: () => { this.playlist.next() }
                })
            }
        }

        this.playlist.load = () =>
        {
            this.playlist.loading ??= loadSong().finally(() => { this.playlist.loading = null })
            return this.playlist.loading
        }

        this.playlist.next = () =>
        {
            this.playlist.howl.unload()
            this.playlist.howl = null
            this.playlist.soundId = null
            this.playlist.index = (this.playlist.index + 1) % this.playlist.songs.length

            // Disc change sound
            this.groups.get('discChange').play()

            gsap.delayedCall(3, async () =>
            {
                await this.playlist.load()
                this.playlist.update()

                if(!this.playlist.howl)
                    return

                // Notification
                const html = /* html */`
                    <div class="top">
                        <div class="title">Đang phát<br /><span class="song-name">${this.playlist.songs[this.playlist.index].name}</span></div>
                        <div class="music-note-icon"></div>
                    </div>
                `

                this.game.notifications.show(html, 'song', 5)
            })
        }

        // Plays or waits, depending on the button and on the tab
        this.playlist.update = async () =>
        {
            const canPlay = () => this.ready && !this.mute.active && this.focused

            // Was off until now
            if(canPlay() && !this.playlist.started)
                await this.playlist.load()

            const { howl } = this.playlist
            if(!howl)
                return

            if(canPlay())
            {
                this.playlist.started = true
                this.playlist.soundId = howl.play(this.playlist.soundId ?? undefined)
            }
            else if(this.playlist.soundId !== null)
            {
                howl.pause(this.playlist.soundId)
            }
        }
    }

    setAmbiants()
    {
        const getRandomDirection = (distance = 30) =>
        {
            return new THREE.Vector3(
                this.game.view.focusPoint.position.x + ((Math.random() < 0.5) ? distance : - distance),
                this.game.view.focusPoint.position.y,
                this.game.view.focusPoint.position.z + ((Math.random() < 0.5) ? distance : - distance)
            )
        }
        
        // Birds tweets
        {
            const tweetsPaths = [
                'sounds/birdTweets/24074 small bird tweet calling-full-1.mp3',
                'sounds/birdTweets/24074 small bird tweet calling-full-2.mp3',
                'sounds/birdTweets/20711 finch bird isolated tweet-full.mp3',
                'sounds/birdTweets/30673 Yellowhammer bird tweet 3-full.mp3',
                'sounds/birdTweets/31062 Ortolan bird tweet-full.mp3',
                'sounds/birdTweets/31451 Ortolan bunting bird isolated tweet-full.mp3',
            ]

            const tweets = []
            for(const path of tweetsPaths)
                tweets.push(
                    this.register({
                        group: 'birdTweet',
                        path: path,
                        autoplay: false,
                        loop: false,
                        volume: 0.3,
                        positions: new THREE.Vector3(),
                        onPlay: (item) =>
                        {
                            item.volume = 0.2 + Math.random() * 0.3
                            item.rate = 1 + Math.random() * 0.7
                            item.positions[0].copy(getRandomDirection())
                        }
                    })
                )


            const tryPlay = () =>
            {
                // Chance to trigger
                if(!this.game.dayCycles.intervalEvents.get('night').inInterval && Math.random() < 0.5)
                {
                    const sound = tweets[Math.floor(Math.random() * tweets.length)]
                    sound.play()
                }

                // Wait before trying again
                gsap.delayedCall(0.5 + Math.random() * 5, tryPlay)
            }
            tryPlay()
        }
        
        // Owl
        {
            const sound = this.register({
                group: 'owl',
                path: 'sounds/owl/OwlHootingReverberantSeveral_Rik8a_03.mp3',
                autoplay: false,
                loop: false,
                volume: 0.3,
                positions: new THREE.Vector3(),
                onPlay: (item) =>
                {
                    item.volume = 0.2 + Math.random() * 0.25
                    item.rate = 1 + Math.random() * 0.3
                    item.positions[0].copy(getRandomDirection())
                }
            })

            const tryPlay = () =>
            {
                // Chance to trigger
                if(this.game.dayCycles.intervalEvents.get('night').inInterval && Math.random() < 0.5)
                {
                    sound.play()
                }

                // Wait before trying again
                gsap.delayedCall(30 + Math.random() * 60, tryPlay)
            }
            gsap.delayedCall(30 + Math.random() * 60, tryPlay)
        }

        // Rooster
        {
            const sound = this.register({
                group: 'rooster',
                path: 'sounds/rooster/rooster-crowing.mp3',
                autoplay: false,
                loop: false,
                volume: 0.1,
                positions: new THREE.Vector3(),
                onPlay: (item) =>
                {   
                    item.volume = 0.1 + Math.random() * 0.2
                    item.positions[0].copy(getRandomDirection())
                }
            })

            this.game.dayCycles.events.on('night', (inInterval) =>
            {
                if(!inInterval)
                    sound.play()
            })
        }

        // Wolf
        {
            const sound = this.register({
                group: 'wolf',
                path: 'sounds/wolf/TimberWolvesGroupHowlingSomeWhimpering_S2h0E_04.mp3',
                autoplay: false,
                loop: false,
                volume: 0.1,
                positions: new THREE.Vector3(),
                onPlay: (item) =>
                {   
                    item.volume = 0.1 + Math.random() * 0.2
                    item.positions[0].copy(getRandomDirection())
                }
            })

            this.game.dayCycles.events.on('deepNight', (inInterval) =>
            {
                if(inInterval)
                    sound.play()
            })
        }

        // Crickets
        {
            const sound = this.register({
                group: 'crickets',
                    path: 'sounds/crickets/Crickets.mp3',
                autoplay: true,
                loop: true,
                volume: this.game.dayCycles.intervalEvents.get('night').inInterval ? 0.65 : 0
            })

            this.game.dayCycles.events.on('night', (inInterval) =>
            {
                gsap.to(sound, { volume: inInterval ? 0.65 : 0, duration: 15, overwrite: true })
            })
        }

        // Jingle bells
        this.register({
            group: 'jingleBells',
            path: 'sounds/jingleBells/Mountain Audio - Christmas Bells.mp3',
            autoplay: true,
            loop: true,
            volume: 0,
            onPlaying: (item) =>
            {
                const sine = Math.sin(this.game.ticker.elapsedScaled * 0.1) * 0.5 + 0.5
                const targetVolume = Math.max(0, this.game.weather.snow.value) * 0.35 * sine

                const easing = targetVolume > item.volume ? 0.005 : 0.05
                item.volume += (targetVolume - item.volume) * this.game.ticker.deltaScaled * easing
            }
        })

        // Rain
        this.register({
            group: 'rain',
            path: 'sounds/rain/soundjay_rain-on-leaves_main-01.mp3',
            autoplay: true,
            loop: true,
            volume: 0,
            onPlaying: (item) =>
            {
                const snowAttenuation = remapClamp(this.game.weather.snow.value, 0, 0.6, 1, 0)
                const rainVolume = remapClamp(this.game.weather.rain.value, 0.1, 0.6, 0, 1)
                item.volume = rainVolume * snowAttenuation
            }
        })

        // Wind
        this.register({
            group: 'wind',
            path: 'sounds/wind/13582-wind-in-forest-loop.mp3',
            autoplay: true,
            loop: true,
            volume: 0,
            onPlaying: (item) =>
            {
                item.volume = Math.pow(remapClamp(this.game.weather.wind.value, 0.3, 1, 0, 1), 3) * 0.7
            }
        })

        // Waves
        this.register({
            group: 'waves',
            path: 'sounds/waves/lake-waves.mp3',
            autoplay: true,
            loop: true,
            volume: 0,
            onPlaying: (item) =>
            {
                const distanceToSide = Math.min(
                    this.game.terrain.size / 2 - Math.abs(this.game.player.position.x),
                    this.game.terrain.size / 2 - Math.abs(this.game.player.position.z)
                )
                item.volume = Math.pow(remapClamp(distanceToSide, 0, 40, 1, 0.1), 2) * 0.7
            }
        })

        // Fire of the furnace
        {
            const positions = []
            if(this.game.world.islandProps)
                positions.push(this.game.world.islandProps.furnacePosition)

            if(positions.length)
            {
                this.game.audio.register({
                    group: 'campfire',
                    path: 'sounds/fire/Fire Burning.mp3',
                    autoplay: true,
                    loop: true,
                    volume: 1,
                    positions: positions,
                    distanceFade: 13,
                })
            }
        }
    }

    setOneOffs()
    {
        this.register({
            group: 'discChange',
            path: 'sounds/jukebox/DVDPlayerChangeDisc_BW.49824.mp3',
            autoplay: false,
            loop: false,
            volume: 0.3,
        })
        
        this.register({
            group: 'slide',
            path: 'sounds/mecanism/slide.mp3',
            autoplay: false,
            volume: 0.18
        })

        this.register({
            group: 'click',
            path: 'sounds/mecanism/click.mp3',
            autoplay: false,
            volume: 0.25,
            onPlay: (item, isOpen = true) =>
            {
                item.rate = isOpen ? 1 : 0.6
            }
        })

        this.register({
            group: 'assemble',
            path: 'sounds/mecanism/assemble.mp3',
            autoplay: false,
            volume: 0.3
        })

        // Hits default
        {
            const paths = [
                [ 'sounds/hits/defaults/Stone_Hit_Crash_106-2.mp3', 0.35 ],
                [ 'sounds/hits/defaults/Stone_Hit_Crash_071-1.mp3', 0.35 ],
                [ 'sounds/hits/defaults/Stone_Hit_Crash_106-1.mp3', 0.35 ],
                [ 'sounds/hits/defaults/Impact Soft 01.mp3', 0.8 ],
                [ 'sounds/hits/defaults/Impact Soft 02.mp3', 0.8 ],
                [ 'sounds/hits/defaults/Impact Soft 03.mp3', 0.8 ],
                [ 'sounds/hits/defaults/Impact Soft 04.mp3', 0.8 ],
            ]

            for(const [path, baseVolume] of paths)
            {
                this.register({
                    group: 'hitDefault',
                    path: path,
                    autoplay: false,
                    volume: baseVolume,
                    antiSpam: 0.1,
                    positions: new THREE.Vector3(),
                    distanceFade: 20,
                    onPlay: (item, force, position) =>
                    {
                        item.positions[0].copy(position)
                        const forceVolume = remapClamp(force, 0, 200, 0, 1)
                        item.volume = baseVolume * forceVolume
                        item.rate = 0.9 + Math.random() * 0.2
                    }
                })
            }
        }

        // Trees
        {
            const trees = [
                [ 'treeCut', 'sounds/swoosh/Swoosh 02.mp3', 0.5, 1.5 ],
                [ 'treeFall', 'sounds/hits/defaults/Impact Soft 01.mp3', 0.8, 0.8 ],
                [ 'treeFall', 'sounds/hits/defaults/Impact Soft 02.mp3', 0.8, 0.8 ],
                [ 'treeFall', 'sounds/hits/defaults/Impact Soft 03.mp3', 0.8, 0.8 ],
            ]

            for(const [ group, path, volume, rate ] of trees)
            {
                this.register({
                    group,
                    path,
                    volume,
                    antiSpam: 0.1,
                    positions: new THREE.Vector3(),
                    distanceFade: 25,
                    onPlay: (item, position) =>
                    {
                        item.positions[0].copy(position)
                        item.rate = rate * (0.9 + Math.random() * 0.2)
                    }
                })
            }
        }

        // Hits bricks
        {
            const paths = [
                [ 'sounds/hits/bricks/24445 brick light hitting-full-2.mp3', 0.6 ],
                [ 'sounds/hits/bricks/41559 Stone brick fall hit 01-full-1.mp3', 0.6 ],
                [ 'sounds/hits/bricks/41563 Stone brick fall hit 05-full-1.mp3', 0.6 ],
                [ 'sounds/hits/bricks/BrickSetDown_BW.5803-1.mp3', 0.6 ],
            ]

            for(const [path, baseVolume] of paths)
            {
                this.register({
                    group: 'hitBrick',
                    path: path,
                    autoplay: false,
                    volume: baseVolume,
                    antiSpam: 0.1,
                    positions: new THREE.Vector3(),
                    distanceFade: 20,
                    onPlay: (item, force, position) =>
                    {
                        item.positions[0].copy(position)
                        item.volume = baseVolume * Math.pow(remapClamp(force, 5, 20, 0, 1), 2)
                        item.rate = 0.9 + Math.random() * 0.2
                    }
                })
            }
        }

        // Hits metal
        {
            const paths = [
                [ 'sounds/hits/metal/EQUIPTact_Fire Gear_SDFIRE0411.mp3', 0.6 ],
                [ 'sounds/hits/metal/Metal Clip Hit.mp3', 0.6 ],
                [ 'sounds/hits/metal/Metalic 3.mp3', 0.6 ],
            ]

            for(const [path, baseVolume] of paths)
            {
                this.register({
                    group: 'hitMetal',
                    path: path,
                    autoplay: false,
                    volume: baseVolume,
                    antiSpam: 0.1,
                    positions: new THREE.Vector3(),
                    distanceFade: 20,
                    onPlay: (item, force, position) =>
                    {
                        item.positions[0].copy(position)
                        item.volume = baseVolume * Math.pow(remapClamp(force, 5, 20, 0, 1), 2)
                        item.rate = 0.9 + Math.random() * 0.2
                    }
                })
            }
        }
    }

    setMute()
    {
        this.mute = {}

        this.mute.active = false

        this.mute.toggle = () =>
        {
            // No sound yet
            if(!this.ready)
                return

            if(this.mute.active)
                this.mute.deactivate()
            else
                this.mute.activate()
        }

        this.mute.activate = () =>
        {
            if(this.mute.active)
                return

            this.mute.active = true
            this.updateSilence()
            localStorage.setItem('soundToggle', '1')
            document.documentElement.classList.add('is-audio-muted')
            this.events.trigger('muteChange', [ true ])
        }

        this.mute.deactivate = () =>
        {
            if(!this.mute.active)
                return

            this.mute.active = false
            this.updateSilence()
            localStorage.setItem('soundToggle', '0')
            document.documentElement.classList.remove('is-audio-muted')
            this.events.trigger('muteChange', [ false ])
        }

        // From local storage
        const soundToggleLocal = localStorage.getItem('soundToggle')
        if(soundToggleLocal !== null && soundToggleLocal === '1')
            this.mute.activate()

        // Inputs keyboard
        this.game.inputs.addActions([
            { name: 'mute', categories: [ 'intro', 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.l' ] },
        ])
        this.game.inputs.events.on('mute', (action) =>
        {
            if(action.active)
                this.mute.toggle()
        })

        // Tab focus / blur
        this.focused = true

        window.addEventListener('blur', () =>
        {
            this.focused = false
            this.updateSilence()
        })

        window.addEventListener('focus', () =>
        {
            this.focused = true
            this.updateSilence()
        })
    }

    updateSilence()
    {
        if(!this.ready)
            return

        Howler.mute(this.mute.active || !this.focused)
        this.playlist.update()
    }

    update()
    {
        if(!this.ready)
            return

        this.globalRate = this.game.time.scale / this.game.time.defaultScale
        this.groups.forEach((group) =>
        {
            for(const item of group.items)
            {
                if(!item.howl)
                    continue

                // Apply tick binding
                if(typeof item.onPlaying === 'function')
                {
                    item.onPlaying(item)
                }

                // Positional and distance fade
                let distanceFadeMultiplier = 1
                if(item.positions && item.howl.playing())
                {
                    let closestDistance = Infinity
                    let closestPosition = null

                    for(const position of item.positions)
                    {
                        const distance = position.distanceTo(this.game.view.focusPoint.position)

                        if(distance < closestDistance)
                        {
                            closestDistance = distance
                            closestPosition = position
                        }
                    }

                    const cameraRelativePosition = closestPosition.clone()
                    cameraRelativePosition.applyMatrix4(this.game.view.camera.matrixWorldInverse)
                    cameraRelativePosition.normalize()
                    cameraRelativePosition.z *= 0.1

                    if(item.distanceFade)
                    {
                        distanceFadeMultiplier = remapClamp(closestDistance, 0, item.distanceFade, 1, 0)
                    }

                    if(distanceFadeMultiplier > 0)
                        item.howl.pos(cameraRelativePosition.x, cameraRelativePosition.y, cameraRelativePosition.z)
                }

                // Rate (apply global too)
                item.howl.rate(clamp(item.rate * this.globalRate, 0.5, 4))

                // Volume
                const volume = item.volume * distanceFadeMultiplier
                item.howl.volume(item.volume * distanceFadeMultiplier)

                item.howl.mute(volume < 0.01)
            }
        })
    }
}
