import * as THREE from 'three/webgpu'
import { color, Fn, mix, texture, uniform, uv, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'

/**
 * Text in a frame, with an optional name above it and a tail pointing at its position. Always faces the camera
 */
export class Bubble
{
    static pixelSize = 0.95 / 96 // In the world

    constructor()
    {
        this.game = Game.getInstance()

        this.visible = false
        this.text = ''
        this.name = ''
        this.pending = null

        this.width = 1024
        this.height = 136
        this.tailHeight = 18
        this.textHeight = 78
        this.nameHeight = 40
        this.frame = { width: 0, height: 0 } // Used part of the canvas, from the bottom left
        this.paddingHorizontal = 20
        this.font = '700 50px "Charm"'
        this.nameFont = '700 32px "Nunito"'

        this.setCanvas()
        this.setMesh()
    }

    setCanvas()
    {
        const element = document.createElement('canvas')
        element.width = this.width
        element.height = this.height

        // Red is the text and the border, green is the name, alpha is the shape
        this.texture = new THREE.CanvasTexture(element)
        this.texture.minFilter = THREE.LinearMipmapLinearFilter
        this.texture.magFilter = THREE.LinearFilter

        this.context = element.getContext('2d')
    }

    setMesh()
    {
        // From the tip of the tail
        const geometry = new THREE.PlaneGeometry(1, 1)
        geometry.translate(0, 0.5, 0)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        this.frameRatio = uniform(new THREE.Vector2(1, 1))

        material.outputNode = Fn(() =>
        {
            const drawing = texture(this.texture, uv().mul(this.frameRatio))
            const background = mix(color('#0f3a3c'), color('#40142f'), this.game.alignment.strength)
            const textColor = mix(background, color('#ffffff'), drawing.r)
            const baseColor = mix(textColor, color('#ffe08a'), drawing.g)
            const foggedColor = this.game.fog.strength.mix(baseColor, this.game.fog.color)

            return vec4(foggedColor.rgb, drawing.a)
        })()

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.scale.setScalar(0.01)
        this.mesh.renderOrder = 4
        this.mesh.visible = false
        this.game.scene.add(this.mesh)
    }

    // Size in the world
    measure(text, name = '')
    {
        const { width, height } = this.getFrame(text, name)
        return { width: width * Bubble.pixelSize, height: height * Bubble.pixelSize }
    }

    getFrame(text, name)
    {
        this.context.font = this.font
        let width = this.context.measureText(text).width

        if(name)
        {
            this.context.font = this.nameFont
            width = Math.max(width, this.context.measureText(name).width)
        }

        return {
            width: Math.min(Math.ceil(width) + this.paddingHorizontal * 2, this.width),
            height: this.textHeight + this.tailHeight + (name ? this.nameHeight : 0)
        }
    }

    // Already visible => hidden first, then shown with the new text
    show(text, name, position)
    {
        if(this.visible)
        {
            this.pending = { text, name, position }
            this.shrink()
            return
        }

        this.updateText(text, name)
        this.mesh.position.copy(position)
        this.visible = true
        this.mesh.visible = true

        gsap.to(
            this.mesh.scale,
            {
                overwrite: true,
                duration: 0.5,
                ease: 'back.out(2)',
                x: this.frame.width * Bubble.pixelSize, y: this.frame.height * Bubble.pixelSize, z: 1
            }
        )
    }

    hide()
    {
        this.pending = null

        if(this.visible)
            this.shrink()
    }

    shrink()
    {
        gsap.to(
            this.mesh.scale,
            {
                overwrite: true,
                duration: 0.3,
                x: 0.01, y: 0.01, z: 0.01,
                onComplete: () =>
                {
                    this.visible = false
                    this.mesh.visible = false

                    if(this.pending)
                    {
                        const { text, name, position } = this.pending
                        this.pending = null
                        this.show(text, name, position)
                    }
                }
            }
        )
    }

    updateText(text, name)
    {
        if(text === this.text && name === this.name)
            return

        this.text = text
        this.name = name
        this.frame = this.getFrame(text, name)
        this.frameRatio.value.set(this.frame.width / this.width, this.frame.height / this.height)

        const { context } = this
        const border = 3
        const left = border
        const right = this.frame.width - border
        const top = this.height - this.frame.height + border
        const bottom = this.height - this.tailHeight
        const middle = this.frame.width * 0.5
        const radius = 16

        context.clearRect(0, 0, this.width, this.height)

        context.beginPath()
        context.moveTo(left + radius, top)
        context.arcTo(right, top, right, bottom, radius)
        context.arcTo(right, bottom, left, bottom, radius)
        context.lineTo(middle + 13, bottom)
        context.lineTo(middle, this.height - border)
        context.lineTo(middle - 13, bottom)
        context.arcTo(left, bottom, left, top, radius)
        context.arcTo(left, top, right, top, radius)
        context.closePath()

        context.fillStyle = '#000000'
        context.fill()
        context.strokeStyle = '#ff0000'
        context.lineWidth = border
        context.stroke()

        context.textAlign = 'center'
        context.textBaseline = 'middle'
        const maxWidth = this.frame.width - this.paddingHorizontal

        context.font = this.font
        context.fillStyle = '#ff0000'
        context.fillText(text, middle, bottom - this.textHeight * 0.5 + 3, maxWidth)

        if(name)
        {
            context.font = this.nameFont
            context.fillStyle = '#00ff00'
            context.fillText(name, middle, top + this.nameHeight * 0.5 + 6, maxWidth)
        }

        this.texture.needsUpdate = true
    }
}
