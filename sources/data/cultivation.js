import { realms } from './career.js'

/**
 * Realms of the visitor (tu vi), from the first to the last. Names are the ones of the "Đường Cảnh Giới" island.
 *
 * - need:     qi to gather before the next realm (nothing after the last one)
 * - light:    colors of the sword and of the aura (see SwordRider.js)
 * - trial:    lightnings to go through to reach the next realm: seconds, time between two strikes, extra strikes around
 */
export const stages = [
    { need: 60,  light: 'jade',   trial: { duration: 16, interval: 2.4, extra: 0 } },
    { need: 100, light: 'azure',  trial: { duration: 19, interval: 2.1, extra: 1 } },
    { need: 140, light: 'gold',   trial: { duration: 22, interval: 1.9, extra: 2 } },
    { need: 180, light: 'violet', trial: { duration: 26, interval: 1.7, extra: 3 } },
    { need: 0,   light: 'divine', trial: null },
].map((stage, index) => ({ name: realms[index], ...stage }))

// Qi given once by each thing to see or do
export const gains = {
    island: 20,
    album: 20,
    experiment: 15,
    scroll: 15,
    achievement: 8,
}

// Qi of the lights along the routes, back after a while
export const orbGain = 3

// Flying alone gives very little: one qi every "distance", at most "max" for each realm
export const flight = { distance: 30, max: 15 }

// Strikes the shield can take during a trial (one more after each failure, twice at most), and part of the needed qi lost when it breaks
export const shield = 3
export const failureLoss = 0.15
