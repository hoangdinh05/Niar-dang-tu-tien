/**
 * Links tapped in Facebook, Messenger or Instagram open in their own small browser, where the screen may refuse to turn.
 * Tries to move to the browser of the phone by itself, otherwise explains how to do it. The visitor can stay anyway.
 */
export class InAppBrowser
{
    constructor()
    {
        const { userAgent } = navigator

        this.isDetected = /FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(userAgent)
        this.isAndroid = /Android/i.test(userAgent)

        if(this.isDetected)
            document.documentElement.classList.add(this.isAndroid ? 'is-in-app-android' : 'is-in-app-ios')
    }

    // Without the tracking added by Facebook
    getUrl()
    {
        const url = new URL(location.href)
        url.searchParams.delete('fbclid')

        return url.href
    }

    // Chrome on Android, Safari on iPhone. Nothing happens when the app refuses it
    open()
    {
        const url = this.getUrl()
        const { protocol, hash } = new URL(url)
        const address = url.slice(protocol.length + 2)

        location.href = this.isAndroid
            ? `intent://${address.slice(0, address.length - hash.length)}#Intent;scheme=${protocol.slice(0, - 1)};package=com.android.chrome;end`
            : `x-safari-${url}`
    }

    // Resolved right away in a real browser, or once the visitor chooses to stay
    leave()
    {
        if(!this.isDetected)
            return Promise.resolve()

        this.setElement()

        if(this.remember('stayed'))
            return Promise.resolve()

        this.element.hidden = false

        // By itself the first time only: coming back must not send the visitor away again
        if(!this.remember('tried'))
        {
            this.remember('tried', true)
            this.element.classList.add('is-trying')
            setTimeout(() => { this.element.classList.remove('is-trying') }, 1500)
            this.open()
        }

        return new Promise(resolve => { this.stay = resolve })
    }

    // Kept until the page is closed, when the browser allows it
    remember(name, isTrue = false)
    {
        try
        {
            if(isTrue)
                sessionStorage.setItem(`in-app-${name}`, '1')

            return sessionStorage.getItem(`in-app-${name}`) === '1'
        }
        catch
        {
            return false
        }
    }

    setElement()
    {
        this.element = document.querySelector('.js-in-app')

        this.element.querySelector('.js-open').addEventListener('click', () => { this.open() })

        this.element.querySelector('.js-stay').addEventListener('click', () =>
        {
            this.remember('stayed', true)
            this.element.hidden = true
            this.stay?.()
        })

        // Again, from the screen asking to turn the phone
        document.querySelector('.js-rotate-outside').addEventListener('click', () => { this.element.hidden = false })

        const copy = this.element.querySelector('.js-copy')
        copy.addEventListener('click', async () =>
        {
            copy.textContent = await this.copy() ? 'Đã sao chép' : this.getUrl()
        })
    }

    async copy()
    {
        try
        {
            await navigator.clipboard.writeText(this.getUrl())
            return true
        }
        catch
        {
            // Older way, for the browsers without access to the clipboard
            const input = document.createElement('textarea')
            input.value = this.getUrl()
            input.readOnly = true
            input.style.cssText = 'position: fixed; top: 0; opacity: 0'
            document.body.append(input)
            input.select()
            input.setSelectionRange(0, input.value.length)

            let done = false
            try { done = document.execCommand('copy') } catch {}
            input.remove()

            return done
        }
    }
}
