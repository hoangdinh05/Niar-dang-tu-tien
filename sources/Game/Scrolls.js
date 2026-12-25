import { Game } from './Game.js'
import { Modals } from './Modals.js'
import albumsData, { albumsUrl } from '../data/albums.js'
import careerData, { realms } from '../data/career.js'
import labData from '../data/lab.js'

const createElement = (tag, className = '', text = '') =>
{
    const element = document.createElement(tag)
    element.className = className
    element.textContent = text

    return element
}

const createLink = (url, className, text) =>
{
    const element = createElement('a', className, text)
    element.href = url
    element.target = '_blank'
    element.rel = 'noreferrer'

    return element
}

/**
 * Contents of the modals opened on the islands: photo albums, career and experiments
 * Everything comes from the data folder
 */
export class Scrolls
{
    constructor()
    {
        this.game = Game.getInstance()

        this.setAlbums()
        this.setCareer()
        this.setLab()
    }

    getContainer(name)
    {
        return this.game.modals.items.get(name).element.querySelector('.js-scroll')
    }

    setAlbums()
    {
        this.albums = {}
        this.albums.container = this.getContainer('albums')
        this.albums.album = null
        this.albums.photoIndex = null

        const modal = this.game.modals.items.get('albums')

        // Always start with the list
        modal.events.on('open', () => { this.showAlbums() })
        modal.events.on('closed', () => { this.showAlbums() })

        // Arrows
        window.addEventListener('keydown', (event) =>
        {
            if(this.game.modals.current !== modal || this.game.modals.state === Modals.CLOSING || this.albums.photoIndex === null)
                return

            if(event.code === 'ArrowLeft')
                this.showPhoto(this.albums.photoIndex - 1)
            else if(event.code === 'ArrowRight')
                this.showPhoto(this.albums.photoIndex + 1)
        })

        // Swipe
        let startX = null
        this.albums.container.addEventListener('pointerdown', (event) => { startX = event.clientX })
        this.albums.container.addEventListener('pointerup', (event) =>
        {
            const delta = startX === null ? 0 : event.clientX - startX
            startX = null

            if(this.albums.photoIndex !== null && event.pointerType === 'touch' && Math.abs(delta) > 50)
                this.showPhoto(this.albums.photoIndex - Math.sign(delta))
        })

        this.showAlbums()
    }

    getPhotos(album)
    {
        return (album.photos ?? []).map(photo => typeof photo === 'string' ? { file: photo, caption: '' } : photo)
    }

    createImage(file, description, className)
    {
        const image = createElement('img', className)
        image.loading = 'lazy'
        image.draggable = false
        image.alt = description
        image.src = `albums/${file}`

        return image
    }

    showAlbums()
    {
        const { container } = this.albums
        this.albums.album = null
        this.albums.photoIndex = null
        container.replaceChildren()
        container.append(createElement('h2', 'title', 'Tàng Kinh Các'))

        if(!albumsData.length)
            container.append(createElement('p', 'text text-faded', 'Các giá sách còn trống. Những cuốn album đầu tiên sẽ sớm được đặt vào đây.'))

        const grid = createElement('div', 'albums-grid')

        for(const album of albumsData)
        {
            const photos = this.getPhotos(album)
            const cover = album.cover ?? photos[0]?.file
            const card = photos.length || !album.url ? createElement('button', 'album-card') : createLink(album.url, 'album-card', '')

            if(photos.length)
                card.addEventListener('click', () => { this.showAlbum(album) })

            const picture = createElement('span', 'picture')

            if(cover)
                picture.append(this.createImage(cover, '', ''))

            const details = [ album.date, photos.length ? `${photos.length} ảnh` : null ].filter(Boolean).join(' · ')
            card.append(picture, createElement('span', 'name', album.title), createElement('span', 'details', details))
            grid.append(card)
        }

        if(albumsData.length)
            container.append(grid)

        if(albumsUrl)
            container.append(createLink(albumsUrl, 'button is-small', 'Mở trang album đầy đủ'))
    }

    showAlbum(album)
    {
        const { container } = this.albums
        this.albums.album = album
        this.albums.photoIndex = null
        this.game.achievements.setProgress('projects', album.title)
        container.replaceChildren()

        const back = createElement('button', 'back', '‹ Tất cả album')
        back.addEventListener('click', () => { this.showAlbums() })
        container.append(back, createElement('h2', 'title', album.title))

        if(album.description)
            container.append(createElement('p', 'text', album.description))

        const grid = createElement('div', 'photos-grid')

        this.getPhotos(album).forEach((photo, index) =>
        {
            const button = createElement('button', 'photo')
            button.append(this.createImage(photo.file, photo.caption || `${album.title}, ảnh ${index + 1}`, ''))
            button.addEventListener('click', () => { this.showPhoto(index) })
            grid.append(button)
        })
        container.append(grid)

        if(album.url)
            container.append(createLink(album.url, 'button is-small', 'Xem trọn album'))

        container.scrollTop = 0
    }

    showPhoto(index)
    {
        const { container, album } = this.albums
        const photos = this.getPhotos(album)
        const loopedIndex = (index + photos.length) % photos.length
        const photo = photos[loopedIndex]
        this.albums.photoIndex = loopedIndex
        container.replaceChildren()

        const back = createElement('button', 'back', `‹ ${album.title}`)
        back.addEventListener('click', () => { this.showAlbum(album) })

        const viewer = createElement('div', 'photo-viewer')
        viewer.append(this.createImage(photo.file, photo.caption || `${album.title}, ảnh ${loopedIndex + 1}`, 'full'))

        const footer = createElement('div', 'photo-footer')
        footer.append(createElement('span', 'caption', photo.caption ?? ''), createElement('span', 'count', `${loopedIndex + 1} / ${photos.length}`))

        if(photos.length > 1)
        {
            for(const [ direction, label, symbol ] of [ [ - 1, 'Ảnh trước', '‹' ], [ 1, 'Ảnh sau', '›' ] ])
            {
                const button = createElement('button', `arrow ${direction < 0 ? 'is-previous' : 'is-next'}`, symbol)
                button.setAttribute('aria-label', label)
                button.addEventListener('click', () => { this.showPhoto(loopedIndex + direction) })
                viewer.append(button)
            }

            // Preload the next one
            new Image().src = `albums/${photos[(loopedIndex + 1) % photos.length].file}`
        }

        container.append(back, viewer, footer)
        container.scrollTop = 0
    }

    // From a photo to its album, then to the list. Returns false when there is nothing to go back to
    goBack()
    {
        if(this.game.modals.current?.name !== 'albums' || this.albums.album === null)
            return false

        if(this.albums.photoIndex !== null)
            this.showAlbum(this.albums.album)
        else
            this.showAlbums()

        return true
    }

    setCareer()
    {
        const container = this.getContainer('career')
        container.append(createElement('h2', 'title', 'Đường Cảnh Giới'))

        if(!careerData.length)
        {
            container.append(createElement('p', 'text text-faded', 'Bia đá đã dựng, chữ chưa khắc. Hành trình sẽ sớm được ghi lại tại đây.'))
            return
        }

        const list = createElement('ol', 'milestones')

        careerData.forEach((milestone, index) =>
        {
            const item = createElement('li', 'milestone')
            const years = milestone.to === milestone.from ? `${milestone.from}` : `${milestone.from} – ${milestone.to ?? 'nay'}`

            item.append(
                createElement('div', 'realm', realms[Math.min(index, realms.length - 1)]),
                createElement('h3', 'name', milestone.title),
                createElement('div', 'details', [ years, ...(milestone.lines ?? []) ].join(' · '))
            )
            list.append(item)
        })
        container.append(list)
    }

    setLab()
    {
        const container = this.getContainer('lab')
        container.append(createElement('h2', 'title', 'Đan Phòng'))

        if(!labData.length)
        {
            container.append(createElement('p', 'text text-faded', 'Lò đang nhóm lửa. Mẻ đan đầu tiên, tức các thử nghiệm nhỏ, sẽ sớm ra lò.'))
            return
        }

        const list = createElement('div', 'experiments')

        for(const experiment of labData)
        {
            const item = experiment.url ? createLink(experiment.url, 'experiment', '') : createElement('div', 'experiment')

            if(experiment.image)
            {
                const image = createElement('img')
                image.loading = 'lazy'
                image.alt = ''
                image.src = `lab/images/${experiment.image}`
                item.append(image)
            }

            const texts = createElement('div', 'texts')
            texts.append(createElement('h3', 'name', experiment.title), createElement('p', 'text', experiment.description ?? ''))
            item.append(texts)

            // Checked once opened
            item.addEventListener('click', () => { this.game.achievements.setProgress('lab', experiment.title) })
            list.append(item)
        }
        container.append(list)
    }
}
