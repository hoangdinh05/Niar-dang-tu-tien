import 'dotenv/config'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import restart from 'vite-plugin-restart'
import wasm from 'vite-plugin-wasm'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Fill the public URL and add analytics only when they are set in .env
const siteUrl = (process.env.VITE_SITE_URL ?? '').replace(/\/+$/, '')
const analyticsTag = process.env.VITE_ANALYTICS_TAG ?? ''

// Models and textures are kept for a year by the browser (vercel.json): the address changes when any of them does
const hashStatic = () =>
{
    const root = new URL('./static/', import.meta.url)
    const hash = createHash('sha256')
    const files = readdirSync(root, { recursive: true })
        .map((file) => file.replaceAll('\\', '/'))
        .filter((file) => /\.(glb|ktx|png|jpg|webp)$/.test(file))
        .sort()

    for(const file of files)
        hash.update(file).update(readFileSync(new URL(encodeURI(file), root)))

    return hash.digest('hex').slice(0, 10)
}

const personalize = {
    name: 'personalize-html',
    transformIndexHtml:
    {
        order: 'pre',
        handler(html)
        {
            // Without public URL, no "og:url" and relative share image
            if(!siteUrl)
                html = html.replace(/\s*<meta property="og:url"[^>]*>/, '')

            return {
                html: html.replaceAll('%SITE_URL%', siteUrl),
                tags: analyticsTag ? [
                    { tag: 'script', attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${analyticsTag}` }, injectTo: 'head' },
                    { tag: 'script', children: `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${analyticsTag}');`, injectTo: 'head' },
                ] : []
            }
        }
    }
}

// Shape of the islands, computed again when their data change
const groundId = '\0virtual:ground'
const groundSources = [ 'scripts/ground.js', 'sources/Game/Islands.js', 'sources/data/islands.js', 'sources/data/bridges.js' ]
    .map((path) => fileURLToPath(new URL(path, import.meta.url)))

const ground = {
    name: 'ground',
    resolveId(id)
    {
        if(id === 'virtual:ground')
            return groundId
    },
    async load(id)
    {
        if(id !== groundId)
            return

        for(const path of groundSources)
            this.addWatchFile(path)

        const { stdout } = await promisify(execFile)(process.execPath, [ groundSources[0] ], { maxBuffer: 1024 * 1024 * 8 })
        return `export default '${stdout}'`
    }
}

export default {
    root: 'sources/', // Sources files (typically where index.html is)
    envDir: '../',  // Directory where the env file is located
    publicDir: '../static/', // Path from "root" to static assets (files that are served as they are)
    base: './', // Public path (what's after the domain)
    define: { __STATIC_VERSION__: JSON.stringify(hashStatic()) },
    server:
    {
        // https: true,
        host: true, // Open to local network and display URL
        open: true // Open in browser
    },
    build:
    {
        outDir: '../dist', // Output in the dist/ folder
        emptyOutDir: true, // Empty the folder first
        sourcemap: false // Add sourcemap
    },
    plugins:
    [
        wasm(),
        restart({ restart: [ '../static/**', ] }), // Restart server on static file change
        personalize,
        ground,
        // basicSsl()
    ]
}