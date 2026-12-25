import 'dotenv/config'
import restart from 'vite-plugin-restart'
import wasm from 'vite-plugin-wasm'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

// Fill the public URL and add analytics only when they are set in .env
const siteUrl = (process.env.VITE_SITE_URL ?? '').replace(/\/+$/, '')
const analyticsTag = process.env.VITE_ANALYTICS_TAG ?? ''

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

export default {
    root: 'sources/', // Sources files (typically where index.html is)
    envDir: '../',  // Directory where the env file is located
    publicDir: '../static/', // Path from "root" to static assets (files that are served as they are)
    base: './', // Public path (what's after the domain)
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
        nodePolyfills(),
        personalize,
        // basicSsl()
    ]
}