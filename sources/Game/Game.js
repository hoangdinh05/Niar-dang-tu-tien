import * as THREE from 'three/webgpu'

import { Debug } from './Debug.js'
import { Inputs } from './Inputs/Inputs.js'
import { Physics } from './Physics/Physics.js'
import { Rendering } from './Rendering.js'
import { ResourcesLoader } from './ResourcesLoader.js'
import { LoadingHelp } from './LoadingHelp.js'
import { Preparation } from './Preparation.js'
import { Ticker } from './Ticker.js'
import { Time } from './Time.js'
import { Player } from './Player.js'
import { View } from './View.js'
import { Viewport } from './Viewport.js'
import { World } from './World/World.js'
import { Tracks } from './Tracks.js'
// import { Monitoring } from './Monitoring.js'
import { Lighting } from './Ligthing.js'
import { Materials } from './Materials.js'
import { Objects } from './Objects.js'
import { Fog } from './Fog.js'
import { DayCycles } from './Cycles/DayCycles.js'
import { Weather } from './Weather.js'
import { Noises } from './Noises.js'
import { Wind } from './Wind.js'
import { Terrain } from './Terrain.js'
import { Explosions } from './Explosions.js'
import { YearCycles } from './Cycles/YearCycles.js'
import { Server } from './Server.js'
import { Modals } from './Modals.js'
import { PhysicsVehicle } from './Physics/PhysicsVehicle.js'
import { PhysicsWireframe } from './Physics/PhysicsWireframe.js'
import { Zones } from './Zones.js'
import { Overlay } from './Overlay.js'
import { InteractivePoints } from './InteractivePoints.js'
import { Respawns } from './Respawns.js'
import { Scrolls } from './Scrolls.js'
import { Seasons } from './Seasons.js'
import { Alignment } from './Alignment.js'
import { Comic } from './Comic.js'
import { Cultivation } from './Cultivation.js'
import { Tribulation } from './Tribulation.js'
import { Audio } from './Audio.js'
import { ClosingManager } from './ClosingManager.js'
import { RayCursor } from './RayCursor.js'
import { Water } from './Water.js'
import { Reveal } from './Reveal.js'
import { KonamiCode } from './KonamiCode.js'
import { Achievements } from './Achievements.js'
import { Notifications } from './Notifications.js'
import { Quality } from './Quality.js'
import { Menu } from './Menu.js'
import { RotateScreen } from './RotateScreen.js'
import { Fullscreen } from './Fullscreen.js'
import { Guide } from './Guide.js'
import { Title } from './Title.js'
import { Options } from './Options.js'
import gsap from 'gsap'
import { Map } from './Map.js'

export class Game
{
    static getInstance()
    {
        return Game.instance
    }

    constructor()
    {
        // Singleton
        if(Game.instance)
            return Game.instance

        Game.instance = this

        this.init().catch((error) => { this.loadingHelp.fail(error) })
    }

    async init()
    {
        // Setup
        this.domElement = document.querySelector('.game')
        this.canvasElement = this.domElement.querySelector('.js-canvas')
        this.loadingHelp = new LoadingHelp()
        document.documentElement.classList.add('is-started')

        // First batch for intro
        this.scene = new THREE.Scene()
        this.debug = new Debug()
        await this.debug.start()
        this.resourcesLoader = new ResourcesLoader()
        this.quality = new Quality()
        this.server = new Server()
        this.ticker = new Ticker()
        this.time = new Time()
        this.alignment = new Alignment()
        this.dayCycles = new DayCycles()
        this.yearCycles = new YearCycles()
        this.seasons = new Seasons()
        this.inputs = new Inputs([], [ 'intro' ])
        this.audio = new Audio()
        this.alignment.start()
        this.notifications = new Notifications()
        this.rayCursor = new RayCursor()
        this.viewport = new Viewport(this.domElement)
        this.quality.start()
        this.modals = new Modals()
        this.menu = new Menu()
        this.guide = new Guide()
        this.rotateScreen = new RotateScreen()
        this.fullscreen = new Fullscreen()
        this.rendering = new Rendering()
        await this.rendering.setRenderer()

        const compressed = !!import.meta.env.VITE_COMPRESSED
        const compressedModelSuffix = compressed ? '-compressed' : ''
        const compressedTextureFormat = compressed ? 'textureKtx' : 'texture'
        const compressedTextureExtension = compressed ? 'ktx' : 'png'

        const cb = `?cb=${__STATIC_VERSION__}` // From vite.config.js
        this.resources = await this.resourcesLoader.load([
            [ 'paletteTexture',             `palette.${compressedTextureExtension}${cb}`,                   compressedTextureFormat, (resource) => { resource.minFilter = THREE.NearestFilter; resource.magFilter = THREE.NearestFilter; resource.generateMipmaps = false; resource.colorSpace = THREE.SRGBColorSpace; } ],

        ])
        this.options = new Options()
        this.respawns = new Respawns(import.meta.env.VITE_PLAYER_SPAWN || 'landing')
        this.view = new View()
        this.rendering.setPostprocessing()
        this.rendering.start()
        this.audio.start()
        this.reveal = new Reveal()
        this.noises = new Noises()
        this.weather = new Weather()
        this.wind = new Wind()
        this.tracks = new Tracks()
        this.lighting = new Lighting()
        this.fog = new Fog()
        this.water = new Water()
        this.materials = new Materials()
        this.objects = new Objects()
        this.explosions = new Explosions()
        this.preparation = new Preparation()
        this.world = new World()

        // Load and init RAPIER
        const rapierPromise = import('@dimforge/rapier3d')

        // Shape of the islands (see scripts/ground.js). Computed here if it can't be loaded
        const groundPromise = Promise.race([
            import('virtual:ground').then(module => module.default).catch(() => null),
            new Promise(resolve => setTimeout(resolve, 8000, null))
        ])

        const updateProgress = (progress) =>
        {
            this.world.intro.updateProgress(progress)
            this.loadingHelp.progress()
        }

        // Load rest of resources
        const resourcesPromise = this.resourcesLoader.load(
            [
                [ 'foliageTexture',                        `foliage/foliageSDF.${compressedTextureExtension}${cb}`,                              compressedTextureFormat, (resource) => { resource.minFilter = THREE.NearestFilter; resource.magFilter = THREE.NearestFilter; resource.generateMipmaps = false; } ],
                [ 'bushesReferences',                      `bushes/bushesReferences${compressedModelSuffix}.glb${cb}`,                           'gltf' ],
                [ 'flowersReferencesModel',                `flowers/flowersReferences${compressedModelSuffix}.glb${cb}`,                         'gltf' ],
                [ 'floorSlabsTexture',                     `floor/slabs.${compressedTextureExtension}${cb}`,                                compressedTextureFormat, (resource) => { resource.wrapS = THREE.RepeatWrapping; resource.wrapT = THREE.RepeatWrapping; resource.minFilter = THREE.LinearFilter; resource.magFilter = THREE.LinearFilter; resource.generateMipmaps = false } ],
                [ 'oakTreesVisualModel',                   `oakTrees/oakTreesVisual${compressedModelSuffix}.glb${cb}`,                           'gltf' ],
                [ 'oakTreesReferencesModel',               `oakTrees/oakTreesReferences${compressedModelSuffix}.glb${cb}`,                                               'gltf' ],
                [ 'cherryTreesVisualModel',                `cherryTrees/cherryTreesVisual${compressedModelSuffix}.glb${cb}`,                     'gltf' ],
                [ 'cherryTreesReferencesModel',            `cherryTrees/cherryTreesReferences${compressedModelSuffix}.glb${cb}`,                 'gltf' ],
                [ 'riderModel',                            `rider/rider-compressed.glb${cb}`,                                                    'gltf' ],
                [ 'whisperFlameTexture',                   `whispers/whisperFlame.${compressedTextureExtension}${cb}`,                           compressedTextureFormat, (resource) => { resource.flipY = false; resource.minFilter = THREE.LinearFilter; resource.magFilter = THREE.LinearFilter; resource.generateMipmaps = false } ],
                [ 'overlayPatternTexture',                 `overlay/overlayPattern.${compressedTextureExtension}${cb}`,                          compressedTextureFormat, (resource) => { resource.wrapS = THREE.RepeatWrapping; resource.wrapT = THREE.RepeatWrapping; resource.magFilter = THREE.NearestFilter; resource.minFilter = THREE.NearestFilter; resource.generateMipmaps = false } ],
                [ 'interactivePointsKeyIconCrossTexture',  `interactivePoints/interactivePointsKeyIconCross.${compressedTextureExtension}${cb}`, compressedTextureFormat, (resource) => { resource.flipY = false; resource.minFilter = THREE.NearestFilter; resource.magFilter = THREE.NearestFilter; resource.generateMipmaps = false } ],
                [ 'interactivePointsKeyIconEnterTexture',  `interactivePoints/interactivePointsKeyIconEnter.${compressedTextureExtension}${cb}`, compressedTextureFormat, (resource) => { resource.flipY = false; resource.minFilter = THREE.NearestFilter; resource.magFilter = THREE.NearestFilter; resource.generateMipmaps = false } ],
                [ 'interactivePointsKeyIconATexture',      `interactivePoints/interactivePointsKeyIconA.${compressedTextureExtension}${cb}`,     compressedTextureFormat, (resource) => { resource.flipY = false; resource.minFilter = THREE.NearestFilter; resource.magFilter = THREE.NearestFilter; resource.generateMipmaps = false } ],
            ],
            (toLoad, total) =>
            {
                updateProgress((1 - toLoad / total) * 0.3)
            }
        )

        // Texts drawn in the world need the font, Vietnamese characters included
        const fontPromise = Promise.race([
            document.fonts.load('700 64px "Charm"', 'Đường Cảnh Giới').catch(() => {}),
            new Promise(resolve => setTimeout(resolve, 8000))
        ])

        const [ newResources, RAPIER, ground ] = await Promise.all([ resourcesPromise, rapierPromise, groundPromise, fontPromise ])
        this.RAPIER = RAPIER
        this.resources = { ...newResources, ...this.resources }

        // Build the world a bit at each frame, meanwhile only the intro is displayed, at a lower frame rate
        const introObjects = [ ...this.scene.children ]
        let renderTime = 0
        this.ticker.loading = () =>
        {
            this.world.intro.update()

            // Most of the time goes to the preparation. Nothing moves in the 3D when the ring is drawn by its worker
            if(performance.now() - renderTime < (this.world.intro.loadingRing?.ready ? 2000 : 100))
                return

            renderTime = performance.now()

            const { children } = this.scene
            this.scene.children = introObjects
            this.rendering.render()
            this.scene.children = children
        }

        this.terrain = new Terrain(ground)
        await this.nextFrame()
        this.physics = new Physics()
        this.wireframe = new PhysicsWireframe()
        await this.nextFrame()
        this.physicalVehicle = new PhysicsVehicle()
        await this.nextFrame()
        this.zones = new Zones()
        this.player = new Player()
        this.closingManager = new ClosingManager()
        this.interactivePoints = new InteractivePoints()
        this.konamiCode = new KonamiCode()
        this.achievements = new Achievements()
        await this.nextFrame()
        this.map = new Map()
        this.title = new Title()
        await this.nextFrame()
        this.scrolls = new Scrolls()
        this.cultivation = new Cultivation()
        this.preparation.collect('effects', () => { this.tribulation = new Tribulation() })
        this.comic = new Comic()
        // this.monitoring = new Monitoring()
        await this.world.build((progress) => { updateProgress(0.35 + progress * 0.25) })
        this.overlay = new Overlay()

        await this.nextFrame()
        await this.preparation.prepareStart((progress) => { updateProgress(0.6 + progress * 0.36) })

        // The whole game runs behind the ring for a few frames, then the ring closes
        this.ticker.loading = null
        await Promise.all([
            this.world.intro.complete(),
            new Promise(resolve => { this.ticker.wait(20, resolve) })
        ])

        this.loadingHelp.end()
        this.reveal.updateStep(0)
        this.preparation.prepareRest()

        // Debug achievement
        if(this.debug.active)
        {
            this.achievements.setProgress('debug', 1)
        }
    }

    // Let the browser display something in the middle of a long work
    nextFrame()
    {
        if(document.hidden)
            return Promise.resolve()

        return new Promise(resolve =>
        {
            requestAnimationFrame(() => { setTimeout(resolve) })
            setTimeout(resolve, 500) // No more frames if the page gets hidden in the meantime
        })
    }

    reset()
    {
        // Interactive buttons
        this.inputs.interactiveButtons.clearItems()

        // Player respawn
        this.player.respawn(null, () =>
        {
            // Objects reset
            this.objects.resetAll()

            // Achievement
            gsap.delayedCall(2, () =>
            {
                this.achievements.setProgress('reset', 1)
            })
        })
    }
}

