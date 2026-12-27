import * as THREE from 'three/webgpu'
import { color, Fn, float, hash, instanceIndex, mix, positionWorld, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import alea from 'seedrandom/lib/alea.js'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { remapClamp } from '../utilities/maths.js'

/**
 * Spring has the fireworks at night, the couplets on the gate and the kumquat trees of Tết
 * Autumn has the big moon, its light on the clouds and the star lanterns of Trung thu. The moon is also there, in red, on the demonic path
 * Built the first time they are needed
 */
export class Festivals
{
    constructor(builder)
    {
        this.game = Game.getInstance()
        this.builder = builder
        this.time = 0
        this.greeted = null

        const change = () =>
        {
            const { name } = this.game.seasons

            if(name === 'spring' && !this.spring)
                this.setSpring()

            if(name === 'autumn' && !this.autumn)
                this.setAutumn()

            if(this.spring)
                this.spring.group.visible = name === 'spring'

            if(this.autumn)
                this.autumn.group.visible = name === 'autumn'

            const hasMoon = name === 'autumn' || this.game.alignment.isDemonic
            if(hasMoon && !this.moon)
                this.setMoon()

            if(this.moon)
                this.moon.group.visible = hasMoon
        }

        change()
        this.game.seasons.events.on('change', change)
        this.game.alignment.events.on('change', change)

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    // The red moon of the demonic path, before it is needed (see Preparation.js)
    prepare()
    {
        if(this.moon)
            return

        this.setMoon()
        this.moon.group.visible = false
    }

    setSpring()
    {
        this.spring = { group: new THREE.Group(), delay: 1 }
        this.game.scene.add(this.spring.group)

        this.setCouplets()
        this.setFireworks()
    }

    // On the gate, whose front looks at the lobby (see setGate() in IslandProps.js)
    setCouplets()
    {
        const { builder } = this
        const { materials } = builder
        const gate = new THREE.Group()

        const addScroll = (lines, width, height, y, z, size) =>
        {
            builder.addBox(gate, materials.wood, [ 0.06, height, width ], [ 0.4, y, z ])
            builder.addText(gate, lines, { width: width - 0.12, height: height - 0.12, position: [ 0.44, y, z ], background: '#c8281e', ink: '#ffe08a', size })

            for(const side of [ - 1, 1 ])
                builder.addBox(gate, materials.gold, [ 0.12, 0.1, width + 0.16 ], [ 0.41, y + side * height * 0.5, z ])
        }

        addScroll([ 'Tân', 'xuân', 'hạnh', 'phúc' ], 0.95, 2.9, 2.55, - 3.2, 0.5)
        addScroll([ 'Vạn', 'sự', 'như', 'ý' ], 0.95, 2.9, 2.55, 3.2, 0.5)
        addScroll([ 'Cung Chúc Tân Xuân' ], 4.3, 0.8, 3.75, 0, 0.55)

        // Kumquat trees
        for(const z of [ - 4.75, 4.75 ])
        {
            const tree = new THREE.Group()
            tree.position.set(1.5, 0, z)
            builder.addMesh(tree, new THREE.CylinderGeometry(0.42, 0.3, 0.5, 10), materials.wood, 0, 0.25, 0)
            builder.addMesh(tree, new THREE.CylinderGeometry(0.46, 0.46, 0.08, 10), materials.gold, 0, 0.5, 0)
            builder.addMesh(tree, new THREE.ConeGeometry(0.68, 1.5, 9), materials.moss, 0, 1.3, 0)

            for(let i = 0; i < 26; i++)
            {
                const ratio = (i + 0.5) / 26
                const angle = i * 2.4
                const radius = 0.68 * (1 - ratio) + 0.03
                builder.addMesh(tree, new THREE.IcosahedronGeometry(0.085, 1), materials.goldLit, Math.cos(angle) * radius, 0.58 + ratio * 1.45, Math.sin(angle) * radius)
            }
            gate.add(tree)
        }

        const model = builder.merge(gate)
        model.position.set(31, 0, 34.6)
        model.quaternion.copy(builder.getRotation([ 11, 15.5 ]))
        builder.setShadows(model)
        this.spring.group.add(model)
    }

    setFireworks()
    {
        const count = 170
        const palette = [ '#ff5a4a', '#ffd25a', '#7dffd9', '#ff8ac8', '#8ab8ff', '#fff1c0' ]
        this.spring.fireworks = []

        for(let i = 0; i < 6; i++)
        {
            const rise = uniform(0) // From the ground to the sky
            const burst = uniform(0)
            const height = uniform(8)
            const tint = uniform(color('#ffffff'))
            const seed = i * 1000

            const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
            material.fog = false
            material.positionNode = Fn(() =>
            {
                // Evenly on a sphere
                const index = float(instanceIndex)
                const y = index.add(0.5).div(count).mul(2).oneMinus()
                const angle = index.mul(2.39996)
                const flat = y.mul(y).oneMinus().sqrt()
                const speed = hash(instanceIndex.add(seed)).mul(0.35).add(0.75)
                const ease = burst.oneMinus().pow(3).oneMinus()
                const sphere = vec3(angle.cos().mul(flat), y, angle.sin().mul(flat)).mul(ease.mul(speed).mul(3))
                const fall = burst.mul(burst).mul(2)

                // Tail while going up
                const tail = hash(instanceIndex.add(seed + 500)).pow(2).mul(1.6).mul(burst.lessThan(0.001).select(1, 0))
                return sphere.add(vec3(0, height.mul(rise).sub(fall).sub(tail), 0))
            })()
            material.scaleNode = Fn(() =>
            {
                const twinkle = sin(burst.mul(60).add(hash(instanceIndex).mul(30))).mul(0.35).add(0.75)
                const exploded = smoothstep(1, 0.45, burst).mul(twinkle).mul(0.27)
                const rising = smoothstep(0, 0.15, rise).mul(0.07)
                return burst.lessThan(0.001).select(rising, exploded)
            })()
            material.outputNode = Fn(() =>
            {
                const alpha = smoothstep(0.5, 0.05, uv().sub(0.5).length())
                return vec4(mix(color('#ffffff'), tint, smoothstep(0, 0.08, burst)).mul(1.5), alpha)
            })()

            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
            mesh.count = count
            mesh.frustumCulled = false
            mesh.visible = false
            mesh.renderOrder = 3
            this.spring.group.add(mesh)
            this.spring.fireworks.push({ mesh, rise, burst, height, tint })
        }

        this.spring.palette = palette
        this.spring.sound = this.game.audio.register({
            path: 'sounds/hits/defaults/Impact Soft 03.mp3',
            autoplay: false,
            loop: false,
            volume: 0.35,
            antiSpam: 0.1,
            onPlay: (item) => { item.rate = 0.55 + Math.random() * 0.15 }
        })
    }

    launchFirework()
    {
        const firework = this.spring.fireworks.find(_firework => !_firework.mesh.visible)

        if(!firework)
            return

        // Bursting in the upper half of the screen, wherever the player is
        const height = 4.5 + Math.random() * 2
        this.raycaster ??= new THREE.Raycaster()
        this.raycaster.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * 1.5, 0.5 + Math.random() * 0.4), this.game.view.camera)
        const { origin, direction } = this.raycaster.ray
        const distance = direction.y < - 0.05 ? Math.min((height - origin.y) / direction.y, 60) : 60
        firework.mesh.position.set(origin.x + direction.x * distance, - 0.5, origin.z + direction.z * distance)
        firework.height.value = height + 0.5
        firework.tint.value.set(this.spring.palette[Math.floor(Math.random() * this.spring.palette.length)])
        firework.rise.value = 0
        firework.burst.value = 0
        firework.mesh.visible = true

        gsap.to(firework.rise, { value: 1, duration: 1, ease: 'power2.out' })
        gsap.to(firework.burst, {
            value: 1,
            delay: 1,
            duration: 2.2,
            ease: 'none',
            onStart: () => { this.spring.sound.play() },
            onComplete: () => { firework.mesh.visible = false }
        })
    }

    setAutumn()
    {
        this.autumn = { group: new THREE.Group() }
        this.game.scene.add(this.autumn.group)

        this.setStarLanterns()
    }

    createMoonTexture(isRed = false)
    {
        const size = 512
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d')
        const circle = (x, y, radiusX, radiusY = radiusX, rotation = 0) =>
        {
            context.beginPath()
            context.ellipse(x * size, y * size, radiusX * size, radiusY * size, rotation, 0, Math.PI * 2)
            context.fill()
        }

        context.fillStyle = isRed ? '#ff4a4a' : '#fff3c4'
        context.fillRect(0, 0, size, size)

        const rng = new alea(isRed ? 'red moon' : 'moon')
        context.fillStyle = isRed ? '#c9203a' : '#f7dc97'
        for(let i = 0; i < 16; i++)
            circle(rng(), rng(), 0.03 + rng() * 0.07)

        // The jade rabbit and its mortar
        if(!isRed)
        {
            context.fillStyle = '#d8a850'
            circle(0.5, 0.62, 0.15, 0.12)       // Body
            circle(0.6, 0.45, 0.085, 0.075)     // Head
            circle(0.555, 0.31, 0.028, 0.1, - 0.25)
            circle(0.625, 0.3, 0.028, 0.1, 0.1)
            circle(0.36, 0.6, 0.045)            // Tail
            circle(0.55, 0.74, 0.12, 0.035)
            circle(0.655, 0.57, 0.07, 0.024, 0.3)
            context.fillRect(0.7 * size, 0.62 * size, 0.13 * size, 0.13 * size)
            context.fillRect(0.68 * size, 0.6 * size, 0.17 * size, 0.03 * size)
            context.fillRect(0.75 * size, 0.42 * size, 0.026 * size, 0.2 * size)
        }

        const moonTexture = new THREE.CanvasTexture(canvas)
        moonTexture.colorSpace = THREE.SRGBColorSpace
        return moonTexture
    }

    setMoon()
    {
        const group = new THREE.Group()
        this.moon = { group }
        this.game.scene.add(group)

        const { night } = this.builder
        const { strength } = this.game.alignment
        const map = this.createMoonTexture()
        const redMap = this.createMoonTexture(true)
        const moonColor = position => mix(texture(map, position).rgb, texture(redMap, position).rgb, strength)

        // Rising from the clouds, between the two bridges in front of the gate
        const radius = 4.8
        this.moon.disc = new THREE.Group()
        this.moon.disc.position.set(5.5, 2.9, 22.5)
        group.add(this.moon.disc)

        const moonMaterial = new THREE.MeshBasicNodeMaterial()
        moonMaterial.fog = false
        moonMaterial.outputNode = vec4(moonColor(uv()).mul(mix(1, 0.95, night)), 1)
        this.moon.disc.add(new THREE.Mesh(new THREE.CircleGeometry(radius, 64), moonMaterial))

        const haloMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        haloMaterial.fog = false
        haloMaterial.outputNode = Fn(() =>
        {
            const distance = uv().sub(0.5).length().mul(2)
            return vec4(mix(color('#ffdf8a'), color('#ff2f45'), strength), smoothstep(1, 0.3, distance).pow(2).mul(mix(0.15, 0.32, night)))
        })()
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(radius * 5, radius * 5), haloMaterial)
        halo.position.z = - 0.1
        halo.renderOrder = 2
        this.moon.disc.add(halo)

        this.setMoonlight()
    }

    /**
     * Light of the moon on the clouds: a trail under the moon, from its foot toward the camera,
     * and a fainter one in front of the player when the moon is far
     * Only the outline follows the view, the ripples stay on the clouds
     */
    setMoonlight()
    {
        const { night } = this.builder
        const { strength } = this.game.alignment
        const { perlin } = this.game.noises
        const { theta } = this.game.view.spherical
        const { position } = this.moon.disc
        const toCamera = vec2(Math.sin(theta), Math.cos(theta))
        const toRight = vec2(Math.cos(theta), - Math.sin(theta))
        const foot = vec2(position.x, position.z)

        this.moon.focus = uniform(vec2(0))
        this.moon.farStrength = uniform(0)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
        material.outputNode = Fn(() =>
        {
            const time = this.game.ticker.elapsedScaledUniform
            const ground = positionWorld.xz
            const x = ground.dot(toRight)
            const y = ground.dot(toCamera)

            // Long across the view, short along it
            const slow = texture(perlin, vec2(x.mul(0.02).add(time.mul(0.004)), y.mul(0.11).sub(time.mul(0.006)))).r
            const quick = texture(perlin, vec2(x.mul(0.05).sub(time.mul(0.009)), y.mul(0.3).add(time.mul(0.008)))).r
            const ripples = slow.mul(0.6).add(quick.mul(0.4))

            const getTrail = (origin, width, length) =>
            {
                const relative = ground.sub(origin)
                const along = relative.dot(toCamera).div(length) // From 0 to 1
                const across = relative.dot(toRight).add(slow.sub(0.5).mul(along.mul(5))).abs().div(width)
                const shape = smoothstep(1, 0.1, across).mul(smoothstep(0.07, 0.22, along)).mul(smoothstep(1, 0.3, along))

                // Broken further and further from the moon
                const threshold = mix(0.3, 0.6, along.clamp(0, 1))
                return shape.mul(smoothstep(threshold, threshold.add(0.12), ripples).mul(0.8).add(0.2))
            }

            const near = getTrail(foot, 5, 15).mul(0.75)
            const far = getTrail(this.moon.focus, 4.5, 20).mul(this.moon.farStrength).mul(0.4)
            const shore = smoothstep(0.75, 1, this.game.terrain.terrainNode(ground).b) // Not on the sand
            const light = near.add(far).mul(night).mul(shore)
            return vec4(mix(color('#ffebc0'), color('#ff3a4e'), strength).mul(light), 1)
        })()

        this.moon.light = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(- Math.PI * 0.5), material)
        this.moon.light.position.y = this.game.water.surfaceElevation + 0.3
        this.moon.light.renderOrder = 1
        this.moon.group.add(this.moon.light)
    }

    // "Đèn ông sao" floating along the shores
    setStarLanterns()
    {
        const { group } = this.autumn
        const star = new THREE.Shape()
        for(let i = 0; i < 10; i++)
        {
            const angle = i / 10 * Math.PI * 2 + Math.PI * 0.5
            const radius = i % 2 ? 0.2 : 0.5
            star[i ? 'lineTo' : 'moveTo'](Math.cos(angle) * radius, Math.sin(angle) * radius)
        }
        star.closePath()

        const starGeometry = new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.03, bevelSegments: 1 }).translate(0, 0, - 0.03)
        const ringGeometry = new THREE.TorusGeometry(0.56, 0.025, 5, 28)
        const materials = [
            this.builder.createLit('#e8402c', '#ff5a36', 0.35, 1.9),
            this.builder.createLit('#f2b632', '#ffc23d', 0.35, 1.9),
            this.builder.createLit('#2fb88a', '#4dffb8', 0.35, 1.6),
        ]

        const rng = new alea('starLanterns')
        const islands = this.game.terrain.islands
        this.autumn.stars = []

        const add = (x, y, z) =>
        {
            const lantern = new THREE.Group()
            const body = new THREE.Mesh(starGeometry, materials[this.autumn.stars.length % materials.length])
            lantern.add(body, new THREE.Mesh(ringGeometry, this.builder.materials.goldLit))
            lantern.position.set(x, y, z)
            lantern.scale.setScalar(1.3)
            this.builder.setShadows(lantern)
            group.add(lantern)
            this.autumn.stars.push({ lantern, y, offset: rng() * 10 })
        }

        // Along the paths, where nothing hides them
        const obstacles = [
            ...this.game.world.islandProps.lanternPositions,
            ...this.game.interactivePoints.items.map(({ position }) => [ position.x, position.y ]),
            [ 41.4, 35.3 ], [ 39.8, 33.5 ], // Around the stone with the name
        ]
        const isNear = (position, x, z, distance) => Math.hypot(position[0] - x, position[1] - z) < distance
        for(const island of islands.items)
        {
            let left = island.name === 'landing' ? 7 : 5

            for(let i = 0; i < 600 && left > 0; i++)
            {
                const angle = rng() * Math.PI * 2
                const radius = island.radius * rng()
                const x = island.position[0] + Math.cos(angle) * radius
                const z = island.position[1] + Math.sin(angle) * radius

                if(islands.getPath(x, z, 1.4) > 0 || islands.getPath(x, z, 4) === 0)
                    continue

                if(obstacles.some(position => isNear(position, x, z, 2.8)) || island.trees.some(tree => isNear(tree.position, x, z, 3.5)) || (island.building && isNear(island.building.position, x, z, 6.5)))
                    continue

                if(this.autumn.stars.some(({ lantern }) => Math.hypot(lantern.position.x - x, lantern.position.z - z) < 6))
                    continue

                add(x, 2.1 + rng() * 1.1, z)
                left--
            }
        }
    }

    greet(name)
    {
        this.greeted = name
        const [ title, text ] = name === 'spring' ? [ 'Xuân sang Tết đến', 'An khang thịnh vượng, tu vi tăng tiến' ] : [ 'Trăng thu đoàn viên', 'Trăng đã mọc giữa biển mây' ]

        this.game.notifications.show(
            /* html */`
                <div class="top"><div class="title">${title}</div></div>
                <div class="bottom"><div class="description">${text}</div></div>
            `,
            'coming-soon',
            6,
            null,
            `festival-${name}`
        )
    }

    update()
    {
        const delta = this.game.ticker.deltaScaled
        const { name } = this.game.seasons
        this.time += delta

        if(this.game.reveal.step === 2 && this.greeted !== name && [ 'spring', 'autumn' ].includes(name))
            this.greet(name)

        if(name === 'spring')
        {
            this.spring.delay -= delta

            if(this.spring.delay < 0 && this.builder.night.value > 0.4 && this.game.reveal.step === 2)
            {
                this.spring.delay = 0.5 + Math.random() * 1.6
                this.launchFirework()
            }
        }
        else if(name === 'autumn')
        {
            for(const star of this.autumn.stars)
            {
                star.lantern.position.y = star.y + Math.sin(this.time * 1.1 + star.offset) * 0.18
                star.lantern.rotation.y = Math.PI * 0.25 + Math.sin(this.time * 0.6 + star.offset) * 0.5
            }
        }

        if(this.moon?.group.visible)
        {
            const { disc, light, focus, farStrength } = this.moon
            const { focusPoint, camera, spherical } = this.game.view
            const { x, z } = focusPoint.position

            disc.quaternion.copy(camera.quaternion)
            light.position.x = x
            light.position.z = z

            // From the top of the screen
            focus.value.set(x - Math.sin(spherical.theta) * 13, z - Math.cos(spherical.theta) * 13)
            farStrength.value = remapClamp(Math.hypot(x - disc.position.x, z - disc.position.z), 22, 32, 0, 1)
        }
    }
}
