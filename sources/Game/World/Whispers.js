import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { billboarding, cameraPosition, color, Fn, instanceIndex, log, min, mix, modelViewMatrix, mul, normalWorld, positionGeometry, positionViewDirection, positionWorld, smoothstep, storage, texture, time, uv, vec2, vec3, vec4 } from 'three/tsl'
import { hash } from 'three/tsl'
import gsap from 'gsap'
import { Bubble } from './Bubble.js'
import emojiRegex from 'emoji-regex'

export class Whispers
{
    constructor()
    {
        this.game = Game.getInstance()

        this.count = this.game.server.count
        this.maxLength = 30

        this.setSounds()
        this.setFlames()
        this.setData()
        this.setBubble()
        this.setModal()
        this.setTrigger()
        this.setInputs()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setSounds()
    {
        this.sounds = {}
        
        this.sounds.ignite = this.game.audio.register({
            path: 'sounds/fire/ignite-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.4,
            antiSpam: 0.1
        })
        
        this.sounds.flicker = this.game.audio.register({
            path: 'sounds/fire/Cloth_Movement_Hung_Clothes_Blowing_in_Wind_ODY-1520-031.mp3',
            autoplay: true,
            loop: true,
            volume: 0.5,
            positions: new THREE.Vector3(),
            distanceFade: 10
        })
    }

    setFlames()
    {
        // Reveal buffer
        this.revealArray = new Float32Array(this.count)
        this.revealBuffer = new THREE.StorageInstancedBufferAttribute(this.revealArray, 1)
        this.revealBufferNeedsUpdate = true
        
        const revealAttribute = storage(this.revealBuffer, 'float', this.count).toAttribute()

        // Geometry
        const beamGeometry = new THREE.PlaneGeometry(1.5, 1.5 * 2, 1, 16)
        beamGeometry.rotateY(Math.PI * 0.25)
        
        // Material
        const beamMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, wireframe: false, depthWrite: false })
        beamMaterial.positionNode = Fn(() =>
        {
            const newPosition = positionGeometry.toVar()

            const random = hash(instanceIndex)
            const noiseStrength = uv().y.remapClamp(0.25, 1, 0, 1).mul(0.6)
            const noiseUv = vec2(random, uv().y.mul(0.5).sub(this.game.ticker.elapsedScaledUniform.mul(0.1)))
            const noise = texture(this.game.noises.perlin, noiseUv).r.sub(0.5).mul(noiseStrength)
            newPosition.x.addAssign(noise)

            return newPosition
        })()

        beamMaterial.outputNode = Fn(() =>
        {
            const baseUv = vec2(uv().x, uv().y.oneMinus())
            const mask = texture(this.game.resources.whisperFlameTexture,baseUv).r.sub(revealAttribute.oneMinus())
            const color = texture(this.game.materials.gradientTexture, vec2(0, mask))
            const alpha = smoothstep(0.05, 0.3, mask)

            return vec4(vec3(color.mul(2)), alpha.mul(revealAttribute))
        })()

        // Instanced mesh
        this.flames = new THREE.InstancedMesh(beamGeometry, beamMaterial, this.count)
        this.flames.renderOrder = 3
        this.flames.frustumCulled = false
        this.flames.visible = true
        this.flames.position.y = 0.25
        this.game.scene.children.splice(1, 0, this.flames)
    }

    setData()
    {
        this.data = {}
        this.data.needsUpdate = false
        this.data.items = []

        for(let i = 0; i < this.count; i++)
        {
            this.data.items.push({
                index: i,
                matrix: new THREE.Matrix4(),
                position: new THREE.Vector3(),
                available: true,
                needsUpdate: false
            })
        }

        this.data.findById = (id) =>
        {
            return this.data.items.find(_item => _item.id === id)
        }

        this.data.findAvailable = () =>
        {
            const item = this.data.items.find(_item => _item.available)

            if(item)
            {
                item.available = false
                return item
            }
            else
            {
                console.warn('can\'t find available item')
                return null
            }
        }

        this.data.insert = (input) =>
        {
            let item = this.data.findById(input.id)

            // Update
            if(item)
            {
                // Hide
                const dummy = { value: 1 }
                gsap.to(
                    dummy,
                    {
                        value: 0,
                        onUpdate: () =>
                        {
                            this.revealArray[item.index] = dummy.value
                            this.revealBufferNeedsUpdate = true
                        },
                        onComplete: () =>
                        {
                            // Show update
                            item.message = input.message
                            item.position.set(input.x, input.y, input.z)
                            item.matrix.setPosition(item.position)
                            item.needsUpdate = true

                            // If is closest => Reset closest (to have it update naturally)
                            if(item === this.bubble.closest)
                                this.bubble.closest = null

                            gsap.to(
                                dummy,
                                {
                                    value: 1,
                                    onUpdate: () =>
                                    {
                                        this.revealArray[item.index] = dummy.value
                                        this.revealBufferNeedsUpdate = true
                                    }
                                }
                            )
                        }
                    }
                )
            }

            // Insert
            else
            {
                item = this.data.findAvailable()

                if(item)
                {
                    const dummy = { value: 0 }
                    gsap.to(
                        dummy,
                        {
                            value: 1,
                            onUpdate: () =>
                            {
                                this.revealArray[item.index] = dummy.value
                                this.revealBufferNeedsUpdate = true
                            }
                        }
                    )

                    item.id = input.id
                    item.available = false
                    item.message = input.message,
                    item.position.set(input.x, input.y, input.z)
                    item.matrix.setPosition(item.position)
                    item.needsUpdate = true
                }
            }
        }

        this.data.delete = (input) =>
        {
            let item = this.data.findById(input.id)

            if(item)
            {
                item.available = true
                item.id = null

                const dummy = { value: 1 }
                gsap.to(
                    dummy,
                    {
                        value: 0,
                        onUpdate: () =>
                        {
                            this.revealArray[item.index] = dummy.value
                            this.revealBufferNeedsUpdate = true
                        }
                    }
                )
            }
        }

        // Server message event
        this.game.server.events.on('message', (data) =>
        {
            // Init and insert
            if(data.type === 'init' || data.type === 'whispersInsert')
            {
                for(const whisper of data.whispers)
                    this.data.insert(whisper)
            }

            // Delete
            else if(data.type === 'whispersDelete')
            {
                for(const whisper of data.whispers)
                {
                    this.data.delete(whisper)
                }
            }
        })

        // Message already received
        if(this.game.server.initData)
        {
            for(const whisper of this.game.server.initData.whispers)
                this.data.insert(whisper)
        }
    }

    setBubble()
    {
        this.bubble = {}
        this.bubble.instance = new Bubble()
        this.bubble.closest = null
        this.bubble.minDistance = 3
    }

    setModal()
    {
        this.modal = {}

        this.modal.instance = this.game.modals.items.get('whispers')
        this.modal.container = this.modal.instance.element
        this.modal.inputGroup = this.modal.container.querySelector('.js-input-group')
        this.modal.input = this.modal.inputGroup.querySelector('.js-input')
        this.modal.error = this.modal.container.querySelector('.js-error')
        this.modal.previewMessage = this.modal.container.querySelector('.js-preview-message')
        this.modal.previewMessageText = this.modal.previewMessage.querySelector('.js-text')

        const sanatize = (text = '', trim = false, limit = false, stripEmojis = false) =>
        {
            let sanatized = text
            if(trim)
                sanatized = sanatized.trim()

            if(stripEmojis)
                sanatized = sanatized.replace(emojiRegex(), '')
            
            if(limit)
                sanatized = sanatized.substring(0, this.maxLength)

            return sanatized
        }

        const errors = {
            invalid: 'Lời nhắn này không gửi được.',
            blocked: 'Lời nhắn có từ ngữ, đường link hoặc số điện thoại không được phép.',
            too_fast: 'Bạn vừa gửi xong, chờ nửa phút rồi thử lại nhé.',
            busy: 'Đang có quá nhiều lời nhắn, thử lại sau nhé.',
            offline: 'Chưa gửi được, kiểm tra mạng rồi thử lại nhé.'
        }

        const setError = (text = '') =>
        {
            this.modal.error.textContent = text
            this.modal.error.hidden = text === ''
        }

        let sending = false

        const submit = async () =>
        {
            const sanatized = sanatize(this.modal.input.value, true, true, true)

            if(sending || !sanatized.length || !this.game.server.connected)
                return

            sending = true
            setError()
            this.modal.inputGroup.classList.remove('is-valide')

            const status = await this.game.server.sendWhisper({
                message: sanatized,
                x: this.game.player.position.x,
                y: this.game.player.position.y,
                z: this.game.player.position.z
            })

            sending = false
            updateGroup()

            if(status !== 'ok')
            {
                setError(errors[status] ?? errors.offline)
                return
            }

            // Close modal
            if(this.modal.instance.isOpen)
                this.game.modals.close()

            // Achievement
            this.game.achievements.setProgress('whisper', 1)

            // Sound
            gsap.delayedCall(0.3, () =>
            {
                this.sounds.ignite.play()
            })
        }

        const updateGroup = () =>
        {
            if(this.modal.input.value.length && this.game.server.connected && !sending)
                this.modal.inputGroup.classList.add('is-valide')
            else
                this.modal.inputGroup.classList.remove('is-valide')
        }

        this.modal.input.addEventListener('input', () =>
        {
            setError()

            const sanatized = sanatize(this.modal.input.value, false, true, true)
            this.modal.previewMessageText.textContent = sanatized.length ? sanatized : 'Lời nhắn của bạn'

            if(this.modal.input.textContent !== sanatized)
                this.modal.input.value = sanatized

            updateGroup()
        })

        this.modal.previewMessageText.addEventListener('input', (event) =>
        {
            const sanatized = sanatize(this.modal.previewMessageText.textContent, false, true, true)

            if(this.modal.previewMessageText.textContent !== sanatized)
                this.modal.previewMessageText.textContent = sanatized

            this.modal.input.value = sanatized

            updateGroup()
        })

        this.modal.previewMessageText.addEventListener('blur', () =>
        {
            const sanatized = sanatize(this.modal.input.value, true, true, true)
            this.modal.previewMessageText.textContent = sanatized !== '' ? sanatized : 'Lời nhắn của bạn'
            updateGroup()
        })

        this.modal.previewMessageText.addEventListener('keydown', (event) =>
        {
            if(event.key === 'Enter')
                submit()
        })

        this.modal.inputGroup.addEventListener('submit', (event) =>
        {
            event.preventDefault()

            submit()
        })

        this.modal.instance.events.on('closed', () =>
        {
            this.modal.previewMessageText.textContent = 'Lời nhắn của bạn'
            this.modal.input.value = ''
            setError()
            updateGroup()
        })
            
        this.game.server.events.on('connected', () =>
        {
            updateGroup()
        })

        this.game.server.events.on('disconnected', () =>
        {
            updateGroup()
        })
    }

    setTrigger()
    {
        // Hidden until now, there is no trigger without the server
        const element = this.game.domElement.querySelector('.js-whispers-trigger')
        element.classList.add('is-available')

        element.addEventListener('click', () =>
        {
            this.game.modals.open('whispers')
        })
        element.addEventListener('keydown', (event) =>
        {
            event.preventDefault()
        })
    }

    setInputs()
    {
        this.game.inputs.addActions([
            { name: 'whisper', categories: [ 'wandering' ], keys: [ 'Keyboard.KeyT' ] },
        ])

        this.game.inputs.events.on('whisper', (action) =>
        {
            if(action.active)
                this.game.modals.open('whispers')
        })
    }

    update()
    {
        // Sort and update matrices
        let instanceMatrixNeedsUpdate = false

        for(const item of this.data.items)
        {
            item.oldRevealValue = this.revealArray[item.index]
            if(item.needsUpdate)
                instanceMatrixNeedsUpdate = true
        }

        if(instanceMatrixNeedsUpdate)
        {
            this.data.items.sort((a, b) => (a.position.x + a.position.z) - (b.position.x + b.position.z))
            let i = 0
            for(const item of this.data.items)
            {
                item.index = i++
                this.revealArray[item.index] = item.oldRevealValue
            }
        }

        for(const item of this.data.items)
        {
            if(item.needsUpdate)
            {
                this.flames.setMatrixAt(item.index, item.matrix)
                item.needsUpdate = false
            }
        }

        if(instanceMatrixNeedsUpdate)
            this.flames.instanceMatrix.needsUpdate = true

        // Bubble
        let closestWhisper = null
        let closestDistance = Infinity
        for(const item of this.data.items)
        {
            if(!item.available)
            {
                const distance = this.game.player.position.distanceTo(item.position)

                if(distance < closestDistance)
                {
                    closestDistance = distance
                    closestWhisper = item
                }
            }
        }

        if(closestDistance < this.bubble.minDistance)
        {
            if(closestWhisper !== this.bubble.closest)
            {
                const position = closestWhisper.position.clone()
                position.y += 1.25

                this.bubble.instance.tryShow(closestWhisper.message, position)
                this.bubble.closest = closestWhisper
            }
        }
        else
        {
            this.bubble.closest = null
            this.bubble.instance.hide()
        }

        if(this.revealBufferNeedsUpdate)
        {
            this.revealBuffer.needsUpdate = true
            this.revealBufferNeedsUpdate = false
        }

        // Sound
        if(closestWhisper)
            this.sounds.flicker.positions[0].copy(closestWhisper.position)
    }
}