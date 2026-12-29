import { InAppBrowser } from './Game/InAppBrowser.js'

// Nothing is loaded as long as the visitor may leave for another browser
const inAppBrowser = new InAppBrowser()
inAppBrowser.leave().then(() => import('./start.js'))
