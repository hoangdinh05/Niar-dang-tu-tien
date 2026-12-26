import * as THREE from 'three/webgpu'
import { clamp } from 'three/src/math/MathUtils.js'
import { Game } from '../Game.js'
import { Events } from '../Events.js'
import { smallestAngle } from '../utilities/maths.js'

/**
 * Round stick for the thumb. It appears wherever the finger lands and the sword goes where the dot is pushed.
 * A short tap on the rider makes the sword jump.
 */
export class TouchStick
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()
        this.element = this.game.domElement.querySelector('.js-touch-stick')
        this.knob = this.element.querySelector('.js-knob')

        this.radius = 46
        this.deadRadius = 7
        this.tapDuration = 0.35
        this.tapRadius = 70

        this.active = false
        this.origin = new THREE.Vector2()
        this.offset = new THREE.Vector2()
        this.progress = 0
        this.angle = 0 // Of the sword
        this.targetAngle = 0
        this.smallestAngle = 0
        this.forward = true
        this.blockedDuration = 0
        this.reverseDuration = 0
    }

    updateFromPointer(pointer, action)
    {
        if(action.trigger === 'start')
        {
            if(pointer.touches.length === 1)
                this.start(pointer.current)
        }
        else if(action.trigger === 'change')
        {
            // More than one finger => Moves the view
            if(pointer.touches.length !== 1)
                this.end()
            else if(this.active)
                this.move(pointer.current)
        }
        else if(action.trigger === 'end')
        {
            if(this.active && !this.hasMoved && this.game.ticker.elapsed - this.startTime < this.tapDuration && this.isOnRider(this.origin))
                this.events.trigger('tap')

            this.end()
        }
    }

    start({ x, y })
    {
        this.active = true
        this.hasMoved = false
        this.startTime = this.game.ticker.elapsed
        this.origin.set(x, y)
        this.offset.set(0, 0)
        this.progress = 0
        this.forward = true
        this.blockedDuration = 0

        this.element.classList.add('is-active')
        this.updateElement()
    }

    move({ x, y })
    {
        this.offset.set(x, y).sub(this.origin)

        // Too far => The stick follows the finger, so that going back is always a small move
        const distance = this.offset.length()
        if(distance > this.radius)
        {
            this.offset.multiplyScalar(this.radius / distance)
            this.origin.set(x, y).sub(this.offset)
        }

        this.progress = clamp((this.offset.length() - this.deadRadius) / (this.radius - this.deadRadius), 0, 1)

        if(this.progress > 0)
            this.hasMoved = true

        this.updateElement()
    }

    end()
    {
        if(!this.active)
            return

        this.active = false
        this.progress = 0

        // Back to its corner
        this.element.classList.remove('is-active')
        this.element.style.transform = ''
        this.knob.style.transform = ''
    }

    updateElement()
    {
        this.element.style.transform = `translate(${this.origin.x}px, ${this.origin.y}px)`
        this.knob.style.transform = `translate(${this.offset.x}px, ${this.offset.y}px)`
    }

    isOnRider(point)
    {
        const position = this.game.player.position.clone().project(this.game.view.defaultCamera)
        const x = (position.x * 0.5 + 0.5) * this.game.viewport.width
        const y = (0.5 - position.y * 0.5) * this.game.viewport.height

        return Math.hypot(point.x - x, point.y - y) < this.tapRadius
    }

    // Direction of the finger on the screen => direction on the ground
    updateTargetAngle()
    {
        const { quaternion } = this.game.view.defaultCamera
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).setY(0).normalize()
        const front = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).setY(0)
        const flattening = Math.max(0.3, Math.abs(new THREE.Vector3(0, 0, - 1).applyQuaternion(quaternion).y)) // The ground looks shorter vertically
        front.normalize().multiplyScalar(1 / flattening)

        const direction = right.multiplyScalar(this.offset.x).addScaledVector(front, - this.offset.y)
        this.targetAngle = Math.atan2(direction.z, direction.x)
    }

    // Nose against something => Back up until the sword is able to turn
    updateReverse()
    {
        const delta = this.game.ticker.deltaScaled
        const angle = Math.abs(this.smallestAngle)

        if(this.forward)
        {
            const isBlocked = this.progress > 0.5 && angle > Math.PI * 0.3 && this.game.physicalVehicle.xzSpeed < 0.8
            this.blockedDuration = isBlocked ? this.blockedDuration + delta : 0

            if(this.blockedDuration > 0.4)
            {
                this.forward = false
                this.reverseDuration = 0
            }
        }
        else
        {
            this.reverseDuration += delta

            if(angle < Math.PI * 0.25 || this.reverseDuration > 1.4)
            {
                this.forward = true
                this.blockedDuration = 0
            }
        }
    }

    // "angle" is the direction of the sword
    update(angle)
    {
        this.angle = angle

        if(!this.active)
            return

        // Second finger, or something opened in the meantime
        const { filters, pointer } = this.game.inputs
        if(pointer.touches.length !== 1 || (!filters.has('wandering') && !filters.has('racing')))
        {
            this.end()
            return
        }

        if(this.progress === 0)
            return

        this.updateTargetAngle()

        // Half turn => Keep the same side
        const newAngle = smallestAngle(this.angle, this.targetAngle)
        this.smallestAngle = Math.abs(newAngle) > Math.PI * 0.92 && this.smallestAngle !== 0 ? Math.abs(newAngle) * Math.sign(this.smallestAngle) : newAngle

        this.updateReverse()
    }

    get accelerating()
    {
        return Math.pow(this.progress, 1.5) * (this.forward ? 1 : - 1)
    }

    get steering()
    {
        return - clamp(this.smallestAngle / (Math.PI * 0.25), - 1, 1) * (this.forward ? 1 : - 1)
    }
}
