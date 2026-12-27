import * as THREE from 'three/webgpu'
import { color, float, Fn, positionLocal, smoothstep, texture, uniform, uv, vec4 } from 'three/tsl'
import alea from 'seedrandom/lib/alea.js'
import gsap from 'gsap'
import { Game } from './Game.js'
import { createFormationTexture } from './Geometries/FormationTexture.js'
import { stages, shield } from '../data/cultivation.js'

/**
 * "Độ kiếp": lightnings aim at the player for a while. Too many hits break the shield and the trial is lost
 */
export class Tribulation
{
    static IDLE = 0
    static RUNNING = 1
    static ENDING = 2

    constructor()
    {
        this.game = Game.getInstance()

        this.state = Tribulation.IDLE
        this.lead = 1.9 // Seconds between the mark on the ground and the strike
        this.markRadius = 2.4
        this.hitRadius = 2.1 // Smaller than the mark, to be fair on the edge
        this.failures = 0
        this.rng = new alea()

        this.setElement()
        this.setMarks()
        this.setPillar()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 11)
    }

    setElement()
    {
        this.element = this.game.domElement.querySelector('.js-tribulation')
        this.titleElement = this.element.querySelector('.js-title')
        this.shieldsElement = this.element.querySelector('.js-shields')
        this.fillElement = this.element.querySelector('.js-fill')
        this.resultElement = this.game.domElement.querySelector('.js-tribulation-result')
    }

    // Where the lightnings are about to strike
    setMarks()
    {
        this.marks = []

        const geometry = new THREE.PlaneGeometry(this.markRadius * 2, this.markRadius * 2)
        geometry.rotateX(- Math.PI * 0.5)

        for(let i = 0; i < 14; i++)
        {
            const progress = uniform(0)
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false })
            material.fog = false
            material.outputNode = Fn(() =>
            {
                const distance = uv().sub(0.5).length().mul(2)
                const edge = smoothstep(0.86, 0.9, distance).mul(smoothstep(1, 0.96, distance))
                const fill = smoothstep(progress, progress.sub(0.04), distance).mul(0.45)
                const alpha = edge.add(fill).min(1).mul(smoothstep(0, 0.12, progress))
                return vec4(color('#b98cff').mul(float(1.4).add(progress)), alpha)
            })()

            const mesh = new THREE.Mesh(geometry, material)
            mesh.visible = false
            mesh.renderOrder = 3
            this.game.scene.add(mesh)
            this.marks.push({ mesh, progress, time: 0 })
        }
    }

    // Light coming down once the trial is over
    setPillar()
    {
        this.pillar = {}
        this.pillar.strength = uniform(0)
        this.pillar.color = uniform(color('#ffffff'))

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        material.fog = false
        material.outputNode = Fn(() =>
        {
            const height = positionLocal.y.div(16)
            return vec4(this.pillar.color.mul(1.6), smoothstep(1, 0.1, height).mul(this.pillar.strength).mul(0.55))
        })()

        const geometry = new THREE.CylinderGeometry(1.6, 1.6, 16, 32, 1, true)
        geometry.translate(0, 8, 0)
        this.pillar.mesh = new THREE.Mesh(geometry, material)
        this.pillar.mesh.visible = false
        this.pillar.mesh.renderOrder = 3
        this.game.scene.add(this.pillar.mesh)

        // Formation spreading on the ground
        this.burst = { strength: uniform(0) }
        const burstMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false })
        burstMaterial.fog = false
        const formation = texture(createFormationTexture('core'), uv()).r
        burstMaterial.outputNode = vec4(this.pillar.color.mul(1.7), formation.mul(this.burst.strength))
        this.burst.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(- Math.PI * 0.5), burstMaterial)
        this.burst.mesh.visible = false
        this.burst.mesh.renderOrder = 2
        this.game.scene.add(this.burst.mesh)
    }

    get isIdle()
    {
        return this.state === Tribulation.IDLE
    }

    spreadFormation(x, z)
    {
        const { mesh, strength } = this.burst
        mesh.position.set(x, 0.12, z)
        mesh.visible = true
        gsap.fromTo(mesh.scale, { x: 0.5, y: 1, z: 0.5 }, { x: 7.5, z: 7.5, duration: 1.4, ease: 'power3.out', overwrite: true })
        gsap.fromTo(mesh.rotation, { y: 0 }, { y: 1.6, duration: 5, ease: 'power2.out', overwrite: true })
        gsap.fromTo(strength, { value: 1 }, { value: 0, delay: 2.2, duration: 2, overwrite: true, onComplete: () => { mesh.visible = false } })
    }

    start()
    {
        const { cultivation } = this.game

        if(this.state !== Tribulation.IDLE || !cultivation.isReady)
            return

        this.state = Tribulation.RUNNING
        this.game.preparation.release('effects') // The marks have to be visible
        this.trial = cultivation.stage.trial
        this.time = 0
        this.lastHit = - Infinity
        this.nextStrike = 3 // Let the storm come
        this.maxShield = shield + Math.min(this.failures, 2)
        this.shield = this.maxShield
        this.next = stages[cultivation.realm + 1]

        this.titleElement.textContent = `Độ kiếp · ${this.next.name}`
        this.updateShields()
        this.element.classList.add('is-visible')
        document.documentElement.classList.add('is-tribulation')
        this.game.comic.splash({ title: 'Độ Kiếp', text: 'Né những vòng sáng dưới chân', color: '#8f5bff' })

        this.game.weather.override.start({ humidity: 0.95, electricField: 0, clouds: 1, wind: 1 }, 3)
        this.game.dayCycles.override.start(
            {
                lightColor: new THREE.Color('#9aa6ff'),
                lightIntensity: 1.3,
                shadowColor: new THREE.Color('#231a63'),
                fogColorA: new THREE.Color('#1c2550'),
                fogColorB: new THREE.Color('#4a3a86'),
                fogNearRatio: 0,
                fogFarRatio: 1.25
            },
            3
        )
        this.game.world.lightnings.sounds.distant[0].play()
    }

    updateShields()
    {
        this.shieldsElement.replaceChildren(...Array.from({ length: this.maxShield }, (_, index) =>
        {
            const element = document.createElement('span')
            element.className = `shield ${index < this.shield ? '' : 'is-broken'}`
            return element
        }))
        this.shieldsElement.setAttribute('aria-label', `Hộ thể còn ${this.shield} trên ${this.maxShield}`)
    }

    strike(x, z)
    {
        const mark = this.marks.find(_mark => !_mark.mesh.visible)

        if(!mark)
            return

        mark.time = 0
        mark.progress.value = 0
        mark.mesh.visible = true
        mark.mesh.position.set(x, this.game.terrain.islands.getShoreDistance(x, z) > 0 ? 0.08 : this.game.water.surfaceElevation + 0.15, z)

        const coordinates = new THREE.Vector3(x, 0, z)
        this.game.world.lightnings.create(coordinates, this.rng, {
            lead: this.lead,
            onStrike: () =>
            {
                mark.mesh.visible = false

                if(this.state !== Tribulation.RUNNING)
                    return

                const { position } = this.game.physicalVehicle
                if(Math.hypot(position.x - x, position.z - z) < this.hitRadius)
                    this.hit()
            }
        })
    }

    hit()
    {
        // The same volley counts once
        if(this.time - this.lastHit < 0.8)
            return

        this.lastHit = this.time
        this.shield--
        this.updateShields()
        this.element.classList.remove('is-hit')
        void this.element.offsetWidth
        this.element.classList.add('is-hit')

        if(this.shield <= 0)
            this.fail()
    }

    aim()
    {
        // Sometimes where the player is going, otherwise where the player is
        const vehicle = this.game.physicalVehicle
        const target = new THREE.Vector2(vehicle.position.x, vehicle.position.z)
        const speed = Math.min(vehicle.xzSpeed || 0, 12)

        if(this.rng() < 0.4 && speed > 1)
        {
            const direction = new THREE.Vector2(vehicle.direction.x, vehicle.direction.z).normalize()
            target.addScaledVector(direction, speed * this.lead * 0.85)
        }

        this.strike(target.x, target.y)

        for(let i = 0; i < this.trial.extra; i++)
        {
            const angle = this.rng() * Math.PI * 2
            const radius = 4 + this.rng() * 5
            this.strike(target.x + Math.cos(angle) * radius, target.y + Math.sin(angle) * radius)
        }
    }

    showResult(title, text)
    {
        const [ titleElement, textElement ] = this.resultElement.children
        titleElement.textContent = title
        textElement.textContent = text
        this.resultElement.classList.remove('is-visible')
        void this.resultElement.offsetWidth
        this.resultElement.classList.add('is-visible')
    }

    succeed()
    {
        this.state = Tribulation.ENDING
        const { world, cultivation } = this.game
        const { position } = this.game.physicalVehicle

        // Last lightnings, harmless
        for(let i = 0; i < 4; i++)
        {
            gsap.delayedCall(0.3 + i * 0.22, () =>
            {
                const coordinates = new THREE.Vector3(position.x, 0, position.z)
                world.lightnings.flash(coordinates, this.rng)
            })
        }

        gsap.delayedCall(1.3, () =>
        {
            cultivation.succeed()
            this.failures = 0

            const { edge } = world.swordRider.getLight()
            this.game.comic.splash({ title: cultivation.stage.name, text: 'Đột phá thành công', color: edge })
            this.game.time.bulletTime.activate(0.7)
            this.spreadFormation(position.x, position.z)

            this.pillar.color.value.set(edge)
            this.pillar.mesh.visible = true
            gsap.fromTo(this.pillar.strength, { value: 0 }, { value: 1, duration: 0.5, overwrite: true })
            gsap.to(this.pillar.strength, { value: 0, delay: 2.6, duration: 1.6, onComplete: () => { this.pillar.mesh.visible = false } })
            world.confetti.pop(new THREE.Vector3(position.x, 0.5, position.z), 5, 7)
            this.game.achievements.sounds.achieve.play()
        })

        this.end(2)
    }

    fail()
    {
        this.state = Tribulation.ENDING
        const loss = this.game.cultivation.fail()
        this.failures++
        this.game.comic.splash({ title: 'Thất Bại', text: `Mất ${loss} linh khí, gom lại rồi thử tiếp nhé`, color: '#7f8aa3', broken: true })
        this.end(1)
    }

    // Menu opened or teleported: nothing is lost
    cancel()
    {
        this.state = Tribulation.ENDING
        this.showResult('Đã dừng độ kiếp', 'Linh khí vẫn còn nguyên')
        this.end(0.5)
    }

    end(delay)
    {
        this.element.classList.remove('is-visible', 'is-hit')
        document.documentElement.classList.remove('is-tribulation')

        gsap.delayedCall(delay, () =>
        {
            this.game.weather.override.end(4)
            this.game.dayCycles.override.end(4)
            this.state = Tribulation.IDLE
        })
    }

    update()
    {
        const { ticker, physicalVehicle } = this.game

        for(const mark of this.marks)
        {
            if(mark.mesh.visible)
            {
                mark.time += ticker.deltaScaled
                mark.progress.value = Math.min(1, mark.time / this.lead)
            }
        }

        if(this.pillar.mesh.visible)
            this.pillar.mesh.position.set(physicalVehicle.position.x, 0, physicalVehicle.position.z)

        if(this.state !== Tribulation.RUNNING)
            return

        // Stopped by the menu, a modal, a respawn or a teleportation
        if(!this.game.inputs.filters.has('wandering') || physicalVehicle.xzSpeed > 120)
        {
            this.cancel()
            return
        }

        this.time += ticker.deltaScaled
        this.fillElement.style.transform = `scaleX(${Math.max(0, 1 - this.time / this.trial.duration)})`

        if(this.time >= this.trial.duration)
        {
            this.succeed()
            return
        }

        // No mark too late to be dodged
        this.nextStrike -= ticker.deltaScaled
        if(this.nextStrike <= 0 && this.time < this.trial.duration - this.lead)
        {
            this.nextStrike = this.trial.interval
            this.aim()
        }
    }
}
