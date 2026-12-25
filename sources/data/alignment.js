import * as THREE from 'three/webgpu'

/**
 * Colors of the world on the demonic path (tà đạo). The jade ones are in seasons.js and DayCycles.js
 */

// Same names as the colors of the seasons
export const palette = {
    oak: [ '#2c1440', '#8a2f66' ],
    cherry: [ '#8c0d22', '#ff4350' ],
    bushes: [ '#34164c', '#7d3688' ],
    leaves: [ '#d1213a', '#ff6a52' ],
    grass: '#6b4180',
}

// Same names as the properties of the days
export const day = {
    revealColor: new THREE.Color('#ff4d6d'),
    revealIntensity: 9,
    lightColor: new THREE.Color('#b58fae'),
    lightIntensity: 1,
    shadowColor: new THREE.Color('#1d1040'),
    fogColorA: new THREE.Color('#12071e'),
    fogColorB: new THREE.Color('#4d1029'),
    fogNearRatio: - 0.35,
    fogFarRatio: 1.1,
}

// Same names as the lights of the sword
export const lights = {
    jade:   { edge: '#ff3d55', trail: [ '#ffffff', '#ff6a78', '#5c0719' ] },
    azure:  { edge: '#f0309a', trail: [ '#ffffff', '#ff7cc4', '#560a3d' ] },
    gold:   { edge: '#ff5a1f', trail: [ '#ffffff', '#ff9a5c', '#6b1a00' ] },
    violet: { edge: '#a62dff', trail: [ '#ffffff', '#cf8cff', '#2c0a66' ] },
    divine: { edge: '#ff1f3d', trail: [ '#ffffff', '#ff5a6e', '#14040c' ] },
}
