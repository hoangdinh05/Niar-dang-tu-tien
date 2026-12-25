import * as THREE from 'three/webgpu'
import { color, Fn, float, hash, instanceIndex, mix, positionLocal, sin, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { alea } from 'seedrandom'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { remapClamp } from '../utilities/maths.js'

/**
 * Tết: fireworks at night, couplets on the gate and kumquat trees
 * Trung thu: big moon with its reflection on the clouds and star lanterns. The moon is also there, in red, on the demonic path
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

            if(name === 'tet' && !this.tet)
                this.setTet()

            if(name === 'midAutumn' && !this.midAutumn)
                this.setMidAutumn()

            if(this.tet)
                this.tet.group.visible = name === 'tet'

            if(this.midAutumn)
                this.midAutumn.group.visible = name === 'midAutumn'

            const hasMoon = name === 'midAutumn' || this.game.alignment.isDemonic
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

    setTet()
    {
        this.tet = { group: new THREE.Group(), delay: 1 }
        this.game.scene.add(this.tet.group)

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

        addScroll([ 'Tân', 'niên', 'hạnh', 'phúc' ], 0.95, 2.9, 2.55, - 3.2, 0.5)
        addScroll([ 'Vạn', 'sự', 'như', 'ý' ], 0.95, 2.9, 2.55, 3.2, 0.5)
        addScroll([ 'Chúc Mừng Năm Mới' ], 4.3, 0.8, 3.75, 0, 0.55)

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
        this.tet.group.add(model)
    }

    setFireworks()
    {
        const count = 170
        const palette = [ '#ff5a4a', '#ffd25a', '#7dffd9', '#ff8ac8', '#8ab8ff', '#fff1c0' ]
        this.tet.fireworks = []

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
            this.tet.group.add(mesh)
            this.tet.fireworks.push({ mesh, rise, burst, height, tint })
        }

        this.tet.palette = palette
        this.tet.sound = this.game.audio.register({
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
        const firework = this.tet.fireworks.find(_firework => !_firework.mesh.visible)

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
        firework.tint.value.set(this.tet.palette[Math.floor(Math.random() * this.tet.palette.length)])
        firework.rise.value = 0
        firework.burst.value = 0
        firework.mesh.visible = true

        gsap.to(firework.rise, { value: 1, duration: 1, ease: 'power2.out' })
        gsap.to(firework.burst, {
            value: 1,
            delay: 1,
            duration: 2.2,
            ease: 'none',
            onStart: () => { this.tet.sound.play() },
            onComplete: () => { firework.mesh.visible = false }
        })
    }

    setMidAutumn()
    {
        this.midAutumn = { group: new THREE.Group() }
        this.game.scene.add(this.midAutumn.group)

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

        // Rising from the clouds, in the middle of the archipelago
        const radius = 5.5
        this.moon.disc = new THREE.Group()
        this.moon.disc.position.set(16, 3.4, - 7)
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

        this.moon.reflectionStrength = uniform(1)

        // Reflection on the clouds: follows the view, like a real one
        const reflectionMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        reflectionMaterial.outputNode = Fn(() =>
        {
            const time = this.game.ticker.elapsedScaledUniform
            const wave = texture(this.game.noises.perlin, uv().mul(vec2(0.5, 1.4)).add(vec2(time.mul(0.012), time.mul(0.02)))).r.sub(0.5)
            const newUv = uv().add(vec2(wave.mul(0.16), wave.mul(0.04)))
            const distance = newUv.sub(0.5).length().mul(2.6) // Room for the waves inside of the plane
            const alpha = smoothstep(1, 0.88, distance).mul(0.5).add(smoothstep(1.2, 0.6, distance).mul(0.08)).mul(night).mul(this.moon.reflectionStrength)
            return vec4(moonColor(newUv.sub(0.5).mul(1.3).add(0.5)), alpha)
        })()
        this.moon.reflection = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), reflectionMaterial)
        this.moon.reflection.rotation.set(- Math.PI * 0.5, 0, Math.PI * 0.25)
        this.moon.reflection.renderOrder = 1
        group.add(this.moon.reflection)
    }

    // "Đèn ông sao" floating along the shores
    setStarLanterns()
    {
        const { group } = this.midAutumn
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
        this.midAutumn.stars = []

        const add = (x, y, z) =>
        {
            const lantern = new THREE.Group()
            const body = new THREE.Mesh(starGeometry, materials[this.midAutumn.stars.length % materials.length])
            lantern.add(body, new THREE.Mesh(ringGeometry, this.builder.materials.goldLit))
            lantern.position.set(x, y, z)
            lantern.scale.setScalar(1.15)
            this.builder.setShadows(lantern)
            group.add(lantern)
            this.midAutumn.stars.push({ lantern, y, offset: rng() * 10 })
        }

        // Around the islands, out of the paths
        for(const island of islands.items)
        {
            let left = island.name === 'landing' ? 7 : 5

            for(let i = 0; i < 200 && left > 0; i++)
            {
                const angle = rng() * Math.PI * 2
                const radius = island.radius * (0.55 + rng() * 0.65)
                const x = island.position[0] + Math.cos(angle) * radius
                const z = island.position[1] + Math.sin(angle) * radius

                if(islands.getPath(x, z, 1.6) > 0 || this.midAutumn.stars.some(({ lantern }) => Math.hypot(lantern.position.x - x, lantern.position.z - z) < 6))
                    continue

                add(x, 2.1 + rng() * 1.1, z)
                left--
            }
        }
    }

    greet(name)
    {
        this.greeted = name
        const [ title, text ] = name === 'tet' ? [ 'Chúc mừng năm mới', 'An khang thịnh vượng, tu vi tăng tiến' ] : [ 'Trung thu đoàn viên', 'Trăng đã mọc giữa biển mây' ]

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

        if(this.game.reveal.step === 2 && this.greeted !== name && [ 'tet', 'midAutumn' ].includes(name))
            this.greet(name)

        if(name === 'tet')
        {
            this.tet.delay -= delta

            if(this.tet.delay < 0 && this.builder.night.value > 0.4 && this.game.reveal.step === 2)
            {
                this.tet.delay = 0.5 + Math.random() * 1.6
                this.launchFirework()
            }
        }
        else if(name === 'midAutumn')
        {
            for(const star of this.midAutumn.stars)
            {
                star.lantern.position.y = star.y + Math.sin(this.time * 1.1 + star.offset) * 0.18
                star.lantern.rotation.y = Math.PI * 0.25 + Math.sin(this.time * 0.6 + star.offset) * 0.5
            }
        }

        if(this.moon?.group.visible)
        {
            const { disc, reflection } = this.moon
            const { focusPoint, camera } = this.game.view

            disc.quaternion.copy(camera.quaternion)
            // One moon at a time on the screen
            this.moon.reflectionStrength.value = remapClamp(Math.hypot(focusPoint.position.x - disc.position.x, focusPoint.position.z - disc.position.z), 22, 30, 0, 1)
            reflection.position.set(focusPoint.position.x - 9, this.game.water.surfaceElevation + 0.3, focusPoint.position.z - 3)
        }
    }
}
