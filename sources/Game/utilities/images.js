import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'

/**
 * Load the image of a project or experiment.
 * Regular images (jpg, png, webp) are cropped to the same size because textures get swapped on the same mesh.
 */
export function loadImage(path, width, height, callback)
{
    const resourcesLoader = Game.getInstance().resourcesLoader

    const finish = (texture) =>
    {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.flipY = false
        texture.magFilter = THREE.LinearFilter
        texture.minFilter = THREE.LinearFilter
        texture.generateMipmaps = false
        texture.needsUpdate = true
        callback(texture)
    }

    if(/\.ktx2?$/i.test(path))
    {
        resourcesLoader.getLoader('textureKtx').load(path, finish)
        return
    }

    resourcesLoader.getLoader('texture').load(
        path,
        (loadedTexture) =>
        {
            const image = loadedTexture.image
            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height

            // Same as "background-size: cover"
            const scale = Math.max(width / image.width, height / image.height)
            const drawWidth = image.width * scale
            const drawHeight = image.height * scale
            canvas.getContext('2d').drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)

            loadedTexture.dispose()
            finish(new THREE.Texture(canvas))
        },
        undefined,
        () => { console.warn(`Couldn't load image ${path}`) }
    )
}
