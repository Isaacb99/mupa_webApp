// tools/audioguia-mp3.mjs, la codificación de los másters de la audioguía en los MP3 del sitio (especificación de las
// audioguías, versión 2, 1.3, 7, 12 y 12.1; desde el 26/11/2026), sin base ni navegador.
// Siempre: las partes puras (los argumentos, el nombre de un máster —«07-ad.wav» es la versión con audiodescripción, no
// la común como con la expresión de 12.1—, los pares, lo que dice ffprobe, el LRA objetivo, los argumentos de ffmpeg
// como arreglo, la lectura del JSON de loudnorm y del resumen de ebur128, lo que se escucha con cuidado, la muestra y el
// informe), la guarda (nunca audioguias/, ni la carpeta de --dir, ni la de los másters) y el mensaje sin ffmpeg.
// Con ffmpeg (si no está, esas pruebas se saltean con un AVISO): la herramienta de punta a punta en una carpeta temporal,
// con un manifiesto propio por --dir (tres estaciones, una con kbps 80) y másters sintéticos armados con ffmpeg (de 21 a
// 25 s; uno estéreo, uno de 44,1 kHz y 16 bits, uno muy bajo) y dos guiones de juguete: los MP3 pasan leerMp3 con su
// bitrate, las transcripciones son las de tools/audioguia-guiones.mjs byte a byte, el informe dice lo que tiene que
// decir, --solo da los mismos MP3 (+bitexact) y la carpeta copiada con su manifiesto la carga cargarPistas sin saltear
// nada; y los errores (un par incompleto, un nombre mal, un WAV con un MP3 adentro, uno muy corto, un .docx) no dejan
// ningún MP3 ni ninguna transcripción. Todo lo temporal se borra al terminar.
// Desde la corrección del 26/11/2026 (tools/salida/audioguias/mp3-corr-1, no versionada): un WAV cortado (VA-01), un
// estéreo en contrafase, entera o casi (error) o en parte (aviso, VA-02), los «._» de una Mac (VA-04), la extensión dos
// veces (VMC-03) y el informe de una corrida con --solo sobre una salida usada (VSP-02), en las partes puras y de punta a
// punta; un MP3 de la salida abierto en otro programa (VMC-02: la corrida sigue, sin caerse; solo en Windows, con un open
// exclusivo); y Ctrl+C durante la codificación (VMC-01), con principal en este proceso y un EventEmitter como señal.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import {
  closeSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  aEscucharConCuidado,
  argumentosCanales,
  argumentosCodificacion,
  argumentosEbur128,
  argumentosMedicion,
  armarPares,
  AVISO_ESTEREO,
  buscarFfmpeg,
  coma,
  duracionConDecimas,
  elegirMuestra,
  entraLineal,
  filtroAMono,
  informe,
  leerArgumentos,
  leerAstats,
  leerEbur128,
  leerJsonLoudnorm,
  lraObjetivo,
  masterDeNombre,
  miles,
  numerosDeSolo,
  principal,
  revisarCanales,
  revisarMaster,
  SALIDA_DE_SIEMPRE,
  sinInforme,
  wavCortado,
} from '../../tools/audioguia-mp3.mjs'
import { DIR_DEL_REPO } from '../../tools/audioguia-guiones.mjs'
import { leerMp3DeArchivo } from '../audioguia/mp3.js'
import { cargarPistas } from '../audioguia/pistas.js'

const RAIZ = fileURLToPath(new URL('../../', import.meta.url))
const HERRAMIENTA = join(RAIZ, 'tools', 'audioguia-mp3.mjs')
const GUIONES = join(RAIZ, 'tools', 'audioguia-guiones.mjs')

const temporales = []
const temporal = (prefijo = 'audioguia-mp3-') => {
  const dir = mkdtempSync(join(tmpdir(), prefijo))
  temporales.push(dir)
  return dir
}
after(() => {
  for (const dir of temporales) rmSync(dir, { recursive: true, force: true })
})

/** El entorno de los comandos: sin DIR_AUDIOGUIAS, así la carpeta prohibida es la del repo y la de --dir. */
const entorno = (extra = {}) => {
  const e = { ...process.env, ...extra }
  delete e.DIR_AUDIOGUIAS
  return e
}
/** Corre la herramienta (u otra) como un comando: el código, la salida y los errores. */
const correr = (herramienta, args, extra) => spawnSync(process.execPath, [herramienta, ...args], { encoding: 'utf8', env: entorno(extra), timeout: 120_000 })

/** El manifiesto de juguete: tres estaciones, la 02 a 80 kbps (la común), con las dos voces. */
const MANIFIESTO = Object.freeze({
  version: 1,
  recorrido: [
    { espacio: 'recepcion', nombre: 'Recepción', nombreGuion: 'RECEPCIÓN', estaciones: [{ numero: 1, titulo: 'Bienvenida al MUPA', voz: 'masculina' }] },
    {
      espacio: 'sala-1',
      nombre: 'Sala 1',
      nombreGuion: 'SALA 1',
      titulo: 'EL CICLO DE LA VIDA',
      lema: 'Empecemos desde cero',
      estaciones: [{ numero: 2, titulo: 'Empecemos desde cero', voz: 'femenina', kbps: 80 }],
    },
    { espacio: 'recepcion', nombre: 'Recepción', nombreGuion: 'RECEPCIÓN', estaciones: [{ numero: 3, titulo: 'Despedida MUPA', voz: 'masculina' }] },
  ],
})

/** Un guion de juguete con la forma del del museo («EXPERIENCIA MUPA 2026»). */
const guionDeJuguete = (sufijo) =>
  [
    'EXPERIENCIA DE PRUEBA',
    'TEXTOS DE AUDIOGUÍAS',
    'RECEPCIÓN',
    'AUDIOGUÍA 01: Bienvenida al MUPA',
    'DURACIÓN ESTIMADA: 00:00:25',
    'FOLEY: Viento, que no entra.',
    '🎧 VOZ EN OFF LOCUTOR/A',
    `¡Bienvenidas y bienvenidos al MuPa${sufijo}!`,
    '',
    'Un segundo párrafo con [Música] entre corchetes.',
    'SALA 1 “EL CICLO DE LA VIDA. Empecemos desde cero”',
    'AUDIOGUÍA 02: Empecemos desde cero',
    'DURACIÓN ESTIMADA: 00:00:24',
    '🎧 VOZ EN OFF LOCUTOR/A',
    `Texto de la 2${sufijo}.`,
    'RECEPCIÓN',
    'AUDIOGUÍA 03: Despedida MUPA',
    'DURACIÓN ESTIMADA: 00:00:22',
    '🎧 VOZ EN OFF LOCUTOR/A',
    `¡Gracias por tu visita${sufijo}!`,
  ].join('\r\n')

// ——— Las partes puras ———

describe('los nombres de los másters y los pares', () => {
  test('masterDeNombre: el número de dos cifras seguido de «-» o del final; «-ad» al final del nombre, sin distinguir mayúsculas', () => {
    const casos = [
      ['07.wav', { numero: 7, ad: false }],
      ['07-ad.wav', { numero: 7, ad: true }], // con la expresión de 12.1 esta salía común
      ['07-AD.WAV', { numero: 7, ad: true }],
      ['07-el-origen-de-los-dinosaurios.wav', { numero: 7, ad: false }],
      ['07-el-origen-de-los-dinosaurios-Ad.wav', { numero: 7, ad: true }],
      ['07-ad-final.wav', { numero: 7, ad: false }],
      ['03-geología-una-historia.wav', { numero: 3, ad: false }],
      ['35-despedida-mupa-ad.wav', { numero: 35, ad: true }],
      ['7-x.wav', null],
      ['070-x.wav', null],
      ['07x.wav', null],
      ['07 - x.wav', null],
      ['x-07.wav', null],
      // La extensión dos veces (el Explorador oculta las extensiones): antes salía { numero: 7, ad: false }, la común.
      ['07-titulo-ad.wav.wav', null],
      ['07-titulo.WAV.wav', null],
    ]
    for (const [nombre, esperado] of casos) assert.deepEqual(masterDeNombre(nombre), esperado, nombre)
  })

  test('armarPares: la extensión dos veces es un error propio, que dice cómo queda el nombre (VMC-03)', () => {
    const r = armarPares(['07-el-origen.wav', '07-el-origen-ad.wav.wav'], [7])
    assert.deepEqual(r.errores, [
      '«07-el-origen-ad.wav.wav»: el nombre termina en .wav.wav (Windows oculta las extensiones conocidas, y al renombrarlo se ' +
        'escribió una de más): renombralo a «07-el-origen-ad.wav», sin el segundo .wav',
    ])
    assert.deepEqual(r.pares, [])
    // Ni «dos másters» (la dejaba como común) ni «tiene solo la versión común» (mandaba a buscar uno que está).
    assert.doesNotMatch(r.errores.join('\n'), /dos másters|tiene solo la versión/)
    // Con las dos dobles, dos errores propios; los nombres de la ficha, igual que siempre.
    assert.equal(armarPares(['07-x.WAV.wav', '07-x-ad.wav.WAV'], [7]).errores.length, 2)
    assert.deepEqual(armarPares(['07-el-origen.wav', '07-el-origen-ad.wav'], [7]).errores, [])
  })

  test('armarPares: los «._…» que deja una Mac en un pendrive se ignoran con un aviso, no son errores de nombre (VA-04)', () => {
    const r = armarPares(['._01-a.wav', '01-a.wav', '._01-a-ad.wav', '01-a-ad.wav', '._leeme.txt', '._01-a.mp3', '.DS_Store'], [1])
    assert.deepEqual(r.errores, [])
    assert.deepEqual(r.pares, [{ numero: 1, comun: '01-a.wav', ad: '01-a-ad.wav' }])
    assert.deepEqual(r.avisos, [
      'en la carpeta de los másters hay 4 archivos ocultos que empiezan con «._» («._01-a-ad.wav», «._01-a.mp3», «._01-a.wav»…): ' +
        'los deja una Mac al copiar a un pendrive y no son audio; se ignoran',
    ])
    // Con --solo, tampoco cuentan como másters de otra estación.
    assert.deepEqual(armarPares(['._02-b.wav', '01-a.wav', '01-a-ad.wav'], [1, 2], [1]).ignorados, [])
  })

  test('armarPares: los completos, en orden; y los errores (un nombre mal, fuera del manifiesto, repetido, una sola versión)', () => {
    const r = armarPares(
      ['02-b.wav', '01-a.wav', '01-a-ad.wav', '02-b-AD.wav', 'notas.txt', 'leeme.pdf', 'desktop.ini'],
      [1, 2, 3],
    )
    assert.deepEqual(r.errores, [])
    assert.deepEqual(r.avisos, [])
    assert.deepEqual(r.pares, [
      { numero: 1, comun: '01-a.wav', ad: '01-a-ad.wav' },
      { numero: 2, comun: '02-b.wav', ad: '02-b-AD.wav' },
    ])
    assert.deepEqual(r.sinMasters, [3])

    const mal = armarPares(['1-a.wav', '09.wav', '09-ad.wav', '01.wav', '01-x.wav', '01-ad.wav', '02-ad.wav', '03.mp3'], [1, 2, 3])
    assert.equal(mal.errores.length, 5, mal.errores.join('\n'))
    assert.match(mal.errores.join('\n'), /«1-a\.wav»: el nombre tiene que empezar con el número de la estación en dos cifras/)
    assert.match(mal.errores.join('\n'), /«09\.wav»: la 09 no está en el manifiesto/)
    assert.match(mal.errores.join('\n'), /«09-ad\.wav»: la 09 no está en el manifiesto/)
    assert.match(mal.errores.join('\n'), /la 01 tiene dos másters, «01-x\.wav» y «01\.wav»|la 01 tiene dos másters, «01\.wav» y «01-x\.wav»/)
    assert.match(mal.errores.join('\n'), /la 02 tiene solo la versión con audiodescripción \(«02-ad\.wav»\): falta la versión común/)
    assert.deepEqual(mal.pares, [])
    // Lo que parece audio y no es un WAV, un aviso.
    assert.match(mal.avisos.join('\n'), /1 archivo de audio que no es WAV \(«03\.mp3»\): se ignoran; la ficha pide WAV/)
  })

  test('armarPares con --solo: solo esos números; uno sin másters o fuera del manifiesto es un error; una carpeta sin .wav, también', () => {
    const r = armarPares(['01.wav', '01-ad.wav', '02.wav', '02-ad.wav', '03.wav'], [1, 2, 3], [2])
    assert.deepEqual(r.errores, [])
    assert.deepEqual(r.pares, [{ numero: 2, comun: '02.wav', ad: '02-ad.wav' }])
    assert.deepEqual(r.ignorados, ['01-ad.wav', '01.wav', '03.wav'])
    assert.deepEqual(r.sinMasters, [])
    const sin = armarPares(['01.wav', '01-ad.wav'], [1, 2, 3], [1, 3, 9])
    assert.deepEqual(sin.errores, ['--solo 03: no hay másters de esa estación en la carpeta', '--solo 09: esa estación no está en el manifiesto'])
    assert.deepEqual(armarPares(['leeme.txt'], [1]).errores, ['en la carpeta de los másters no hay ningún .wav'])
  })
})

describe('lo que dice ffprobe de un máster', () => {
  const probe = (s, formato = { format_name: 'wav' }) => ({ streams: [{ codec_type: 'audio', ...s }], format: formato })
  const BIEN = { codec_name: 'pcm_s24le', sample_rate: '48000', channels: 1, duration: '25.000000' }

  test('un WAV de 48 kHz, 24 bits y mono: sin errores ni avisos (también en coma flotante)', () => {
    const r = revisarMaster(probe(BIEN))
    assert.deepEqual([r.errores, r.avisos], [[], []])
    assert.deepEqual(r.info, { codec: 'pcm_s24le', contenedor: 'wav', hz: 48000, bits: 24, flotante: false, canales: 1, duracionS: 25 })
    const f = revisarMaster(probe({ ...BIEN, codec_name: 'pcm_f32le', sample_rate: '44100' }))
    assert.deepEqual([f.errores, f.avisos, f.info.flotante, f.info.bits], [[], [], true, 32])
  })

  test('avisos: 16 bits, estéreo, 96 kHz', () => {
    const r = revisarMaster(probe({ ...BIEN, codec_name: 'pcm_s16le', channels: 2, sample_rate: '96000' }))
    assert.deepEqual(r.errores, [])
    assert.deepEqual(r.avisos, [
      'es de 16 bits: la ficha pide 24 (se codifica igual)',
      'es estéreo: se pasa a mono con la mitad de cada canal (la voz al centro)',
      'es de 96 kHz: se baja a 44,1 (la ficha pide 48 o 44,1 kHz)',
    ])
  })

  test('errores: un MP3 adentro, 8 bits, a-law, más de dos canales, menos de 44,1 kHz, muy corto, muy largo, sin audio', () => {
    const error = (s) => revisarMaster(probe({ ...BIEN, ...s })).errores.join(' | ')
    assert.match(error({ codec_name: 'mp3' }), /adentro no hay audio PCM sin compresión: es mp3/)
    assert.match(error({ codec_name: 'pcm_u8' }), /es de 8 bits: la ficha pide 24/)
    assert.match(error({ codec_name: 'pcm_alaw' }), /es pcm_alaw/)
    assert.match(error({ channels: 6 }), /tiene 6 canales/)
    assert.match(error({ sample_rate: '32000' }), /es de 32 kHz: la ficha pide 48 o 44,1 kHz/)
    assert.match(error({ duration: '12.0' }), /dura 0:12,0: el MP3 tiene que durar de 20 s a 5 minutos/)
    assert.match(error({ duration: '301.0' }), /dura 5:01,0/)
    assert.equal(revisarMaster(probe({ ...BIEN, duration: '19.6' })).errores.length, 0, 'redondea a 20 s')
    assert.deepEqual(revisarMaster({ streams: [{ codec_type: 'video' }], format: {} }).errores, ['no tiene audio (ffprobe no encontró ningún flujo de audio)'])
  })

  /** El encabezado de un WAV de 48 kHz, 24 bits y mono (144.000 bytes por segundo), con bloques antes de «data». */
  const encabezado = ({ id = 'RIFF', datos = 8_640_000, antes = [] } = {}) => {
    const riff = Buffer.alloc(12)
    riff.write(id, 0, 'latin1')
    riff.write('WAVE', 8, 'latin1')
    const fmt = Buffer.alloc(24)
    fmt.write('fmt ', 0, 'latin1')
    fmt.writeUInt32LE(16, 4)
    fmt.writeUInt16LE(1, 8)
    fmt.writeUInt16LE(1, 10)
    fmt.writeUInt32LE(48000, 12)
    fmt.writeUInt32LE(144_000, 16)
    fmt.writeUInt16LE(3, 20)
    fmt.writeUInt16LE(24, 22)
    const data = Buffer.alloc(8)
    data.write('data', 0, 'latin1')
    data.writeUInt32LE(datos, 4)
    return Buffer.concat([riff, fmt, ...antes, data])
  }

  test('wavCortado: el bloque «data» declara más de lo que trae el archivo (VA-01: ffprobe estima la duración por el tamaño y no lo dice)', () => {
    const c = encabezado()
    assert.deepEqual(wavCortado(c, c.length + 4_320_000), { declaradosS: 60, disponiblesS: 30 })
    assert.deepEqual(wavCortado(c, c.length), { declaradosS: 60, disponiblesS: 0 })
    // Entero, o con bloques después del audio; o con unos bytes de menos (hasta 10 ms: algún programa declara de más).
    assert.equal(wavCortado(c, c.length + 8_640_000), null)
    assert.equal(wavCortado(c, c.length + 8_640_000 + 300), null)
    assert.equal(wavCortado(c, c.length + 8_640_000 - 1_000), null)
    assert.ok(wavCortado(c, c.length + 8_640_000 - 2_000))
    // Un bloque de tamaño impar antes de «data» lleva un byte de relleno (un «LIST» o un «bext»).
    const list = Buffer.concat([Buffer.from('LIST', 'latin1'), Buffer.from([5, 0, 0, 0]), Buffer.from('INFOx\0', 'latin1')])
    const conList = encabezado({ antes: [list] })
    assert.deepEqual(wavCortado(conList, conList.length + 1_440_000), { declaradosS: 60, disponiblesS: 10 })
    // Lo que no se puede decir: un RF64, un «data» escrito en vivo (0 o 0xFFFFFFFF), un «data» fuera de la cabeza leída.
    assert.equal(wavCortado(encabezado({ id: 'RF64' }), 100), null)
    assert.equal(wavCortado(encabezado({ datos: 0 }), 100), null)
    assert.equal(wavCortado(encabezado({ datos: 0xffffffff }), 100), null)
    assert.equal(wavCortado(c.subarray(0, 30), 100), null)
    assert.equal(wavCortado(Buffer.from('no es un wav'), 12), null)
  })

  test('los dos canales de un estéreo: la contrafase entera o casi es un error; en parte, un aviso; con un solo canal, otro aviso (VA-02)', () => {
    const astats = (valores) => valores.map((v, i) => `[Parsed_astats_2 @ 00000] Channel: ${i + 1}\n[Parsed_astats_2 @ 00000] RMS level dB: ${v}`).join('\n')
    assert.deepEqual(leerAstats(astats(['-25.58', '-25.58', '-inf'])), [-25.58, -25.58, -Infinity])
    assert.throws(() => leerAstats(astats(['-25.58', '-25.58'])), /la medida de los canales \(astats\) no se puede leer/)

    // La voz al centro (los dos canales iguales): pierde 0 dB; nada que decir.
    assert.deepEqual(revisarCanales([-20, -20, -20]), { errores: [], avisos: [], caidaDb: 0, aviso: AVISO_ESTEREO })
    // Exacta (R = -L): la mezcla se anula. Antes era «está en silencio (o casi)», con la voz a -20 en cada canal.
    for (const mezcla of [-Infinity, -144.6]) {
      assert.match(revisarCanales([-25.58, -25.58, mezcla]).errores.join(), /^los dos canales están en contrafase: al pasarlo a mono se restan y la mezcla se anula casi por completo \(un cable o un canal con la fase invertida\); pedí el máster en mono, o con un solo canal$/)
    }
    // Casi (R = -0,97 L): 36,5 dB. Antes se codificaba subiendo 40 dB lo que quedaba de la resta.
    assert.match(revisarCanales([-25.58, -25.85, -62.06]).errores.join(), /la mezcla queda 36,5 dB por debajo del canal más fuerte/)
    // En parte (29 muestras de retardo, uno invertido): 8,1 dB, un aviso. Los bordes: 9 es aviso; 7, nada.
    const parte = revisarCanales([-25.58, -25.58, -33.7])
    assert.deepEqual(parte.errores, [])
    assert.match(parte.avisos.join(), /^al pasarlo a mono la mezcla queda 8,1 dB por debajo del canal más fuerte \(con la voz al centro, 0; con un solo canal, 6\): puede tener un canal con la fase invertida en parte/)
    assert.deepEqual([revisarCanales([-20, -20, -29]).errores.length, revisarCanales([-20, -20, -29]).avisos.length], [0, 1])
    assert.deepEqual(revisarCanales([-20, -20, -27]).avisos, [])
    // Un solo canal con sonido: la mezcla pierde 6 dB (no es contrafase) y el aviso del estéreo dice cuál.
    const izquierdo = revisarCanales([-20, -Infinity, -26.02])
    assert.deepEqual([izquierdo.errores, izquierdo.avisos], [[], []])
    assert.match(izquierdo.aviso, /^es estéreo, pero con sonido solo en el canal izquierdo: se pasa a mono/)
    assert.match(revisarCanales([-60, -20, -26]).aviso, /solo en el canal derecho/)
    // Los dos en silencio: lo dice la primera pasada de loudnorm, no esto.
    assert.deepEqual(revisarCanales([-Infinity, -Infinity, -Infinity]), { errores: [], avisos: [], caidaDb: null, aviso: AVISO_ESTEREO })

    // La medida, en una pasada y como arreglo; con la misma mezcla que la cadena.
    const ruta = 'C:/Mis cosas/másters/07-el origen.wav'
    const a = argumentosCanales(ruta)
    assert.equal(a[a.indexOf('-i') + 1], ruta)
    const filtro = a[a.indexOf('-af') + 1]
    assert.equal(filtro, 'aformat=sample_fmts=flt,pan=3c|c0=c0|c1=c1|c2=0.5*c0+0.5*c1,astats=measure_perchannel=RMS_level:measure_overall=none')
    assert.ok(filtro.includes(filtroAMono(2).replace('pan=mono|c0=', 'c2=')))
  })
})

describe('la cadena de ffmpeg', () => {
  const MEDIDA = { i: -23.4, tp: -9.1, lra: 5.2, thresh: -33.6, offset: 0.12 }

  test('el LRA objetivo: el de la fuente más 1 (de 7 a 50) si la lineal entra en el pico; si no, 7', () => {
    assert.equal(entraLineal(MEDIDA), true) // -9,1 + 7,4 = -1,7
    assert.equal(lraObjetivo(MEDIDA), 7)
    assert.equal(lraObjetivo({ ...MEDIDA, lra: 14.4 }), 16)
    assert.equal(lraObjetivo({ ...MEDIDA, lra: 60 }), 50)
    assert.equal(entraLineal({ ...MEDIDA, tp: -6 }), false) // -6 + 7,4 = +1,4
    assert.equal(lraObjetivo({ ...MEDIDA, tp: -6, lra: 14.4 }), 7)
    assert.equal(entraLineal({ ...MEDIDA, thresh: -70 }), false)
  })

  test('la medición y la codificación, como arreglos (la ruta con espacios y acentos, en un solo argumento)', () => {
    const ruta = 'C:/Mis cosas/másters/07-el origen.wav'
    const m = argumentosMedicion(ruta, 1)
    assert.equal(m[m.indexOf('-i') + 1], ruta)
    assert.equal(m[m.indexOf('-af') + 1], 'loudnorm=I=-16:TP=-1:LRA=7:print_format=json')
    assert.deepEqual(m.slice(-3), ['-f', 'null', '-'])
    assert.equal(argumentosMedicion(ruta, 2)[m.indexOf('-af') + 1], 'pan=mono|c0=0.5*c0+0.5*c1,loudnorm=I=-16:TP=-1:LRA=7:print_format=json')

    const c = argumentosCodificacion({ ruta, canales: 2, medida: MEDIDA, lra: 7, kbps: 80, soxr: true, destino: 'C:/salida/07.mp3.parcial' })
    assert.equal(c[c.indexOf('-i') + 1], ruta)
    assert.equal(
      c[c.indexOf('-af') + 1],
      'pan=mono|c0=0.5*c0+0.5*c1,loudnorm=I=-16:TP=-1:LRA=7:measured_I=-23.40:measured_TP=-9.10:measured_LRA=5.20:' +
        'measured_thresh=-33.60:offset=0.12:linear=true:print_format=json,aresample=44100:resampler=soxr',
    )
    const par = (opcion) => c[c.indexOf(opcion) + 1]
    assert.deepEqual(
      ['-c:a', '-b:a', '-ac', '-ar', '-id3v2_version', '-write_id3v1', '-map_metadata', '-fflags', '-f'].map(par),
      ['libmp3lame', '80k', '1', '44100', '0', '0', '-1', '+bitexact', 'mp3'],
    )
    assert.equal(c.at(-1), 'C:/salida/07.mp3.parcial')
    // Sin soxr, el remuestreo de ffmpeg con filter_size=64; un mono, sin pan; las medidas, acotadas a lo que admite loudnorm.
    const s = argumentosCodificacion({ ruta, canales: 1, medida: { ...MEDIDA, tp: 120, i: -150 }, lra: 16, kbps: 64, soxr: false, destino: 'x' })
    assert.match(s[s.indexOf('-af') + 1], /^loudnorm=I=-16:TP=-1:LRA=16:measured_I=-99\.00:measured_TP=99\.00:.*,aresample=44100:filter_size=64$/)
    assert.equal(s[s.indexOf('-b:a') + 1], '64k')
    // ffmpeg toma measured_I y measured_LRA en 0 como «no informados» y cae a la dinámica: -0,01 y 0,01 como tope.
    const cero = argumentosCodificacion({ ruta, canales: 1, medida: { ...MEDIDA, i: 0, lra: 0 }, lra: 7, kbps: 64, soxr: true, destino: 'x' })
    assert.match(cero[cero.indexOf('-af') + 1], /measured_I=-0\.01:measured_TP=-9\.10:measured_LRA=0\.01:/)
    assert.deepEqual(argumentosEbur128('x.mp3').slice(-5), ['-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'])
  })

  test('la medida de loudnorm y el resumen de ebur128, del stderr de ffmpeg', () => {
    const stderr = [
      'Input #0, wav, from \'m.wav\':',
      '[Parsed_loudnorm_0 @ 000001] ',
      '{',
      '\t"input_i" : "-38.18",',
      '\t"input_tp" : "-22.81",',
      '\t"input_lra" : "0.10",',
      '\t"input_thresh" : "-48.18",',
      '\t"output_i" : "-16.01",',
      '\t"output_tp" : "-1.00",',
      '\t"output_lra" : "0.10",',
      '\t"output_thresh" : "-26.01",',
      '\t"normalization_type" : "dynamic",',
      '\t"target_offset" : "0.01"',
      '}',
      '[out#0/null @ 0000] video:0KiB audio:33750KiB',
    ].join('\r\n')
    const j = leerJsonLoudnorm(stderr)
    assert.deepEqual([j.input_i, j.input_tp, j.input_lra, j.input_thresh, j.output_i, j.normalization_type, j.target_offset], [-38.18, -22.81, 0.1, -48.18, -16.01, 'dynamic', 0.01])
    assert.equal(leerJsonLoudnorm(stderr.replace('"-38.18"', '"-inf"')).input_i, -Infinity)
    assert.throws(() => leerJsonLoudnorm('nada'), /loudnorm no escribió su medida/)

    const ebur = [
      '[Parsed_ebur128_0 @ 0000011d36f1a300] Summary:',
      '',
      '  Integrated loudness:',
      '    I:         -16.5 LUFS',
      '    Threshold: -26.5 LUFS',
      '',
      '  Loudness range:',
      '    LRA:         0.3 LU',
      '    Threshold: -36.5 LUFS',
      '    LRA low:   -16.6 LUFS',
      '    LRA high:  -16.3 LUFS',
      '',
      '  True peak:',
      '    Peak:       -0.7 dBFS',
    ].join('\n')
    assert.deepEqual(leerEbur128(ebur), { i: -16.5, lra: 0.3, tp: -0.7 })
    assert.throws(() => leerEbur128('sin resumen'), /ebur128 no escribió su resumen/)
  })

  test('los formatos del informe', () => {
    assert.deepEqual([coma(-16.04), coma(0.7), coma(NaN), miles(1163172), miles(208), duracionConDecimas(72.43), duracionConDecimas(59.96)], ['-16,0', '0,7', '—', '1.163.172', '208', '1:12,4', '1:00,0'])
    assert.deepEqual(numerosDeSolo('07,8, 12,07'), [7, 8, 12])
    assert.throws(() => numerosDeSolo('7a'), /«7a» no es un número de estación/)
  })
})

describe('lo que se escucha con cuidado, la muestra y el informe', () => {
  const pista = (numero, version, datos = {}) => ({
    numero,
    version,
    id: `${String(numero).padStart(2, '0')}${version === 'ad' ? '-ad' : ''}`,
    titulo: `Estación ${numero}`,
    voz: null,
    kbps: 64,
    master: { nombre: `${numero}.wav`, canales: 1, hz: 48000, bits: 24, flotante: false, duracionS: 25 },
    entrada: { i: -20, tp: -6, lra: 4, thresh: -30, offset: 0 },
    lra: 7,
    salida: { tipo: 'linear', i: -16, tp: -2, lra: 4 },
    mp3: { kbps: 64, hz: 44100, canales: 1, duracionS: 25, bytes: 200_000, i: -16.1, tp: -2.2, lra: 4 },
    guion: null,
    avisos: [],
    errores: [],
    ...datos,
  })

  test('aEscucharConCuidado: la dinámica, el estéreo, el pico, la sonoridad, la diferencia entre versiones, la ganancia y la duración', () => {
    const pistas = [
      pista(1, 'comun', { salida: { tipo: 'dynamic', i: -16, tp: -1, lra: 4 } }),
      pista(1, 'ad', { master: { nombre: '1-ad.wav', canales: 2 }, entrada: { i: -27, tp: -0.05, lra: 4, thresh: -37 } }),
      pista(2, 'comun', { mp3: { kbps: 64, duracionS: 25, bytes: 1, i: -17.4, tp: -0.6, lra: 4 }, guion: { duracionGuionS: 80, lecturaS: 85 } }),
      pista(2, 'ad'),
    ]
    const c = aEscucharConCuidado(pistas)
    const texto = c.map((x) => `${x.id}: ${x.motivos.map((m) => m.texto).join(' / ')}`).join('\n')
    assert.deepEqual(c.map((x) => [x.id, x.motivos.map((m) => m.tipo)]), [
      ['01', ['dinamica']],
      ['01-ad', ['estereo', 'saturado', 'versiones']],
      ['02', ['pico', 'sonoridad', 'duracion']],
    ])
    assert.match(texto, /^01: loudnorm cayó a la normalización dinámica/m)
    assert.match(texto, /^01-ad: el máster era estéreo y se pasó a mono.* \/ el máster llega a -0,1 dBTP: puede venir saturado \/ llegó con -27,0 LUFS y su común con -20,0: 7,0 LU de diferencia/m)
    assert.doesNotMatch(texto, /^01-ad:.*muy bajo/m, 'se subió 11 dB: menos de GANANCIA_GRANDE_DB')
    assert.match(texto, /^02: el MP3 llega a -0,6 dBTP, por encima de -1.* \/ el MP3 suena a -17,4 LUFS.* \/ dura 0:25 y su texto se lee en unos 1:25: ¿es el máster de esta estación/m)
    assert.ok(!c.some((x) => x.id === '02-ad'), 'la 02-ad no tiene nada')

    // Un estéreo en parte en contrafase (VA-02): además del motivo del estéreo, el suyo.
    const fase = aEscucharConCuidado([pista(3, 'comun', { master: { nombre: '3.wav', canales: 2, caidaDb: 8.12 } }), pista(4, 'comun', { master: { nombre: '4.wav', canales: 2, caidaDb: 0 } })])
    assert.deepEqual(fase.map((x) => [x.id, x.motivos.map((m) => m.tipo)]), [['03', ['estereo', 'fase']], ['04', ['estereo']]])
    assert.match(fase[0].motivos[1].texto, /^al pasarlo a mono la mezcla quedó 8,1 dB por debajo del canal más fuerte: puede tener un canal con la fase invertida en parte/)
  })

  test('elegirMuestra: la más baja, la más alta, las de 80 kbps, un par por voz y el máster más bajo, de 6 a 8', () => {
    const pistas = []
    for (let n = 1; n <= 10; n++) {
      for (const v of ['comun', 'ad']) {
        pistas.push(pista(n, v, {
          voz: n <= 5 ? 'masculina' : 'femenina',
          kbps: n === 4 && v === 'comun' ? 80 : 64,
          mp3: { kbps: 64, duracionS: 25, bytes: 1, i: -16 - n / 100 - (v === 'ad' ? 0.001 : 0), tp: -2, lra: 4 },
          entrada: { i: -20 - (n === 7 && v === 'ad' ? 15 : 0), tp: -6, lra: 4, thresh: -30, offset: 0 },
        }))
      }
    }
    const m = elegirMuestra(pistas)
    assert.ok(m.length >= 6 && m.length <= 8, `${m.length}`)
    const motivos = Object.fromEntries(m.map((x) => [x.id, x.motivo]))
    assert.match(motivos['10-ad'], /la más baja/)
    // Elegida por dos motivos, los lleva a los dos.
    assert.equal(motivos['01'], 'la más alta (-16,0 LUFS); el par de la voz masculina: la común')
    assert.match(motivos['04'], /a 80 kbps/)
    assert.equal(motivos['01-ad'], 'el par de la voz masculina: la de audiodescripción')
    assert.equal(motivos['06'], 'el par de la voz femenina: la común')
    assert.match(motivos['07-ad'], /el máster más bajo \(se subió 19,0 dB\)/)
    // Con pocas pistas, todas.
    assert.equal(elegirMuestra([pista(1, 'comun'), pista(1, 'ad')]).length, 2)
  })

  test('informe: con errores no se codificó nada; sin ellos, el resumen, cómo se copia, el cuidado, la muestra y cada pista', () => {
    const base = {
      fecha: '26/11/2026 10:00 (hora de la PC)',
      masters: 'C:/masters',
      salida: 'C:/salida',
      manifiesto: 'C:/m/pistas.json',
      totalDelManifiesto: 35,
      guion: 'C:/g.txt',
      guionAd: null,
      solo: null,
      ffmpeg: 'ffmpeg version 9.1',
      soxr: true,
      avisos: ['sin --guion-ad: …'],
      sinMasters: [3],
      deAntes: [],
      segundos: 12,
    }
    const conError = informe({
      ...base,
      errores: ['la 02 tiene solo la versión común'],
      pistas: [pista(1, 'comun', { mp3: null, salida: null, entrada: null, errores: ['dura 0:10,0'] })],
      estaciones: [],
      codifico: false,
    })
    assert.match(conError, /No se codificó nada ni se escribió ninguna transcripción: hay 2 errores/)
    assert.match(conError, /- la 02 tiene solo la versión común/)
    assert.match(conError, /- 01 \(«1\.wav»\): dura 0:10,0/)
    assert.doesNotMatch(conError, /CÓMO SE COPIA/)

    const p1 = pista(1, 'comun', { voz: 'masculina' })
    const p2 = pista(1, 'ad', { voz: 'masculina' })
    const bien = informe({
      ...base,
      errores: [],
      pistas: [p1, p2],
      estaciones: [{ numero: 1, titulo: 'Estación 1', comun: p1, ad: p2, transcripciones: { comun: true, ad: false }, lista: false }],
      codifico: true,
    })
    for (const parte of [
      /^RESUMEN$/m,
      /- Pistas: 2 codificadas de 2 \(1 estación\)\./,
      /- Normalización: 2 lineales y 0 dinámicas\./,
      /- No está lista para copiar: 01 \(no hay guion de audiodescripción: sin --guion-ad no se escriben las NN-ad\.txt\)\. Abajo dice qué le falta\./,
      /- Sin másters en la carpeta \(siguen «sin grabar»\): 03\./,
      /^CÓMO SE COPIA A audioguias\//m,
      /3\. Copiar a mano a audioguias\/, de cada estación aprobada, sus cuatro archivos/,
      /^PARA ESCUCHAR CON MÁS CUIDADO \(0 pistas\)$/m,
      /^MUESTRA PARA EL PARLANTE DEL TELÉFONO \(2; especificación 12\.1\)$/m,
      /Estación 01 · «Estación 1» · no está lista: falta 01-ad\.txt/,
      /01-ad · con audiodescripción · voz: masculina · 64 kbps/,
      /Normalización: lineal \(LRA objetivo 7\) · ganancia \+4,0 dB/,
      /MP3: 64 kbps · 0:25 · 200\.000 bytes · -16,1 LUFS · pico -2,2 dBTP/,
    ]) assert.match(bien, parte)

    // Los archivos de corridas anteriores (VSP-02): con --solo, este informe pisó el de la tanda, y «copiá solo los de
    // esta lista» dejaba afuera las estaciones ya aprobadas; hay que volver a correr sin --solo.
    const conAntes = (solo) =>
      informe({
        ...base,
        solo,
        deAntes: ['01-ad.txt', '02.mp3', '02.txt'],
        errores: [],
        pistas: [p1, p2],
        estaciones: [{ numero: 1, titulo: 'Estación 1', comun: p1, ad: p2, transcripciones: { comun: true, ad: false }, lista: false }],
        codifico: true,
      })
    const conSolo = conAntes([1])
    assert.match(
      conSolo,
      /^- En la salida hay además 3 archivos de corridas anteriores \(01-ad\.txt, 02\.mp3, 02\.txt\): esta corrida \(--solo\) no los revisó, y el informe que los nombraba se reemplazó por este\. Para copiar la tanda entera, volvé a correr la herramienta sin --solo \(las estaciones que no cambiaron dan los mismos MP3, byte a byte\) y copiá lo que diga ese informe\.$/m,
    )
    assert.doesNotMatch(conSolo, /copiá solo los de esta lista/)
    assert.match(conAntes(null), /^- En la salida hay además 3 archivos de corridas anteriores \(01-ad\.txt, 02\.mp3, 02\.txt\): no son de esta corrida; copiá solo los de esta lista\.$/m)
  })

  test('sinInforme: qué quedó en la salida cuando el informe de esta corrida no se pudo escribir (VR-01)', () => {
    const ocupado = Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
    const s = join(tmpdir(), 'salida')
    const ruta = join(s, 'informe.txt').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const abierto = 'está abierto en otro programa que no deja escribirlo \\(un editor, la vista previa del Explorador, OneDrive mientras lo sube\\) o es de solo lectura'
    assert.match(
      sinInforme(s, 'anterior', ocupado),
      new RegExp(`^No pude escribir el informe de esta corrida, ${ruta}: ${abierto} \\(EBUSY\\)\\. El que quedó ahí es el de una corrida anterior, no el de esta: no le hagas caso \\(puede decir «lista para copiar» de otras estaciones\\)\\. Cerralo y volvé a correr la herramienta\\.$`),
    )
    assert.match(sinInforme(s, 'provisorio', { code: 'EPERM' }), /\(EPERM\)\. El que quedó ahí es el provisorio de esta corrida \(«CORRIDA EN CURSO»\), que no dice qué salió bien ni qué escuchar con cuidado\. Cerralo/)
    // Lo que no es un archivo abierto (informe.txt es una carpeta): sin el consejo de cerrarlo.
    assert.match(sinInforme(s, 'ninguno', { code: 'EISDIR' }), new RegExp(`^No pude escribir el informe de esta corrida, ${ruta} \\(EISDIR\\)\\. No quedó ningún informe\\. Revisá la carpeta y volvé a correr la herramienta\\.$`))
  })
})

describe('los argumentos y la guarda', () => {
  test('leerArgumentos: --masters obligatoria, la salida de siempre, --dir y DIR_AUDIOGUIAS, --solo', () => {
    assert.deepEqual(leerArgumentos([], {}), { ok: false, error: 'falta --masters con la carpeta de los WAV' })
    const r = leerArgumentos(['--masters', 'm', '--solo', '07,8', '--guion', 'g.txt'], {})
    assert.equal(r.ok, true)
    assert.equal(r.salida, SALIDA_DE_SIEMPRE)
    assert.equal(r.dir, DIR_DEL_REPO)
    assert.deepEqual(r.solo, [7, 8])
    assert.equal(r.guionAd, null)
    assert.equal(leerArgumentos(['--masters', 'm'], { DIR_AUDIOGUIAS: 'otra' }).dir, join(RAIZ, 'otra'))
    assert.match(leerArgumentos(['--masters', 'm', '--kbps', '80'], {}).error, /no conozco la opción --kbps/)
    assert.match(leerArgumentos(['--masters', '--salida', 'x'], {}).error, /--masters lleva un valor/)
    assert.equal(leerArgumentos(['--ayuda'], {}).ayuda, true)
  })

  test('nunca escribe en audioguias/ del repo, en la carpeta de --dir ni en la de los másters (y no deja nada)', () => {
    const antes = readdirSync(DIR_DEL_REPO).sort()
    const masters = join(temporal(), 'no-existe')
    const r = correr(HERRAMIENTA, ['--masters', masters, '--salida', DIR_DEL_REPO])
    assert.equal(r.status, 1, r.stderr)
    assert.match(r.stderr, /No escribo en .*audioguias \(ni adentro\): es la carpeta de la audioguía/)
    const adentro = correr(HERRAMIENTA, ['--masters', masters, '--salida', join(DIR_DEL_REPO, 'mp3')])
    assert.equal(adentro.status, 1, adentro.stderr)
    assert.deepEqual(readdirSync(DIR_DEL_REPO).sort(), antes)

    const dir = temporal()
    writeFileSync(join(dir, 'pistas.json'), JSON.stringify(MANIFIESTO))
    const conDir = correr(HERRAMIENTA, ['--masters', masters, '--dir', dir, '--salida', join(dir, 'salida')])
    assert.equal(conDir.status, 1)
    assert.match(conDir.stderr, /No escribo en/)
    assert.ok(!existsSync(join(dir, 'salida')))

    const wavs = temporal()
    const enMasters = correr(HERRAMIENTA, ['--masters', wavs, '--dir', dir, '--salida', wavs])
    assert.equal(enMasters.status, 1)
    assert.match(enMasters.stderr, /La salida no puede ser la carpeta de los másters/)
    assert.deepEqual(readdirSync(wavs), [])
  })

  test('sin ffmpeg: dice cómo instalarlo y sale con 1', () => {
    const dir = temporal()
    writeFileSync(join(dir, 'pistas.json'), JSON.stringify(MANIFIESTO))
    const r = correr(HERRAMIENTA, ['--masters', dir, '--dir', dir, '--salida', join(temporal(), 's')], {
      FFMPEG_PATH: join(dir, 'no-hay-ffmpeg.exe'),
      FFPROBE_PATH: join(dir, 'no-hay-ffprobe.exe'),
    })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /No encuentro ffmpeg\. Instalalo con «winget install --id Gyan\.FFmpeg --scope user»/)
  })
})

// ——— Con ffmpeg, de punta a punta ———

const herramientas = buscarFfmpeg(process.env)
const sinFfmpeg = herramientas.falta ? `sin ${herramientas.falta}` : false

/**
 * Un máster sintético: un tono con armónicos, sílabas y pausas, y ruido rosa debajo. Con `fase`, un estéreo con el canal
 * derecho en contrafase: 'exacta' (R = -L), 'casi' (R = -0,97 L) o un número de muestras de retardo del derecho,
 * invertido (dos micrófonos desfasados: con 29, la mezcla a mono pierde unos 8 dB).
 */
function armarWav(ruta, { segundos = 22, hz = 48000, formato = 'pcm_s24le', canales = 1, nivelDb = -14, f0 = 170, mp3 = false, fase = null } = {}) {
  const voz = `aevalsrc='0.5*sin(2*PI*${f0}*t+2*sin(2*PI*5*t))+0.25*sin(4*PI*${f0}*t)':s=${hz}:d=${segundos}`
  const ruido = `anoisesrc=color=pink:sample_rate=${hz}:amplitude=0.2:duration=${segundos}:seed=${f0}`
  let filtro = `[0][1]amix=inputs=2:normalize=0,tremolo=f=4.5:d=0.8,volume=${nivelDb}dB`
  if (fase === 'exacta') filtro += ',pan=stereo|c0=c0|c1=-1*c0'
  else if (fase === 'casi') filtro += ',pan=stereo|c0=c0|c1=-0.97*c0'
  else if (typeof fase === 'number') filtro += `,asplit[x][y];[y]adelay=delays=${fase}S,volume=-1[z];[x][z]join=inputs=2:channel_layout=stereo`
  const codec = mp3 ? ['-c:a', 'libmp3lame', '-b:a', '128k', '-f', 'wav'] : ['-c:a', formato]
  const r = spawnSync(
    herramientas.ffmpeg,
    ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', voz, '-f', 'lavfi', '-i', ruido, '-filter_complex', filtro, ...(fase === null ? ['-ac', String(canales)] : []), '-ar', String(hz), ...codec, ruta],
    { encoding: 'utf8' },
  )
  assert.equal(r.status, 0, r.stderr)
}

// El salteo va en cada prueba y no en la suite: así el resumen las cuenta en «skipped» (un verde con skipped mayor que 0
// no probó la herramienta de verdad, como las pruebas con base sin la base).
describe('de punta a punta, con ffmpeg', () => {
  const raiz = sinFfmpeg ? null : temporal('audioguia-mp3-e2e-')
  const dir = raiz && join(raiz, 'manifiesto')
  const masters = raiz && join(raiz, 'masters')
  const salida = raiz && join(raiz, 'salida')
  const guion = raiz && join(raiz, 'guion.txt')
  const guionAd = raiz && join(raiz, 'guion-ad.txt')
  const WAVS = {
    '01-bienvenida.wav': { canales: 2, segundos: 23 }, // estéreo
    '01-bienvenida-ad.wav': { segundos: 21, f0: 130 },
    '02-empecemos-desde-cero.wav': { hz: 44100, formato: 'pcm_s16le', segundos: 24 }, // 44,1 kHz y 16 bits, a 80 kbps
    '02-empecemos-desde-cero-AD.WAV': { segundos: 25, f0: 140 },
    '03-despedida.wav': { segundos: 22 },
    '03-despedida-ad.wav': { segundos: 22, nivelDb: -45, f0: 125 }, // muy bajo
  }
  let r
  let texto

  test('arma los másters, el manifiesto y los guiones', { skip: sinFfmpeg }, (t) => {
    mkdirSync(dir, { recursive: true })
    mkdirSync(masters, { recursive: true })
    writeFileSync(join(dir, 'pistas.json'), JSON.stringify(MANIFIESTO))
    writeFileSync(guion, guionDeJuguete(''))
    writeFileSync(guionAd, guionDeJuguete(', con audiodescripción'))
    for (const [nombre, opciones] of Object.entries(WAVS)) armarWav(join(masters, nombre), opciones)
    writeFileSync(join(masters, 'notas.txt'), 'no es un máster')
    t.diagnostic(`ffmpeg: ${herramientas.version}${herramientas.soxr ? ', con soxr' : ''}`)
  })

  test('codifica las seis, con sus transcripciones, y sale con 0', { skip: sinFfmpeg }, () => {
    r = correr(HERRAMIENTA, ['--masters', masters, '--salida', salida, '--dir', dir, '--guion', guion, '--guion-ad', guionAd])
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`)
    assert.match(r.stdout, /6 de 6 MP3 en .* e informe\.txt; 3 estaciones listas para copiar; 0 errores/)
    assert.deepEqual(
      readdirSync(salida).sort(),
      ['01-ad.mp3', '01-ad.txt', '01.mp3', '01.txt', '02-ad.mp3', '02-ad.txt', '02.mp3', '02.txt', '03-ad.mp3', '03-ad.txt', '03.mp3', '03.txt', 'informe.txt'],
    )
    texto = readFileSync(join(salida, 'informe.txt'), 'utf8')
  })

  test('los MP3 pasan el validador del sitio con el bitrate declarado, sin etiquetas, a -16 LUFS', { skip: sinFfmpeg }, () => {
    for (const id of ['01', '01-ad', '02', '02-ad', '03', '03-ad']) {
      const m = leerMp3DeArchivo(join(salida, `${id}.mp3`))
      assert.deepEqual([m.kbps, m.hz, m.canales], [id === '02' ? 80 : 64, 44100, 1], id)
      assert.ok(m.duracionS >= 21 && m.duracionS <= 25, `${id}: ${m.duracionS} s`)
      const bytes = readFileSync(join(salida, `${id}.mp3`))
      assert.notEqual(bytes.subarray(0, 3).toString('latin1'), 'ID3', `${id}: sin ID3v2`)
      assert.notEqual(bytes.subarray(-128, -125).toString('latin1'), 'TAG', `${id}: sin ID3v1`)
      const e = spawnSync(herramientas.ffmpeg, argumentosEbur128(join(salida, `${id}.mp3`)), { encoding: 'utf8' })
      const medido = leerEbur128(e.stderr)
      assert.ok(Math.abs(medido.i + 16) <= 1, `${id}: ${medido.i} LUFS`)
    }
  })

  test('las transcripciones, byte a byte las de tools/audioguia-guiones.mjs', { skip: sinFfmpeg }, () => {
    const comunes = join(raiz, 'guiones')
    assert.equal(correr(GUIONES, ['--guion', guion, '--salida', comunes, '--dir', dir]).status, 0)
    assert.equal(correr(GUIONES, ['--guion', guionAd, '--salida', comunes, '--dir', dir, '--ad']).status, 0)
    for (const archivo of ['01.txt', '02.txt', '03.txt', '01-ad.txt', '02-ad.txt', '03-ad.txt']) {
      assert.ok(readFileSync(join(salida, archivo)).equals(readFileSync(join(comunes, archivo))), archivo)
    }
  })

  test('el informe: el estéreo, los 16 bits, el máster muy bajo, los 80 kbps, la muestra por voz y la lista para copiar', { skip: sinFfmpeg }, () => {
    for (const parte of [
      /- Pistas: 6 codificadas de 6 \(3 estaciones\)\./,
      /- Errores: 0\. Avisos: \d+\./,
      // Los másters de juguete son tonos parejos (LRA 0,00) con el pico lejos: la lineal tiene que entrar en las seis.
      /- Normalización: 6 lineales y 0 dinámicas\./,
      /- Lista para copiar: 3 estaciones con sus cuatro archivos de esta corrida \(01, 02, 03\)\./,
      /^Por motivo: .*1 que eran estéreo y se pasaron a mono; 2 con el máster muy bajo \(se subieron 12 dB o más\)/m,
      /^- 01:\n {4}· el máster era estéreo y se pasó a mono/m,
      /^- 03-ad:(\n {4}· .*)*\n {4}· el máster vino muy bajo \(-\d+,\d LUFS\): se subió \d+,\d dB/m,
      /^ {4}· llegó con -\d+,\d LUFS y su común con -\d+,\d: \d+,\d LU de diferencia/m,
      /^- 02: a 80 kbps \(mucha música\)/m,
      /el par de la voz masculina: la común/,
      /el par de la voz femenina: la de audiodescripción/,
      /Estación 02 · «Empecemos desde cero» · lista para copiar/,
      /02 · común · voz: femenina · 80 kbps/,
      /Máster: «02-empecemos-desde-cero\.wav» · 44,1 kHz · 16 bits · mono · 0:24,0/,
      /Aviso: es de 16 bits: la ficha pide 24 \(se codifica igual\)/,
      /Máster: «01-bienvenida\.wav» · 48 kHz · 24 bits · estéreo/,
      /Guion: estimada en el guion, 0:25; leída a ~150 palabras por minuto/,
      /ffmpeg: ffmpeg version .* \(remuestreo: /,
    ]) assert.match(texto, parte)
    assert.doesNotMatch(texto, /AVISOS GENERALES[\s\S]*sin --guion/, 'con los dos guiones no avisa que faltan')
  })

  test('con --solo da los mismos MP3 (byte a byte: +bitexact) y no toca nada más', { skip: sinFfmpeg }, () => {
    const otra = join(raiz, 'solo')
    const s = correr(HERRAMIENTA, ['--masters', masters, '--salida', otra, '--dir', dir, '--solo', '02'])
    assert.equal(s.status, 0, s.stderr)
    assert.deepEqual(readdirSync(otra).sort(), ['02-ad.mp3', '02.mp3', 'informe.txt'])
    for (const id of ['02', '02-ad']) assert.ok(readFileSync(join(otra, `${id}.mp3`)).equals(readFileSync(join(salida, `${id}.mp3`))), id)
    const informeSolo = readFileSync(join(otra, 'informe.txt'), 'utf8')
    assert.match(informeSolo, /sin --guion: no se escribieron las transcripciones comunes/)
    assert.match(informeSolo, /- No está lista para copiar: 02 /)
    assert.match(informeSolo, /Estación 02 · «Empecemos desde cero» · no está lista: faltan 02\.txt, 02-ad\.txt/)
  })

  test('la salida, copiada con su manifiesto, la carga cargarPistas sin saltear ninguna estación', { skip: sinFfmpeg }, () => {
    const copia = temporal('audioguia-mp3-copia-')
    copyFileSync(join(dir, 'pistas.json'), join(copia, 'pistas.json'))
    for (const n of readdirSync(salida).filter((x) => /^\d{2}(-ad)?\.(mp3|txt)$/.test(x))) copyFileSync(join(salida, n), join(copia, n))
    const log = []
    const c = cargarPistas(copia, { log: (...a) => log.push(a) })
    assert.deepEqual(c.problemas, [])
    assert.deepEqual(c.sinGrabar, [])
    assert.equal(c.estaciones.size, 6)
    assert.equal(c.estaciones.get('02').kbps, 80)
    assert.deepEqual(c.estaciones.get('01-ad').parrafos, ['¡Bienvenidas y bienvenidos al MuPa, con audiodescripción!', 'Un segundo párrafo con [Música] entre corchetes.'])
    assert.deepEqual(log.filter(([nivel]) => nivel === 'error'), [])
  })

  /** Una carpeta de másters con los de WAVS, menos `sacar` y más `sumar` ({ nombre: opciones de armarWav }). */
  function mastersCon({ sacar = [], sumar = {} } = {}) {
    const m = temporal('audioguia-mp3-mal-')
    for (const nombre of Object.keys(WAVS)) if (!sacar.includes(nombre)) copyFileSync(join(masters, nombre), join(m, nombre))
    for (const [nombre, opciones] of Object.entries(sumar)) armarWav(join(m, nombre), opciones)
    return m
  }

  for (const [caso, preparar, mensaje] of [
    ['un par incompleto', () => mastersCon({ sacar: ['02-empecemos-desde-cero-AD.WAV'] }), /la 02 tiene solo la versión común/],
    ['un nombre que no sigue la regla', () => mastersCon({ sumar: { '2-otro.wav': {} } }), /«2-otro\.wav»: el nombre tiene que empezar con el número/],
    ['un WAV con un MP3 adentro', () => mastersCon({ sacar: ['03-despedida.wav'], sumar: { '03-despedida.wav': { mp3: true } } }), /03 \(«03-despedida\.wav»\): adentro no hay audio PCM sin compresión: es mp3/],
    ['un máster muy corto', () => mastersCon({ sacar: ['03-despedida-ad.wav'], sumar: { '03-despedida-ad.wav': { segundos: 10 } } }), /03-ad \(«03-despedida-ad\.wav»\): dura 0:10,0/],
    // VA-01: antes se codificaba la mitad, con «Ninguna» para escuchar con cuidado.
    [
      'un WAV cortado a la mitad',
      () => {
        const m = mastersCon({ sacar: ['03-despedida.wav'], sumar: { '03-despedida.wav': { segundos: 60 } } })
        const ruta = join(m, '03-despedida.wav')
        truncateSync(ruta, Math.floor(statSync(ruta).size / 2))
        return m
      },
      /03 \(«03-despedida\.wav»\): está cortado: el encabezado del WAV dice 1:00,0 y el archivo trae 0:30,0 \(una copia o una descarga que no terminó\): pedí el archivo otra vez/,
    ],
    // VA-02: antes, «está en silencio (o casi)» (o se subían 40 dB lo que quedaba de la resta).
    [
      'un estéreo en contrafase',
      () => mastersCon({ sacar: ['01-bienvenida.wav'], sumar: { '01-bienvenida.wav': { segundos: 23, fase: 'exacta' } } }),
      /01 \(«01-bienvenida\.wav»\): los dos canales están en contrafase: al pasarlo a mono se restan y la mezcla se anula casi por completo/,
    ],
    [
      'un estéreo casi en contrafase',
      () => mastersCon({ sacar: ['01-bienvenida.wav'], sumar: { '01-bienvenida.wav': { segundos: 23, fase: 'casi' } } }),
      /01 \(«01-bienvenida\.wav»\): los dos canales están en contrafase: al pasarlo a mono se restan y la mezcla queda 3\d,\d dB por debajo del canal más fuerte/,
    ],
  ]) {
    test(`con ${caso}: no escribe ningún MP3 ni ninguna transcripción, deja el informe y sale con 1`, { skip: sinFfmpeg }, () => {
      const m = preparar()
      const s = join(raiz, `mal-${caso.replace(/\W+/g, '-')}`)
      const c = correr(HERRAMIENTA, ['--masters', m, '--salida', s, '--dir', dir, '--guion', guion])
      assert.equal(c.status, 1, c.stdout)
      assert.match(c.stderr, /Hay errores: no codifiqué nada ni escribí ninguna transcripción/)
      assert.deepEqual(readdirSync(s), ['informe.txt'])
      const inf = readFileSync(join(s, 'informe.txt'), 'utf8')
      assert.match(inf, /No se codificó nada ni se escribió ninguna transcripción/)
      assert.match(inf, mensaje)
    })
  }

  test('con un .docx como guion: el error con el consejo, sin codificar nada', { skip: sinFfmpeg }, () => {
    const s = join(raiz, 'mal-docx')
    const c = correr(HERRAMIENTA, ['--masters', masters, '--salida', s, '--dir', dir, '--guion', join(raiz, 'guion.docx')])
    assert.equal(c.status, 1)
    assert.match(c.stderr, /el guion común es un \.docx: exportalo como texto \(en Google Docs, Archivo > Descargar > Texto sin formato \(\.txt\)\)/)
    assert.deepEqual(readdirSync(s), ['informe.txt'])
  })

  /** Las otras pistas de una corrida, byte a byte las de la corrida de siempre. */
  const igualesALasDeSiempre = (s, ids) => {
    for (const id of ids) assert.ok(readFileSync(join(s, `${id}.mp3`)).equals(readFileSync(join(salida, `${id}.mp3`))), id)
  }

  test('un estéreo en parte en contrafase se codifica, con un aviso y para escuchar con cuidado; los «._» de una Mac se ignoran (VA-02, VA-04)', { skip: sinFfmpeg }, () => {
    const m = mastersCon({ sacar: ['01-bienvenida.wav'], sumar: { '01-bienvenida.wav': { segundos: 23, fase: 29 } } })
    // Los «._» de AppleDouble: 4 kB con su firma, al lado de cada archivo copiado desde una Mac.
    const apple = Buffer.alloc(4096)
    apple.writeUInt32BE(0x00051607, 0)
    for (const n of ['._01-bienvenida.wav', '._02-empecemos-desde-cero.wav']) writeFileSync(join(m, n), apple)
    const s = join(raiz, 'fase-y-mac')
    const c = correr(HERRAMIENTA, ['--masters', m, '--salida', s, '--dir', dir, '--guion', guion, '--guion-ad', guionAd])
    assert.equal(c.status, 0, `${c.stdout}\n${c.stderr}`)
    const inf = readFileSync(join(s, 'informe.txt'), 'utf8')
    assert.match(inf, /^- en la carpeta de los másters hay 2 archivos ocultos que empiezan con «\._» \(«\._01-bienvenida\.wav», «\._02-empecemos-desde-cero\.wav»\): los deja una Mac al copiar a un pendrive y no son audio; se ignoran$/m)
    assert.match(inf, /^ {4}Canales \(RMS\): izquierdo -\d+,\d dB · derecho -\d+,\d dB · la mezcla a mono -\d+,\d dB \([78],\d dB por debajo del más fuerte\)$/m)
    assert.match(inf, /^ {4}Aviso: al pasarlo a mono la mezcla queda [78],\d dB por debajo del canal más fuerte/m)
    assert.match(inf, /^Por motivo: .*1 con los canales en parte en contrafase/m)
    assert.match(inf, /- Lista para copiar: 3 estaciones/)
    igualesALasDeSiempre(s, ['01-ad', '02', '02-ad', '03', '03-ad'])
    // El estéreo con la voz al centro de la corrida de siempre: la mezcla no pierde nada y no hay aviso de fase.
    assert.match(texto, /^ {4}Canales \(RMS\): izquierdo (-\d+,\d) dB · derecho \1 dB · la mezcla a mono \1 dB \(0,0 dB por debajo del más fuerte\)$/m)
    assert.doesNotMatch(texto, /contrafase/)
  })

  test('con un MP3 de la salida abierto en otro programa: esa pista da error y la corrida sigue, sin caerse, con el informe nuevo (VMC-02)', { skip: sinFfmpeg || (process.platform !== 'win32' && 'el open exclusivo es de Windows') }, () => {
    const s = join(raiz, 'abierto')
    mkdirSync(s, { recursive: true })
    for (const n of readdirSync(salida)) copyFileSync(join(salida, n), join(s, n))
    const viejo = readFileSync(join(s, 'informe.txt'), 'utf8')
    // 0x10000000 es UV_FS_O_EXLOCK de libuv: abierto sin compartir nada, como un reproductor que no comparte el borrado
    // (renombrar encima da EPERM, borrarlo da EBUSY). Antes, el borrado del catch tiraba y la herramienta se caía.
    const fd = openSync(join(s, '01.mp3'), 0x10000000 | constants.O_RDONLY)
    let c
    try {
      c = correr(HERRAMIENTA, ['--masters', masters, '--salida', s, '--dir', dir, '--guion', guion, '--guion-ad', guionAd])
    } finally {
      closeSync(fd)
    }
    assert.equal(c.status, 1, c.stdout)
    assert.doesNotMatch(c.stderr, /\n\s+at /, `sin el stack de una excepción:\n${c.stderr}`)
    assert.match(c.stderr, /5 de 6 MP3 en .* e informe\.txt; 2 estaciones listas para copiar; 1 error/)
    assert.ok(!readdirSync(s).some((n) => n.endsWith('.parcial')), readdirSync(s).join(', '))
    const inf = readFileSync(join(s, 'informe.txt'), 'utf8')
    assert.notEqual(inf, viejo)
    assert.match(inf, /^- 01 \(«01-bienvenida\.wav»\): no pude reemplazar 01\.mp3: está abierto en otro programa \(un reproductor, el Explorador, OneDrive\) o es de solo lectura; cerralo y volvé a correr la herramienta$/m)
    assert.match(inf, /- Lista para copiar: 2 estaciones con sus cuatro archivos de esta corrida \(02, 03\)\./)
    assert.match(inf, /- En la salida hay además 3 archivos de corridas anteriores \(01-ad\.txt, 01\.mp3, 01\.txt\)/)
    igualesALasDeSiempre(s, ['01', '01-ad', '02', '02-ad', '03', '03-ad'])
  })

  // VR-01: informe.txt abierto en un programa que no comparte la escritura (Word, la vista previa del Explorador, OneDrive
  // mientras lo sube). Antes la corrida salía con 0, la última línea decía «… e informe.txt» y en la salida quedaba el
  // informe de la corrida anterior, que puede decir «lista para copiar» de otras estaciones.
  const soloEnWindows = sinFfmpeg || (process.platform !== 'win32' && 'el open exclusivo es de Windows')
  /** Abre un archivo sin compartir nada (UV_FS_O_EXLOCK de libuv), como en la prueba de VMC-02. */
  const tomar = (ruta) => openSync(ruta, 0x10000000 | constants.O_RDONLY)

  test('con informe.txt abierto en otro programa: sale con 1, dice que el que quedó es el de una corrida anterior y la última línea no lo nombra (VR-01)', { skip: soloEnWindows }, () => {
    const s = join(raiz, 'informe-abierto')
    mkdirSync(s, { recursive: true })
    for (const n of readdirSync(salida)) copyFileSync(join(salida, n), join(s, n))
    const viejo = readFileSync(join(s, 'informe.txt'))
    const fd = tomar(join(s, 'informe.txt'))
    let c
    try {
      c = correr(HERRAMIENTA, ['--masters', masters, '--salida', s, '--dir', dir, '--solo', '02'])
    } finally {
      closeSync(fd)
    }
    assert.equal(c.status, 1, `${c.stdout}\n${c.stderr}`)
    assert.equal(c.stdout, '')
    assert.doesNotMatch(c.stderr, /\n\s+at /, `sin el stack de una excepción:\n${c.stderr}`)
    assert.match(
      c.stderr,
      /^No pude escribir el informe de esta corrida, .*informe\.txt: está abierto en otro programa que no deja escribirlo .* \(EBUSY\)\. El que quedó ahí es el de una corrida anterior, no el de esta: no le hagas caso/m,
    )
    assert.match(c.stderr, /^2 de 2 MP3 en .*, sin el informe de esta corrida \(no lo pude escribir\): no copies nada a audioguias\/ hasta volver a correrla; 1 error, \d+ avisos?\.$/m)
    assert.doesNotMatch(c.stderr, / e informe\.txt;/)
    assert.ok(readFileSync(join(s, 'informe.txt')).equals(viejo), 'el informe sigue siendo el de antes: estaba tomado')
    assert.ok(!readdirSync(s).some((n) => n.endsWith('.parcial')), readdirSync(s).join(', '))
    igualesALasDeSiempre(s, ['02', '02-ad'])
  })

  test('con informe.txt abierto y un error antes de codificar: los errores van a la consola, sin mandar a buscarlos en el informe (VR-01)', { skip: soloEnWindows }, () => {
    const m = mastersCon({ sacar: ['02-empecemos-desde-cero-AD.WAV'] })
    const s = join(raiz, 'informe-abierto-con-errores')
    mkdirSync(s, { recursive: true })
    writeFileSync(join(s, 'informe.txt'), 'INFORME DE UNA CORRIDA ANTERIOR: lista para copiar 01, 02\n')
    const fd = tomar(join(s, 'informe.txt'))
    let c
    try {
      c = correr(HERRAMIENTA, ['--masters', m, '--salida', s, '--dir', dir])
    } finally {
      closeSync(fd)
    }
    assert.equal(c.status, 1, c.stdout)
    assert.match(c.stderr, /^error: .*la 02 tiene solo la versión común/m)
    assert.match(c.stderr, /^No pude escribir el informe de esta corrida, .*\(EBUSY\)\. El que quedó ahí es el de una corrida anterior/m)
    assert.match(c.stderr, /Hay errores: no codifiqué nada ni escribí ninguna transcripción\. Son los de arriba: el informe no se pudo escribir\.\s*$/)
    assert.doesNotMatch(c.stderr, /El detalle, en/)
    assert.equal(readFileSync(join(s, 'informe.txt'), 'utf8'), 'INFORME DE UNA CORRIDA ANTERIOR: lista para copiar 01, 02\n')
    assert.deepEqual(readdirSync(s), ['informe.txt'])
  })

  test('con informe.txt tomado un momento (OneDrive, el antivirus): lo reintenta, lo escribe y sale con 0 (VR-01)', { skip: soloEnWindows }, async () => {
    const s = join(raiz, 'informe-un-momento')
    mkdirSync(s, { recursive: true })
    const ruta = join(s, 'informe.txt')
    // Se toma en cuanto está el provisorio y se suelta 200 ms después de que aparecen los dos MP3: el informe del final lo
    // encuentra tomado (se escribe enseguida, sin pasar por un temporizador) y lo tiene que reintentar.
    let fd = null
    let soltar = null
    const vigia = setInterval(() => {
      if (fd === null && soltar === null && existsSync(ruta) && readFileSync(ruta, 'utf8').includes('CORRIDA EN CURSO')) fd = tomar(ruta)
      if (fd !== null && soltar === null && existsSync(join(s, '02.mp3')) && existsSync(join(s, '02-ad.mp3'))) {
        soltar = setTimeout(() => {
          closeSync(fd)
          fd = null
        }, 200)
      }
    }, 10)
    const lineas = []
    const [error, log] = [console.error, console.log]
    console.error = console.log = (...a) => lineas.push(a.join(' '))
    let codigo
    try {
      codigo = await principal(['--masters', masters, '--salida', s, '--dir', dir, '--solo', '02'], entorno())
    } finally {
      clearInterval(vigia)
      clearTimeout(soltar)
      if (fd !== null) closeSync(fd)
      console.error = error
      console.log = log
    }
    assert.ok(soltar !== null, `no llegó a tomarlo:\n${lineas.join('\n')}`)
    assert.equal(codigo, 0, lineas.join('\n'))
    assert.ok(!lineas.some((l) => l.startsWith('No pude escribir el informe')), lineas.join('\n'))
    assert.match(lineas.at(-1), /^2 de 2 MP3 en .* e informe\.txt; 0 estaciones listas para copiar; 0 errores/)
    assert.match(readFileSync(ruta, 'utf8'), /^- Pistas: 2 codificadas de 2 \(1 estación\)\.$/m)
  })

  test('Ctrl+C mientras codifica: termina los ffmpeg, borra los .parcial sin caerse, deja el informe de la interrupción y no toca el MP3 de antes (VMC-01)', { skip: sinFfmpeg, timeout: 240_000 }, async () => {
    // Másters largos, así la codificación dura lo suficiente para cortarla al ver el primer .parcial.
    const m = temporal('audioguia-mp3-ctrlc-')
    for (const [n, f0] of [['01-largo.wav', 170], ['01-largo-ad.wav', 130], ['02-largo.wav', 150], ['02-largo-ad.wav', 140]]) armarWav(join(m, n), { segundos: 150, f0 })
    const s = join(raiz, 'ctrlc')
    mkdirSync(s, { recursive: true })
    writeFileSync(join(s, 'informe.txt'), 'INFORME DE UNA CORRIDA ANTERIOR: lista para copiar 01, 02\n')
    writeFileSync(join(s, '01.mp3'), 'el 01.mp3 de una corrida anterior')
    // El SIGINT, de un EventEmitter propio: así se prueba el manejador sin mandarle una señal a este proceso.
    const senales = new EventEmitter()
    const lineas = []
    const original = console.error
    console.error = (...a) => lineas.push(a.join(' '))
    let mandado = false
    const vigia = setInterval(() => {
      if (!mandado && readdirSync(s).some((n) => n.endsWith('.parcial'))) {
        mandado = true
        senales.emit('SIGINT')
      }
    }, 10)
    let codigo
    try {
      codigo = await principal(['--masters', m, '--salida', s, '--dir', dir], entorno(), { senales })
    } finally {
      clearInterval(vigia)
      console.error = original
    }
    assert.ok(mandado, `no llegó a codificar:\n${lineas.join('\n')}`)
    assert.equal(codigo, 130, lineas.join('\n'))
    assert.deepEqual(readdirSync(s).sort(), ['01.mp3', 'informe.txt'])
    assert.equal(readFileSync(join(s, '01.mp3'), 'utf8'), 'el 01.mp3 de una corrida anterior')
    assert.match(readFileSync(join(s, 'informe.txt'), 'utf8'), /^CORRIDA INTERRUMPIDA con Ctrl\+C: los MP3 de esta carpeta NO están revisados/m)
    assert.equal(lineas.at(-1), 'Interrumpido: borré los MP3 a medio escribir.')
    assert.equal(senales.listenerCount('SIGINT'), 0)
  })
})

test('ffmpeg para las pruebas de punta a punta', (t) => {
  if (sinFfmpeg) t.diagnostic(`AVISO audioguia-mp3: ${sinFfmpeg}: las pruebas de punta a punta se saltean (${'winget install --id Gyan.FFmpeg --scope user'})`)
})
