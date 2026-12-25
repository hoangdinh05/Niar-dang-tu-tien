import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { atan, float, Fn, PI, PI2, positionGeometry, rotateUV, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Inputs } from '../Inputs/Inputs.js'
import { createFormationTexture } from '../Geometries/FormationTexture.js'

export class Intro
{
    constructor()
    {
        this.game = Game.getInstance()

        const respawn = this.game.respawns.getDefault()
        this.center = respawn.position.clone()

        this.placeLabel = this.placeLabel.bind(this)

        this.setCircle()
        this.setFormation()
        this.setLabel()

        this.update = this.update.bind(this)
        this.game.ticker.events.on('tick', this.update, 8)
        this.game.viewport.events.on('change', this.placeLabel)
    }

    setLabel()
    {
        this.label = new THREE.Group()
        this.label.rotation.reorder('YXZ')
        this.placeLabel()

        this.label.scale.setScalar(0.01)
        this.game.scene.add(this.label)
    }

    placeLabel()
    {
        this.label.position.copy(this.center)

        // Narrow screens: above the circle, facing the camera
        if(this.game.viewport.ratio < 1)
        {
            this.label.position.x -= 2.4
            this.label.position.z -= 2.4
            this.label.position.y = 3.6

            this.label.rotation.y = Math.PI * 0.25
            this.label.rotation.x = - 0.6
        }
        else if(this.game.quality.level === 0)
        {
            this.label.position.x += 4
            this.label.position.z -= 1.5
            this.label.position.y = 3.3

            this.label.rotation.y = 0.4
            this.label.rotation.x = 0
        }
        else
        {
            this.label.position.x += 2.9
            this.label.position.z -= 2.4
            this.label.position.y = 3.3

            this.label.rotation.y = 0.4
            this.label.rotation.x = - 0.4
        }

        this.soundButton?.updatePosition()
    }

    setCircle()
    {
        this.circle = {}
        
        const radius = 3.5
        const thickness = 0.04
        this.circle.progress = 0
        this.circle.smoothedProgress = uniform(0)

        // Geometry
        const geometry = new THREE.RingGeometry(radius - thickness, radius, 128, 1)

        // Material
        const material = new THREE.MeshBasicNodeMaterial()
        material.outputNode = Fn(() =>
        {
            const angle = atan(positionGeometry.y, positionGeometry.x)
            const angleProgress = angle.div(PI2).add(0.5).oneMinus()

            this.circle.smoothedProgress.lessThan(angleProgress).discard()

            return vec4(this.game.reveal.color.mul(this.game.reveal.intensity), 1)
        })()

        // Mesh
        const mesh = new THREE.Mesh(geometry, material)
        
        mesh.position.copy(this.center)
        mesh.position.y = 0.001
        mesh.rotation.x = - Math.PI * 0.5
        mesh.rotation.z = Math.PI * 0.5
        
        this.game.scene.add(mesh)

        this.circle.mesh = mesh

        // Hide
        this.circle.hide = (callback = null) =>
        {
            const dummy = { scale: 1 }
            const speedMultiplier = this.game.debug.active ? 4 : 1
            gsap.to(
                dummy,
                {
                    scale: 0,
                    duration: 1.5 / speedMultiplier,
                    // ease: 'back.in(1.7)',
                    ease: 'power4.in',
                    overwrite: true,
                    onUpdate: () =>
                    {
                        mesh.scale.setScalar(dummy.scale)
                        this.formation.core.scale.setScalar(dummy.scale)
                    },
                    onComplete: () =>
                    {
                        if(typeof callback === 'function')
                            callback()

                        mesh.removeFromParent()
                        this.formation.core.removeFromParent()
                    }
                }
            )
        }
    }

    // Formation (trận pháp) drawn while loading. The runes stay around the rider until the start
    setFormation()
    {
        this.formation = { strength: uniform(1) }
        const time = this.game.ticker.elapsedScaledUniform

        const create = (type, radius, speed, intensity) =>
        {
            const map = createFormationTexture(type)
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
            material.outputNode = Fn(() =>
            {
                const angle = atan(positionGeometry.y, positionGeometry.x).div(PI2).add(0.5).oneMinus()
                this.circle.smoothedProgress.lessThan(angle.mul(0.96)).discard() // The end is never fully reached

                const alpha = texture(map, rotateUV(uv(), time.mul(speed), vec2(0.5))).r
                return vec4(this.game.reveal.color.mul(this.game.reveal.intensity).mul(intensity), alpha.mul(this.formation.strength))
            })()

            const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), material)
            mesh.position.copy(this.center)
            mesh.position.y = 0.002
            mesh.rotation.x = - Math.PI * 0.5
            mesh.rotation.z = Math.PI * 0.5
            mesh.userData.map = map
            this.game.scene.add(mesh)

            return mesh
        }

        this.formation.core = create('core', 3.5, 0.12, 0.16)
        this.formation.band = create('band', 4.5, - 0.07, 0.13)
    }

    setText()
    {
        this.text = {}

        // Geometry
        const scale = 1.3
        const geometry = new THREE.PlaneGeometry(2 * scale, 1 * scale)

        // Texture
        this.text.textures = new Map()
        this.text.updateTexture = () =>
        {
            const lines = [ 'Bấm vào vòng', 'để ngự kiếm' ]

            if(this.game.inputs.mode === Inputs.MODE_GAMEPAD)
                lines[0] = this.game.inputs.gamepad.type === 'xbox' ? 'Nhấn A' : 'Nhấn ✕'
            else if(this.game.inputs.mode === Inputs.MODE_TOUCH || matchMedia('(pointer: coarse)').matches)
                lines[0] = 'Chạm vào vòng'

            const name = lines[0]

            // Draw and save texture
            if(!this.text.textures.has(name))
                this.text.textures.set(name, this.createTextTexture(lines))

            // Update material and mesh
            material.outputNode = Fn(() =>
            {
                texture(this.text.textures.get(name), uv()).r.lessThan(0.5).discard()
                return vec4(1)
            })()
            material.needsUpdate = true
        }

        // Material
        const material = new THREE.MeshBasicNodeMaterial({
            transparent: true
        })

        this.text.updateTexture()

        this.game.inputs.gamepad.events.on('typeChange', this.text.updateTexture)
        this.game.inputs.events.on('modeChange', this.text.updateTexture)

        const mesh = new THREE.Mesh(geometry, material)

        this.label.add(mesh)

        this.text.mesh = mesh
    }

    createTextTexture(lines)
    {
        const canvas = document.createElement('canvas')
        canvas.width = 1024
        canvas.height = 512

        const context = canvas.getContext('2d')
        context.fillStyle = '#000000'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.font = '700 150px "Charm"'
        context.fillStyle = '#ffffff'
        context.textAlign = 'center'
        context.textBaseline = 'middle'

        lines.forEach((line, index) =>
        {
            context.fillText(line, canvas.width * 0.5, canvas.height * 0.5 + (index - (lines.length - 1) * 0.5) * 190)
        })

        const textTexture = new THREE.CanvasTexture(canvas)
        textTexture.anisotropy = 4

        return textTexture
    }

    setSoundButton()
    {
        this.soundButton = {}

        // Texture
        const texture = this.game.resources.soundTexture
        
        if(this.game.audio.mute.active)
            texture.offset.x = 0.5

        // Geometry
        const scale = 0.5
        const geometry = new THREE.PlaneGeometry(50 / 38 * scale, 1 * scale)

        // Material
        const intensity = uniform(1)
        const material = new THREE.MeshBasicNodeMaterial({
            alphaTest: 0.5,
            alphaMap: texture,
            transparent: true,
            outputNode: vec4(vec3(1).mul(intensity), 1)
        })

        // Mesh
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.x = 0.38
        mesh.position.y = - 1
        this.label.add(mesh)

        // Intersect
        const position = new THREE.Vector3()
        this.soundButton.updatePosition = () =>
        {
            position.copy(mesh.position).applyQuaternion(this.label.quaternion).add(this.label.position)
        }
        this.soundButton.updatePosition()

        this.soundButton.intersect = this.game.rayCursor.addIntersect({
            active: true,
            shape: new THREE.Sphere(position, 0.5),
            onClick: () =>
            {
                this.game.audio.mute.toggle()
            },
            onEnter: () =>
            {
                gsap.to(intensity, { value: 1.5, duration: 0.3, overwrite: true })
            },
            onLeave: () =>
            {
                gsap.to(intensity, { value: 1, duration: 0.3, overwrite: true })
            }
        })

        this.game.audio.events.on('muteChange', (active) =>
        {
            texture.offset.x = active ? 0.5 : 0
        })

        this.soundButton.mesh = mesh
    }

    showLabel()
    {
        const dummy = { scale: 0 }
        const speedMultiplier = this.game.debug.active ? 4 : 1
        gsap.to(
            dummy,
            {
                scale: 1,
                duration: 2 / speedMultiplier,
                delay: 1 / speedMultiplier,
                ease: 'elastic.out(0.5)',
                overwrite: true,
                onUpdate: () =>
                {
                    this.label.scale.setScalar(dummy.scale)
                }
            }
        )
    }

    hideLabel()
    {
        const speedMultiplier = this.game.debug.active ? 4 : 1

        // The runes open with the world
        const { band, strength } = this.formation
        gsap.to(band.scale, { x: 2.4, y: 2.4, z: 2.4, duration: 1.8 / speedMultiplier, ease: 'power2.in', overwrite: true })
        gsap.to(strength, { value: 0, duration: 1.8 / speedMultiplier, ease: 'power2.in', overwrite: true })

        const dummy = { scale: 1 }
        gsap.to(
            dummy,
            {
                scale: 0,
                duration: 0.3 / speedMultiplier,
                ease: 'power2.in',
                overwrite: true,
                onUpdate: () =>
                {
                    this.label.scale.setScalar(dummy.scale)
                },
                onComplete: () =>
                {
                    this.text.mesh.removeFromParent()
                    this.soundButton.mesh.removeFromParent()
                    this.game.rayCursor.removeIntersect(this.soundButton.intersect)
                }
            }
        )
    }

    updateProgress(progress)
    {
        this.circle.progress = progress
    }

    update()
    {
        this.circle.smoothedProgress.value += (this.circle.progress - this.circle.smoothedProgress.value) * this.game.ticker.delta * 10
    }

    destroy()
    {
        this.label.removeFromParent()

        // Formation
        for(const mesh of [ this.formation.core, this.formation.band ])
        {
            mesh.removeFromParent()
            mesh.geometry.dispose()
            mesh.material.dispose()
            mesh.userData.map.dispose()
        }

        // Geometries
        this.circle.mesh.geometry.dispose()
        this.soundButton.mesh.geometry.dispose()
        this.text.mesh.geometry.dispose()

        // Materials
        this.circle.mesh.material.dispose()
        this.soundButton.mesh.material.dispose()
        this.text.mesh.material.dispose()

        // Textures
        this.game.resources.soundTexture.dispose()

        this.text.textures.forEach((value, key) =>
        {
            value.dispose()
        })
        
        // Events
        this.game.ticker.events.off('tick', this.update)
        this.game.viewport.events.off('change', this.placeLabel)
        this.game.inputs.gamepad.events.off('typeChange', this.text.updateTexture)
        this.game.inputs.events.off('modeChange', this.text.updateTexture)
    }
}