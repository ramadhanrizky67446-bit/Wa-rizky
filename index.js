const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const pino = require('pino')
const config = require('./config')
const axios = require('axios')
const ytdl = require('ytdl-core')
const ytSearch = require('yt-search')

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session')
    
    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: ['bot ky', 'Chrome', '1.0.0']
    })

    console.log(config.banner)

    // Pairing code
    if (!sock.authState.creds.registered) {
        const phoneNumber = '6285664181421'
        await new Promise(resolve => setTimeout(resolve, 2000))
        const code = await sock.requestPairingCode(phoneNumber)
        console.log(`\n🔑 KODE PAIRING LU: ${code}\n`)
    }

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut
            if (shouldReconnect) startBot()
        } else if (connection === 'open') {
            console.log('✅ Bot udah konek!')
        }
    })

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0]
        if (!msg.message || msg.key.fromMe) return
        
        const from = msg.key.remoteJid
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || ''
        const sender = msg.key.participant || msg.key.remoteJid
        const isOwner = config.owner.includes(sender.split('@')[0])
        const body = text.startsWith(config.prefix) ? text : ''
        
        if (!body) return
        const args = body.slice(config.prefix.length).trim().split(/ +/)
        const command = args.shift().toLowerCase()

        try {
            // ========== FITUR ADMIN ==========
            if (command === 'kick' && isOwner) {
                const user = msg.message.extendedTextMessage?.contextInfo?.mentionedJid[0]
                if (user) await sock.groupParticipantsUpdate(from, [user], 'remove')
            }
            
            if (command === 'promote' && isOwner) {
                const user = msg.message.extendedTextMessage?.contextInfo?.mentionedJid[0]
                if (user) await sock.groupParticipantsUpdate(from, [user], 'promote')
            }

            // ========== DOWNLOAD MEDIA ==========
            if (command === 'ytmp3') {
                const url = args[0]
                if (!url) return sock.sendMessage(from, { text: 'Kirim link YT bro' })
                const info = await ytdl.getInfo(url)
                await sock.sendMessage(from, { 
                    audio: { url: info.formats.find(f => f.hasAudio && !f.hasVideo).url },
                    mimetype: 'audio/mpeg',
                    fileName: info.videoDetails.title + '.mp3'
                })
            }

            if (command === 'ytmp4') {
                const url = args[0]
                if (!url) return sock.sendMessage(from, { text: 'Kirim link YT bro' })
                await sock.sendMessage(from, { 
                    video: { url },
                    caption: 'Gas nonton bro'
                })
            }

            // ========== GAME ==========
            if (command === 'tebakangka') {
                const angka = Math.floor(Math.random() * 10) + 1
                await sock.sendMessage(from, { text: 'Tebak angka 1-10! Reply chat ini dengan angka' })
            }

            if (command === 'suit') {
                const pilihan = ['batu', 'gunting', 'kertas']
                const botPilih = pilihan[Math.floor(Math.random() * 3)]
                await sock.sendMessage(from, { text: `Gue pilih ${botPilih}` })
            }

            // ========== TOOLS ==========
            if (command === 'sticker') {
                const quoted = msg.message.extendedTextMessage?.contextInfo?.quotedMessage
                if (quoted?.imageMessage) {
                    const media = await sock.downloadMediaMessage({ message: quoted })
                    await sock.sendMessage(from, { sticker: media })
                }
            }

            if (command === 'cuaca') {
                const kota = args.join(' ')
                if (!kota) return sock.sendMessage(from, { text: 'Kirim nama kota' })
                const res = await axios.get(`https://wttr.in/${kota}?format=3`)
                await sock.sendMessage(from, { text: res.data })
            }

            // ========== FITUR PLAY LAGU ==========
            if (command === 'play') {
                const query = args.join(' ')
                if (!query) return sock.sendMessage(from, { text: 'Kirim judul lagu bro. Contoh: .play dj tiktok' })

                const search = await ytSearch(query)
                const video = search.videos[0]
                if (!video) return sock.sendMessage(from, { text: 'Lagu ga ketemu' })

                await sock.sendMessage(from, { text: `🎵 Download: ${video.title}\n⏱️ Durasi: ${video.timestamp}` })

                const info = await ytdl.getInfo(video.url)
                const audio = info.formats.find(f => f.hasAudio && !f.hasVideo)

                await sock.sendMessage(from, {
                    audio: { url: audio.url },
                    mimetype: 'audio/mpeg',
                    fileName: video.title + '.mp3'
                })
            }

            // ========== FITUR RANDOM ==========
            if (command === 'random') {
                const randomPics = [
                    'https://picsum.photos/400/400?random=1',
                    'https://picsum.photos/400/400?random=2',
                    'https://picsum.photos/400/400?random=3'
                ]
                const pic = randomPics[Math.floor(Math.random() * randomPics.length)]
                await sock.sendMessage(from, { image: { url: pic }, caption: 'Random pic buat lu bro' })
            }

            if (command === 'quotes') {
                const quotes = [
                    'Hidup itu kayak Termux, kalo error ya di fix',
                    'Koding sambil ngopi, hidup jadi kopi',
                    'Bot ky selalu siap nemenin lu 24 jam'
                ]
                const q = quotes[Math.floor(Math.random() * quotes.length)]
                await sock.sendMessage(from, { text: `💬 ${q}` })
            }

            if (command === 'menu') {
                await sock.sendMessage(from, { text: `
${config.banner}

📱 *FITUR ADMIN:*
.kick @tag - Kick member
.promote @tag - Jadikan admin

⬇️ *DOWNLOAD:*
.ytmp3 link - Download MP3
.ytmp4 link - Download MP4

🎮 *GAME:*
.tebakangka - Tebak angka
.suit - Main suit

🛠️ *TOOLS:*
.sticker - Reply gambar jadi sticker
.cuaca kota - Cek cuaca

🎵 *PLAY:*
.play judul - Putar lagu dari YT

🎲 *RANDOM:*
.random - Kirim gambar random
.quotes - Kata-kata random

Prefix: ${config.prefix}
                `})
            }

        } catch (e) {
            console.log(e)
        }
    })
}

startBot()