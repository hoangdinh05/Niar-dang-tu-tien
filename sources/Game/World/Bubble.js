import * as THREE from 'three/webgpu'
import { color, Fn, mix, texture, uniform, uv, vec2, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../Game.js'

/**
 * Text in a frame, with a tail pointing at its position. Always faces the camera
 */
export class Bubble
{
    static height = 0.95 // Tail included, in the world

    constructor()
    {
        this.game = Game.getInstance()

        this.visible = false
        this.text = ''
        this.pending = null

        this.width = 1024
        this.height = 96
        this.tailHeight = 18
        this.textWidth = 0
        this.paddingHorizontal = 20
        this.font = '700 50px "Charm"'

        this.setCanvas()
        this.setMesh()
    }

    setCanvas()
    {
        const element = document.createElement('canvas')
        element.width = this.width
        element.height = this.height

        // Red is the text and the border, alpha is the shape
        this.texture = new THREE.CanvasTexture(element)
        this.texture.minFilter = THREE.LinearMipmapLinearFilter
        this.texture.magFilter = THREE.LinearFilter

        this.context = element.getContext('2d')
        this.context.font = this.font
    }

    setMesh()
    {
        // From the tip of the tail
        const geometry = new THREE.PlaneGeometry(1, 1)
        geometry.translate(0, 0.5, 0)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        this.textRatio = uniform(1)

        material.outputNode = Fn(() =>
        {
            const drawing = texture(this.texture, uv().mul(vec2(this.textRatio, 1)))
            const background = mix(color('#0f3a3c'), color('#40142f'), this.game.alignment.strength)
            const baseColor = mix(background, color('#ffffff'), drawing.r)
            const foggedColor = this.game.fog.strength.mix(baseColor, this.game.fog.color)

            return vec4(foggedColor.rgb, drawing.a)
        })()

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.scale.setScalar(0.01)
        this.mesh.renderOrder = 4
        this.mesh.visible = false
        this.game.scene.add(this.mesh)
    }

    // Width in the world
    measure(text)
    {
        return this.getTextWidth(text) / this.height * Bubble.height
    }

    getTextWidth(text)
    {
        this.context.font = this.font
        return Math.min(Math.ceil(this.context.measureText(text).width) + this.paddingHorizontal * 2, this.width)
    }

    // Already visible => hidden first, then shown with the new text
    show(text, position)
    {
        if(this.visible)
        {
            this.pending = { text, position }
            this.shrink()
            return
        }

        this.updateText(text)
        this.mesh.position.copy(position)
        this.visible = true
        this.mesh.visible = true

        gsap.to(
            this.mesh.scale,
            {
                overwrite: true,
                duration: 0.5,
                ease: 'back.out(2)',
                x: this.textWidth / this.height * Bubble.height, y: Bubble.height, z: 1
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
                        const { text, position } = this.pending
                        this.pending = null
                        this.show(text, position)
                    }
                }
            }
        )
    }

    updateText(text)
    {
        if(text === this.text)
            return

        this.text = text
        this.textWidth = this.getTextWidth(text)
        this.textRatio.value = this.textWidth / this.width

        const { context } = this
        const border = 3
        const left = border
        const right = this.textWidth - border
        const bottom = this.height - this.tailHeight
        const middle = this.textWidth * 0.5
        const radius = 16

        context.clearRect(0, 0, this.width, this.height)

        context.beginPath()
        context.moveTo(left + radius, border)
        context.arcTo(right, border, right, bottom, radius)
        context.arcTo(right, bottom, left, bottom, radius)
        context.lineTo(middle + 13, bottom)
        context.lineTo(middle, this.height - border)
        context.lineTo(middle - 13, bottom)
        context.arcTo(left, bottom, left, border, radius)
        context.arcTo(left, border, right, border, radius)
        context.closePath()

        context.fillStyle = '#000000'
        context.fill()
        context.strokeStyle = '#ffffff'
        context.lineWidth = border
        context.stroke()

        context.font = this.font
        context.fillStyle = '#ffffff'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText(text, middle, (border + bottom) * 0.5 + 2, this.textWidth - this.paddingHorizontal)

        this.texture.needsUpdate = true
    }
}
