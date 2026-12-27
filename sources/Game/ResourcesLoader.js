import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import * as THREE from 'three/webgpu'
import { Game } from './Game.js'

/**
 * A file which fails or takes too long is asked again, up to three times. The first answer is kept, even a late one
 */
export class ResourcesLoader
{
    constructor()
    {
        this.game = Game.getInstance()
        this.loaders = new Map()
        this.cache = new Map()
        this.patiences = [ 8000, 12000, 25000 ] // Of each attempt, before trying again
    }

    getLoader(_type, _attempt = 0)
    {
        const key = `${_type}-${_attempt}`

        if(this.loaders.has(key))
            return this.loaders.get(key)

        // Another address for each attempt, the decoders included: nothing is shared with what is stuck
        const manager = new THREE.LoadingManager()
        if(_attempt > 0)
            manager.setURLModifier(url => /^(blob|data):/.test(url) ? url : `${url}${url.includes('?') ? '&' : '?'}retry=${_attempt}`)

        let loader = null
        
        if(_type === 'texture')
        {
            loader = new THREE.TextureLoader(manager)
        }
        else if(_type === 'textureKtx')
        {
            loader = new KTX2Loader(manager)
            loader.setTranscoderPath('./basis/')
            loader.detectSupport(this.game.rendering.renderer)
        }
        else if(_type === 'draco')
        {
            loader = new DRACOLoader(manager)
            loader.setDecoderPath('./draco/')
            loader.preload()
        }
        else if(_type === 'gltf')
        {
            loader = new GLTFLoader(manager)
            loader.setDRACOLoader(this.getLoader('draco', _attempt))
            loader.setKTX2Loader(this.getLoader('textureKtx', _attempt))
        }

        this.loaders.set(key, loader)

        return loader
    }

    loadFile(_path, _type)
    {
        return new Promise((resolve, reject) =>
        {
            let attempt = -1
            let failures = 0
            let timeout = null

            const next = () =>
            {
                clearTimeout(timeout)
                attempt++

                if(attempt > 0)
                    console.warn(`Resources > Trying again ${_path}`)

                timeout = setTimeout(attempt < this.patiences.length - 1 ? next : fail, this.patiences[attempt])

                this.getLoader(_type, attempt).load(
                    _path,
                    (resource) =>
                    {
                        clearTimeout(timeout)
                        resolve(resource)
                    },
                    undefined,
                    () =>
                    {
                        failures++

                        // Another attempt may still be running
                        if(attempt === this.patiences.length - 1)
                        {
                            if(failures === this.patiences.length)
                                fail()
                        }
                        else if(failures === attempt + 1)
                        {
                            clearTimeout(timeout)
                            timeout = setTimeout(next, 1000)
                        }
                    }
                )
            }

            const fail = () =>
            {
                clearTimeout(timeout)
                reject(new Error(`Resources > Couldn't load file ${_path}`))
            }

            next()
        })
    }

    async load(_files, _progressCallback = null)
    {
        const loadedResources = {}
        let toLoad = _files.length

        await Promise.all(_files.map(async ([ name, path, type, modifier ]) =>
        {
            let resource = this.cache.get(path)

            if(!resource)
            {
                resource = await this.loadFile(path, type)

                if(typeof modifier === 'function')
                    modifier(resource)

                this.cache.set(path, resource)
            }

            loadedResources[name] = resource
            toLoad--

            if(typeof _progressCallback === 'function')
                _progressCallback(toLoad, _files.length)
        }))

        return loadedResources
    }
}
