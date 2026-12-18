// Codifica los másters de la audioguía (WAV) en los MP3 que sirve el sitio y corta sus transcripciones
// (especificación de las audioguías, versión 2, secciones 1.1 a 1.4, 7, 12 y 12.1), sin dependencias de npm: ffmpeg y
// ffprobe por child_process, siempre con un arreglo de argumentos (nunca un shell: la ruta del repo tiene un espacio y
// los nombres de los másters pueden traer acentos).
//
//   node tools/audioguia-mp3.mjs --masters <carpeta de los WAV> [--salida <carpeta>] [--solo 07,08]
//                                [--guion <txt común>] [--guion-ad <txt de audiodescripción>] [--dir <carpeta del manifiesto>]
//
// La salida de siempre es tools/salida/audioguias/mp3 (no se versiona: .gitignore ignora tools/salida/). Ahí se
// escuchan las pistas, y las aprobadas se copian A MANO a audioguias/ con sus cuatro archivos por estación (NN.mp3,
// NN-ad.mp3, NN.txt y NN-ad.txt; los pasos, en informe.txt y en docs/operacion.md 8 bis). La herramienta NUNCA escribe en
// audioguias/ (ni en DIR_AUDIOGUIAS, ni en la carpeta de --dir: carpetaProhibida de tools/audioguia-guiones.mjs, con el
// mismo límite con las rutas UNC, GV-02): una estación con uno a tres de sus cuatro archivos es un error para
// server/audioguia/pistas.js, que la saltea entera. La salida tampoco puede ser la carpeta de los másters.
//
// Opciones:
//   --masters <carpeta>  los WAV de quienes graban (obligatoria). Se leen solo los .wav de esa carpeta (sin entrar en las
//                        de adentro); lo demás se ignora, con un aviso si parece audio (un .mp3 o un .m4a en vez del WAV).
//   --salida <carpeta>   dónde escribe (se crea si no está; por defecto tools/salida/audioguias/mp3).
//   --solo 07,08         solo esas estaciones (las dos versiones de cada una). Un número sin másters es un error.
//   --guion <archivo>    el guion común exportado como texto (de Google Docs, Archivo > Descargar > Texto sin formato):
//                        escribe NN.txt de las estaciones que se codificaron. Un .docx no (abajo).
//   --guion-ad <archivo> lo mismo con el guion de la audiodescripción: NN-ad.txt. Hoy no hay: la herramienta anda sin él.
//   --dir <carpeta>      la del manifiesto, pistas.json (por defecto DIR_AUDIOGUIAS o <repo>/audioguias). Solo lo lee.
//   --ayuda              esto.
// FFMPEG_PATH y FFPROBE_PATH, si ffmpeg no está en el PATH (sin FFPROBE_PATH se busca ffprobe al lado de FFMPEG_PATH).
//
// Los másters. El número, las dos cifras del principio del nombre seguidas de «-» o del final («07.wav»,
// «07-el-origen-de-los-dinosaurios.wav»); la versión con audiodescripción, el nombre sin la extensión terminado en «-ad»
// («07-ad.wav», «07-el-origen-AD.WAV»). Un desvío a propósito de 12.1: su expresión, ^(\d{2})-.*?(-ad)?\.wav$, toma
// «07-ad.wav» como la versión COMÚN (el guion de después del número se come el de «-ad»). Errores: un .wav que no sigue
// la regla, uno con la extensión dos veces («07-titulo-ad.wav.wav», de renombrarlo con el Explorador, que oculta las
// extensiones: el error dice cómo queda), un número que no está en el manifiesto, dos másters para la misma pista y una
// estación con una sola de sus dos versiones (las dos van juntas, 12). Los «._07-….wav» que deja una Mac al copiar a un
// pendrive (AppleDouble: no son audio) se ignoran, con un aviso. Cada máster, con ffprobe: un solo flujo de audio PCM
// sin compresión (pcm_s16le, s24le, s32le, f32le, f64le…: un WAV con un MP3 adentro, de 8 bits, en a-law o que no se
// puede leer es un error, la ficha 12 pide WAV sin compresión de más); mono, o estéreo con un aviso (se pasa a mono con
// la mitad de cada canal: la voz al centro); de 44,1 o 48 kHz (más, con un aviso; menos, error); de 24 bits o más (16,
// con un aviso); y que dé un MP3 de 20 s a 5 minutos (los topes de server/audioguia/mp3.js). Además, sin ffprobe: un WAV
// cortado (el bloque «data» declara más de lo que trae el archivo: una copia o una descarga que no terminó; ffprobe
// estima la duración por el tamaño y no lo dice) es un error; y de un estéreo se mide con astats el RMS de cada canal y
// el de su mezcla a mono: si la mezcla queda más de 9 dB por debajo del canal más fuerte, los canales están en
// contrafase (al mezclarlos se restan) y es un error; de 7 a 9, un aviso (con la voz al centro da 0, con un solo canal 6).
//
// TODO se valida antes de codificar nada: los nombres, cada máster, el manifiesto (validarManifiesto), los guiones
// (cortarGuion, importada de tools/audioguia-guiones.mjs: nunca copiada) y la primera pasada de loudnorm (que mide; un
// máster en silencio es un error). Con algún error no escribe ningún MP3 ni ninguna transcripción (solo informe.txt) y
// sale con 1, como audioguia-guiones.mjs.
//
// La cadena (12.1), en una sola codificación y sin WAV intermedio (el filtro trabaja en coma flotante):
//   [pan=mono|c0=0.5*c0+0.5*c1, si es estéreo: ANTES de medir, porque la sonoridad de un estéreo no es la de su mezcla]
//   loudnorm=I=-16:TP=-1:LRA=<objetivo>:measured_I=…:measured_TP=…:measured_LRA=…:measured_thresh=…:offset=…:linear=true
//   aresample=44100:resampler=soxr  (si el ffmpeg no trae soxr, el de ffmpeg con filter_size=64)
//   libmp3lame -b:a 64k (u 80k: kbps o kbpsAd del manifiesto) -compression_level 2 -ac 1 -ar 44100
//   sin ID3v2, sin ID3v1, sin metadatos, con +bitexact (dos corridas dan el mismo archivo byte a byte)
// Lo que se midió con el ffmpeg 9.1 de la PC de desarrollo (26/11/2026, tools/salida/audioguias/mp3-impl/, no
// versionada): la lineal exige, además de que la ganancia entre en -1 dBTP, un LRA objetivo mayor o igual al de la
// fuente (con 14,4 LU de fuente, 7 y 11 dan dinámica; 20 y 50, lineal); en lineal, el offset no cambia nada y la
// frecuencia sale como entró; en dinámica sale a 192 kHz, y el LRA objetivo cambia la salida (con transitorios, cuanto
// más alto, más lejos de -16: 7 da -18,2 LUFS y 50, -20,4). Por eso, lraObjetivo: si la ganancia lineal entra en -1
// dBTP, el LRA de la fuente redondeado para arriba más 1 (como mínimo 7, el de ffmpeg; tope 50), así la lineal no se
// pierde por el LRA; si no entra (la dinámica es inevitable), 7, el mismo de la primera pasada, con su offset. Si
// loudnorm cae igual a la dinámica, el informe marca la pista (normalization_type) para escucharla con más cuidado. La
// calidad del algoritmo de LAME, 2 (-h, la recomendada): no la pide la especificación. Medido también: el MP3 de LAME
// queda unos 0,4 dB por debajo de lo que deja loudnorm (la sonoridad y el pico; también un tono puro de 200 Hz, también
// a 128 kbps: es el redondeo de su cuantización, no el filtro), así que los MP3 dan unos -16,4 LUFS. Entra en la
// tolerancia de 1 LU y no se compensa: compensarlo es cambiar el objetivo, y lo decide el desarrollador.
// Cada MP3 se escribe con un nombre temporal (NN.mp3.parcial), pasa por leerMp3DeArchivo de server/audioguia/mp3.js (el
// bitrate declarado, 44,1 kHz, mono, de 20 s a 5 minutos y 3 MB como mucho), sin etiquetas, se mide decodificado con
// ebur128 (peak=true: otro filtro que el que normalizó) y recién ahí se renombra: un error a mitad no deja medio
// archivo. Si una pista falla al codificar, su NN.mp3 de una corrida anterior se borra (sería de otro máster); si ese
// NN.mp3 está abierto en otro programa (un reproductor, el Explorador, OneDrive), es un error de esa pista que dice que
// lo cierre, y la corrida sigue (los borrados reintentan y nunca tiran). Mientras codifica, informe.txt dice «CORRIDA EN
// CURSO» (si la corrida se corta en seco, no queda el de una anterior). Ctrl+C: termina los ffmpeg, espera a que suelten
// sus archivos (hasta 5 s), borra los temporales, deja un informe que dice que se interrumpió y sale con 130; no borra
// los NN.mp3 de antes. Un segundo Ctrl+C corta en seco.
//
// Las transcripciones (con --guion y --guion-ad): las de cortarGuion, escritas igual que audioguia-guiones.mjs (byte a
// byte), solo de las estaciones que se codificaron enteras (las dos versiones). Sin el guion, un aviso: las
// transcripciones salen de audioguia-guiones.mjs, y para copiar una estación hacen falta las cuatro. El .docx de 12.1 no
// va (decisión del orquestador, 26/11/2026): cortarGuion está calibrada sobre el texto que exporta Google Docs, y un
// .docx se exporta como «Texto sin formato».
//
// El informe (informe.txt, en castellano llano, para quien va a escuchar): el resumen (cuántas pistas, errores, avisos,
// si la carpeta está lista para copiar y cómo se copia), las pistas a escuchar con más cuidado, la muestra para el
// parlante del teléfono (12.1) y, por pista, el máster, la medida de entrada y la del MP3, la normalización, el
// bitrate, la duración, los bytes, la duración del guion y sus avisos. Si informe.txt no se puede escribir (abierto en
// un programa que no comparte la escritura: Word, la vista previa del Explorador, OneDrive mientras lo sube), la corrida
// da error y sale con 1 aunque los MP3 hayan salido bien, y la consola dice que el que quedó es el provisorio o el de
// una corrida anterior (VR-01, 26/11/2026: antes salía con 0 y decía «… e informe.txt»). El progreso va a stderr; el
// final, una línea. Sale con 0 (con o sin avisos) o 1. Las partes puras se exportan para
// server/pruebas/audioguia-mp3.test.js.
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KBPS_COMUN, numeroEnDosCifras, validarManifiesto } from '../compartido/esquemas/audioguias.js'
import { DURACION_MAX_S, DURACION_MIN_S, FRECUENCIA, leerMp3DeArchivo } from '../server/audioguia/mp3.js'
import { MANIFIESTO } from '../server/audioguia/pistas.js'
import { esPrincipal } from '../server/principal.js'
import { carpetaProhibida, cortarGuion, DIR_DEL_REPO, duracionCorta, estaDentro, textoDelArchivo } from './audioguia-guiones.mjs'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
/** La salida de siempre (no versionada). */
export const SALIDA_DE_SIEMPRE = join(RAIZ, 'tools', 'salida', 'audioguias', 'mp3')

/** Los objetivos de la ficha técnica (12): -16 LUFS integrados y -1 dBTP como mucho. */
export const SONORIDAD_OBJETIVO = -16
export const PICO_OBJETIVO = -1
/** El LRA objetivo: como mínimo el de ffmpeg (7) y como mucho lo que admite loudnorm (50). */
export const LRA_MINIMO = 7
export const LRA_MAXIMO = 50
/** Cuánto se puede apartar el MP3 de -16 LUFS sin un aviso. */
export const TOLERANCIA_LU = 1
/** Con más diferencia de entrada entre la común y la de audiodescripción de una estación, se escuchan con cuidado. */
export const DIFERENCIA_ENTRE_VERSIONES_LU = 4
/** Desde cuánta ganancia el ruido de fondo sube a la par (un máster que vino muy bajo). */
export const GANANCIA_GRANDE_DB = 12
/** Lo que pide la ficha (12): la común, de 60 a 90 s; la de audiodescripción, idealmente no más de 2 minutos. */
export const DURACION_COMUN_MAX_S = 90
export const DURACION_AD_MAX_S = 120
/** La muestra para el parlante del teléfono (12.1). */
export const MUESTRA_MIN = 6
export const MUESTRA_MAX = 8
/** Cuántos ffmpeg a la vez: el audio va casi en un solo hilo. */
const TRABAJOS = Math.max(1, Math.min(4, availableParallelism() - 1))

const INSTALAR = 'winget install --id Gyan.FFmpeg --scope user'

// ——— Formatos para el informe ———

/** Un número con coma decimal: -16.04 → «-16,0». */
export const coma = (x, decimales = 1) => (Number.isFinite(x) ? x.toFixed(decimales).replace('.', ',') : '—')
/** Con signo: 7.1 → «+7,1». */
const conSigno = (x, decimales = 1) => (Number.isFinite(x) && x > 0 ? `+${coma(x, decimales)}` : coma(x, decimales))
/** Los bytes con punto de miles: 579123 → «579.123». */
export const miles = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
/** Una duración con décimas: 72.43 → «1:12,4». */
export function duracionConDecimas(segundos) {
  const s = Math.round(segundos * 10) / 10
  return `${Math.floor(s / 60)}:${coma(s % 60, 1).padStart(4, '0')}`
}
const kHz = (hz) => `${coma(hz / 1000, hz % 1000 ? 1 : 0)} kHz`
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
/** Un renglón que termina con punto, salvo que ya termine con un signo. */
const conPunto = (texto) => (/[.?!]$/.test(texto) ? texto : `${texto}.`)
/** El id de una pista: 7 y 'ad' → «07-ad». */
export const idDePista = (numero, version) => `${numeroEnDosCifras(numero)}${version === 'ad' ? '-ad' : ''}`
const nombreDeVersion = (version) => (version === 'ad' ? 'con audiodescripción' : 'común')

// ——— Los argumentos ———

const AYUDA = `Uso: node tools/audioguia-mp3.mjs --masters <carpeta de los WAV> [--salida <carpeta>] [--solo 07,08]
       [--guion <txt común>] [--guion-ad <txt de audiodescripción>] [--dir <carpeta del manifiesto>]
Codifica los másters (WAV) en los MP3 de la audioguía (CBR, 64 kbps u 80 si el manifiesto lo declara, mono,
44,1 kHz, -16 LUFS, -1 dBTP), corta las transcripciones de los guiones y deja informe.txt.
La salida de siempre es tools/salida/audioguias/mp3. Nunca escribe en audioguias/: las estaciones aprobadas se
copian ahí a mano, con sus cuatro archivos, después de la escucha (informe.txt dice cómo).
Necesita ffmpeg y ffprobe (en el PATH, o FFMPEG_PATH y FFPROBE_PATH): ${INSTALAR}`

/**
 * Los números de --solo: «07,8, 12» → [7, 8, 12].
 * @param {string} texto
 * @returns {number[]}
 */
export function numerosDeSolo(texto) {
  const partes = texto.split(',').map((p) => p.trim()).filter(Boolean)
  if (!partes.length) throw new Error('--solo lleva números de estación separados por comas (por ejemplo, --solo 07,08)')
  const numeros = partes.map((p) => {
    if (!/^\d{1,2}$/.test(p) || Number(p) < 1) throw new Error(`--solo: «${p}» no es un número de estación (de 01 a 99)`)
    return Number(p)
  })
  return [...new Set(numeros)].sort((a, b) => a - b)
}

/**
 * Los argumentos.
 * @param {string[]} argv
 * @param {NodeJS.ProcessEnv} [entorno]
 * @returns {{ ok: true, masters: string | null, salida: string, solo: number[] | null, guion: string | null,
 *   guionAd: string | null, dir: string, ayuda: boolean } | { ok: false, error: string }}
 */
export function leerArgumentos(argv, entorno = process.env) {
  const r = {
    masters: null,
    salida: SALIDA_DE_SIEMPRE,
    solo: null,
    guion: null,
    guionAd: null,
    dir: entorno.DIR_AUDIOGUIAS ? resolve(RAIZ, entorno.DIR_AUDIOGUIAS) : DIR_DEL_REPO,
    ayuda: false,
  }
  const valor = (i, arg) => {
    const v = argv[i + 1]
    if (typeof v !== 'string' || v.startsWith('--') || !v.trim()) throw new Error(`${arg} lleva un valor`)
    return v
  }
  try {
    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i]
      if (arg === '--ayuda' || arg === '-h') r.ayuda = true
      else if (arg === '--masters') r.masters = resolve(valor(i++, arg))
      else if (arg === '--salida') r.salida = resolve(valor(i++, arg))
      else if (arg === '--solo') r.solo = numerosDeSolo(valor(i++, arg))
      else if (arg === '--guion') r.guion = resolve(valor(i++, arg))
      else if (arg === '--guion-ad') r.guionAd = resolve(valor(i++, arg))
      else if (arg === '--dir') r.dir = resolve(valor(i++, arg))
      else throw new Error(`no conozco la opción ${arg}`)
    }
  } catch (err) {
    return { ok: false, error: err.message }
  }
  if (r.ayuda) return { ok: true, ...r }
  if (!r.masters) return { ok: false, error: 'falta --masters con la carpeta de los WAV' }
  return { ok: true, ...r }
}

// ——— Los másters: los nombres y los pares ———

/** Lo que parece audio y no es un WAV: un aviso (la ficha pide WAV). */
const OTRO_AUDIO = /\.(mp3|m4a|aac|flac|ogg|opus|wma|aif|aiff|caf|mp4)$/i
/**
 * Los que deja una Mac al lado de cada archivo cuando lo copia a un pendrive en FAT o exFAT: «._07-titulo.wav», 4 kB, con
 * los datos del Finder (AppleDouble), no audio. Se ignoran con un aviso (VA-04): si no, cada uno cortaba la corrida con un
 * error de nombre, y el mensaje invitaba a renombrarlos (quedaban dos másters por pista, o uno que ffprobe no lee).
 */
const DE_MAC = /^\._/
/**
 * La extensión dos veces: el Explorador de Windows oculta las extensiones conocidas, y quien renombra a mano un máster a
 * «07-titulo-ad.wav» deja «07-titulo-ad.wav.wav». Sin este caso, el nombre ya no terminaba en «-ad» y salía la versión
 * COMÚN: con la común de verdad al lado, «la 07 tiene dos másters» (VMC-03).
 */
const DOBLE_EXTENSION = /\.wav\.wav$/i

/**
 * El número y la versión de un máster por su nombre, o null si no sigue la regla: las dos cifras del principio, seguidas
 * de «-» o del final; con audiodescripción si el nombre sin la extensión termina en «-ad» (sin distinguir mayúsculas).
 * «07-ad.wav» → { numero: 7, ad: true }; «07.wav» y «07-el-origen.wav» → { numero: 7, ad: false }; «7-x.wav» → null.
 * Un nombre con la extensión dos veces («07-titulo-ad.wav.wav») no la sigue: null (armarPares dice por qué).
 * @param {string} nombre  con la extensión .wav
 * @returns {{ numero: number, ad: boolean } | null}
 */
export function masterDeNombre(nombre) {
  if (DOBLE_EXTENSION.test(nombre)) return null
  const base = nombre.replace(/\.wav$/i, '')
  const m = /^(\d{2})(?:-|$)/.exec(base)
  if (!m) return null
  return { numero: Number(m[1]), ad: /-ad$/i.test(base) }
}

/**
 * Los pares de másters de la carpeta: por número, la común y la de audiodescripción.
 * @param {string[]} nombres  los archivos de la carpeta (todos: lo que no es .wav se ignora)
 * @param {number[]} numerosDelManifiesto
 * @param {number[] | null} [solo]
 * @returns {{ pares: { numero: number, comun: string, ad: string }[], errores: string[], avisos: string[],
 *   ignorados: string[], sinMasters: number[] }}
 *   pares: los completos, en orden; ignorados: los .wav de otras estaciones (con --solo); sinMasters: las estaciones
 *   del manifiesto sin ningún máster (sin --solo)
 */
export function armarPares(nombres, numerosDelManifiesto, solo = null) {
  const errores = []
  const avisos = []
  const ignorados = []
  const enManifiesto = new Set(numerosDelManifiesto)
  const porNumero = new Map()
  const deMac = nombres.filter((n) => DE_MAC.test(n)).sort()
  if (deMac.length) {
    avisos.push(
      `en la carpeta de los másters hay ${cuantos(deMac.length, 'archivo oculto que empieza', 'archivos ocultos que empiezan')} con «._» ` +
        `(${deMac.slice(0, 3).map((n) => `«${n}»`).join(', ')}${deMac.length > 3 ? '…' : ''}): los deja una Mac al copiar a un pendrive y no son audio; se ignoran`,
    )
  }
  const propios = nombres.filter((n) => !DE_MAC.test(n))
  const wavs = propios.filter((n) => /\.wav$/i.test(n)).sort()
  const otros = propios.filter((n) => OTRO_AUDIO.test(n)).sort()
  // Las pistas que tienen un máster con la extensión dos veces: su error ya lo explica, y no se suma el de «tiene solo la
  // otra versión» (que mandaría a buscar un máster que está).
  const conDobleExtension = new Set()
  if (otros.length) {
    avisos.push(
      `en la carpeta de los másters hay ${cuantos(otros.length, 'archivo de audio que no es WAV', 'archivos de audio que no son WAV')} ` +
        `(${otros.slice(0, 6).map((n) => `«${n}»`).join(', ')}${otros.length > 6 ? '…' : ''}): se ignoran; la ficha pide WAV`,
    )
  }
  for (const nombre of wavs) {
    if (DOBLE_EXTENSION.test(nombre)) {
      const sinLaDeMas = nombre.slice(0, -'.wav'.length)
      errores.push(
        `«${nombre}»: el nombre termina en .wav.wav (Windows oculta las extensiones conocidas, y al renombrarlo se escribió una ` +
          `de más): renombralo a «${sinLaDeMas}», sin el segundo .wav`,
      )
      const m = masterDeNombre(sinLaDeMas)
      if (m) conDobleExtension.add(idDePista(m.numero, m.ad ? 'ad' : 'comun'))
      continue
    }
    const m = masterDeNombre(nombre)
    if (!m) {
      errores.push(
        `«${nombre}»: el nombre tiene que empezar con el número de la estación en dos cifras, seguido de un guion o de nada ` +
          '(07-titulo.wav, y 07-titulo-ad.wav la versión con audiodescripción)',
      )
      continue
    }
    if (solo && !solo.includes(m.numero)) {
      ignorados.push(nombre)
      continue
    }
    const id = idDePista(m.numero, m.ad ? 'ad' : 'comun')
    if (!enManifiesto.has(m.numero)) {
      errores.push(`«${nombre}»: la ${numeroEnDosCifras(m.numero)} no está en el manifiesto`)
      continue
    }
    const par = porNumero.get(m.numero) ?? {}
    const clave = m.ad ? 'ad' : 'comun'
    if (par[clave]) {
      errores.push(`la ${id} tiene dos másters, «${par[clave]}» y «${nombre}»: tiene que quedar uno solo`)
      par.repetido = true
    } else {
      par[clave] = nombre
    }
    porNumero.set(m.numero, par)
  }
  const pares = []
  for (const [numero, par] of [...porNumero].sort((a, b) => a[0] - b[0])) {
    if (par.repetido) continue
    if (!par.comun || !par.ad) {
      if (conDobleExtension.has(idDePista(numero, par.comun ? 'ad' : 'comun'))) continue
      const tiene = par.comun ? 'común' : 'con audiodescripción'
      const falta = par.comun ? 'versión con audiodescripción (…-ad.wav)' : 'versión común'
      errores.push(
        `la ${numeroEnDosCifras(numero)} tiene solo la versión ${tiene} («${par.comun ?? par.ad}»): falta la ${falta}; ` +
          'las dos versiones de una estación van juntas',
      )
      continue
    }
    pares.push({ numero, comun: par.comun, ad: par.ad })
  }
  if (solo) {
    for (const n of solo) {
      if (!enManifiesto.has(n)) errores.push(`--solo ${numeroEnDosCifras(n)}: esa estación no está en el manifiesto`)
      else if (!porNumero.has(n)) errores.push(`--solo ${numeroEnDosCifras(n)}: no hay másters de esa estación en la carpeta`)
    }
  } else if (!wavs.length) {
    errores.push('en la carpeta de los másters no hay ningún .wav')
  }
  const sinMasters = solo ? [] : numerosDelManifiesto.filter((n) => !porNumero.has(n))
  return { pares, errores, avisos, ignorados, sinMasters }
}

/** El aviso de un estéreo; revisarCanales lo cambia si tiene sonido en un solo canal. */
export const AVISO_ESTEREO = 'es estéreo: se pasa a mono con la mitad de cada canal (la voz al centro)'

/**
 * Lo que dice ffprobe de un máster: los datos para el informe, los errores y los avisos.
 * @param {any} probe  la salida de ffprobe -of json -show_streams -show_format, ya leída
 * @returns {{ info: { codec: string | null, contenedor: string | null, hz: number | null, bits: number | null,
 *   flotante: boolean, canales: number | null, duracionS: number | null }, errores: string[], avisos: string[] }}
 */
export function revisarMaster(probe) {
  const errores = []
  const avisos = []
  const info = { codec: null, contenedor: probe?.format?.format_name ?? null, hz: null, bits: null, flotante: false, canales: null, duracionS: null }
  const audios = (probe?.streams ?? []).filter((s) => s.codec_type === 'audio')
  if (!audios.length) return { info, errores: ['no tiene audio (ffprobe no encontró ningún flujo de audio)'], avisos }
  if (audios.length > 1) errores.push(`tiene ${audios.length} flujos de audio: el máster lleva uno solo`)
  const s = audios[0]
  info.codec = s.codec_name ?? null

  const pcm = /^pcm_([suf])(\d+)(?:le|be)?(?:_planar)?$/.exec(info.codec ?? '')
  if (!pcm) {
    errores.push(
      `adentro no hay audio PCM sin compresión: es ${info.codec ?? 'algo que ffprobe no reconoce'} (la ficha pide WAV sin ` +
        'compresión: ni MP3, ni M4A, ni un WAV hecho desde uno; cada compresión de más se oye)',
    )
  } else {
    info.bits = Number(pcm[2])
    info.flotante = pcm[1] === 'f'
    if (!info.flotante && info.bits < 16) errores.push(`es de ${info.bits} bits: la ficha pide 24`)
    else if (!info.flotante && info.bits < 24) avisos.push(`es de ${info.bits} bits: la ficha pide 24 (se codifica igual)`)
  }

  info.canales = Number.isInteger(s.channels) ? s.channels : null
  if (info.canales === 2) avisos.push(AVISO_ESTEREO)
  else if (info.canales !== 1) errores.push(`tiene ${info.canales ?? 'una cantidad desconocida de'} canales: la ficha pide mono (o estéreo, con la voz al centro)`)

  info.hz = Number(s.sample_rate) || null
  if (!info.hz) errores.push('no se pudo leer la frecuencia de muestreo')
  else if (info.hz < FRECUENCIA) errores.push(`es de ${kHz(info.hz)}: la ficha pide 48 o 44,1 kHz`)
  else if (info.hz !== 44_100 && info.hz !== 48_000) avisos.push(`es de ${kHz(info.hz)}: se baja a 44,1 (la ficha pide 48 o 44,1 kHz)`)

  const duracion = Number(s.duration ?? probe?.format?.duration)
  info.duracionS = Number.isFinite(duracion) ? duracion : null
  if (info.duracionS === null) errores.push('no se pudo leer la duración')
  else if (info.duracionS < DURACION_MIN_S - 0.5 || info.duracionS >= DURACION_MAX_S + 0.5) {
    errores.push(`dura ${duracionConDecimas(info.duracionS)}: el MP3 tiene que durar de ${DURACION_MIN_S} s a 5 minutos`)
  }
  return { info, errores, avisos }
}

/** Cuántos bytes del principio del WAV se leen para buscar su bloque «data» (va antes del audio: 64 kB sobran). */
export const CABEZA_WAV = 1 << 16
/** Lo que puede faltar sin que el WAV cuente como cortado: algún programa declara unos bytes de más (10 ms). */
const TOLERANCIA_CORTADO_S = 0.01

/**
 * ¿El WAV está cortado? (VA-01: una copia o una descarga que no terminó.) El tamaño que declara el bloque «data» contra
 * los bytes que hay después de él en el archivo. Hace falta porque ffprobe, con un WAV cortado, estima la duración por el
 * tamaño del archivo y lo avisa solo con -v warning: sin esto, se codificaba la mitad y el informe no decía nada. null si
 * está entero o si no se puede decir: un RF64 o un W64 (otros encabezados), un «data» con el tamaño en 0 o en 0xFFFFFFFF
 * (un WAV escrito en vivo, que nunca volvió a escribir su tamaño) o uno que no está en los primeros CABEZA_WAV bytes.
 * @param {Buffer} cabeza  los primeros bytes del archivo
 * @param {number} total  el tamaño del archivo
 * @returns {{ declaradosS: number, disponiblesS: number } | null}
 */
export function wavCortado(cabeza, total) {
  if (cabeza.length < 12 || cabeza.toString('latin1', 0, 4) !== 'RIFF' || cabeza.toString('latin1', 8, 12) !== 'WAVE') return null
  let bytesPorSegundo = 0
  for (let i = 12; i + 8 <= cabeza.length; ) {
    const id = cabeza.toString('latin1', i, i + 4)
    const tamano = cabeza.readUInt32LE(i + 4)
    // fmt: formato (2), canales (2), frecuencia (4) y los bytes por segundo (4).
    if (id === 'fmt ' && i + 20 <= cabeza.length) bytesPorSegundo = cabeza.readUInt32LE(i + 16)
    if (id === 'data') {
      if (!bytesPorSegundo || tamano === 0 || tamano === 0xffffffff) return null
      const disponibles = Math.max(0, total - (i + 8))
      if (tamano - disponibles <= bytesPorSegundo * TOLERANCIA_CORTADO_S) return null
      return { declaradosS: tamano / bytesPorSegundo, disponiblesS: disponibles / bytesPorSegundo }
    }
    // Los bloques de tamaño impar llevan un byte de relleno.
    i += 8 + tamano + (tamano & 1)
  }
  return null
}

/** Los primeros bytes de un archivo y su tamaño, para wavCortado. */
function cabezaDelArchivo(ruta) {
  const fd = openSync(ruta, 'r')
  try {
    const total = fstatSync(fd).size
    const cabeza = Buffer.alloc(Math.min(total, CABEZA_WAV))
    const leidos = readSync(fd, cabeza, 0, cabeza.length, 0)
    return { cabeza: cabeza.subarray(0, leidos), total }
  } finally {
    closeSync(fd)
  }
}

/** La mezcla a mono de un estéreo: la mitad de cada canal (la de la cadena y la de revisarCanales, la misma). */
const MEZCLA_A_MONO = '0.5*c0+0.5*c1'
/**
 * Cuánto más abajo que el canal más fuerte puede quedar la mezcla a mono de un estéreo. Medido el 26/11/2026 (con astats,
 * el RMS de cada canal contra el de la mezcla; tools/salida/audioguias/mp3-verif-audio y mp3-corr-1, no versionadas): con
 * la voz al centro, 0 dB; en fase con cualquier retardo, 3,1 como mucho; sin relación entre los canales, unos 3; con un
 * solo canal con sonido, 6,0. Más, una contrafase (un cable o una entrada con la fase invertida): exacta, se anula; R =
 * -0,97 L, 36; con 29 muestras de retardo entre los canales (dos micrófonos a unos 20 cm, uno invertido), 8, y se pierden
 * los graves. Desde CONTRAFASE_ERROR_DB es un error (VA-02: antes decía «está en silencio», o subía 40 dB lo que quedaba
 * de la resta); de CONTRAFASE_AVISO_DB a ese, un aviso.
 */
export const CONTRAFASE_ERROR_DB = 9
export const CONTRAFASE_AVISO_DB = 7
/** Un canal más de esto por debajo del otro: el estéreo tiene sonido en un solo canal (no «la voz al centro»). */
export const UN_CANAL_DB = 20

/**
 * Los argumentos de la medida de los canales de un estéreo, en una sola pasada: astats da el RMS del izquierdo, del
 * derecho y de la mezcla a mono (pan a tres canales; aformat, para que pan y astats trabajen en coma flotante).
 * @param {string} ruta
 */
export const argumentosCanales = (ruta) => [
  '-hide_banner', '-nostdin', '-nostats', '-i', ruta, '-map', '0:a:0',
  '-af', `aformat=sample_fmts=flt,pan=3c|c0=c0|c1=c1|c2=${MEZCLA_A_MONO},astats=measure_perchannel=RMS_level:measure_overall=none`,
  '-f', 'null', '-',
]

/**
 * El RMS de cada canal que escribe astats (measure_perchannel=RMS_level) en el stderr de ffmpeg, en orden.
 * @param {string} stderr
 * @returns {number[]}  en dB; -Infinity para un canal en silencio
 * @throws {Error} si no trae los tres de argumentosCanales
 */
export function leerAstats(stderr) {
  const v = [...stderr.matchAll(/RMS level dB:\s*(-?inf|-?[\d.]+)/gi)].map((m) => numeroDeFfmpeg(m[1]))
  if (v.length !== 3 || v.some(Number.isNaN)) throw new Error('la medida de los canales (astats) no se puede leer')
  return v
}

/**
 * Lo que dice la medida de los canales de un estéreo (VA-02).
 * @param {number[]} rms  [izquierdo, derecho, mezcla] en dB, de leerAstats
 * @returns {{ errores: string[], avisos: string[], caidaDb: number | null, aviso: string }}
 *   caidaDb: cuánto queda la mezcla por debajo del canal más fuerte; aviso: el del estéreo (AVISO_ESTEREO, u otro si tiene
 *   sonido en un solo canal)
 */
export function revisarCanales([izquierdo, derecho, mezcla]) {
  const r = { errores: [], avisos: [], caidaDb: null, aviso: AVISO_ESTEREO }
  const fuerte = Math.max(izquierdo, derecho)
  // Los dos en silencio: lo dice la primera pasada de loudnorm.
  if (!Number.isFinite(fuerte)) return r
  const caida = fuerte - mezcla
  r.caidaDb = caida
  if (Math.min(izquierdo, derecho) < fuerte - UN_CANAL_DB) {
    r.aviso =
      `es estéreo, pero con sonido solo en el canal ${izquierdo >= derecho ? 'izquierdo' : 'derecho'}: se pasa a mono con la mitad de ` +
      'cada canal (queda 6 dB más bajo y la normalización lo compensa)'
  }
  if (caida > CONTRAFASE_ERROR_DB) {
    r.errores.push(
      `los dos canales están en contrafase: al pasarlo a mono se restan y la mezcla ${caida > 40 ? 'se anula casi por completo' : `queda ${coma(caida)} dB por debajo del canal más fuerte`} ` +
        '(un cable o un canal con la fase invertida); pedí el máster en mono, o con un solo canal',
    )
  } else if (caida > CONTRAFASE_AVISO_DB) {
    r.avisos.push(
      `al pasarlo a mono la mezcla queda ${coma(caida)} dB por debajo del canal más fuerte (con la voz al centro, 0; con un solo canal, 6): ` +
        'puede tener un canal con la fase invertida en parte, o dos micrófonos desfasados (suena hueca, sin graves)',
    )
  }
  return r
}

// ——— La cadena de ffmpeg ———

/** El primer filtro: la mezcla a mono de un estéreo (antes de medir: la sonoridad de un estéreo no es la de su mezcla). */
export const filtroAMono = (canales) => (canales === 2 ? `pan=mono|c0=${MEZCLA_A_MONO}` : null)

/** Un valor de la medida acotado al rango que admite loudnorm, con dos decimales. */
const acotado = (x, min, max) => Math.min(max, Math.max(min, x)).toFixed(2)

/**
 * ¿La ganancia lineal entra en el pico objetivo? La condición de ffmpeg para la lineal, sin la del LRA (esa la cumple
 * lraObjetivo): el pico medido más la ganancia no pasa de -1 dBTP.
 * @param {{ i: number, tp: number, thresh: number }} medida  la de la primera pasada
 */
export const entraLineal = (medida) => medida.tp + (SONORIDAD_OBJETIVO - medida.i) <= PICO_OBJETIVO && medida.thresh > -70

/**
 * El LRA objetivo de la segunda pasada (ver el encabezado): si la lineal entra en el pico, el LRA de la fuente más 1
 * (como mínimo 7 y como mucho 50), así la lineal no se pierde por el LRA; si no, 7, el mismo de la primera pasada.
 * @param {{ i: number, tp: number, lra: number, thresh: number }} medida
 */
export function lraObjetivo(medida) {
  if (!entraLineal(medida)) return LRA_MINIMO
  return Math.min(LRA_MAXIMO, Math.max(LRA_MINIMO, Math.ceil(medida.lra) + 1))
}

/**
 * Los argumentos de la primera pasada: mide (loudnorm con print_format=json) y no escribe nada.
 * @param {string} ruta
 * @param {number} canales
 */
export function argumentosMedicion(ruta, canales) {
  const filtros = [filtroAMono(canales), `loudnorm=I=${SONORIDAD_OBJETIVO}:TP=${PICO_OBJETIVO}:LRA=${LRA_MINIMO}:print_format=json`].filter(Boolean)
  return ['-hide_banner', '-nostdin', '-nostats', '-i', ruta, '-map', '0:a:0', '-af', filtros.join(','), '-f', 'null', '-']
}

/**
 * Los argumentos de la segunda pasada: normaliza con las medidas de la primera, baja a 44,1 kHz y codifica una sola vez.
 * @param {{ ruta: string, canales: number, medida: { i: number, tp: number, lra: number, thresh: number, offset: number },
 *   lra: number, kbps: number, soxr: boolean, destino: string }} datos  destino: el nombre temporal
 */
export function argumentosCodificacion({ ruta, canales, medida, lra, kbps, soxr, destino }) {
  const loudnorm = [
    `loudnorm=I=${SONORIDAD_OBJETIVO}`,
    `TP=${PICO_OBJETIVO}`,
    `LRA=${lra}`,
    // ffmpeg toma measured_I y measured_LRA en 0 (sus valores por defecto) como «no informados» y cae a la dinámica
    // (medido el 26/11/2026: un máster de LRA 0,00, un tono parejo, daba dinámica con la lineal entrando de sobra en
    // el pico): como mucho -0,01 LUFS y como mínimo 0,01 LU, que siguen siendo ciertos.
    `measured_I=${acotado(medida.i, -99, -0.01)}`,
    `measured_TP=${acotado(medida.tp, -99, 99)}`,
    `measured_LRA=${acotado(medida.lra, 0.01, 99)}`,
    `measured_thresh=${acotado(medida.thresh, -99, 0)}`,
    `offset=${acotado(medida.offset, -99, 99)}`,
    'linear=true',
    'print_format=json',
  ].join(':')
  const remuestreo = `aresample=${FRECUENCIA}:${soxr ? 'resampler=soxr' : 'filter_size=64'}`
  const filtros = [filtroAMono(canales), loudnorm, remuestreo].filter(Boolean).join(',')
  return [
    '-hide_banner', '-nostdin', '-nostats', '-y',
    '-i', ruta,
    '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-af', filtros,
    '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-compression_level', '2', '-ac', '1', '-ar', String(FRECUENCIA),
    '-id3v2_version', '0', '-write_id3v1', '0', '-fflags', '+bitexact', '-flags:a', '+bitexact',
    '-f', 'mp3', destino,
  ]
}

/** Los argumentos de la medida del MP3 decodificado, con ebur128 (otro filtro que el que normalizó). */
export const argumentosEbur128 = (ruta) => ['-hide_banner', '-nostdin', '-nostats', '-i', ruta, '-map', '0:a:0', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']

/** Un número de la salida de ffmpeg: «-16.04» → -16.04, «-inf» → -Infinity. */
function numeroDeFfmpeg(texto) {
  const t = String(texto).trim().toLowerCase()
  if (t === '-inf') return -Infinity
  if (t === 'inf' || t === '+inf') return Infinity
  return Number(t)
}

/**
 * El JSON que escribe loudnorm (print_format=json) en el stderr de ffmpeg: el último bloque con input_i.
 * @param {string} stderr
 * @returns {{ input_i: number, input_tp: number, input_lra: number, input_thresh: number, output_i: number,
 *   output_tp: number, output_lra: number, output_thresh: number, normalization_type: string, target_offset: number }}
 * @throws {Error} si no está
 */
export function leerJsonLoudnorm(stderr) {
  const i = stderr.lastIndexOf('"input_i"')
  const desde = i < 0 ? -1 : stderr.lastIndexOf('{', i)
  const hasta = desde < 0 ? -1 : stderr.indexOf('}', i)
  if (desde < 0 || hasta < 0) throw new Error('loudnorm no escribió su medida')
  let crudo
  try {
    crudo = JSON.parse(stderr.slice(desde, hasta + 1))
  } catch {
    throw new Error('la medida de loudnorm no se puede leer')
  }
  const r = {}
  for (const [clave, valor] of Object.entries(crudo)) r[clave] = clave === 'normalization_type' ? String(valor) : numeroDeFfmpeg(valor)
  for (const clave of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'output_i', 'output_tp', 'normalization_type', 'target_offset']) {
    if (!(clave in r)) throw new Error(`la medida de loudnorm no trae ${clave}`)
  }
  return r
}

/**
 * El resumen de ebur128 en el stderr de ffmpeg: la sonoridad integrada, el LRA y el pico verdadero.
 * @param {string} stderr
 * @returns {{ i: number, lra: number, tp: number }}
 * @throws {Error} si no está
 */
export function leerEbur128(stderr) {
  const desde = stderr.lastIndexOf('Summary:')
  if (desde < 0) throw new Error('ebur128 no escribió su resumen')
  const resumen = stderr.slice(desde)
  const valor = (re) => {
    const m = re.exec(resumen)
    return m ? numeroDeFfmpeg(m[1]) : NaN
  }
  const r = {
    i: valor(/\bI:\s+(-?(?:[\d.]+|inf))\s+LUFS/),
    lra: valor(/\bLRA:\s+(-?(?:[\d.]+|inf))\s+LU\b/),
    tp: valor(/\bPeak:\s+(-?(?:[\d.]+|inf))\s+dBFS/),
  }
  if (Number.isNaN(r.i) || Number.isNaN(r.tp)) throw new Error('el resumen de ebur128 no se puede leer')
  return r
}

// ——— Lo que se escucha con más cuidado y la muestra ———

/** Los motivos para escuchar una pista con más cuidado, con su nombre para el resumen del informe. */
export const MOTIVOS_DE_CUIDADO = Object.freeze({
  dinamica: 'con normalización dinámica',
  estereo: 'que eran estéreo y se pasaron a mono',
  fase: 'con los canales en parte en contrafase',
  pico: `con el pico del MP3 por encima de ${PICO_OBJETIVO} dBTP`,
  sonoridad: `con el MP3 a más de ${TOLERANCIA_LU} LU de ${SONORIDAD_OBJETIVO} LUFS`,
  saturado: 'con el máster cerca de 0 dBTP (¿saturado?)',
  bajo: `con el máster muy bajo (se subieron ${GANANCIA_GRANDE_DB} dB o más)`,
  duracion: 'con una duración muy distinta de lo que lleva leer su texto',
  versiones: `de audiodescripción con más de ${DIFERENCIA_ENTRE_VERSIONES_LU} LU de diferencia de entrada con su común`,
})

/**
 * Las pistas a escuchar con más cuidado, con sus motivos (en el orden del recorrido).
 * @param {object[]} pistas  las codificadas (con mp3)
 * @returns {{ id: string, motivos: { tipo: keyof typeof MOTIVOS_DE_CUIDADO, texto: string }[] }[]}
 */
export function aEscucharConCuidado(pistas) {
  const lista = new Map()
  const sumar = (id, tipo, texto) => lista.set(id, [...(lista.get(id) ?? []), { tipo, texto }])
  const comunes = new Map(pistas.filter((p) => p.mp3 && p.version === 'comun').map((p) => [p.numero, p]))
  for (const p of pistas) {
    if (!p.mp3) continue
    if (p.salida?.tipo === 'dynamic') {
      sumar(p.id, 'dinamica', 'loudnorm cayó a la normalización dinámica (con la ganancia lineal el pico no entraba en -1 dBTP): puede sonar comprimida o con «bombeo»')
    }
    if (p.master.canales === 2) sumar(p.id, 'estereo', 'el máster era estéreo y se pasó a mono: si la voz no estaba al centro, puede sonar distinta, más baja o con eco')
    if (p.master.caidaDb > CONTRAFASE_AVISO_DB) {
      sumar(p.id, 'fase', `al pasarlo a mono la mezcla quedó ${coma(p.master.caidaDb)} dB por debajo del canal más fuerte: puede tener un canal con la fase invertida en parte (suena hueca, sin graves)`)
    }
    if (p.mp3.tp > PICO_OBJETIVO) sumar(p.id, 'pico', `el MP3 llega a ${coma(p.mp3.tp)} dBTP, por encima de ${PICO_OBJETIVO} (al decodificar un MP3 el pico sube un poco)`)
    if (Math.abs(p.mp3.i - SONORIDAD_OBJETIVO) > TOLERANCIA_LU) {
      sumar(p.id, 'sonoridad', `el MP3 suena a ${coma(p.mp3.i)} LUFS, a más de ${TOLERANCIA_LU} LU de ${SONORIDAD_OBJETIVO}: se va a notar el cambio de volumen`)
    }
    if (p.entrada.tp >= -0.1) sumar(p.id, 'saturado', `el máster llega a ${coma(p.entrada.tp)} dBTP: puede venir saturado`)
    const ganancia = SONORIDAD_OBJETIVO - p.entrada.i
    if (ganancia >= GANANCIA_GRANDE_DB) {
      sumar(p.id, 'bajo', `el máster vino muy bajo (${coma(p.entrada.i)} LUFS): se subió ${coma(ganancia)} dB, y con él el ruido de fondo`)
    }
    if (p.guion?.lecturaS > 0 && (p.mp3.duracionS < p.guion.lecturaS * 0.5 || p.mp3.duracionS > p.guion.lecturaS * 2)) {
      sumar(p.id, 'duracion', `dura ${duracionCorta(p.mp3.duracionS)} y su texto se lee en unos ${duracionCorta(p.guion.lecturaS)}: ¿es el máster de esta estación, y está entero?`)
    }
    // La de audiodescripción que llegó con un nivel muy distinto del de su común (el ambiente o la cadena de grabación
    // pueden ser otros, y el cambio de una a otra se nota aunque las dos queden en -16).
    const comun = p.version === 'ad' ? comunes.get(p.numero) : null
    if (comun && Math.abs(comun.entrada.i - p.entrada.i) > DIFERENCIA_ENTRE_VERSIONES_LU) {
      sumar(
        p.id,
        'versiones',
        `llegó con ${coma(p.entrada.i)} LUFS y su común con ${coma(comun.entrada.i)}: ${coma(Math.abs(comun.entrada.i - p.entrada.i))} LU de ` +
          'diferencia; escuchar las dos una detrás de la otra (que no cambie la voz ni el ambiente)',
      )
    }
  }
  return [...lista].map(([id, motivos]) => ({ id, motivos })).sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * La muestra para el parlante de un teléfono (12.1): de 6 a 8 pistas. Primero la más baja y la más alta (la sonoridad
 * del MP3), las de 80 kbps (las de más música), un par común/audiodescripción de cada voz del manifiesto y el máster que
 * más se subió; si no llega a 6, las de normalización dinámica, las que eran estéreo, la de más pico y, por último,
 * repartidas en el recorrido.
 * @param {object[]} pistas  las codificadas (con mp3), cada una con voz
 * @returns {{ id: string, motivo: string }[]}
 */
export function elegirMuestra(pistas) {
  const ok = pistas.filter((p) => p.mp3).sort((a, b) => a.id.localeCompare(b.id))
  const elegidas = new Map()
  // Una pista elegida por dos motivos los lleva a los dos (la más baja que es además el par de una voz).
  const sumar = (p, motivo, tope = MUESTRA_MAX) => {
    if (!p) return
    if (elegidas.has(p.id)) {
      if (tope === MUESTRA_MAX) elegidas.set(p.id, `${elegidas.get(p.id)}; ${motivo}`)
    } else if (elegidas.size < tope) elegidas.set(p.id, motivo)
  }
  if (!ok.length) return []
  const porSonoridad = [...ok].sort((a, b) => a.mp3.i - b.mp3.i)
  sumar(porSonoridad[0], `la más baja (${coma(porSonoridad[0].mp3.i)} LUFS)`)
  sumar(porSonoridad.at(-1), `la más alta (${coma(porSonoridad.at(-1).mp3.i)} LUFS)`)
  for (const p of ok.filter((x) => x.kbps > KBPS_COMUN).slice(0, 3)) sumar(p, `a ${p.kbps} kbps (mucha música)`)
  for (const voz of ['masculina', 'femenina']) {
    const comun = ok.find((p) => p.version === 'comun' && p.voz === voz && ok.some((q) => q.numero === p.numero && q.version === 'ad'))
    if (!comun) continue
    sumar(comun, `el par de la voz ${voz}: la común`)
    sumar(ok.find((q) => q.numero === comun.numero && q.version === 'ad'), `el par de la voz ${voz}: la de audiodescripción`)
  }
  const porGanancia = [...ok].sort((a, b) => a.entrada.i - b.entrada.i)
  sumar(porGanancia[0], `el máster más bajo (se subió ${coma(SONORIDAD_OBJETIVO - porGanancia[0].entrada.i)} dB)`)
  for (const p of ok.filter((x) => x.salida?.tipo === 'dynamic')) sumar(p, 'normalización dinámica', MUESTRA_MIN)
  for (const p of ok.filter((x) => x.master.canales === 2)) sumar(p, 'el máster era estéreo', MUESTRA_MIN)
  sumar([...ok].sort((a, b) => b.mp3.tp - a.mp3.tp)[0], 'la de más pico', MUESTRA_MIN)
  // Si todavía no llega a 6: repartidas en el recorrido (primero espaciadas; después, las que sigan).
  const meta = Math.min(MUESTRA_MIN, ok.length)
  const paso = Math.max(1, Math.floor(ok.length / meta))
  for (let k = 0; elegidas.size < meta && k < ok.length; k += paso) sumar(ok[k], 'repartida en el recorrido', meta)
  for (let k = 0; elegidas.size < meta && k < ok.length; k++) sumar(ok[k], 'repartida en el recorrido', meta)
  return [...elegidas].map(([id, motivo]) => ({ id, motivo })).sort((a, b) => a.id.localeCompare(b.id))
}

// ——— El informe ———

/** Una ruta para el informe: relativa al repo si está adentro. */
const paraMostrar = (ruta) => (ruta && estaDentro(RAIZ, ruta) ? relative(RAIZ, ruta).split(sep).join('/') || '.' : ruta)

/**
 * El informe, en texto llano.
 * @param {object} r  lo que juntó principal: { fecha, masters, salida, manifiesto, totalDelManifiesto, guion, guionAd,
 *   solo, ffmpeg, soxr, errores, avisos, pistas, estaciones, codifico, segundos, sinMasters, deAntes }
 */
export function informe(r) {
  const t = []
  const codificadas = r.pistas.filter((p) => p.mp3)
  const listas = r.estaciones.filter((e) => e.lista)
  const conErrorDePista = r.pistas.filter((p) => p.errores.length)
  const avisosDePistas = r.pistas.reduce((n, p) => n + p.avisos.length, 0)
  const totalErrores = r.errores.length + conErrorDePista.reduce((n, p) => n + p.errores.length, 0)
  const totalAvisos = r.avisos.length + avisosDePistas
  const lista = (numeros) => numeros.map(numeroEnDosCifras).join(', ')

  t.push('INFORME DE LOS MP3 DE LA AUDIOGUÍA (tools/audioguia-mp3.mjs)', '')
  t.push(`Fecha: ${r.fecha}`)
  t.push(`Másters: ${paraMostrar(r.masters)}`)
  t.push(`Salida: ${paraMostrar(r.salida)}`)
  t.push(`Manifiesto: ${paraMostrar(r.manifiesto)}${r.totalDelManifiesto ? ` (${r.totalDelManifiesto} estaciones)` : ''}`)
  t.push(`Guion común: ${r.guion ? paraMostrar(r.guion) : 'no (sin --guion)'}`)
  t.push(`Guion de audiodescripción: ${r.guionAd ? paraMostrar(r.guionAd) : 'no (sin --guion-ad)'}`)
  t.push(`Estaciones: ${r.solo ? `solo ${lista(r.solo)} (--solo)` : 'todas las del manifiesto que tienen másters'}`)
  if (r.ffmpeg) t.push(`ffmpeg: ${r.ffmpeg} (remuestreo: ${r.soxr ? 'soxr' : 'el de ffmpeg, filter_size=64'})`)
  t.push('')

  t.push('RESUMEN')
  if (!r.codifico) {
    t.push(`- No se codificó nada ni se escribió ninguna transcripción: hay ${cuantos(totalErrores, 'error', 'errores')} (abajo). Corregilos y volvé a correr la herramienta.`)
  } else {
    t.push(`- Pistas: ${codificadas.length} codificadas de ${r.pistas.length} (${cuantos(new Set(codificadas.map((p) => p.numero)).size, 'estación', 'estaciones')}).`)
  }
  t.push(`- Errores: ${totalErrores}. Avisos: ${totalAvisos}.`)
  if (codificadas.length) {
    const lineales = codificadas.filter((p) => p.salida.tipo === 'linear').length
    const rango = (campo) => {
      const v = codificadas.map((p) => p.mp3[campo])
      return `de ${coma(Math.min(...v))} a ${coma(Math.max(...v))}`
    }
    t.push(`- Normalización: ${cuantos(lineales, 'lineal', 'lineales')} y ${cuantos(codificadas.length - lineales, 'dinámica', 'dinámicas')}.`)
    t.push(`- Los MP3, medidos decodificados (ebur128): sonoridad ${rango('i')} LUFS; pico ${rango('tp')} dBTP (el objetivo: ${SONORIDAD_OBJETIVO} LUFS y ${PICO_OBJETIVO} dBTP como mucho).`)
    t.push(`- Duración: ${duracionCorta(codificadas.reduce((s, p) => s + p.mp3.duracionS, 0))} en total; ${miles(codificadas.reduce((s, p) => s + p.mp3.bytes, 0))} bytes.`)
  }
  if (r.codifico) {
    if (listas.length) {
      t.push(`- Lista para copiar: ${cuantos(listas.length, 'estación', 'estaciones')} con sus cuatro archivos de esta corrida (${lista(listas.map((e) => e.numero))}).`)
    }
    const noListas = r.estaciones.filter((e) => !e.lista)
    if (noListas.length) {
      const faltaAd = !r.guionAd ? ' (no hay guion de audiodescripción: sin --guion-ad no se escriben las NN-ad.txt)' : ''
      const una = noListas.length === 1
      t.push(
        `- ${una ? 'No está lista' : 'No están listas'} para copiar: ${lista(noListas.map((e) => e.numero))}${faltaAd}. ` +
          `${una ? 'Abajo dice' : 'Cada una, abajo, dice'} qué le falta.`,
      )
    }
  }
  if (r.sinMasters?.length) t.push(`- Sin másters en la carpeta (siguen «sin grabar»): ${lista(r.sinMasters)}.`)
  if (r.deAntes?.length) {
    const cuales = `${cuantos(r.deAntes.length, 'archivo', 'archivos')} de corridas anteriores (${r.deAntes.slice(0, 8).join(', ')}${r.deAntes.length > 8 ? '…' : ''})`
    // Con --solo es el caso de 12.1: se rehacen unas pistas sobre la salida de la tanda. Este informe pisó el de la tanda,
    // y «copiá solo los de esta lista» dejaba afuera las estaciones ya aprobadas (VSP-02).
    t.push(
      r.solo
        ? `- En la salida hay además ${cuales}: esta corrida (--solo) no los revisó, y el informe que los nombraba se reemplazó por este. ` +
            'Para copiar la tanda entera, volvé a correr la herramienta sin --solo (las estaciones que no cambiaron dan los mismos MP3, ' +
            'byte a byte) y copiá lo que diga ese informe.'
        : `- En la salida hay además ${cuales}: no son de esta corrida; copiá solo los de esta lista.`,
    )
  }
  if (Number.isFinite(r.segundos)) t.push(`- Tardó ${duracionCorta(Math.round(r.segundos))}.`)
  t.push('')

  if (r.codifico) {
    t.push('CÓMO SE COPIA A audioguias/ (especificación 7; docs/operacion.md 8 bis, «Cargar o reemplazar una tanda»)')
    t.push('1. Escuchar cada pista entera, con auriculares, contra su transcripción, y la muestra de abajo por el parlante de un')
    t.push('   teléfono. Lo que no va vuelve a quienes grabaron, con el número y el minuto.')
    t.push('2. Si al grabar cambió alguna palabra, corregir su .txt: es la transcripción que sale en la página.')
    t.push('3. Copiar a mano a audioguias/, de cada estación aprobada, sus cuatro archivos: NN.mp3, NN-ad.mp3, NN.txt y NN-ad.txt.')
    t.push('   Una estación con uno solo de los cuatro es un error y el servicio la saltea entera. No se toca «version» de pistas.json.')
    t.push('4. npm test (valida los cuatro archivos de cada estación, el bitrate que declara el manifiesto y los títulos).')
    t.push('5. Un commit por tanda aprobada, Manual Deploy y la comprobación de docs/operacion.md, sección 2.')
    t.push('')

    const cuidado = aEscucharConCuidado(r.pistas)
    t.push(`PARA ESCUCHAR CON MÁS CUIDADO (${cuantos(cuidado.length, 'pista', 'pistas')})`)
    if (!cuidado.length) t.push('- Ninguna: todas lineales, mono de origen, dentro de 1 LU de -16 y con el pico en -1 dBTP o menos.')
    // Primero cuántas por motivo: si casi todas llegaron muy bajas o en estéreo, es algo para hablar con el estudio.
    const porTipo = Object.keys(MOTIVOS_DE_CUIDADO)
      .map((tipo) => [tipo, cuidado.filter((c) => c.motivos.some((m) => m.tipo === tipo)).length])
      .filter(([, n]) => n)
    if (porTipo.length) t.push(`Por motivo: ${porTipo.map(([tipo, n]) => `${n} ${MOTIVOS_DE_CUIDADO[tipo]}`).join('; ')}.`)
    for (const c of cuidado) {
      if (c.motivos.length === 1) t.push(`- ${c.id}: ${conPunto(c.motivos[0].texto)}`)
      else t.push(`- ${c.id}:`, ...c.motivos.map((m) => `    · ${conPunto(m.texto)}`))
    }
    t.push('')

    const muestra = elegirMuestra(r.pistas)
    t.push(`MUESTRA PARA EL PARLANTE DEL TELÉFONO (${muestra.length}; especificación 12.1)`)
    if (!r.pistas.some((p) => p.voz)) t.push('- (El manifiesto no trae la voz de las estaciones: no se puede elegir un par por voz.)')
    for (const m of muestra) t.push(`- ${m.id}: ${conPunto(m.motivo)}`)
    t.push('')
  }

  if (totalErrores) {
    t.push(`ERRORES (${totalErrores})`)
    for (const e of r.errores) t.push(`- ${e}`)
    for (const p of conErrorDePista) for (const e of p.errores) t.push(`- ${p.id} («${p.master.nombre}»): ${e}`)
    t.push('')
  }
  if (r.avisos.length) {
    t.push(`AVISOS GENERALES (${r.avisos.length})`)
    for (const a of r.avisos) t.push(`- ${a}`)
    t.push('')
  }

  if (r.pistas.length) {
    t.push('POR PISTA')
    for (const e of r.estaciones) {
      const faltan = []
      if (!e.comun?.mp3) faltan.push(`${numeroEnDosCifras(e.numero)}.mp3`)
      if (!e.ad?.mp3) faltan.push(`${numeroEnDosCifras(e.numero)}-ad.mp3`)
      if (!e.transcripciones.comun) faltan.push(`${numeroEnDosCifras(e.numero)}.txt`)
      if (!e.transcripciones.ad) faltan.push(`${numeroEnDosCifras(e.numero)}-ad.txt`)
      t.push('')
      t.push(`Estación ${numeroEnDosCifras(e.numero)} · «${e.titulo}» · ${e.lista ? 'lista para copiar' : r.codifico ? `no está lista: falta${faltan.length > 1 ? 'n' : ''} ${faltan.join(', ')}` : 'sin codificar'}`)
      for (const p of [e.comun, e.ad]) {
        if (!p) continue
        const m = p.master
        t.push(`  ${p.id} · ${nombreDeVersion(p.version)} · voz: ${p.voz ?? '—'} · ${p.kbps} kbps`)
        t.push(
          `    Máster: «${m.nombre}» · ${m.hz ? kHz(m.hz) : '—'} · ${m.bits ? `${m.bits} bits${m.flotante ? ' (coma flotante)' : ''}` : m.codec ?? '—'} · ` +
            `${m.canales === 1 ? 'mono' : m.canales === 2 ? 'estéreo' : `${m.canales ?? '—'} canales`} · ${m.duracionS !== null ? duracionConDecimas(m.duracionS) : '—'}`,
        )
        if (m.rms) {
          const db = (x) => (Number.isFinite(x) ? `${coma(x)} dB` : 'en silencio')
          const caida = Number.isFinite(m.caidaDb) ? ` (${coma(m.caidaDb)} dB por debajo del más fuerte)` : ''
          t.push(`    Canales (RMS): izquierdo ${db(m.rms[0])} · derecho ${db(m.rms[1])} · la mezcla a mono ${db(m.rms[2])}${caida}`)
        }
        if (p.entrada) {
          t.push(`    Entrada: ${coma(p.entrada.i)} LUFS · pico ${coma(p.entrada.tp)} dBTP · LRA ${coma(p.entrada.lra)} LU`)
        }
        if (p.salida) {
          t.push(
            `    Normalización: ${p.salida.tipo === 'linear' ? 'lineal' : 'DINÁMICA'} (LRA objetivo ${p.lra}) · ganancia ` +
              `${conSigno(SONORIDAD_OBJETIVO - p.entrada.i)} dB · loudnorm dijo ${coma(p.salida.i, 2)} LUFS y ${coma(p.salida.tp, 2)} dBTP`,
          )
        }
        if (p.mp3) {
          t.push(
            `    MP3: ${p.mp3.kbps} kbps · ${duracionCorta(p.mp3.duracionS)} · ${miles(p.mp3.bytes)} bytes · ${coma(p.mp3.i)} LUFS · ` +
              `pico ${coma(p.mp3.tp)} dBTP · LRA ${coma(p.mp3.lra)} LU`,
          )
        }
        if (p.guion) {
          const estimada = p.guion.duracionGuionS !== null ? `estimada en el guion, ${duracionCorta(p.guion.duracionGuionS)}; ` : ''
          t.push(`    Guion: ${estimada}leída a ~150 palabras por minuto, ${duracionCorta(p.guion.lecturaS)}`)
        }
        for (const a of p.avisos) t.push(`    Aviso: ${a}`)
        for (const x of p.errores) t.push(`    ERROR: ${x}`)
      }
    }
    t.push('')
  }
  return t.join('\n')
}

// ——— Lo que toca el disco y corre ffmpeg ———

/**
 * Dónde están ffmpeg y ffprobe, y qué traen. null si falta alguno (o libmp3lame, loudnorm o ebur128).
 * @param {NodeJS.ProcessEnv} entorno
 * @returns {{ ffmpeg: string, ffprobe: string, version: string, soxr: boolean } | { falta: string }}
 */
export function buscarFfmpeg(entorno = process.env) {
  const ffmpeg = entorno.FFMPEG_PATH || 'ffmpeg'
  let ffprobe = entorno.FFPROBE_PATH || 'ffprobe'
  if (!entorno.FFPROBE_PATH && entorno.FFMPEG_PATH) {
    const vecino = join(dirname(entorno.FFMPEG_PATH), basename(entorno.FFMPEG_PATH).replace(/ffmpeg/i, 'ffprobe'))
    if (vecino !== entorno.FFMPEG_PATH && existsSync(vecino)) ffprobe = vecino
  }
  const correrSync = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 16 << 20 })
  const v = correrSync(ffmpeg, ['-hide_banner', '-version'])
  if (v.error || v.status !== 0 || !/^ffmpeg version/.test(v.stdout)) return { falta: 'ffmpeg' }
  const p = correrSync(ffprobe, ['-hide_banner', '-version'])
  if (p.error || p.status !== 0) return { falta: 'ffprobe' }
  const encoders = correrSync(ffmpeg, ['-hide_banner', '-encoders']).stdout ?? ''
  if (!/\blibmp3lame\b/.test(encoders)) return { falta: 'el codificador libmp3lame de ffmpeg' }
  const filtros = correrSync(ffmpeg, ['-hide_banner', '-filters']).stdout ?? ''
  for (const f of ['loudnorm', 'ebur128', 'aresample', 'pan']) if (!new RegExp(`\\s${f}\\s`).test(filtros)) return { falta: `el filtro ${f} de ffmpeg` }
  const s = correrSync(ffmpeg, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', '0.05', '-af', 'aresample=44100:resampler=soxr', '-f', 'null', '-'])
  return { ffmpeg, ffprobe, version: v.stdout.split(/\r?\n/)[0].replace(/\s+Copyright.*$/, ''), soxr: !s.error && s.status === 0 }
}

/**
 * Los procesos de ffmpeg que están corriendo y los archivos temporales, para limpiar con Ctrl+C; cortado: después de un
 * Ctrl+C no se lanza ningún ffmpeg más (una pista que terminaba de codificar ya no corre el de ebur128).
 */
const enCurso = { hijos: new Set(), temporales: new Set(), cortado: false }

/**
 * Corre un programa con un arreglo de argumentos (nunca un shell) y junta su salida.
 * @returns {Promise<{ status: number | null, stdout: string, stderr: string, error?: Error }>}
 */
function correr(cmd, args) {
  return new Promise((resolver) => {
    let stdout = ''
    let stderr = ''
    let hijo
    if (enCurso.cortado) {
      resolver({ status: null, stdout, stderr, error: new Error('la corrida se interrumpió') })
      return
    }
    try {
      hijo = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolver({ status: null, stdout, stderr, error })
      return
    }
    enCurso.hijos.add(hijo)
    hijo.stdout.setEncoding('utf8').on('data', (d) => (stdout += d))
    hijo.stderr.setEncoding('utf8').on('data', (d) => (stderr += d))
    hijo.on('error', (error) => {
      enCurso.hijos.delete(hijo)
      resolver({ status: null, stdout, stderr, error })
    })
    hijo.on('close', (status) => {
      enCurso.hijos.delete(hijo)
      resolver({ status, stdout, stderr })
    })
  })
}

/** Las últimas líneas de un stderr de ffmpeg, para un error. */
const final = (stderr) => stderr.trim().split(/\r?\n/).filter((l) => !/^\s*$/.test(l)).slice(-2).join(' / ').slice(0, 300)

/** ¿Un error de Windows porque otro programa tiene abierto el archivo (un reproductor, el Explorador, OneDrive, el antivirus)? */
const abiertoEnOtroPrograma = (err) => err?.code === 'EBUSY' || err?.code === 'EPERM'
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms))
/** Cuántas veces y cada cuánto reintenta borrar un archivo abierto (un ffmpeg recién terminado lo suelta enseguida). */
const REINTENTOS_DE_BORRADO = 10
const ESPERA_DE_BORRADO_MS = 100
/** Cuánto espera, después de un Ctrl+C, a que terminen los ffmpeg que estaban corriendo. */
const ESPERA_AL_INTERRUMPIR_MS = 5000
/** Cuánto espera una pista que falló antes de darse por fallada (por si fue un Ctrl+C que todavía no llegó a node). */
const ESPERA_ANTES_DE_FALLAR_MS = 200

/**
 * Borra un archivo, con unos reintentos si otro programa lo tiene abierto (en Windows, un ffmpeg que se acaba de terminar
 * todavía tiene su salida abierta un momento, y un reproductor o OneDrive pueden tener un MP3 de una corrida anterior).
 * Nunca tira: si no puede, devuelve el motivo, que va a los errores de la pista. Un borrado que tiraba adentro de un catch
 * cortaba la corrida a la mitad, con el stack, los .parcial y el informe de antes (VMC-01 y VMC-02).
 * @param {string} ruta
 * @returns {Promise<string | null>}
 */
async function borrar(ruta) {
  // Sin recursive (un NN.mp3 que fuera una carpeta no se borra entero), así que los reintentos van a mano.
  for (let intento = 0; ; intento++) {
    try {
      rmSync(ruta, { force: true })
      return null
    } catch (err) {
      if (!abiertoEnOtroPrograma(err) || intento >= REINTENTOS_DE_BORRADO) {
        const por = abiertoEnOtroPrograma(err) ? `${err.code}: está abierto en otro programa, o es de solo lectura` : (err.code ?? err.message)
        return `no pude borrar ${basename(ruta)} (${por}): borralo a mano`
      }
      await esperar(ESPERA_DE_BORRADO_MS)
    }
  }
}

/**
 * Escribe el informe, con los mismos reintentos que borrar si otro programa lo tiene abierto: desde VR-01 un informe que
 * no se puede escribir hace fallar la corrida, y OneDrive (la salida de siempre está adentro) o el antivirus lo pueden
 * tener tomado un momento, recién escrito el provisorio. Un programa que lo tiene abierto de verdad (Word, la vista
 * previa del Explorador) lo sigue teniendo después del último intento. Nunca tira: devuelve null o el error.
 * @param {string} ruta
 * @param {string} texto
 * @returns {Promise<NodeJS.ErrnoException | null>}
 */
async function escribirInformeEn(ruta, texto) {
  for (let intento = 0; ; intento++) {
    try {
      writeFileSync(ruta, texto, 'utf8')
      return null
    } catch (err) {
      if (!abiertoEnOtroPrograma(err) || intento >= REINTENTOS_DE_BORRADO) return err
      await esperar(ESPERA_DE_BORRADO_MS)
    }
  }
}

/** El informe que queda mientras se codifica, o si la corrida se cortó (Ctrl+C, o la terminal cerrada a la mitad). */
export function informeSinTerminar({ fecha, interrumpida = false, terminadas = [], quedaron = [] }) {
  const t = ['INFORME DE LOS MP3 DE LA AUDIOGUÍA (tools/audioguia-mp3.mjs)', '', `Fecha: ${fecha}`, '']
  if (interrumpida) {
    t.push(
      'CORRIDA INTERRUMPIDA con Ctrl+C: los MP3 de esta carpeta NO están revisados (los que se llegaron a terminar son de esta',
      'corrida; los demás, de una anterior) y ninguna estación está lista para copiar. Volvé a correr la herramienta.',
    )
    if (terminadas.length) t.push(`Se llegaron a terminar: ${terminadas.join(', ')}.`)
    for (const q of quedaron) t.push(`- ${conPunto(q)}`)
  } else {
    t.push(
      'CORRIDA EN CURSO: si este informe quedó así, la corrida se cortó antes de terminar (se cerró la terminal, se apagó la',
      'PC) y los MP3 de esta carpeta NO están revisados. Volvé a correr la herramienta.',
    )
  }
  return `${t.join('\n')}\n`
}

/**
 * Lo que dice la consola cuando no se pudo escribir el informe de esta corrida (VR-01): informe.txt abierto en un
 * programa que no comparte la escritura (Word, la vista previa del Explorador, OneDrive mientras lo sube) o de solo
 * lectura. Lo que quedó en la salida no es de esta corrida, y un informe viejo puede decir «lista para copiar» de otras
 * estaciones o traer otra lista para escuchar con cuidado: por eso la corrida cuenta como fallada (sale con 1) y la
 * última línea no nombra el informe. Antes salía con 0 y decía «… e informe.txt». `quedo`: 'provisorio' (el «CORRIDA EN
 * CURSO» de esta misma corrida), 'anterior' (el de una corrida anterior) o 'ninguno'.
 * @param {string} salida
 * @param {'provisorio' | 'anterior' | 'ninguno'} quedo
 * @param {NodeJS.ErrnoException} err
 */
export function sinInforme(salida, quedo, err) {
  const abierto = abiertoEnOtroPrograma(err)
  const por = abierto
    ? `: está abierto en otro programa que no deja escribirlo (un editor, la vista previa del Explorador, OneDrive mientras lo sube) o es de solo lectura (${err.code})`
    : ` (${err?.code ?? err?.message ?? 'sin motivo'})`
  const loQueQuedo = {
    provisorio: 'El que quedó ahí es el provisorio de esta corrida («CORRIDA EN CURSO»), que no dice qué salió bien ni qué escuchar con cuidado.',
    anterior: 'El que quedó ahí es el de una corrida anterior, no el de esta: no le hagas caso (puede decir «lista para copiar» de otras estaciones).',
    ninguno: 'No quedó ningún informe.',
  }[quedo]
  return `No pude escribir el informe de esta corrida, ${join(salida, 'informe.txt')}${por}. ${loQueQuedo} ${abierto ? 'Cerralo' : 'Revisá la carpeta'} y volvé a correr la herramienta.`
}

/** Corre las tareas de a n a la vez. */
async function enParalelo(tareas, n, fn) {
  let siguiente = 0
  const corredor = async () => {
    while (siguiente < tareas.length) await fn(tareas[siguiente++])
  }
  await Promise.all(Array.from({ length: Math.min(n, tareas.length) }, corredor))
}

/**
 * Un guion: lo lee, lo decodifica (UTF-8 estricto, nunca un .docx) y lo corta con cortarGuion.
 * @returns {{ resultado: ReturnType<typeof cortarGuion> | null, errores: string[], avisos: string[] }}
 */
function leerGuion(ruta, manifiesto, ad) {
  const etiqueta = ad ? 'el guion de audiodescripción' : 'el guion común'
  if (/\.docx$/i.test(ruta)) {
    return {
      resultado: null,
      errores: [`${etiqueta} es un .docx: exportalo como texto (en Google Docs, Archivo > Descargar > Texto sin formato (.txt)); el corte está calibrado sobre ese texto`],
      avisos: [],
    }
  }
  let bytes
  try {
    bytes = readFileSync(ruta)
  } catch (err) {
    return { resultado: null, errores: [`no puedo leer ${etiqueta}, ${ruta} (${err.code === 'ENOENT' ? 'no existe' : err.message})`], avisos: [] }
  }
  const leido = textoDelArchivo(bytes)
  if (!leido.ok) return { resultado: null, errores: [`${etiqueta} ${leido.error}`], avisos: [] }
  const resultado = cortarGuion(leido.texto, manifiesto, { ad })
  return {
    resultado,
    errores: resultado.errores.map((e) => `${etiqueta}: ${e}`),
    avisos: resultado.avisos.map((a) => `${etiqueta}: ${a}`),
  }
}

/** La fecha y la hora de la PC, para la cabecera del informe. */
function fechaDeHoy() {
  const d = new Date()
  const dos = (n) => String(n).padStart(2, '0')
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())} (hora de la PC)`
}

/**
 * El comando. Devuelve (una promesa con) el código de salida: 0, 1 o, con Ctrl+C durante la codificación, 130.
 * @param {string[]} [argv]
 * @param {NodeJS.ProcessEnv} [entorno]
 * @param {{ senales?: import('node:events').EventEmitter }} [opciones]  senales: de dónde llega el SIGINT (process; las
 *   pruebas pasan un EventEmitter propio, así prueban el Ctrl+C sin mandarle una señal al proceso que las corre)
 */
export async function principal(argv = process.argv.slice(2), entorno = process.env, { senales = process } = {}) {
  const args = leerArgumentos(argv, entorno)
  if (!args.ok) {
    console.error(`${args.error}\n${AYUDA}`)
    return 1
  }
  if (args.ayuda) {
    console.log(AYUDA)
    return 0
  }

  // La guarda, antes que nada: ni audioguias/ (ni DIR_AUDIOGUIAS, ni --dir) ni la carpeta de los másters.
  const prohibida = carpetaProhibida(args.salida, args.dir)
  if (prohibida) {
    console.error(
      `No escribo en ${prohibida} (ni adentro): es la carpeta de la audioguía. Los MP3 y las transcripciones entran ahí a ` +
        'mano, con los cuatro archivos de cada estación y después de la escucha (especificación de las audioguías, 7 y ' +
        '12.1): una estación con uno a tres de sus archivos es un error y server/audioguia/pistas.js la saltea entera. Usá ' +
        'tools/salida/audioguias/mp3 (la de siempre).',
    )
    return 1
  }
  if (estaDentro(args.masters, args.salida)) {
    console.error(`La salida no puede ser la carpeta de los másters (ni una de adentro): ${args.masters}. Usá tools/salida/audioguias/mp3.`)
    return 1
  }

  const herramientas = buscarFfmpeg(entorno)
  if (herramientas.falta) {
    console.error(
      `No encuentro ${herramientas.falta}. Instalalo con «${INSTALAR}» (y abrí una terminal nueva: la de antes no ve el PATH ` +
        'nuevo), o poné la ruta de ffmpeg en FFMPEG_PATH y la de ffprobe en FFPROBE_PATH.',
    )
    return 1
  }

  const rutaManifiesto = join(args.dir, MANIFIESTO)
  let manifiesto
  try {
    manifiesto = JSON.parse(readFileSync(rutaManifiesto, 'utf8').replace(/^﻿/, ''))
  } catch (err) {
    console.error(`No puedo leer ${rutaManifiesto} (${err.code === 'ENOENT' ? 'no existe' : err.message}). Con --dir, la carpeta del manifiesto.`)
    return 1
  }
  let nombres
  try {
    nombres = readdirSync(args.masters, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name)
  } catch (err) {
    console.error(`No puedo leer la carpeta de los másters, ${args.masters} (${err.code === 'ENOENT' ? 'no existe' : err.message}).`)
    return 1
  }

  // Una corrida interrumpida antes, en el mismo proceso (las pruebas), no frena los ffmpeg de esta.
  enCurso.cortado = false
  const inicio = Date.now()
  const r = {
    fecha: fechaDeHoy(),
    masters: args.masters,
    salida: args.salida,
    manifiesto: rutaManifiesto,
    totalDelManifiesto: 0,
    guion: args.guion,
    guionAd: args.guionAd,
    solo: args.solo,
    ffmpeg: herramientas.version,
    soxr: herramientas.soxr,
    errores: [],
    avisos: [],
    pistas: [],
    estaciones: [],
    codifico: false,
    segundos: NaN,
    sinMasters: [],
    deAntes: [],
  }
  const progreso = (texto) => console.error(texto)

  // 1. El manifiesto.
  const validado = validarManifiesto(manifiesto)
  const estacionesDelManifiesto = validado.ok ? validado.manifiesto.recorrido.flatMap((g) => g.estaciones) : []
  if (!validado.ok) r.errores.push(...validado.problemas.map((p) => `el manifiesto no pasa el esquema: ${p}`))
  r.totalDelManifiesto = estacionesDelManifiesto.length

  // 2. Los guiones.
  const guiones = { comun: null, ad: null }
  if (validado.ok) {
    for (const [version, ruta] of [['comun', args.guion], ['ad', args.guionAd]]) {
      if (!ruta) continue
      const g = leerGuion(ruta, manifiesto, version === 'ad')
      guiones[version] = g.resultado
      r.errores.push(...g.errores)
      r.avisos.push(...g.avisos)
    }
  }
  if (!args.guion) {
    r.avisos.push(
      'sin --guion: no se escribieron las transcripciones comunes (NN.txt). Salen del guion con tools/audioguia-guiones.mjs ' +
        '(las 35 están en tools/salida/audioguias/guiones/), o pasale --guion a esta herramienta; para copiar una estación hacen falta las cuatro',
    )
  }
  if (!args.guionAd) {
    r.avisos.push('sin --guion-ad: no se escribieron las transcripciones con audiodescripción (NN-ad.txt); hasta que haya ese guion, ninguna estación queda lista para copiar')
  }

  // 3. Los nombres y los pares.
  const pares = armarPares(nombres, estacionesDelManifiesto.map((e) => e.numero), args.solo)
  r.errores.push(...pares.errores)
  r.avisos.push(...pares.avisos)
  r.sinMasters = validado.ok ? pares.sinMasters : []
  if (pares.ignorados.length) r.avisos.push(`--solo: ${cuantos(pares.ignorados.length, 'máster de otra estación quedó', 'másters de otras estaciones quedaron')} afuera`)

  // Las pistas: dos por par, con lo que dice el manifiesto.
  const porNumero = new Map(estacionesDelManifiesto.map((e) => [e.numero, e]))
  for (const par of pares.pares) {
    const est = porNumero.get(par.numero)
    for (const version of ['comun', 'ad']) {
      const g = guiones[version]?.estaciones.find((x) => x.numero === par.numero)
      r.pistas.push({
        numero: par.numero,
        version,
        id: idDePista(par.numero, version),
        titulo: est.titulo,
        voz: (version === 'ad' ? est.vozAd ?? est.voz : est.voz) ?? null,
        kbps: (version === 'ad' ? est.kbpsAd : est.kbps) ?? KBPS_COMUN,
        master: {
          nombre: par[version],
          ruta: join(args.masters, par[version]),
          codec: null,
          contenedor: null,
          hz: null,
          bits: null,
          flotante: false,
          canales: null,
          duracionS: null,
          rms: null,
          caidaDb: null,
        },
        entrada: null,
        lra: null,
        salida: null,
        mp3: null,
        guion: g?.texto ? { duracionGuionS: g.duracionGuionS, lecturaS: g.lecturaS } : null,
        avisos: [],
        errores: [],
      })
    }
  }

  // 4. Cada máster, con ffprobe.
  if (r.pistas.length) progreso(`Revisando ${cuantos(r.pistas.length, 'máster', 'másters')} con ffprobe…`)
  await enParalelo(r.pistas, TRABAJOS * 2, async (p) => {
    const sonda = await correr(herramientas.ffprobe, ['-v', 'error', '-hide_banner', '-of', 'json', '-show_streams', '-show_format', p.master.ruta])
    let probe = null
    try {
      probe = sonda.status === 0 ? JSON.parse(sonda.stdout) : null
    } catch {
      probe = null
    }
    if (!probe) {
      p.errores.push(`ffprobe no lo puede leer: ${final(sonda.stderr) || sonda.error?.message || 'sin detalle'}`)
      return
    }
    const rev = revisarMaster(probe)
    Object.assign(p.master, rev.info)
    p.errores.push(...rev.errores)
    p.avisos.push(...rev.avisos)
    // Un WAV cortado (VA-01): ffprobe no lo dice, porque estima la duración por el tamaño del archivo.
    let cortado = null
    try {
      const { cabeza, total } = cabezaDelArchivo(p.master.ruta)
      cortado = wavCortado(cabeza, total)
    } catch {
      // Si ni se puede abrir, ffprobe tampoco lo habría leído: ya hay un error.
    }
    if (cortado) {
      p.errores.push(
        `está cortado: el encabezado del WAV dice ${duracionConDecimas(cortado.declaradosS)} y el archivo trae ` +
          `${duracionConDecimas(cortado.disponiblesS)} (una copia o una descarga que no terminó): pedí el archivo otra vez`,
      )
    }
    // Un estéreo en contrafase (VA-02): al pasarlo a mono los canales se restan. Se mide antes de la primera pasada,
    // que de otro modo diría «está en silencio» (la exacta) o subiría 40 dB lo que queda de la resta (la casi exacta).
    if (p.master.canales === 2 && !rev.errores.length && !cortado) {
      const c = await correr(herramientas.ffmpeg, argumentosCanales(p.master.ruta))
      try {
        if (c.status !== 0) throw new Error(`ffmpeg no pudo medir sus dos canales: ${final(c.stderr) || c.error?.message}`)
        const rms = leerAstats(c.stderr)
        const canales = revisarCanales(rms)
        p.master.rms = rms
        p.master.caidaDb = canales.caidaDb
        p.avisos = p.avisos.map((a) => (a === AVISO_ESTEREO ? canales.aviso : a))
        p.errores.push(...canales.errores)
        p.avisos.push(...canales.avisos)
      } catch (err) {
        p.errores.push(err.message)
      }
    }
  })

  // 5. La primera pasada (mide), solo si hasta acá no hay errores: un máster en silencio es un error.
  const hayErrores = () => r.errores.length > 0 || r.pistas.some((p) => p.errores.length)
  if (!hayErrores() && r.pistas.length) {
    progreso('Midiendo la sonoridad (primera pasada de loudnorm)…')
    await enParalelo(r.pistas, TRABAJOS, async (p) => {
      const m = await correr(herramientas.ffmpeg, argumentosMedicion(p.master.ruta, p.master.canales))
      try {
        if (m.status !== 0) throw new Error(`ffmpeg falló al medirlo: ${final(m.stderr) || m.error?.message}`)
        const j = leerJsonLoudnorm(m.stderr)
        if (!Number.isFinite(j.input_i) || j.input_i < -70 || j.input_thresh <= -70) throw new Error('está en silencio (o casi): la sonoridad no se puede medir')
        p.entrada = { i: j.input_i, tp: j.input_tp, lra: j.input_lra, thresh: j.input_thresh, offset: Number.isFinite(j.target_offset) ? j.target_offset : 0 }
        p.lra = lraObjetivo(p.entrada)
      } catch (err) {
        p.errores.push(err.message)
      }
    })
  }

  // Si hay errores, solo el informe.
  const armarEstaciones = (transcripciones = new Map()) => {
    const nums = [...new Set(r.pistas.map((p) => p.numero))].sort((a, b) => a - b)
    r.estaciones = nums.map((numero) => {
      const comun = r.pistas.find((p) => p.numero === numero && p.version === 'comun')
      const ad = r.pistas.find((p) => p.numero === numero && p.version === 'ad')
      const t = transcripciones.get(numero) ?? { comun: false, ad: false }
      return { numero, titulo: porNumero.get(numero)?.titulo ?? '', comun, ad, transcripciones: t, lista: Boolean(comun?.mp3 && ad?.mp3 && t.comun && t.ad) }
    })
  }
  // El informe de esta corrida: null si se escribió; si no, el error (lo dice sinInforme, con lo que quedó en su lugar).
  let provisorioEscrito = false
  const escribirInforme = async () => {
    r.segundos = (Date.now() - inicio) / 1000
    try {
      mkdirSync(args.salida, { recursive: true })
    } catch (err) {
      return err
    }
    return await escribirInformeEn(join(args.salida, 'informe.txt'), informe(r))
  }
  // Qué informe quedó en la salida si el de esta corrida no se pudo escribir (un informe.txt que es una carpeta no cuenta).
  const queQuedo = () =>
    provisorioEscrito ? 'provisorio' : statSync(join(args.salida, 'informe.txt'), { throwIfNoEntry: false })?.isFile() ? 'anterior' : 'ninguno'
  if (hayErrores() || !r.pistas.length) {
    if (!r.pistas.length && !hayErrores()) r.errores.push('no hay ningún par de másters para codificar')
    armarEstaciones()
    const noEscrito = await escribirInforme()
    for (const e of r.errores) console.error(`error: ${e}`)
    for (const p of r.pistas) for (const e of p.errores) console.error(`error: ${p.id} («${p.master.nombre}»): ${e}`)
    if (noEscrito) console.error(sinInforme(args.salida, queQuedo(), noEscrito))
    console.error(
      'Hay errores: no codifiqué nada ni escribí ninguna transcripción. ' +
        (noEscrito ? 'Son los de arriba: el informe no se pudo escribir.' : `El detalle, en ${join(args.salida, 'informe.txt')}.`),
    )
    return 1
  }

  // 6. La segunda pasada: normaliza, remuestrea y codifica cada pista a un nombre temporal; la valida y la renombra.
  try {
    mkdirSync(args.salida, { recursive: true })
  } catch (err) {
    console.error(`No puedo escribir en ${args.salida}: ${err.message}`)
    return 1
  }
  // El informe provisorio, que el del final reemplaza: si la corrida se corta antes (Ctrl+C, la terminal cerrada), en la
  // salida no queda el de una corrida anterior diciendo «lista para copiar» al lado de MP3 que ya son de esta (VMC-01).
  // Si no se puede escribir (está abierto en otro programa), lo más probable es que tampoco el del final: al terminar, la
  // corrida da error y sinInforme dice que lo que quedó es el de una corrida anterior (VR-01).
  provisorioEscrito = !(await escribirInformeEn(join(args.salida, 'informe.txt'), informeSinTerminar({ fecha: r.fecha })))
  // Ctrl+C (VMC-01): primero se terminan los ffmpeg y se espera a que suelten sus archivos (en Windows, borrar un archivo
  // que otro proceso tiene abierto da EBUSY, y antes eso tiraba adentro del manejador: la herramienta se caía con el stack
  // y dejaba los .parcial); después se borran los temporales, sin tirar, y no se lanza ninguna pista más. Un NN.mp3 de
  // antes no se borra (la pista no falló: se cortó). El manejador se saca en cuanto llega el primero: un segundo Ctrl+C
  // corta el proceso en seco, como siempre.
  let interrupcion = null
  let avisarInterrupcion
  const interrupcionPedida = new Promise((listo) => (avisarInterrupcion = listo))
  const interrumpir = async () => {
    enCurso.cortado = true
    const hijos = [...enCurso.hijos]
    const cerrados = Promise.all(hijos.map((h) => new Promise((listo) => h.once('close', listo))))
    for (const h of hijos) h.kill()
    let tope
    await Promise.race([cerrados, new Promise((listo) => (tope = setTimeout(listo, ESPERA_AL_INTERRUMPIR_MS)))])
    clearTimeout(tope)
    const quedaron = (await Promise.all([...enCurso.temporales].map(borrar))).filter(Boolean)
    const terminadas = r.pistas.filter((p) => p.mp3).map((p) => p.id)
    // Si no se puede escribir, queda el provisorio, que dice lo mismo. Si tampoco se pudo escribir ese, el que quedó es el
    // de una corrida anterior (al lado de MP3 que ya pueden ser de esta): se dice, como al terminar (VR-01).
    const noEscrito = await escribirInformeEn(join(args.salida, 'informe.txt'), informeSinTerminar({ fecha: r.fecha, interrumpida: true, terminadas, quedaron }))
    if (noEscrito && !provisorioEscrito) console.error(sinInforme(args.salida, queQuedo(), noEscrito))
    console.error(quedaron.length ? `Interrumpido: ${quedaron.join('; ')}.` : 'Interrumpido: borré los MP3 a medio escribir.')
    return 130
  }
  const alInterrumpir = () => {
    senales.off('SIGINT', alInterrumpir)
    interrupcion = interrumpir()
    avisarInterrupcion()
  }
  senales.on('SIGINT', alInterrumpir)
  r.codifico = true
  let hechas = 0
  const codificarPista = async (p) => {
    if (interrupcion) return
    const destino = join(args.salida, `${p.id}.mp3`)
    const temporal = `${destino}.parcial`
    enCurso.temporales.add(temporal)
    try {
      const c = await correr(
        herramientas.ffmpeg,
        argumentosCodificacion({ ruta: p.master.ruta, canales: p.master.canales, medida: p.entrada, lra: p.lra, kbps: p.kbps, soxr: herramientas.soxr, destino: temporal }),
      )
      if (c.status !== 0) throw new Error(`ffmpeg falló al codificar: ${final(c.stderr) || c.error?.message}`)
      const j = leerJsonLoudnorm(c.stderr)
      p.salida = { tipo: j.normalization_type, i: j.output_i, tp: j.output_tp, lra: j.output_lra }
      let leido
      try {
        leido = leerMp3DeArchivo(temporal)
      } catch (err) {
        throw new Error(`el MP3 no pasa el validador del sitio (server/audioguia/mp3.js): ${err.message}`)
      }
      if (leido.kbps !== p.kbps) throw new Error(`el MP3 salió a ${leido.kbps} kbps y el manifiesto declara ${p.kbps}`)
      const cabeza = readFileSync(temporal).subarray(0, 3).toString('latin1')
      if (cabeza === 'ID3') throw new Error('el MP3 salió con una etiqueta ID3v2')
      const e = await correr(herramientas.ffmpeg, argumentosEbur128(temporal))
      if (e.status !== 0) throw new Error(`ffmpeg falló al medir el MP3: ${final(e.stderr) || e.error?.message}`)
      const medido = leerEbur128(e.stderr)
      renameSync(temporal, destino)
      p.mp3 = { ...leido, ...medido }
      if (p.salida.tipo !== 'linear') p.avisos.push('normalización dinámica: loudnorm no pudo usar la lineal (el pico no entraba en -1 dBTP)')
      if (p.mp3.tp > PICO_OBJETIVO) p.avisos.push(`el pico del MP3 decodificado, ${coma(p.mp3.tp)} dBTP, pasa de ${PICO_OBJETIVO}`)
      if (Math.abs(p.mp3.i - SONORIDAD_OBJETIVO) > TOLERANCIA_LU) p.avisos.push(`la sonoridad del MP3, ${coma(p.mp3.i)} LUFS, se aparta más de ${TOLERANCIA_LU} LU de ${SONORIDAD_OBJETIVO}`)
      const tope = p.version === 'ad' ? DURACION_AD_MAX_S : DURACION_COMUN_MAX_S
      if (p.mp3.duracionS > tope) {
        p.avisos.push(`dura ${duracionCorta(p.mp3.duracionS)}: la ficha pide ${p.version === 'ad' ? 'idealmente no más de 2 minutos' : 'de 60 a 90 s'} (el tope técnico es 5 minutos)`)
      }
    } catch (err) {
      // El NN.mp3 de una corrida anterior abierto en otro programa (un reproductor, la vista previa del Explorador, OneDrive
      // mientras lo sube): el renombrado no lo puede reemplazar (VMC-02). Antes, el borrado de abajo volvía a tirar adentro
      // del catch y la herramienta se caía con el stack, los .parcial y el informe de antes.
      const noSePudoReemplazar = err?.syscall === 'rename' && abiertoEnOtroPrograma(err)
      // Con un Ctrl+C de verdad, los ffmpeg lo reciben a la vez que node y pueden terminar (con error) antes de que llegue
      // el SIGINT: se le da un momento, así una pista cortada no se toma por fallada (ni se borra su NN.mp3 de antes).
      if (!interrupcion) await esperar(ESPERA_ANTES_DE_FALLAR_MS)
      p.errores.push(
        noSePudoReemplazar
          ? `no pude reemplazar ${p.id}.mp3: está abierto en otro programa (un reproductor, el Explorador, OneDrive) o es de solo lectura; cerralo y volvé a correr la herramienta`
          : err.message,
      )
      p.mp3 = null
      const t = await borrar(temporal)
      if (t) p.errores.push(t)
      // Un NN.mp3 de una corrida anterior es de otro máster: que no quede como si fuera de esta. Salvo con Ctrl+C (la pista
      // no falló: se cortó, y lo de antes queda como estaba) o si lo que falló fue reemplazarlo (está abierto: tampoco se
      // puede borrar; queda nombrado entre los de corridas anteriores).
      if (!interrupcion && !noSePudoReemplazar) {
        const d = await borrar(destino)
        if (d) p.errores.push(d)
      }
    } finally {
      enCurso.temporales.delete(temporal)
    }
    if (interrupcion) return
    hechas++
    const estado = p.mp3
      ? `${p.salida.tipo === 'linear' ? 'lineal' : 'DINÁMICA'}, ${coma(p.mp3.i)} LUFS, pico ${coma(p.mp3.tp)} dBTP, ${duracionCorta(p.mp3.duracionS)}`
      : `ERROR: ${p.errores.at(-1)}`
    progreso(`[${String(hechas).padStart(String(r.pistas.length).length)}/${r.pistas.length}] ${p.id}: ${estado}`)
  }
  try {
    // Con Ctrl+C no se espera a que terminen las pistas: interrumpir espera a los ffmpeg, con su tope.
    await Promise.race([enParalelo(r.pistas, TRABAJOS, codificarPista), interrupcionPedida])
  } finally {
    senales.off('SIGINT', alInterrumpir)
  }
  if (interrupcion) return await interrupcion

  // 7. Las transcripciones de las estaciones que se codificaron enteras.
  const transcripciones = new Map()
  for (const numero of new Set(r.pistas.map((p) => p.numero))) {
    const enteras = r.pistas.filter((p) => p.numero === numero).every((p) => p.mp3)
    const t = { comun: false, ad: false }
    for (const version of ['comun', 'ad']) {
      const e = guiones[version]?.estaciones.find((x) => x.numero === numero)
      if (!enteras || !e?.texto) continue
      try {
        writeFileSync(join(args.salida, e.archivo), e.texto, 'utf8')
        t[version] = true
      } catch (err) {
        r.errores.push(`no pude escribir ${e.archivo}: ${err.message}`)
      }
    }
    transcripciones.set(numero, t)
  }
  armarEstaciones(transcripciones)

  // Lo que había en la salida de antes y no es de esta corrida.
  const deEstaCorrida = new Set(['informe.txt'])
  for (const p of r.pistas) if (p.mp3) deEstaCorrida.add(`${p.id}.mp3`)
  for (const [numero, t] of transcripciones) {
    if (t.comun) deEstaCorrida.add(`${numeroEnDosCifras(numero)}.txt`)
    if (t.ad) deEstaCorrida.add(`${numeroEnDosCifras(numero)}-ad.txt`)
  }
  try {
    // También un .parcial que no se pudo borrar (está abierto: su error lo dice) o el de una corrida que se cortó en seco.
    r.deAntes = readdirSync(args.salida).filter((n) => /^\d{2}(-ad)?\.(mp3|txt)(\.parcial)?$/i.test(n) && !deEstaCorrida.has(n)).sort()
  } catch {
    r.deAntes = []
  }

  // Sin el informe de esta corrida (VR-01: informe.txt abierto en otro programa), la corrida falla aunque los MP3 hayan
  // salido bien: lo que quedó en la salida no es de esta, y sin él no se sabe qué copiar. Antes salía con 0.
  const noEscrito = await escribirInforme()
  if (noEscrito) console.error(sinInforme(args.salida, queQuedo(), noEscrito))
  const errores = r.errores.length + r.pistas.reduce((n, p) => n + p.errores.length, 0) + (noEscrito ? 1 : 0)
  const avisos = r.avisos.length + r.pistas.reduce((n, p) => n + p.avisos.length, 0)
  const codificadas = r.pistas.filter((p) => p.mp3).length
  const listas = r.estaciones.filter((e) => e.lista).length
  const linea =
    `${codificadas} de ${cuantos(r.pistas.length, 'MP3', 'MP3')} en ${args.salida}` +
    (noEscrito
      ? ', sin el informe de esta corrida (no lo pude escribir): no copies nada a audioguias/ hasta volver a correrla; '
      : ` e informe.txt; ${cuantos(listas, 'estación lista', 'estaciones listas')} para copiar; `) +
    `${cuantos(errores, 'error', 'errores')}, ${cuantos(avisos, 'aviso', 'avisos')}.`
  if (errores) {
    console.error(linea)
    return 1
  }
  console.log(linea)
  return 0
}

if (esPrincipal(import.meta)) {
  const codigo = await principal()
  // Con Ctrl+C, un ffmpeg que no terminó en ESPERA_AL_INTERRUMPIR_MS dejaría el proceso vivo esperándolo: se sale igual.
  if (codigo === 130) process.exit(130)
  process.exitCode = codigo
}
