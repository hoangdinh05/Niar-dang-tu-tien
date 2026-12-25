/**
 * Seasons and festivals.
 *
 * - colors: [ shade, light ] of the oaks, the cherry trees and the bushes, then the falling leaves and the grass
 * - leaves: how many leaves are on the ground and in the wind (at most 2048)
 * - snow:   the ground and the trees are never less snowy than this (from -1, nothing, to 0.5)
 * - year:   base weather, on top of which every day is different
 */
const autumn = {
    colors: {
        oak: [ '#b4561f', '#ffc94a' ],
        cherry: [ '#b02c24', '#ff8f45' ],
        bushes: [ '#8a7a24', '#ecc85a' ],
        leaves: [ '#f0b429', '#e2662c' ],
        grass: '#8fb56a',
    },
    leaves: 2048,
    snow: - 1,
    year: { temperature: 18, humidity: 0.58 },
}

export default {
    spring: {
        label: 'Xuân',
        colors: {
            oak: [ '#1f7f6d', '#7fd6a4' ],
            cherry: [ '#ff8fa8', '#ffd3dc' ],
            bushes: [ '#1f8a72', '#8fd9a0' ],
            leaves: [ '#ff9fb8', '#ffd0dc' ],
            grass: '#4fb287',
        },
        leaves: 700,
        snow: - 1,
        year: { temperature: 17, humidity: 0.62 },
    },
    summer: {
        label: 'Hạ',
        colors: {
            oak: [ '#0f7a58', '#6fdc86' ],
            cherry: [ '#f0809c', '#ffc4d2' ],
            bushes: [ '#0f8560', '#7fe08a' ],
            leaves: [ '#4fae7c', '#8fd9a0' ],
            grass: '#3fb27a',
        },
        leaves: 300,
        snow: - 1,
        year: { temperature: 27, humidity: 0.55 },
    },
    autumn: { label: 'Thu', ...autumn },
    winter: {
        label: 'Đông',
        colors: {
            oak: [ '#2b6f70', '#8cc4b8' ],
            cherry: [ '#d9849f', '#ffdbe4' ],
            bushes: [ '#2a7672', '#93c8b6' ],
            leaves: [ '#8fb0ad', '#c9dcd8' ],
            grass: '#6fb0a0',
        },
        leaves: 120,
        snow: 0.02,
        year: { temperature: - 4, humidity: 0.85 },
    },
    tet: {
        label: 'Tết',
        colors: {
            oak: [ '#1f7f6d', '#7fd6a4' ],
            cherry: [ '#f2466f', '#ffa9bf' ],
            bushes: [ '#c98a10', '#ffe45e' ], // Hoa mai
            leaves: [ '#ff5c83', '#ffb3c6' ],
            grass: '#4fb287',
        },
        leaves: 1100,
        snow: - 1,
        year: { temperature: 19, humidity: 0.5 },
    },
    midAutumn: { label: 'Trung thu', ...autumn, year: { temperature: 20, humidity: 0.45 } },
}

const lunarFormat = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })
const solarFormat = new Intl.DateTimeFormat('en', { month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })

// Season of a date in Vietnam. Festivals follow the lunar calendar
export function getSeasonName(date = new Date())
{
    const parts = Object.fromEntries(lunarFormat.formatToParts(date).map(part => [ part.type, part.value ]))
    const day = parseInt(parts.day)

    // From the Kitchen Gods day to the 10th of the first month. "month" is not a plain number for the leap months
    if((parts.month === '12' && day >= 23) || (parts.month === '1' && day <= 10))
        return 'tet'

    if(parts.month === '8' && day >= 10 && day <= 16)
        return 'midAutumn'

    const month = parseInt(solarFormat.format(date))

    // Spring starts with Tết
    if(month >= 3 && month <= 5 || month <= 2 && [ '1', '2' ].includes(parts.month))
        return 'spring'

    if(month >= 6 && month <= 8)
        return 'summer'

    return month >= 9 && month <= 11 ? 'autumn' : 'winter'
}
