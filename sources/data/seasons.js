/**
 * Seasons. Tết belongs to the spring and Trung thu to the autumn (see Festivals.js)
 *
 * - colors: [ shade, light ] of the oaks, the cherry trees and the bushes, then the falling leaves and the grass
 * - leaves: how many leaves are on the ground and in the wind (at most 2048)
 * - snow:   the ground and the trees are never less snowy than this (from -1, nothing, to 0.5)
 * - year:   base weather, on top of which every day is different
 */
export default {
    spring: {
        label: 'Xuân',
        colors: {
            oak: [ '#1f7f6d', '#7fd6a4' ],
            cherry: [ '#f2466f', '#ffa9bf' ], // Hoa đào
            bushes: [ '#c98a10', '#ffe45e' ], // Hoa mai
            leaves: [ '#ff5c83', '#ffb3c6' ],
            grass: '#4fb287',
        },
        leaves: 1100,
        snow: - 1,
        year: { temperature: 18, humidity: 0.5 },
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
    autumn: {
        label: 'Thu',
        colors: {
            oak: [ '#b4561f', '#ffc94a' ],
            cherry: [ '#b02c24', '#ff8f45' ],
            bushes: [ '#8a7a24', '#ecc85a' ],
            leaves: [ '#f0b429', '#e2662c' ],
            grass: '#8fb56a',
        },
        leaves: 2048,
        snow: - 1,
        year: { temperature: 19, humidity: 0.45 },
    },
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
}

const lunarFormat = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })
const solarFormat = new Intl.DateTimeFormat('en', { month: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })

// Season of a date in Vietnam
export function getSeasonName(date = new Date())
{
    const parts = Object.fromEntries(lunarFormat.formatToParts(date).map(part => [ part.type, part.value ]))
    const month = parseInt(solarFormat.format(date))

    // Spring starts with Tết, from the Kitchen Gods day. "month" is not a plain number for the leap months
    const isTetPast = [ '1', '2' ].includes(parts.month) || (parts.month === '12' && parseInt(parts.day) >= 23)
    if(month >= 3 && month <= 5 || month <= 2 && isTetPast)
        return 'spring'

    if(month >= 6 && month <= 8)
        return 'summer'

    return month >= 9 && month <= 11 ? 'autumn' : 'winter'
}
