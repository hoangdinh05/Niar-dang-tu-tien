import * as THREE from 'three/webgpu'
import { smoothstep } from 'three/src/math/MathUtils.js'
import { Game } from '../Game.js'
import { InteractivePoints } from '../InteractivePoints.js'
import socialData from '../../data/social.js'
import { createSocialIconGeometry } from '../Geometries/SocialIconGeometry.js'
import { createLotus, createPlate, createTokenShape, merge } from '../Geometries/ArchitectureGeometries.js'

/**
 * Jade tokens floating above lotus pedestals, on the edge of the lobby. Nothing solid: the sword goes through
 */
export class SocialLinks
{
    constructor(builder)
    {
        this.game = Game.getInstance()
        this.builder = builder

        // Middle of the lobby (see data/islands.js)
        this.center = new THREE.Vector2(38, 44.5)
        this.radius = 6.8
        this.time = 0

        this.setItems()
        this.setHeartbeat()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    // On an arc, on the left of the starting point
    getAngle(index, count)
    {
        const middle = 2.42
        const spacing = Math.min(0.46, 2.2 / Math.max(1, count - 1))

        return middle + ((count - 1) * 0.5 - index) * spacing
    }

    setItems()
    {
        const { materials } = this.builder
        const width = 1.25
        const height = 1.8

        const bodyGeometry = createPlate(createTokenShape(width, height), 0.2, 0.03)
        const panelGeometry = createPlate(createTokenShape(width, height, 0.13), 0.26, 0.01)
        const tasselGeometry = merge([
            new THREE.SphereGeometry(0.07, 7, 5).translate(0, - 0.06, 0),
            new THREE.CylinderGeometry(0.035, 0.09, 0.42, 7).translate(0, - 0.32, 0),
        ])
        const pedestals = new THREE.Group()
        const pedestalGeometry = createLotus(0.62, 0.42)

        const links = socialData.slice(0, 8)
        this.items = links.map((link, index) =>
        {
            const angle = this.getAngle(index, links.length)
            const outward = new THREE.Vector2(Math.cos(angle), Math.sin(angle))
            const position = this.center.clone().addScaledVector(outward, this.radius)

            // Pedestal
            this.builder.addMesh(pedestals, pedestalGeometry, materials.stone, position.x, 0, position.y)

            // Toward the camera, slightly turned toward the middle of the lobby
            const front = new THREE.Vector2(1, 1).normalize().addScaledVector(outward, - 0.35)

            // Token
            const parts = new THREE.Group()
            this.builder.addMesh(parts, bodyGeometry, materials.goldLit)
            this.builder.addMesh(parts, panelGeometry, materials.jadeDark)
            this.builder.addMesh(parts, tasselGeometry, materials.wood, 0, 0.04, 0)

            const iconGeometry = createSocialIconGeometry(link.icon)
            const iconSize = iconGeometry.boundingBox.getSize(new THREE.Vector3())
            const iconScale = Math.min(0.72 / iconSize.x, 0.74 / iconSize.y)
            iconGeometry.translate(0, - iconSize.y * 0.5, 0)
            iconGeometry.scale(iconScale, iconScale, iconScale * 0.5)
            iconGeometry.rotateY(Math.PI * 0.5)
            this.builder.addMesh(parts, iconGeometry, materials.goldLit, 0.15, height * 0.6, 0)
            this.builder.addText(parts, [ link.name ], { width: 1, height: 0.3, position: [ 0.135, height * 0.27, 0 ], background: '#12605a', ink: '#ffe2a0', size: 0.23, light: 0.85 }).userData.alone = true

            const token = this.builder.merge(parts)
            token.position.set(position.x, 0.8, position.y)
            token.quaternion.copy(this.builder.getRotation([ front.x, front.y ]))
            this.builder.setShadows(token)
            this.game.scene.add(token)

            return { token, position, offset: index * 1.3, rise: 0, interactivePoint: this.createInteractivePoint(link, position, outward, height) }
        })

        const pedestalsModel = this.builder.merge(pedestals)
        this.builder.setShadows(pedestalsModel)
        this.game.scene.add(pedestalsModel)
    }

    createInteractivePoint(link, position, outward, height)
    {
        const buttons = this.game.inputs.interactiveButtons
        const point = position.clone().addScaledVector(outward, - 1.35)

        const interactivePoint = this.game.interactivePoints.create(
            new THREE.Vector3(point.x, 0.7, point.y),
            link.name,
            InteractivePoints.ALIGN_RIGHT,
            InteractivePoints.STATE_CONCEALED,
            () =>
            {
                if(link.url)
                    this.openLink(link.url)
                else
                    this.game.notifications.showComingSoon(link.name)
            },
            () => { buttons.addItems([ 'interact' ]) },
            () => { buttons.removeItems([ 'interact' ]) },
            () => { buttons.removeItems([ 'interact' ]) }
        )

        // The token is clickable too
        interactivePoint.intersect.extraShapes.push(new THREE.Box3(
            new THREE.Vector3(position.x - 0.6, 0, position.y - 0.6),
            new THREE.Vector3(position.x + 0.6, 0.8 + height, position.y + 0.6)
        ))

        return interactivePoint
    }

    // Two close beats, then a rest
    getHeartbeat(time)
    {
        const duration = 1.4
        const progress = (time % duration) / duration
        const beat = (center, width) => Math.exp(- Math.pow((progress - center) / width, 2))

        return Math.min(1, beat(0.12, 0.06) + beat(0.34, 0.07) * 0.65)
    }

    // Only the dark border of the points
    setHeartbeat()
    {
        // Some visitors ask their device for less motion
        if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            return

        this.game.ticker.events.on('tick', () =>
        {
            const heartbeat = this.getHeartbeat(this.game.ticker.elapsed)

            for(const item of this.items)
                item.interactivePoint.setHeartbeat(heartbeat)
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

    update()
    {
        this.time += this.game.ticker.deltaScaled

        for(const item of this.items)
        {
            // Out of the way when the player goes through
            const distance = Math.hypot(item.position.x - this.game.player.position2.x, item.position.y - this.game.player.position2.y)
            const target = 1 - smoothstep(distance, 1, 2)
            item.rise += (target - item.rise) * Math.min(1, this.game.ticker.deltaScaled * 7)

            item.token.position.y = 0.8 + Math.sin(this.time * 1.4 + item.offset) * 0.07 + item.rise * 2.4
        }
    }
}
