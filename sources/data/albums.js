/**
 * Photo albums of the "Tàng Kinh Các" pavilion.
 *
 * Photos go in static/albums/ as .jpg, .png or .webp, with one folder per album.
 *
 * {
 *     title: 'Tên album',
 *     date: '2025',                              // Optional
 *     description: 'Một dòng giới thiệu',        // Optional
 *     cover: 'da-lat/bia.jpg',                   // Optional, first photo by default
 *     photos: [
 *         'da-lat/01.jpg',
 *         { file: 'da-lat/02.jpg', caption: 'Chú thích' },
 *     ],
 *     url: 'https://…'                           // Optional. Without photos, the album opens this page
 * }
 */
export default []

// Link to the separate photo album website, shown at the bottom. Leave empty to hide it
export const albumsUrl = ''
