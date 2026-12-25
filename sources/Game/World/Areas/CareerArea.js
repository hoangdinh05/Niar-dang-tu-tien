import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { color, float, Fn, luminance, max, mix, positionGeometry, step, texture, uniform, uv, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { clamp } from 'three/src/math/MathUtils.js'
import { Area } from './Area.js'
import careerData from '../../../data/career.js'

export class CareerArea extends Area
{
    constructor(references)
    {
        super(references)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '💼 Career',
                expanded: false,
            })
        }

        this.setAchievement()
        this.setTimeline()

        // Nothing to show yet
        if(!careerData.length)
        {
            this.references.items.get('year')[0].removeFromParent()
            return
        }

        this.setSounds()
        this.setLines()
        this.setYears()
        this.setTracks()
    }

    setSounds()
    {
        this.sounds = {}
        this.sounds.stoneOut = this.game.audio.register({
            path: 'sounds/stoneSlides/stoneSlideOut.mp3',
            autoplay: false,
            loop: false,
            volume: 0.3,
            antiSpam: 0.1,
            positions: new THREE.Vector3(),
            distanceFade: 14,
            onPlay: (item, line) =>
            {
                item.positions[0].copy(line.origin)
                item.rate = 1.2 + line.index * 0.1
            }
        })
        this.sounds.stoneIn = this.game.audio.register({
            path: 'sounds/stoneSlides/stoneSlideIn.mp3',
            autoplay: false,
            loop: false,
            volume: 0.2,
            rate: 0.8,
            antiSpam: 0.1,
            positions: new THREE.Vector3(),
            distanceFade: 14,
            onPlay: (item, line) =>
            {
                item.positions[0].copy(line.origin)
                // item.rate = 0.9 + Math.random() * 0.2
            }
        })
    }

    setTimeline()
    {
        const currentYear = new Date().getFullYear()

        this.timeline = {}
        this.timeline.size = 17
        this.timeline.start = Math.min(currentYear, ...careerData.map(item => item.from))
        this.timeline.end = Math.max(currentYear, ...careerData.map(item => item.to ?? item.from))
        this.timeline.yearSize = this.timeline.size / Math.max(1, this.timeline.end - this.timeline.start)
        this.timeline.lanes = [ 1.22, 3.21, -0.79 ]
    }

    setLines()
    {
        this.lines = {}
        this.lines.items = []
        this.lines.activeElevation = 2.5
        this.lines.padding = 0.25

        const template = this.references.items.get('line')[0]
        template.removeFromParent()

        const colors = {
            blue: uniform(color('#5390ff')),
            orange: uniform(color('#ff8039')),
            purple: uniform(color('#b65fff')),
            green: uniform(color('#a2ffab'))
        }

        const sortedData = [...careerData].sort((a, b) => a.from - b.from)
        const originZ = this.references.items.get('year')[0].position.z
        const laneEnds = this.timeline.lanes.map(() => - Infinity)

        for(const item of sortedData)
        {
            const line = {}
            line.color = colors[item.color] ? item.color : 'purple'
            line.hasEnd = typeof item.to !== 'undefined' && item.to !== null
            line.size = Math.max(1, ((line.hasEnd ? item.to : this.timeline.end) - item.from) * this.timeline.yearSize)

            // First free lane, or the one that gets free first
            const start = (item.from - this.timeline.start) * this.timeline.yearSize
            let lane = laneEnds.findIndex(end => end <= start)
            if(lane === - 1)
                lane = laneEnds.indexOf(Math.min(...laneEnds))
            laneEnds[lane] = start + line.size

            // Group
            line.group = template.clone(true)
            line.group.position.set(this.model.position.x + this.timeline.lanes[lane], this.model.position.y - 3.23, originZ - start)
            this.game.scene.add(line.group)
            this.objects.hideable.push(line.group)

            // Stone
            line.stone = line.group.children.find(child => child.name.startsWith('stone'))
            line.stone.position.y = 0
            
            const emissiveMaterial = this.game.materials.getFromName(`emissive${line.color.charAt(0).toUpperCase()}${line.color.slice(1)}RadialGradient`)
            line.stone.traverse((child) =>
            {
                if(child.isMesh)
                {
                    child.castShadow = true
                    child.receiveShadow = true
                    child.material = child.material.name.startsWith('emissive') ? emissiveMaterial : this.game.materials.getFromName('palette')
                }
            })

            line.origin = line.group.position.clone()
            
            line.isIn = false
            line.isUp = false
            line.elevationTarget = 0
            line.offsetTarget = 0
            line.labelReveal = uniform(0)

            // Text
            line.textMesh = line.stone.children.find(child => child.name.startsWith('careerText'))
            line.textMesh.visible = false
            this.setLineText(line, item, colors[line.color])

            this.lines.items.push(line)
        }

        this.lines.items.sort((a, b) => b.origin.z - a.origin.z)

        let i = 0
        for(const line of this.lines.items)
        {
            line.index = i++
        }

        // Debug
        if(this.game.debug.active)
        {
            this.game.debug.addThreeColorBinding(this.debugPanel, colors.blue.value, 'blue')
            this.game.debug.addThreeColorBinding(this.debugPanel, colors.orange.value, 'orange')
            this.game.debug.addThreeColorBinding(this.debugPanel, colors.purple.value, 'purple')
            this.game.debug.addThreeColorBinding(this.debugPanel, colors.green.value, 'green')
        }
    }

    async setLineText(line, item, baseColor)
    {
        const density = 3
        const lineHeight = 32 * density
        const rows = [
            { text: item.title, font: `900 ${26 * density}px "Nunito"` },
            ...(item.lines ?? []).slice(0, 2).map(text => ({ text, font: `400 ${26 * density}px "Nunito"` }))
        ]

        for(const row of rows)
            row.text = row.text.toUpperCase()

        // Wait for the font (accents are in a separate file)
        await Promise.allSettled(rows.map(row => document.fonts.load(row.font, row.text)))

        // Canvas (red => text, green => background behind the text)
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')

        for(const row of rows)
        {
            context.font = row.font
            row.width = Math.ceil(context.measureText(row.text).width) + 8 * density
        }

        canvas.width = Math.max(...rows.map(row => row.width))
        canvas.height = rows.length * lineHeight

        context.globalCompositeOperation = 'lighter'
        context.textBaseline = 'middle'

        rows.forEach((row, i) =>
        {
            context.fillStyle = '#00ff00'
            context.fillRect(0, i * lineHeight, row.width, lineHeight - 2 * density)

            context.font = row.font
            context.fillStyle = '#ff0000'
            context.fillText(row.text, 4 * density, (i + 0.5) * lineHeight)
        })

        const labelTexture = new THREE.CanvasTexture(canvas)
        labelTexture.flipY = false
        labelTexture.minFilter = THREE.LinearFilter
        labelTexture.magFilter = THREE.LinearFilter
        labelTexture.generateMipmaps = false

        // Size and position (keep the bottom left corner next to the stone)
        const halfWidth = canvas.width / density / 202
        const halfHeight = canvas.height / density / 202
        const corner = new THREE.Vector3(- halfWidth, 0, halfHeight).applyQuaternion(line.textMesh.quaternion)
        line.textMesh.scale.set(halfWidth, 1, halfHeight)
        line.textMesh.position.set(-0.17, 0.33, 0.23).sub(corner)

        // Material
        const material = new THREE.MeshLambertNodeMaterial({ transparent: true })

        material.outputNode = Fn(() =>
        {
            const baseUv = uv().toVar()

            step(baseUv.x, line.labelReveal).lessThan(0.5).discard()

            const textureColor = texture(labelTexture, baseUv)

            const alpha = step(0.1, max(textureColor.r, textureColor.g))

            const emissiveColor = baseColor.div(luminance(baseColor)).mul(1.7)

            const maskColor = color('#251f2b')
            const finalColor = mix(maskColor, emissiveColor, textureColor.r)
            
            return vec4(finalColor, alpha)
        })()

        line.textMesh.castShadow = false
        line.textMesh.receiveShadow = false
        line.textMesh.material = material
        line.textMesh.visible = true
    }

    // Lines on the ground
    setTracks()
    {
        const y = this.model.position.y - 3.23

        const add = (x, z, size, materialName) =>
        {
            const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, size + 0.34), this.game.materials.getFromName('palette'))
            base.geometry.attributes.uv.array.forEach((_, i, array) => { array[i] = i % 2 ? 0.5 : 0.203 })
            base.position.set(x, y, z - size * 0.5)
            base.receiveShadow = true

            const light = new THREE.Mesh(new THREE.PlaneGeometry(0.12, size), this.game.materials.getFromName(materialName))
            light.geometry.rotateX(- Math.PI * 0.5)
            light.position.set(x, y + 0.05, z - size * 0.5)

            for(const mesh of [ base, light ])
            {
                this.game.scene.add(mesh)
                this.objects.hideable.push(mesh)
            }
        }

        add(this.year.group.position.x, this.year.originZ, this.timeline.size, 'emissiveWhiteRadialGradient')

        for(const line of this.lines.items)
            add(line.origin.x, line.origin.z, line.size, `emissive${line.color.charAt(0).toUpperCase()}${line.color.slice(1)}RadialGradient`)
    }

    setYears()
    {
        this.year = {}
        this.year.group = this.references.items.get('year')[0]
        this.year.originZ = this.year.group.position.z
        this.year.size = this.timeline.size
        this.year.offsetTarget = 0
        this.year.start = this.timeline.start
        this.year.current = this.year.start

        //    Digit indexes
        //
        //      --- 0 ---
        //    |           |
        //    5           1
        //    |           |
        //      --- 6 --- 
        //    |           |
        //    4           2
        //    |           |
        //      --- 3 ---

        const a = 255

        const digitData = new Uint8Array([
            a, a, a, a, a, a, 0, // 0
            0, a, a, 0, 0, 0, 0, // 1
            a, a, 0, a, a, 0, a, // 2
            a, a, a, a, 0, 0, a, // 3
            0, a, a, 0, 0, a, a, // 4
            a, 0, a, a, 0, a, a, // 5
            a, 0, a, a, a, a, a, // 6
            a, a, a, 0, 0, 0, 0, // 7
            a, a, a, a, a, a, a, // 8
            a, a, a, a, 0, a, a, // 9
        ])

        this.year.digitsTexture = new THREE.DataTexture(
            digitData,
            7,
            10,
            THREE.RedFormat,
            THREE.UnsignedByteType,
            THREE.UVMapping,
            THREE.ClampToEdgeWrapping,
            THREE.ClampToEdgeWrapping,
            THREE.NearestFilter,
            THREE.NearestFilter
        )
        this.year.digitsTexture.generateMipmaps = false
        this.year.digitsTexture.needsUpdate = true

        this.year.digits = []

        const digitMeshes = this.year.group.children.filter(child => child.name.startsWith('digit'))

        for(const mesh of digitMeshes)
        {
            const digit = {}
            digit.mesh = mesh
            digit.indexUniform = uniform(0)
            
            const material = new THREE.MeshBasicNodeMaterial()
            material.outputNode = vec4(1.7)

            material.positionNode = Fn(() =>
            {
                const barUv = uv(1).toVar()

                const uvY = digit.indexUniform.div(10).add(float(0.5).div(10))
                barUv.y.assign(uvY)

                const barActive = texture(this.year.digitsTexture, barUv).r

                const newPosition = positionGeometry.toVar()
                newPosition.y.subAssign(barActive.oneMinus())

                return newPosition
            })()

            digit.mesh.material = material

            this.year.digits.push(digit)
        }

        this.year.updateDigits = (year = this.year.start) =>
        {
            const yearString = `${year}`
            let i = 0
            for(const digit of this.year.digits)
            {
                digit.indexUniform.value = parseInt(yearString[i])
                i++
            }
        }

        this.year.updateDigits(this.year.current)

        // // Test mesh
        // const mesh = new THREE.Mesh(
        //     new THREE.PlaneGeometry(2, 2),
        //     new THREE.MeshBasicMaterial({ map: this.year.digitsTexture, side: THREE.DoubleSide })
        // )
        // mesh.position.y = 4
        // mesh.position.z = -30
        // mesh.position.x = -10
        // this.game.scene.add(mesh)
    }

    setAchievement()
    {
        this.events.on('boundingIn', () =>
        {
            this.game.achievements.setProgress('areas', 'career')
        })
    }

    update()
    {
        if(!careerData.length)
            return

        // Lines
        for(const line of this.lines.items)
        {
            const delta = line.origin.z - this.game.player.position.z

            // Is in
            if(delta > - this.lines.padding && delta < line.size + this.lines.padding * 2)
            {
                if(!line.isIn)
                {
                    line.isIn = true
                    gsap.to(line.labelReveal, { value: 1, duration: 1, delay: 0.3, overwrite: true, ease: 'power2.inOut' })
                }
            }

            // Is out
            else
            {
                if(line.isIn)
                {
                    line.isIn = false
                    gsap.to(line.labelReveal, { value: 0, duration: 1, overwrite: true, ease: 'power2.inOut' })
                }
            }

            // Elevation
            if(line.isIn)
            {
                if(!line.isUp)
                {
                    line.isUp = true
                    this.sounds.stoneOut.play(line)
                }
            }
            else
            {
                if(delta > line.size)
                {
                    if(line.hasEnd)
                    {
                        if(line.isUp)
                        {
                            line.isUp = false
                            gsap.delayedCall(0.3, () =>
                            {
                                this.sounds.stoneIn.play(line)
                            })
                        }
                    }
                }
                else
                {
                    if(line.isUp)
                    {
                        line.isUp = false
                        gsap.delayedCall(0.3, () =>
                        {
                            this.sounds.stoneIn.play(line)
                        })
                    }
                }
            }

            line.elevationTarget = line.isUp ? this.lines.activeElevation : 0
            line.stone.position.y += (line.elevationTarget - line.stone.position.y) * this.game.ticker.deltaScaled * 3

            // Position
            if(line.isIn)
            {
                if(line.stone.position.y > 1)
                    line.offsetTarget = - clamp(delta, 0, line.size)
            }
            else
            {
                // End
                if(delta > line.size)
                    line.offsetTarget = - line.size
                // Start
                else
                    line.offsetTarget = 0
            }

            line.stone.position.z += (line.offsetTarget - line.stone.position.z) * this.game.ticker.deltaScaled * 10
        }

        // Year
        const delta = this.year.originZ - this.game.player.position.z

        if(delta > this.year.size)
            this.year.offsetTarget = this.year.size
        else if(delta < 0)
            this.year.offsetTarget = 0
        else
            this.year.offsetTarget = delta

        const finalPositionZ = this.year.originZ - this.year.offsetTarget
        this.year.group.position.z += (finalPositionZ - this.year.group.position.z) * this.game.ticker.deltaScaled * 10

        const yearCurrent = Math.min(this.timeline.end, this.year.start + Math.floor(this.year.offsetTarget / this.timeline.yearSize + 0.001))

        if(yearCurrent !== this.year.current)
        {
            this.year.current = yearCurrent
            this.year.updateDigits(this.year.current)
        }
    }
}