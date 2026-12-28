/**
 * What the loading ring displays. It follows the real progress from afar: always moving, never jumping nor going back
 */
export class RingMotion
{
    constructor()
    {
        this.progress = 0 // Real
        this.value = 0 // Displayed
        this.speed = 0
        this.time = 0 // Rotation of the runes, twice as fast as the clock like the rest of the game

        this.delay = 0.8 // Seconds to catch up with the real progress
        this.maxSpeed = 0.45
        this.creepSpeed = 0.03 // While nothing new is ready
        this.creepLead = 0.08 // Never further than that ahead of the real progress
        this.end = 0.98 // Until everything is ready
        this.finishDuration = 0.3
    }

    get finished()
    {
        return this.value >= 1
    }

    update(delta)
    {
        this.time += delta * 2

        if(this.finished)
            return

        let speed = 0

        if(this.progress >= 1)
        {
            speed = Math.max(0.6, (1 - this.value) / this.finishDuration)
        }
        else
        {
            const gap = Math.min(this.progress, this.end) - this.value
            const creep = this.value < this.end ? this.creepSpeed * Math.max(0, Math.min(1, 1 + gap / this.creepLead)) : 0
            speed = Math.min(this.maxSpeed, Math.max(creep, gap / this.delay))
        }

        // No sudden start or stop
        this.speed += (speed - this.speed) * (1 - Math.exp(- delta * 5))
        this.value = Math.min(1, this.value + this.speed * delta)
    }
}
