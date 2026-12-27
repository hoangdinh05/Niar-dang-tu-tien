/**
 * Background music. To change it: put the mp3 files in static/sounds/musics/ and list them here, that's all.
 *
 * - file: name of the file in static/sounds/musics/. Give a new name to a new song, browsers keep the old file for a day
 * - name: displayed when the song starts
 *
 * One is chosen at each visit, then they follow each other. Only the one being played is downloaded.
 * About 1 to 2 MB per song is enough (mp3, 96 to 128 kbps)
 */
export default [
    { file: 'Sudo.mp3', name: 'Sudo' },
    { file: 'Boy.mp3', name: 'Boy' },
    { file: 'Baguira.mp3', name: 'Baguira' },
]
