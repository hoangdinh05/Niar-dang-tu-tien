import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { InteractivePoints } from '../../InteractivePoints.js'
import socialData from '../../../data/social.js'
import { InstancedGroup } from '../../InstancedGroup.js'
import { Area } from './Area.js'
import { View } from '../../View.js'
import { createSocialIconGeometry } from '../../Geometries/SocialIconGeometry.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { mix, texture, uniform, vec4 } from 'three/tsl'

export class SocialArea extends Area
{
    constructor(model)
    {
        super(model)

        this.center = this.references.items.get('center')[0].position

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '👨‍🦲 Social',
                expanded: false,
            })
        }

        this.setLinks()
        this.setHeartbeat()
        this.setFans()
        this.setOnlyFans()
        this.setStatue()
        // this.setFWA()
        this.setAchievement()
    }

    setLinks()
    {
        const pedestalTop = 0.47

        // Places in the lobby, on both sides of the starting point (see Respawns.js)
        const places = [
            { position: [ 42.0, 46.3 ], point: [ 40.15, 46.3 ] },
            { position: [ 41.0, 48.1 ], point: [ 39.15, 48.1 ] },
            { position: [ 39.9, 49.9 ], point: [ 38.05, 49.9 ] },
            { position: [ 33.3, 48.4 ], point: [ 35.15, 48.4 ] },
            { position: [ 33.2, 45.9 ], point: [ 35.05, 45.9 ] },
            { position: [ 32.7, 43.9 ], point: [ 34.55, 43.9 ] },
            { position: [ 44.5, 46.3 ], point: [ 44.5, 44.45 ] },
            { position: [ 38.7, 51.8 ], point: [ 36.85, 51.8 ] },
        ]

        // Templates
        const pedestalTemplate = this.references.items.get('pedestal')[0]
        pedestalTemplate.removeFromParent()

        // Palette material with the heartbeat color on top
        this.links = {}
        this.links.items = []
        this.links.heartbeat = uniform(0)

        const iconMaterial = new MeshDefaultMaterial({
            colorNode: mix(texture(this.game.resources.paletteTexture).rgb, this.game.interactivePoints.heartbeatColor, this.links.heartbeat.mul(0.75))
        })

        // Glow whatever the light is, otherwise the icons stay dark at night
        const litOutput = iconMaterial.outputNode
        iconMaterial.outputNode = vec4(mix(litOutput.rgb, this.game.interactivePoints.heartbeatColor, this.links.heartbeat.mul(0.36)), litOutput.a)

        let i = 0

        for(const link of socialData.slice(0, places.length))
        {
            const place = places[i]

            // Pedestal
            const pedestalPosition = new THREE.Vector3(place.position[0], 0, place.position[1])

            this.game.objects.add(
                {
                    model: pedestalTemplate.clone(true),
                },
                {
                    type: 'fixed',
                    position: pedestalPosition,
                    rotation: new THREE.Quaternion(),
                    colliders: [ { shape: 'cuboid', parameters: [ 0.806, pedestalTop * 0.5, 0.806 ], position: { x: 0, y: pedestalTop * 0.5, z: 0 } } ],
                },
            )

            // Icon
            const iconGeometry = createSocialIconGeometry(link.icon)
            const iconSize = iconGeometry.boundingBox.getSize(new THREE.Vector3())
            iconGeometry.translate(0, - iconSize.y * 0.5, 0)

            const iconPosition = pedestalPosition.clone()
            iconPosition.y = pedestalTop + iconSize.y * 0.5

            const icon = this.game.objects.add(
                {
                    model: new THREE.Mesh(iconGeometry, iconMaterial),
                    updateMaterials: false,
                },
                {
                    type: 'dynamic',
                    position: iconPosition,
                    sleeping: true,
                    colliders: [ { shape: 'cuboid', parameters: [ iconSize.x * 0.5, iconSize.y * 0.5, iconSize.z * 0.5 ] } ],
                },
            )

            // Interactive point
            const position = new THREE.Vector3(place.point[0], 1, place.point[1])

            const interactivePoint = this.game.interactivePoints.create(
                position,
                link.name,
                place.point[0] > place.position[0] ? InteractivePoints.ALIGN_LEFT : InteractivePoints.ALIGN_RIGHT,
                InteractivePoints.STATE_CONCEALED,
                () =>
                {
                    if(link.url)
                        this.openLink(link.url)
                    else
                        this.game.notifications.showComingSoon(link.name)
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.addItems(['interact'])
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.removeItems(['interact'])
                },
                () =>
                {
                    this.game.inputs.interactiveButtons.removeItems(['interact'])
                }
            )

            // The icon and its pedestal are clickable too
            interactivePoint.intersect.extraShapes.push(new THREE.Box3(
                new THREE.Vector3(pedestalPosition.x - 0.6, 0, pedestalPosition.z - 0.6),
                new THREE.Vector3(pedestalPosition.x + 0.6, pedestalTop + iconSize.y, pedestalPosition.z + 0.6)
            ))

            this.links.items.push({ icon: icon.visual.object3D, interactivePoint })
            
            i++
        }
    }

    // Two close beats, then a rest
    getHeartbeat(time)
    {
        const duration = 1.4
        const progress = (time % duration) / duration
        const beat = (center, width) => Math.exp(- Math.pow((progress - center) / width, 2))

        return Math.min(1, beat(0.12, 0.06) + beat(0.34, 0.07) * 0.65)
    }

    setHeartbeat()
    {
        // Some visitors ask their device for less motion
        if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            return

        this.game.ticker.events.on('tick', () =>
        {
            const heartbeat = this.getHeartbeat(this.game.ticker.elapsed)

            this.links.heartbeat.value = heartbeat

            for(const link of this.links.items)
            {
                link.icon.scale.setScalar(1 + heartbeat * 0.14)
                link.interactivePoint.setHeartbeat(heartbeat)
            }
        }, 10)
    }

    openLink(url)
    {
        const newTab = window.open(url, '_blank')

        // New tab blocked by the browser => same tab
        if(newTab)
            newTab.opener = null
        else
            window.location.href = url
    }

    setFans()
    {
        const baseFan = this.references.items.get('fan')[0]
        baseFan.castShadow = true
        baseFan.receiveShadow = true

        baseFan.position.set(0, 0, 0)

        // Update materials 
        this.game.materials.updateObject(baseFan)

        baseFan.removeFromParent()
        
        this.fans = {}
        this.fans.spawnerPosition = this.references.items.get('onlyFans')[0].position
        this.fans.count = 30
        this.fans.visibleCount = 0
        this.fans.currentIndex = 0
        this.fans.mass = 0.02
        this.fans.objects = []

        const references = []

        for(let i = 0; i < this.fans.count; i++)
        {
            // Reference
            const reference = new THREE.Object3D()

            reference.position.copy(this.fans.spawnerPosition)
            reference.position.y += 99
            reference.needsUpdate = true
            references.push(reference)
            
            // Object
            const object = this.game.objects.add(
                {
                    model: reference,
                    updateMaterials: false,
                    castShadow: false,
                    receiveShadow: false,
                    parent: null,
                },
                {
                    type: 'dynamic',
                    position: reference.position,
                    rotation: reference.quaternion,
                    friction: 0.7,
                    mass: this.fans.mass,
                    sleeping: true,
                    enabled: false,
                    colliders: [ { shape: 'cuboid', parameters: [ 0.45, 0.65, 0.45 ], category: 'object' } ],
                    waterGravityMultiplier: - 1
                },
            )

            this.fans.objects.push(object)
        }

        this.fans.instancedGroup = new InstancedGroup(references, baseFan)

        this.fans.pop = () =>
        {
            const object = this.fans.objects[this.fans.currentIndex]

            const spawnPosition = this.fans.spawnerPosition.clone()
            spawnPosition.x += (Math.random() - 0.5) * 4
            spawnPosition.y += 4 * Math.random()
            spawnPosition.z += (Math.random() - 0.5) * 4
            object.physical.body.setTranslation(spawnPosition)
            object.physical.body.setEnabled(true)
            object.physical.body.setLinvel({ x: 0, y: 0, z: 0 })
            object.physical.body.setAngvel({ x: 0, y: 0, z: 0 })
            object.physical.body.wakeUp()
            // this.game.ticker.wait(1, () =>
            // {
            //     object.physical.body.applyImpulse({
            //         x: (Math.random() - 0.5) * this.fans.mass * 2,
            //         y: Math.random() * this.fans.mass * 3,
            //         z: this.fans.mass * 7
            //     }, true)
            //     object.physical.body.applyTorqueImpulse({ x: 0, y: 0, z: 0 }, true)
            // })

            this.fans.currentIndex = (this.fans.currentIndex + 1) % this.fans.count

            this.fans.visibleCount = Math.min(this.fans.visibleCount + 1, this.fans.count)

            // Sound
            this.game.audio.groups.get('click').play(true)

            // Achievement
            this.game.achievements.setProgress('fan', 1)
        }
    }

    setOnlyFans()
    {
        const interactiveArea = this.game.interactivePoints.create(
            this.references.items.get('onlyFans')[0].position,
            'OnlyFans',
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                this.fans.pop()
            },
            () =>
            {
                this.game.inputs.interactiveButtons.addItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            },
            () =>
            {
                this.game.inputs.interactiveButtons.removeItems(['interact'])
            }
        )
    }

    setStatue()
    {
        this.statue = {}
        this.statue.body = this.references.items.get('statue')[0].userData.object.physical.body
        this.statue.down = false
    }

    setFWA()
    {
        this.fwa = {}

        // Confetti
        let i = 0
        this.fwa.positions = [
            new THREE.Vector3(23.5, 0, -18.5),
            new THREE.Vector3(27, 0, -19.5),
        ]
        const pop = () =>
        {
            i++
            const position = this.fwa.positions[i % this.fwa.positions.length]
            this.game.world.confetti.pop(position)
            
            setTimeout(pop, 500 + Math.random() * 1500)
        }
        setTimeout(pop, 2000)
        
        // Interactive points
        game.interactivePoints.temporaryHide()

        // Input => start
        this.game.inputs.addActions([
            { name: 'startFWA', categories: [ 'intro', 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.k' ] },
            { name: 'winFWA', categories: [ 'intro', 'modal', 'menu', 'racing', 'cinematic', 'wandering' ], keys: [ 'Keyboard.j' ] },
        ])
        this.game.inputs.events.on('startFWA', (action) =>
        {
            if(action.active)
            {
                // View
                game.view.zoom.baseRatio = 0.55
                game.view.zoom.ratio = 0.55
                game.view.zoom.smoothedRatio = 0.55
                game.view.focusPoint.position.set(25, 0, -19.2)
                game.view.focusPoint.isTracking = false
                window.setTimeout(() =>
                {
                    this.game.view.setMode(View.MODE_FREE)
                }, 1000)

                // Weather
                this.game.weather.override.start(
                    {
                        humidity: 0,
                        electricField: 0,
                        clouds: 0,
                        wind: 0
                    },
                    0
                )
        
                // Day cycles
                this.game.dayCycles.override.start(
                    {
                        progress: 0.87
                    },
                    0
                )
                
                // Buttons
                document.querySelector('.js-menu-trigger').style.display = 'none'
                document.querySelector('.js-map-trigger').style.display = 'none'
            }
        })
        this.game.inputs.events.on('winFWA', (action) =>
        {
            if(action.active)
            {
                this.game.achievements.setProgress('foty', 1)
            }
        })
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'social')
        })
    }

    update()
    {
        if(this.fans.visibleCount)
        {
            let allFansSleeping = true
            for(const fan of this.fans.objects)
                allFansSleeping = allFansSleeping && fan.physical.body.isSleeping()

            if(!allFansSleeping)
                this.fans.instancedGroup.updateBoundings()
        }
    
        if(this.statue && !this.statue.down && !this.statue.body.isSleeping())
        {
            const statueUp = new THREE.Vector3(0, 1, 0)
            statueUp.applyQuaternion(this.statue.body.rotation())
            if(statueUp.y < 0.25)
            {
                this.statue.down = true
                this.game.achievements.setProgress('statueDown', 1)
            }
        }

        for(const object of this.fans.objects)
        {
            if(!object.physical.body.isSleeping() && object.physical.body.isEnabled())
                object.visual.object3D.needsUpdate = true
        }
    }
}