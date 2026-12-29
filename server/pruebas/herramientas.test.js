// Las herramientas de verificación de tools/ que abren Chrome no dejan salir nada de esta máquina: le pasan a Chrome
// --host-resolver-rules (CLAUDE.md, Verificación: nada sale de 127.0.0.1). El hueco apareció dos veces con el <iframe>
// del mapa de Visitas y Contacto, que cae dentro del margen de la carga diferida y se pide al cargar la página: salía a
// www.google.com desde analitica-check.mjs y vitals.mjs (COD-02 de la verificación de Visitas, 03/11/2026) y desde
// measure.mjs (VR1-01 de la re-verificación, 04/11/2026). Una herramienta nueva que abra Chrome sin la regla hace fallar
// esta prueba. Las que miden un sitio cualquiera (measure, vitals, acordeon-dedo y apertura-perf) la ponen solo con una
// URL local: contra mupa.ar o Render sale todo, a propósito. Sin base, sin Chrome y sin build: lee el código. Que la
// regla funcione (lo de afuera no resuelve y la página local sí carga, también con 127.0.0.1, localhost y [::1]) se
// probó en Chrome headless con measure.mjs tal cual (tools/salida/e6-visitas/corr-2/herr/measure-local.mjs).
// Abre Chrome la que lo lanza con child_process (spawn, spawnSync, execFile, exec…, importado de cualquier forma) o con
// Playwright o Puppeteer, y nombra a Chrome (CHROME_PATH o chrome.exe). Hasta el cierre de E6.3 (VIS-TOOL-02,
// 09/11/2026) solo reconocía spawn(: una que lo abriera con execFile no se veía. La prueba de abajo comprueba con
// ejemplos que la detección los reconoce.
//
// Desde la corrección de la tanda 1 (16/11/2026), dos guardas más, también leyendo los archivos como texto (sin base
// ni navegador), cada una con su control (con ejemplos, la prueba comprueba que lo roto la hace fallar):
// - La guarda del relleno de tools/rutas-check.mjs (VH-06): la herramienta busca en el sitio una lista de marcas
//   escrita a mano (MARCAS_DE_RELLENO) y nada la ataba a lo que las pone. Todo hueco entre corchetes de src/content.js
//   (un literal '[…]', que va junto a su comentario «RELLENO DEL TABLERO:») tiene que estar en esa lista, y la
//   constante con que marcan lo suyo el museo de ejemplo (server/museo.js) y la semilla (server/db/semillas/ejemplo.js)
//   tiene que empezar con una marca de la lista. Sin eso, un hueco nuevo («[Foto pendiente]») llegaba al sitio público
//   sin que rutas-check lo viera.
// - El «seis» del panel y del manual (VPI-02): la ayuda de la pantalla Novedades del panel y el manual dicen en letras
//   cuántas novedades salen en la página principal y en Divulgación, que es NOVEDADES_EN_LA_HOME de
//   server/contenido-publico.js (el panel no puede importarla). La prueba la importa (carga sequelize, sin conectarse
//   a nada) y comprueba que los dos digan ese número, y el manual, el ordinal que sigue («la séptima»).
// Y desde el 19/11/2026 (RT-02, decidido ese día), cómo cuenta rutas-check las marcas: la prueba corre el tramo de la
// búsqueda de tools/rutas-check.mjs con un HTML armado acá. «ejemplo ·» y «prueba ·» en minúsculas cuentan solo al
// comienzo de un texto (a mitad de una frase son contenido real), y escritas tal cual, en cualquier lugar. Desde el
// 26/11/2026 (VD-01 a VD-03 de la verificación de RT-02, pedidos por el desarrollador ese día), otra prueba más del
// mismo tramo: el comienzo de un texto también detrás de un signo que abre o de un emoji, y sin contar los invisibles
// (VD-01); los textos con formato del estado del SSR (el JSON de TipTap) leídos como en la página, con un estado escrito
// como lo escribe el servidor (VD-02); y « MuPa» exceptuado solo cuando cierra el texto, también en mayúsculas (VD-03).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { textoRicoPublicable } from '../../compartido/esquemas/textoRico.js'
import { NOVEDADES_EN_LA_HOME } from '../contenido-publico.js'
import { jsonEnScript } from '../seo.js'

const TOOLS = fileURLToPath(new URL('../../tools/', import.meta.url))
const RAIZ = fileURLToPath(new URL('../../', import.meta.url))
const leer = (...partes) => readFileSync(join(RAIZ, ...partes), 'utf8')

/** El código sin los renglones de comentario: la regla tiene que estar en el código, no nombrada en un comentario. */
const sinComentarios = (codigo) => codigo.replace(/^\s*\/\/.*$/gm, '')

/**
 * ¿Este código abre Chrome? Lo lanza con child_process (como sea que lo importe: spawn, execFile, exec, fork…) o con
 * Playwright o Puppeteer, y lo nombra. Las expresiones para measure.mjs (collage-check.js, carrusel-check.js…) no
 * lanzan nada: corren adentro del Chrome de measure.mjs.
 */
function abreChrome(codigo) {
  const lanza = /['"](?:node:)?child_process['"]/.test(codigo) || /['"](?:playwright|puppeteer)[\w/-]*['"]/.test(codigo)
  return lanza && /CHROME_PATH|chrome\.exe/.test(codigo)
}

/** Lo que le falta a una herramienta que abre Chrome, o null. */
function problemaDeRegla(codigo) {
  if (!/--host-resolver-rules=/.test(codigo)) return 'abre Chrome sin --host-resolver-rules'
  // MAP * vale también para las direcciones IP: la que trata [::1] como local y no la excluye (como ::1, sin corchetes)
  // no carga una URL [::1] (vitals.mjs, entre la ronda 1 y la 2 de la corrección de Visitas).
  if (/MAP \* ~NOTFOUND/.test(codigo) && codigo.includes("'[::1]'") && !/MAP \* ~NOTFOUND[^'\n]*EXCLUDE ::1\b/.test(codigo)) {
    return 'trata [::1] como local y su regla no lo excluye'
  }
  return null
}

test('la detección reconoce las formas de abrir Chrome y no confunde lo que no lo abre (VIS-TOOL-02)', () => {
  const CHROME = "const ruta = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'\n"
  const abren = {
    spawn: "import { spawn } from 'node:child_process'\n" + CHROME + 'spawn(ruta, [])',
    execFile: "import { execFile } from 'node:child_process'\n" + CHROME + 'execFile(ruta, [])',
    'exec como método': "import * as cp from 'child_process'\n" + CHROME + 'cp.exec(`"${ruta}" --headless=new`)',
    spawnSync: "const { spawnSync } = require('node:child_process')\n" + CHROME + 'spawnSync(ruta, [])',
    'import dinámico': CHROME + "const { execFileSync } = await import('node:child_process')\nexecFileSync(ruta, [])",
    puppeteer: "import puppeteer from 'puppeteer-core'\nawait puppeteer.launch({ executablePath: process.env.CHROME_PATH })",
    playwright: "import { chromium } from 'playwright'\nawait chromium.launch({ executablePath: process.env.CHROME_PATH })",
  }
  for (const [forma, codigo] of Object.entries(abren)) {
    assert.ok(abreChrome(codigo), `no reconoce ${forma}`)
    assert.equal(problemaDeRegla(codigo), 'abre Chrome sin --host-resolver-rules', forma)
  }
  // Con la regla, y con [::1] excluido cuando lo trata como local, no le falta nada.
  const conRegla = `${abren.execFile}\n['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ::1, EXCLUDE localhost']\n['127.0.0.1', '[::1]']`
  assert.equal(problemaDeRegla(conRegla), null)
  assert.match(problemaDeRegla(conRegla.replace(', EXCLUDE ::1', '')), /\[::1\]/)
  // No abren Chrome: una expresión regular (/x/.exec(…)), un proceso que no es Chrome, y Chrome nombrado sin lanzarlo.
  const noAbren = {
    'regex.exec': CHROME + 'const m = /a(b)/.exec(texto)',
    'otro proceso': "import { execFile } from 'node:child_process'\nexecFile('node', ['--version'])",
    'solo el nombre': CHROME + 'console.log(ruta)',
  }
  for (const [caso, codigo] of Object.entries(noAbren)) assert.ok(!abreChrome(codigo), caso)
})

// El scroll horizontal de la página se mide contra document.documentElement.clientWidth y no contra innerWidth: con el
// viewport de celular que emula measure.mjs debajo de 768 px (mobile: true), innerWidth crece hasta el ancho del
// contenido y "scrollWidth > innerWidth" nunca da verdadero (VDIS-02 de la verificación del cierre de E6.3, 09/11/2026:
// las recetas no podían ver un desborde debajo de 768 px).
const COMPARA_CON_INNERWIDTH = /scrollWidth\s*>=?\s*(?:window\.)?innerWidth\b|\binnerWidth\s*<=?\s*[\w.]*scrollWidth/

test('la detección de la comparación con innerWidth (VDIS-02)', () => {
  for (const malo of [
    'document.documentElement.scrollWidth > innerWidth',
    'document.documentElement.scrollWidth >= window.innerWidth',
    'innerWidth < document.documentElement.scrollWidth',
  ]) assert.match(malo, COMPARA_CON_INNERWIDTH, malo)
  for (const bueno of [
    'document.documentElement.scrollWidth > document.documentElement.clientWidth',
    'fila.scrollWidth - fila.clientWidth > 1',
    'const ancho = innerWidth',
  ]) assert.doesNotMatch(bueno, COMPARA_CON_INNERWIDTH, bueno)
})

test('las recetas de tools/ miden el scroll horizontal contra clientWidth, no contra innerWidth (VDIS-02)', () => {
  const comparan = []
  for (const nombre of readdirSync(TOOLS).sort()) {
    if (!/\.m?js$/.test(nombre)) continue
    const codigo = sinComentarios(readFileSync(join(TOOLS, nombre), 'utf8'))
    assert.doesNotMatch(codigo, COMPARA_CON_INNERWIDTH, `${nombre} compara el scroll horizontal con innerWidth`)
    if (/documentElement\.scrollWidth\s*>\s*document\.documentElement\.clientWidth/.test(codigo)) comparan.push(nombre)
  }
  // Si esto falla, las recetas cambiaron de forma de medirlo y la prueba dejó de verlas.
  for (const nombre of ['carrusel-check.js', 'collage-check.js', 'areas-check.js', 'mosaico-check.js', 'parallax-ejes.js', 'parallax-expr.js']) {
    assert.ok(comparan.includes(nombre), `${nombre} ya no mide el scroll horizontal de la página (${comparan.join(', ')})`)
  }
})

test('toda herramienta de tools/ que abre Chrome le pasa --host-resolver-rules (VR1-01)', () => {
  const lanzan = []
  for (const nombre of readdirSync(TOOLS).sort()) {
    if (!/\.m?js$/.test(nombre)) continue
    const codigo = sinComentarios(readFileSync(join(TOOLS, nombre), 'utf8'))
    if (!abreChrome(codigo)) continue
    lanzan.push(nombre)
    const problema = problemaDeRegla(codigo)
    assert.equal(problema, null, `${nombre} ${problema}`)
  }
  // Si esto falla, cambió cómo se abre Chrome y la prueba dejó de ver a las herramientas que lo abren.
  for (const nombre of ['measure.mjs', 'vitals.mjs', 'analitica-check.mjs', 'manual.mjs', 'acordeon-dedo.mjs', 'apertura-perf.mjs', 'menu-check.mjs', 'mapa-check.mjs']) {
    assert.ok(lanzan.includes(nombre), `no se reconoce que ${nombre} abre Chrome (${lanzan.join(', ')})`)
  }
})

// ---------- La guarda del relleno de tools/rutas-check.mjs (VH-06 de la verificación de la tanda 1, 16/11/2026)

/** MARCAS_DE_RELLENO de tools/rutas-check.mjs, leída del código (la herramienta es un script: no exporta nada). */
function marcasDeRelleno(codigo) {
  const lista = /^const MARCAS_DE_RELLENO = \[(.*)\]$/m.exec(codigo)?.[1]
  assert.ok(lista, 'no encuentro «const MARCAS_DE_RELLENO = […]», en un renglón, en tools/rutas-check.mjs')
  return [...lista.matchAll(/'([^']*)'/g)].map((m) => m[1])
}

// Cuántos renglones más abajo de su comentario «RELLENO DEL TABLERO:» puede estar un hueco para ser «el de al lado»
// (hoy, hasta 19: los tres documentales de El Museo).
const CERCA = 30
// Literales entre corchetes, o que dicen «a confirmar», de src/content.js que NO son un hueco de relleno (hoy, ninguno).
const NO_SON_HUECOS = new Set([])

/**
 * Los huecos de un content.js: los textos del código que son solo algo entre corchetes ('[—]', "[Rol]") y, desde el
 * 22/12/2026, los que dicen «a confirmar» ('Contenido a confirmar', 'Dispositivos (cifra a confirmar)'), cada uno
 * con su renglón y si tiene arriba, cerca, un comentario «RELLENO DEL TABLERO:». Lo que está en un renglón de
 * comentario no cuenta (los comentarios nombran los huecos): ni un renglón «//» ni uno de adentro de un comentario de
 * bloque («/* … *\/» o «/** … *\/», que pueden ocupar varios renglones; lo que sigue en el renglón después del cierre sí
 * cuenta). Hasta la ronda 3 de la corrección de la tanda 1 (RT-04 de la re-verificación, 17/11/2026) solo salteaba
 * los «//»: un JSDoc que nombrara un hueco entre comillas hacía fallar la prueba sin motivo.
 */
function huecosDe(codigo) {
  const huecos = []
  let comentario = -Infinity
  let enBloque = false
  for (const [i, renglonEntero] of codigo.split('\n').entries()) {
    let renglon = renglonEntero
    if (enBloque || /^\s*\/\*/.test(renglon)) {
      const desde = enBloque ? 0 : renglon.indexOf('/*') + 2
      const cierre = renglon.indexOf('*/', desde)
      if (renglon.slice(0, cierre < 0 ? undefined : cierre).includes('RELLENO DEL TABLERO:')) comentario = i
      enBloque = cierre < 0
      if (enBloque) continue
      renglon = renglon.slice(cierre + 2)
    }
    if (/^\s*\/\//.test(renglon)) {
      if (renglon.includes('RELLENO DEL TABLERO:')) comentario = i
      continue
    }
    for (const m of renglon.matchAll(/(['"`])(\[[^\]'"`]{1,80}\]|[^'"`]*\ba confirmar\b[^'"`]*)\1/g)) {
      huecos.push({ hueco: m[2], renglon: i + 1, conComentario: i - comentario <= CERCA })
    }
  }
  return huecos
}

/** La constante con que un archivo marca su contenido de ejemplo: const EJEMPLO = '…'. */
const constanteDeEjemplo = (codigo) => /^const EJEMPLO = '([^']*)'$/m.exec(codigo)?.[1] ?? null

/** Lo que la guarda de rutas-check no vería: una lista de problemas, vacía si está todo atado. */
function problemasDeLaGuarda({ marcas, contenido, deEjemplo }) {
  const problemas = []
  const vistos = new Set()
  for (const { hueco, renglon, conComentario } of huecosDe(contenido)) {
    // Un hueco entre corchetes es la marca entera; un texto «a confirmar» puede tenerla adentro.
    const marcado = hueco.startsWith('[') ? marcas.includes(hueco) : marcas.some((marca) => hueco.includes(marca))
    if (marcado || NO_SON_HUECOS.has(hueco) || vistos.has(hueco)) continue
    vistos.add(hueco)
    problemas.push(
      conComentario
        ? `src/content.js, renglón ${renglon}: el hueco «${hueco}» es relleno (está junto a un «RELLENO DEL TABLERO:») y no está en MARCAS_DE_RELLENO de tools/rutas-check.mjs: sumalo ahí, o rutas-check no lo ve en el sitio`
        : `src/content.js, renglón ${renglon}: «${hueco}» es un texto ${hueco.startsWith('[') ? 'entre corchetes' : '«a confirmar»'} sin su comentario «RELLENO DEL TABLERO:» cerca: si es relleno, ponele el comentario (DV10 e IN4) y sumalo a MARCAS_DE_RELLENO de tools/rutas-check.mjs; si no lo es, a NO_SON_HUECOS de esta prueba`,
    )
  }
  for (const [archivo, codigo] of Object.entries(deEjemplo)) {
    const valor = constanteDeEjemplo(codigo)
    if (valor === null) problemas.push(`${archivo}: no encuentro «const EJEMPLO = '…'» (con lo que marca su contenido de ejemplo)`)
    else if (!marcas.some((marca) => valor.startsWith(marca))) {
      problemas.push(`${archivo}: su contenido de ejemplo empieza con «${valor}», que no empieza con ninguna marca de MARCAS_DE_RELLENO de tools/rutas-check.mjs (${marcas.join(', ')})`)
    }
  }
  return problemas
}

// Dónde se arregla cada marca (REV1-01 de la re-verificación de los ajustes de la reunión, 28/12/2026): las de ejemplo las
// carga el panel y las demás están escritas en src/content.js. rutas-check las separa con SIN_DISTINGUIR_MAYUSCULAS.
test('rutas-check: «Contenido a confirmar» manda a src/content.js, y solo lo que empieza con «EJEMPLO ·» o «PRUEBA ·», al panel', () => {
  const codigo = readFileSync(join(TOOLS, 'rutas-check.mjs'), 'utf8')
  assert.match(codigo, /\n    const deEjemplo = \(marca\) => SIN_DISTINGUIR_MAYUSCULAS\.has\(marca\)\n/)
  assert.match(codigo, /\nconst SIN_DISTINGUIR_MAYUSCULAS = new Set\(\['EJEMPLO ·', 'PRUEBA ·'\]\)\n/)
  assert.match(codigo, /\n    if \(\[\.\.\.halladas\]\.some\(\(marca\) => !deEjemplo\(marca\)\)\) \{\n      info\.push\('relleno: los huecos [^\n]*src\/content\.js/)
  assert.match(codigo, /\n    if \(\[\.\.\.halladas\]\.some\(deEjemplo\)\) \{\n      info\.push\('relleno: lo que empieza con [^\n]* en el panel /)
})

test('el control de la guarda del relleno: un hueco sin marca o una constante de ejemplo cambiada la hacen fallar (VH-06)', () => {
  const marcas = ['[—]', '[Rol]', 'EJEMPLO ·']
  const deEjemplo = { 'server/museo.js': "const EJEMPLO = 'EJEMPLO · '\n" }
  const contenido = [
    "export const elMuseo = {",
    "  // RELLENO DEL TABLERO: las cifras. El tablero dice \"200\"; va \"[—]\" y, en el equipo, \"[Otro hueco]\".",
    "  cifras: [{ cifra: '[—]', rotulo: 'Piezas' }],",
    "  equipo: [{ nombre: 'Ana', rol: \"[Rol]\" }],",
    "}",
  ].join('\n')
  // Todo atado: los dos huecos están en la lista y lo nombrado en el comentario no cuenta.
  assert.deepEqual(problemasDeLaGuarda({ marcas, contenido, deEjemplo }), [])
  assert.deepEqual(huecosDe(contenido).map((h) => [h.hueco, h.renglon, h.conComentario]), [['[—]', 3, true], ['[Rol]', 4, true]])
  // Sin una marca en la lista (como si se la sacara de rutas-check.mjs), su hueco aparece.
  const sinRol = problemasDeLaGuarda({ marcas: ['[—]', 'EJEMPLO ·'], contenido, deEjemplo })
  assert.equal(sinRol.length, 1)
  assert.match(sinRol[0], /renglón 4: el hueco «\[Rol\]» es relleno/)
  // Un hueco nuevo, con su comentario o sin él (ahí lo dice): los dos fallan, una vez cada uno.
  const nuevo = `${contenido}\n// RELLENO DEL TABLERO: la foto.\nexport const foto = { alt: '[Foto pendiente]', otra: '[Foto pendiente]' }`
  assert.match(problemasDeLaGuarda({ marcas, contenido: nuevo, deEjemplo }).join('\n'), /^src\/content\.js, renglón 7: el hueco «\[Foto pendiente\]» es relleno.*$/)
  const lejos = `${contenido}\n${'\n'.repeat(CERCA + 1)}export const algo = { titulo: \`[Sin título]\` }`
  assert.match(problemasDeLaGuarda({ marcas, contenido: lejos, deEjemplo }).join('\n'), /^src\/content\.js, renglón \d+: «\[Sin título\]» es un texto entre corchetes sin su comentario.*$/)
  // Un texto «a confirmar» (22/12/2026): vale con la marca entera o adentro de un texto más largo; sin ella, falla.
  const porConfirmar = [
    '// RELLENO DEL TABLERO: falta el texto del museo.',
    "export const tarjeta = { titulo: 'Transporte', texto: 'Contenido a confirmar' }",
    "export const cifra = { rotulo: 'Dispositivos interactivos (cifra a confirmar)' }",
  ].join('\n')
  const conLasDos = [...marcas, 'Contenido a confirmar', '(cifra a confirmar)']
  assert.deepEqual(problemasDeLaGuarda({ marcas: conLasDos, contenido: porConfirmar, deEjemplo }), [])
  const sinLasDos = problemasDeLaGuarda({ marcas, contenido: porConfirmar, deEjemplo })
  assert.equal(sinLasDos.length, 2, sinLasDos.join('\n'))
  assert.match(sinLasDos[0], /renglón 2: el hueco «Contenido a confirmar» es relleno/)
  assert.match(sinLasDos[1], /renglón 3: el hueco «Dispositivos interactivos \(cifra a confirmar\)» es relleno/)
  assert.match(
    problemasDeLaGuarda({ marcas, contenido: "export const x = { dato: 'Valor a confirmar' }", deEjemplo }).join('\n'),
    /^src\/content\.js, renglón 1: «Valor a confirmar» es un texto «a confirmar» sin su comentario.*$/,
  )
  // No son huecos: una clase de Tailwind, un texto que tiene corchetes adentro y un arreglo.
  const noSon = "const a = { clase: 'w-[10rem]', texto: 'Sala [A] del museo', lista: ['a', 'b'] }"
  assert.deepEqual(huecosDe(noSon), [])
  // Lo que está adentro de un comentario de bloque no cuenta, en uno o en varios renglones (RT-04, 17/11/2026: un JSDoc
  // que nombraba «'[Nombre]'» hacía fallar la guarda); lo que sigue al cierre, en el mismo renglón, sí; y un comentario
  // de bloque «RELLENO DEL TABLERO:» vale como el de «//».
  const enBloques = [
    '/**',
    " * El formato de un hueco: '[Nombre]', con su comentario al lado.",
    ' */',
    "/* '[En un renglón]' */ export const tras = '[Tras el cierre]'",
    '/* RELLENO DEL TABLERO: el texto.',
    " * sigue el comentario '[Adentro]'",
    " */ export const relleno = '[Con comentario]'",
  ].join('\n')
  assert.deepEqual(huecosDe(enBloques).map((h) => [h.hueco, h.renglon, h.conComentario]), [
    ['[Tras el cierre]', 4, false],
    ['[Con comentario]', 7, true],
  ])
  // La constante de ejemplo: si cambia y deja de empezar con una marca, o si no está.
  assert.match(problemasDeLaGuarda({ marcas, contenido, deEjemplo: { 'server/museo.js': "const EJEMPLO = 'Ejemplo: '\n" } })[0], /empieza con «Ejemplo: »/)
  assert.match(problemasDeLaGuarda({ marcas, contenido, deEjemplo: { 'server/museo.js': "const OTRA = 'x'\n" } })[0], /no encuentro «const EJEMPLO/)
  assert.match(problemasDeLaGuarda({ marcas: ['[—]', '[Rol]'], contenido, deEjemplo })[0], /no empieza con ninguna marca/)
  // Y la lista se lee del código de la herramienta.
  assert.deepEqual(marcasDeRelleno("const X = 1\nconst MARCAS_DE_RELLENO = ['[—]', 'EJEMPLO ·']\n"), ['[—]', 'EJEMPLO ·'])
  assert.throws(() => marcasDeRelleno('const MARCAS = []'), /no encuentro/)
})

test('la guarda del relleno de rutas-check: los huecos de content.js y el contenido de ejemplo llevan una marca que busca (VH-06)', () => {
  const marcas = marcasDeRelleno(leer('tools', 'rutas-check.mjs'))
  assert.ok(marcas.length > 0, 'MARCAS_DE_RELLENO está vacía')
  const problemas = problemasDeLaGuarda({
    marcas,
    contenido: leer('src', 'content.js'),
    deEjemplo: {
      'server/museo.js': leer('server', 'museo.js'),
      'server/db/semillas/ejemplo.js': leer('server', 'db', 'semillas', 'ejemplo.js'),
    },
  })
  assert.deepEqual(problemas, [], problemas.join('\n'))
})

// ---------- Cómo cuenta rutas-check las marcas (RT-02 de la re-verificación de la tanda 1, decidido el 19/11/2026)
// «Ejemplo ·» y «prueba ·» en minúsculas cuentan solo al COMIENZO de un texto: un contenido real que las tiene a mitad
// de una frase («Un buen ejemplo · de divulgación», «A prueba · de agua») no es una marca. Hasta ese día contaban, y en
// el corte del dominio eran una falla por página (de 8 piezas reales, 4 marcadas: 11 fallas en vez de 2). Las
// escritas tal cual («EJEMPLO ·», «PRUEBA ·») cuentan en cualquier lugar. La herramienta es un script (no exporta nada): la prueba
// toma de su código el tramo de la búsqueda, de «const MARCAS_DE_RELLENO» a «const textoDeMarcas» (sin el resto: ese
// tramo no usa nada de afuera), y lo corre con un HTML armado acá. Su control: con la rutas-check de antes del arreglo,
// esta prueba falla (tools/salida/tanda-1/decisiones-19/impl/, no versionado). Desde el 26/11/2026 (VD-03), « MuPa»
// exceptúa también la mayúscula exacta cuando cierra el texto: «<title>PRUEBA · MuPa</title>» ya no cuenta.

/**
 * La búsqueda de las marcas de tools/rutas-check.mjs, tomada de su código: { marcas(html), MARCAS, estadoComoLaPagina }
 * (la última, la del estado del SSR, VD-02; null si el tramo no la tiene).
 */
function busquedaDeMarcas(codigo) {
  const desde = codigo.indexOf('\nconst MARCAS_DE_RELLENO = [')
  const hasta = codigo.indexOf('\nconst textoDeMarcas = ', desde)
  assert.ok(desde >= 0 && hasta > desde, 'no encuentro en tools/rutas-check.mjs el tramo de «const MARCAS_DE_RELLENO = [» a «const textoDeMarcas =»')
  const devolver = 'return { marcasDeRelleno, MARCAS_DE_RELLENO, estado: typeof estadoComoLaPagina === "function" ? estadoComoLaPagina : null }'
  const { marcasDeRelleno: buscar, MARCAS_DE_RELLENO: MARCAS, estado } = new Function(`${codigo.slice(desde, hasta)}\n${devolver}`)()
  return { marcas: (html) => Object.fromEntries(buscar(html)), MARCAS, estadoComoLaPagina: estado }
}

test('rutas-check: «Contenido a confirmar» y «(cifra a confirmar)» cuentan en el HTML, y un texto real parecido no', () => {
  const { marcas } = busquedaDeMarcas(leer('tools', 'rutas-check.mjs'))
  assert.deepEqual(marcas('<li><p>Información</p><h3>Transporte público</h3><p class="x">Contenido a confirmar</p></li>'.repeat(3)), { 'Contenido a confirmar': 3 })
  assert.deepEqual(marcas('<dt>Dispositivos interactivos (cifra a confirmar)</dt>'), { '(cifra a confirmar)': 1 })
  assert.deepEqual(marcas('<p>Confirmá la asistencia 15 días antes.</p><p>Horario a confirmar con la sala.</p>'), {})
})

// Al sumar esas dos, la ayuda siguió nombrando las de antes, y al encontrarlas la información del final mandaba a arreglar
// «los huecos entre corchetes» (VCO-04 de la verificación, 28/12/2026).
test('rutas-check --ayuda nombra todas las marcas que busca', () => {
  const { MARCAS } = busquedaDeMarcas(leer('tools', 'rutas-check.mjs'))
  const ayuda = execFileSync(process.execPath, [join(TOOLS, 'rutas-check.mjs'), '--url', 'http://127.0.0.1/', '--ayuda'], { encoding: 'utf8' })
  for (const marca of MARCAS) assert.ok(ayuda.includes(`«${marca}»`), `la ayuda no nombra «${marca}»`)
})

test('rutas-check: «ejemplo ·» y «prueba ·» en minúsculas cuentan solo al comienzo de un texto; las mayúsculas, en cualquier lugar (RT-02)', () => {
  const { marcas, MARCAS } = busquedaDeMarcas(leer('tools', 'rutas-check.mjs'))
  assert.ok(MARCAS.includes('EJEMPLO ·') && MARCAS.includes('PRUEBA ·'), MARCAS.join(', '))
  // Contenido real, con las dos a mitad de una frase: en el <title>, las etiquetas para compartir, el JSON-LD, lo que
  // se ve (con formato: una negrita, un enlace) y el estado. Ninguna cuenta.
  const reales = [
    '<title>Un buen ejemplo · de divulgación · MuPa</title>',
    '<meta property="og:title" content="A prueba · de agua: cómo se guardan los fósiles">',
    '<script type="application/ld+json">{"headline":"Una muestra a prueba · del tiempo"}</script>',
    '<h1 class="x">A prueba · de agua</h1>',
    '<p>Este taller es un <strong class="font-bold">buen ejemplo</strong> · de cómo se dibuja un dinosaurio.</p>',
    '<p>Más información en <a href="https://example.com/prueba">la página de la prueba</a> · inscripción abierta.</p>',
    '<p>Por ejemplo · los cinodontes tenían pelo.</p>',
    '<p>Por ejemplo&nbsp;&middot; los cinodontes, y a prueba &#183; de agua.</p>',
    '<img alt="Un buen ejemplo · de restauración" src="/x.webp">',
    '<p>El contraejemplo · de Darwin y la contraprueba · del laboratorio.</p>',
    '<script id="estado" type="application/json">{"titulo":"Un buen ejemplo · de divulgación","resumen":"Fue a prueba · de todo"}</script>',
  ]
  for (const html of reales) assert.deepEqual(marcas(html), {}, html)
  assert.deepEqual(marcas(reales.join('\n')), {})
  // Las marcas de verdad, al comienzo de un texto: un título, un párrafo, el enlace de una tarjeta, un atributo, un
  // valor del JSON, entre comillas, con entidades o partida por el formato. Cuentan, una vez cada aparición.
  const casos = [
    ['<title>prueba · borrar después · MuPa</title>', { 'PRUEBA ·': 1 }],
    ['<h1 class="x">Ejemplo · Huellas del Triásico</h1>', { 'EJEMPLO ·': 1 }],
    ['<h3 class="x"><a href="/novedades/x" class="y">prueba · borrar después</a></h3>', { 'PRUEBA ·': 1 }],
    ['<meta property="og:title" content="prueba · borrar después">', { 'PRUEBA ·': 1 }],
    ['<img alt="Ejemplo · foto de la fachada" src="/x.webp">', { 'EJEMPLO ·': 1 }],
    ['<script type="application/ld+json">{"headline":"Ejemplo · charla","name":"prueba · otra"}</script>', { 'EJEMPLO ·': 1, 'PRUEBA ·': 1 }],
    ['<p>  prueba · con espacios adelante</p>', { 'PRUEBA ·': 1 }],
    ['<p>“Ejemplo · entre comillas”, «prueba · también» y ‘ejemplo · simples’</p>', { 'EJEMPLO ·': 2, 'PRUEBA ·': 1 }],
    ['<p><strong class="font-bold">Ejemplo</strong> · partida por la negrita</p>', { 'EJEMPLO ·': 1 }],
    ['<p>Ejemplo&nbsp;&#183; con entidades</p><p>prueba &middot; otra</p>', { 'EJEMPLO ·': 1, 'PRUEBA ·': 1 }],
    // Escritas tal cual, en mayúsculas: también a mitad de una frase, en un atributo y con una entidad.
    ['<p>Un texto con EJEMPLO · en el medio y PRUEBA &middot; con entidad.</p>', { 'EJEMPLO ·': 1, 'PRUEBA ·': 1 }],
    ['<img alt="Foto PRUEBA · de la sala" src="/x.webp">', { 'PRUEBA ·': 1 }],
  ]
  for (const [html, esperado] of casos) assert.deepEqual(marcas(html), esperado, html)
  // « MuPa»: el final del <title> de toda página interna. Una novedad que se llama «Prueba» o «Ejemplo» no es una marca,
  // y desde VD-03 (26/11/2026) tampoco escrita tal cual, en mayúsculas, cuando « MuPa» cierra el texto (hasta ese día
  // «PRUEBA · MuPa» contaba: lo deja en su <title> un título real como «MUSEO A PRUEBA»; los casos, en la prueba de
  // abajo). Pegado a otra palabra («MuPaleo») no es el final del título.
  assert.deepEqual(marcas('<title>Prueba · MuPa</title><meta property="og:title" content="Ejemplo · MuPa">'), {})
  assert.deepEqual(marcas('<title>PRUEBA · MuPa</title>'), {}, '<title>PRUEBA · MuPa</title>')
  assert.deepEqual(marcas('<p>Ejemplo · MuPaleo</p>'), { 'EJEMPLO ·': 1 })
  // Una marca no se arma con el final de un párrafo y el comienzo del siguiente.
  assert.deepEqual(marcas('<p>Un buen ejemplo</p><p>· primer punto</p>'), {})
  // Los huecos de content.js, tal cual, en cualquier lugar.
  assert.deepEqual(marcas('<dd>[—]</dd><p>El cargo: [Rol] y [Nombre del integrante].</p>'), { '[—]': 1, '[Nombre del integrante]': 1, '[Rol]': 1 })
  // Y si el tramo cambia de forma, la prueba lo dice (no pasa callada).
  assert.throws(() => busquedaDeMarcas('const OTRA = 1'), /no encuentro en tools\/rutas-check\.mjs el tramo/)
})

// ---------- Lo que dejó la verificación de RT-02 (VD-01 a VD-03, decisiones-19/verif; pedidos el 26/11/2026)
// - VD-01: con RT-02, una marca en minúsculas al comienzo de un texto pero detrás de un signo que abre («(prueba · no
//   publicar)», «¡Prueba · borrar!», «🧪 prueba · borrar después») o de un espacio de ancho cero había dejado de
//   contar. Vuelve a contar; detrás de un punto («1. prueba ·», «Lo vimos. Ejemplo ·») o de una palabra, no.
// - VD-02: en el estado del SSR, un texto con formato va como el JSON de TipTap, partido en un nodo en cada cambio de
//   formato, y un texto real a mitad de una frase después de una negrita o de un enlace («Es un **buen** ejemplo ·
//   de…») contaba ahí y no en la página. Ahora el estado se lee como la página: los textos de un párrafo seguidos, el
//   corte entre dos bloques y un espacio en un salto de renglón, como el <br>. El estado de esta prueba lo escribe
//   jsonEnScript (server/seo.js), como el servidor, y sus documentos pasan por textoRicoPublicable
//   (compartido/esquemas/textoRico.js): son de la forma que guarda el panel.
// - VD-03: « MuPa» exceptúa una marca solo cuando cierra el texto (como termina el <title>), y también en mayúsculas.
// Y lo que ya contaba sigue contando: las 30 marcas «de manual» y los 6 textos reales a mitad de una frase de la matriz
// de decisiones-19/verif (salvo «<title>PRUEBA · MuPa</title>», que con VD-03 deja de contar). Sus controles: con la
// rutas-check de 85922fc y con cada arreglo roto, esta prueba falla (tools/salida/tanda-1/relleno-26/impl/, no
// versionado). Con dos casos más desde la corrección (VB-01: el subtítulo con una negrita en el medio y un signo que
// abre unas letras antes de la marca), también sin el subtítulo entre lo que se lee seguido y sin el «$» del final de
// ABRE_CON_UN_SIGNO (tools/salida/tanda-1/relleno-26/corr-1/, no versionado).

const cp = (...puntos) => String.fromCodePoint(...puntos)
const BARRA = String.fromCharCode(92)
/** El <script id="estado"> como lo escribe el servidor (server/ssr.js, con jsonEnScript de server/seo.js). */
const estadoHtml = (valor) => `<script id="estado" type="application/json">${jsonEnScript(valor)}</script>`
const trozo = (text, marks) => (marks ? { type: 'text', text, marks } : { type: 'text', text })
const NEGRITA = [{ type: 'bold' }]
const ENLACE = [{ type: 'link', attrs: { href: 'https://example.com/guia' } }]
const SALTO = { type: 'hardBreak' }
const parrafo = (...content) => ({ type: 'paragraph', content })
/** Un documento de TipTap como lo guarda el panel: la prueba comprueba que ya esté en la forma canónica. */
function documento(...content) {
  const doc = { type: 'doc', content }
  assert.deepEqual(textoRicoPublicable(doc), doc, `el documento de la prueba no está en la forma canónica: ${JSON.stringify(doc)}`)
  return doc
}

test('rutas-check: detrás de un signo que abre (VD-01), el estado leído como la página (VD-02) y « MuPa» solo al final de un texto (VD-03)', () => {
  const { marcas, estadoComoLaPagina } = busquedaDeMarcas(leer('tools', 'rutas-check.mjs'))
  const probar = (html, esperado) => {
    const dio = marcas(html)
    assert.deepEqual(dio, esperado, `con este HTML:\n${html}\ndio ${JSON.stringify(dio)} y se esperaba ${JSON.stringify(esperado)}`)
  }
  const E = { 'EJEMPLO ·': 1 }
  const P = { 'PRUEBA ·': 1 }

  // VD-01: al comienzo de un texto, detrás de un signo que abre, de un emoji (con su selector de variación o sin él) o
  // de invisibles de ancho cero, en lo que se ve, en un atributo y en el estado.
  for (const [html, esperado] of [
    ['<p>(prueba · no publicar)</p>', P],
    ['<p>[prueba · borrar]</p>', P],
    ['<p>¡Prueba · borrar!</p>', P],
    ['<h1 class="x">¿Ejemplo · de qué?</h1>', E],
    ['<p>— ejemplo · con raya</p>', E],
    ['<p>– prueba · con semirraya</p>', P],
    ['<p>- prueba · con guion</p>', P],
    ['<p>• prueba · con viñeta</p>', P],
    ['<p>* prueba · con asterisco</p><p>*prueba · pegada al asterisco</p>', { 'PRUEBA ·': 2 }],
    ['<p># prueba · con numeral</p>', P],
    ['<h3 class="x"><a href="/novedades/x" class="y">🧪 prueba · borrar después</a></h3>', P],
    [`<p>🧪${cp(0xfe0f)} prueba · con el selector de variación</p>`, P],
    [`<p>✏${cp(0xfe0f)}ejemplo · pegada al emoji</p>`, E],
    [`<p>${cp(0x200b)}prueba · detrás de un espacio de ancho cero</p>`, P],
    ['<p>&#8203;prueba · con la entidad del espacio de ancho cero</p>', P],
    [`<p>(${cp(0x200b)} ${cp(0x2060)}prueba · entre invisibles y espacios)</p>`, P],
    [`<p>${cp(0x200c, 0x200d, 0xfeff)}Ejemplo · detrás de otros invisibles</p>`, E],
    ['<img alt="(prueba · no publicar)" src="/x.webp">', P],
    [estadoHtml({ datos: { titulo: '¡Prueba · borrar!' } }), P],
    // Detrás de un punto, como en una frase, o de una palabra (también con un invisible en el medio): no cuenta.
    ['<p>1. prueba · numerada</p>', {}],
    ['<p>Lo vimos. Ejemplo · de ficha técnica</p>', {}],
    [`<p>Es un buen${cp(0x200b)} ejemplo · de divulgación</p>`, {}],
    [`<p>La contra${cp(0x200b)}prueba · del laboratorio</p>`, {}],
    // El signo que abre tiene que ir justo antes de la marca, no unas letras antes: el paréntesis de «(por» no hace de
    // «por ejemplo ·» el comienzo de un texto (VB-01 de la verificación de VD-01 a VD-03: sin el «$» del final de
    // ABRE_CON_UN_SIGNO, contaba).
    ['<p>Hay fósiles (por ejemplo · huesos) en la sala</p>', {}],
  ]) probar(html, esperado)

  // VD-02: el estado, leído como la página.
  const enMedioNegrita = documento(parrafo(trozo('Es un '), trozo('buen', NEGRITA), trozo(' ejemplo · de divulgación.')))
  const enMedioEnlace = documento(parrafo(trozo('Leé '), trozo('la guía', ENLACE), trozo(' prueba · y error del método.')))
  const espacioAdentro = documento(parrafo(trozo('Es un '), trozo('buen ', NEGRITA), trozo('ejemplo · de divulgación.')))
  const alComienzo = documento(parrafo(trozo('prueba · borrar después')))
  const partida = documento(parrafo(trozo('Ejemplo', NEGRITA), trozo(' · partida por la negrita')))
  const salto = documento(parrafo(trozo('Material de'), SALTO, trozo('ejemplo · para docentes')))
  const saltoMayusculas = documento(parrafo(trozo('Una PRUEBA'), SALTO, trozo('· de sonido')))
  const lista = documento({
    type: 'bulletList',
    content: [
      { type: 'listItem', content: [parrafo(trozo('Primer punto'))] },
      { type: 'listItem', content: [parrafo(trozo('prueba · segundo punto'))] },
    ],
  })
  const bloques = documento({ type: 'heading', attrs: { level: 2 }, content: [trozo('Ciencia')] }, parrafo(trozo('prueba · el párrafo de abajo')))
  const dosParrafos = documento(parrafo(trozo('Un texto que termina en EJEMPLO')), parrafo(trozo('· y el párrafo de abajo')))
  const subtituloNegrita = documento({ type: 'heading', attrs: { level: 2 }, content: [trozo('Un '), trozo('buen', NEGRITA), trozo(' ejemplo · de ciencia')] })
  for (const [html, esperado] of [
    // Un texto real a mitad de una frase, después de una negrita o de un enlace: no cuenta en la página ni en el estado
    // (hasta VD-02 contaba en el estado). También adentro de una lista del estado (las salas de Exposiciones).
    [`<p>Es un <strong class="font-bold">buen</strong> ejemplo · de divulgación.</p>${estadoHtml({ datos: { novedad: { cuerpo: enMedioNegrita } } })}`, {}],
    // Y en un subtítulo, que se lee seguido como un párrafo (VB-01 de la verificación de VD-01 a VD-03: con el corte
    // entre los trozos de un subtítulo, contaba en el estado; el caso de una sala de Exposiciones con un subtítulo).
    [`<h3>Un <strong class="font-bold">buen</strong> ejemplo · de ciencia</h3>${estadoHtml({ datos: { salas: [{ nombre: 'Sala 1', descripcion: subtituloNegrita }] } })}`, {}],
    [`<p>Leé <a href="https://example.com/guia">la guía</a> prueba · y error del método.</p>${estadoHtml({ datos: { novedad: { cuerpo: enMedioEnlace } } })}`, {}],
    [`<p>Es un <strong class="font-bold">buen </strong>ejemplo · de divulgación.</p>${estadoHtml({ datos: { cuerpo: espacioAdentro } })}`, {}],
    [estadoHtml({ datos: { salas: [{ nombre: 'Sala 1', descripcion: enMedioNegrita }, { nombre: 'Sala 2', descripcion: enMedioEnlace }] } }), {}],
    // Una marca de verdad al comienzo de un párrafo: cuenta en la página y en el estado.
    [`<p>prueba · borrar después</p>${estadoHtml({ datos: { cuerpo: alComienzo } })}`, { 'PRUEBA ·': 2 }],
    // Partida por la negrita: cuenta en la página y, leída como la página, también en el estado (hasta VD-02, solo en
    // la página).
    [`<p><strong class="font-bold">Ejemplo</strong> · partida por la negrita</p>${estadoHtml({ datos: { cuerpo: partida } })}`, { 'EJEMPLO ·': 2 }],
    // Un salto de renglón es un espacio, como el <br> en la página: la frase sigue (lo de después no es el comienzo de
    // un texto) y lo de los dos lados se lee junto.
    [`<p>Material de<br>ejemplo · para docentes</p>${estadoHtml({ datos: { cuerpo: salto } })}`, {}],
    [`<p>Una PRUEBA<br>· de sonido</p>${estadoHtml({ datos: { cuerpo: saltoMayusculas } })}`, { 'PRUEBA ·': 2 }],
    // Entre dos bloques, y entre los elementos de una lista, el corte: una marca al comienzo del de abajo cuenta, y el
    // final de uno con el comienzo del otro no arman una marca.
    [`<ul><li><p>Primer punto</p></li><li><p>prueba · segundo punto</p></li></ul>${estadoHtml({ datos: { cuerpo: lista } })}`, { 'PRUEBA ·': 2 }],
    [`<h3>Ciencia</h3><p>prueba · el párrafo de abajo</p>${estadoHtml({ datos: { cuerpo: bloques } })}`, { 'PRUEBA ·': 2 }],
    [`<p>Un texto que termina en EJEMPLO</p><p>· y el párrafo de abajo</p>${estadoHtml({ datos: { cuerpo: dosParrafos } })}`, {}],
  ]) probar(html, esperado)
  // Un estado que no se puede leer como JSON queda como estaba: el trozo « ejemplo · de…» cuenta, como antes de VD-02.
  probar(`<script id="estado" type="application/json">${jsonEnScript({ datos: { cuerpo: enMedioNegrita } }).slice(0, -1)}</script>`, E)
  // Sin documentos, el estado queda igual carácter por carácter (con lo que escapa jsonEnScript, comillas, una barra,
  // un carácter de control, un emoji y una clave numérica); con documentos, el resto sale como lo escribe el servidor.
  assert.equal(typeof estadoComoLaPagina, 'function', 'tools/rutas-check.mjs no tiene estadoComoLaPagina en el tramo de la búsqueda (VD-02)')
  const sinDocumentos = estadoHtml({
    pagina: 'visitas',
    datos: { titulo: 'A <b> prueba · de agua', numeros: [1, 2.5, -3, null, true, {}], separadores: `uno${cp(0x2028)}dos${cp(0x2029)}tres`, comillas: `Dijo "hola" y una ${BARRA} barra`, control: `${cp(1)}x`, emoji: '🧪', 10: 'diez' },
  })
  assert.equal(estadoComoLaPagina(`<p>x</p>${sinDocumentos}`), `<p>x</p>${sinDocumentos}`, 'sin documentos, el estado tiene que quedar igual carácter por carácter')
  const leido = estadoComoLaPagina(estadoHtml({ datos: { titulo: 'A <b> prueba', cuerpo: enMedioNegrita } }))
  assert.ok(!leido.includes('"type":"doc"') && leido.includes('"cuerpo":"Es un buen ejemplo · de divulgación."') && leido.includes(`A ${BARRA}u003cb> prueba`), leido)

  // VD-03: « MuPa» exceptúa la marca, en minúsculas y en mayúsculas, solo cuando cierra el texto: seguido de nada, del
  // corte, de una comilla de cierre (también la escapada del JSON) o de un espacio antes de cualquiera de ellos.
  for (const [html, esperado] of [
    ['<title>MUSEO A PRUEBA · MuPa</title>', {}],
    ['<meta property="og:title" content="MUSEO A PRUEBA · MuPa">', {}],
    ['<script type="application/ld+json">{"@type":"NewsArticle","name":"MUSEO A PRUEBA · MuPa"}</script>', {}],
    ['<title>Prueba · MuPa</title><meta name="description" content="Prueba · MuPa">', {}],
    ['<p>«Prueba · MuPa», “Ejemplo · MuPa” y ‘prueba · MuPa’</p>', {}],
    ['<title>\n  Prueba · MuPa\n</title>', {}],
    ['<p>Dijo "Prueba · MuPa" y se fue</p>', {}],
    [estadoHtml({ datos: { titulo: 'PRUEBA · MuPa', resumen: 'Dijo "Prueba · MuPa" y se fue' } }), {}],
    // Seguido de cualquier otra cosa no es el final del título: cuenta (hasta VD-03, las minúsculas no contaban).
    ['<p>Ejemplo · MuPa abre los sábados</p>', E],
    ['<p>prueba · MuPa en vacaciones</p>', P],
    ['<p>PRUEBA · MuPa en vacaciones</p>', P],
    ['<title>Ejemplo · MuPa abre los sábados · MuPa</title>', E],
    ['<p>Ejemplo · MuPaleo</p>', E],
  ]) probar(html, esperado)

  // Lo de antes sigue igual: las 30 marcas «de manual» de la matriz de decisiones-19/verif (la última, con VD-03, ya
  // no cuenta) y sus 6 textos reales a mitad de una frase.
  for (const [html, esperado] of [
    ['<title>prueba · borrar · MuPa</title>', P],
    ['<h1 class="x">Ejemplo · charla de los viernes</h1>', E],
    ['<h3 class="x"><a href="/novedades/x" class="y">prueba · borrar</a></h3>', P],
    ['<p class="r">prueba · un resumen</p>', P],
    ['<img alt="Ejemplo · foto de la fachada" src="/f.webp">', E],
    ['<meta name="description" content="prueba · descripción">', P],
    ['<a href="/x" title="prueba · un title">x</a>', P],
    ["<a href='/x' aria-label='prueba · comillas simples'>x</a>", P],
    ['<script type="application/ld+json">{"@type":"NewsArticle","headline":"prueba · titular"}</script>', P],
    [estadoHtml({ datos: { titulo: 'prueba · en el estado' } }), P],
    [estadoHtml({ cuerpo: documento(parrafo(trozo('prueba · cuerpo'))) }), P],
    ['<p><strong class="font-bold">Prueba</strong> · partida por la negrita</p>', P],
    ['<p>Pr<strong class="font-bold">ueba ·</strong> partida a mitad de la palabra</p>', P],
    ['<p><a href="https://example.com">Ejemplo</a> · partida por un enlace</p>', E],
    ['<p>Ejem<wbr>plo · con un wbr</p>', E],
    ['<p>prueba<!-- --> · con un comentario de React</p>', P],
    ['<p>prueba&nbsp;&middot; con entidades</p><p>Ejemplo&#160;&#xB7; hexa</p>', { 'EJEMPLO ·': 1, 'PRUEBA ·': 1 }],
    ['<p>\n      prueba · con saltos y sangría</p>', P],
    ['<p>&quot;prueba · entre comillas rectas&quot;</p>', P],
    ['<p>«Prueba · entre angulares»</p>', P],
    ['<p>“ejemplo · tipográficas”</p>', E],
    ['<ul><li>prueba · un ítem</li></ul>', P],
    ['<dl><dt>Lugar</dt><dd>prueba · un lugar</dd></dl>', P],
    ['<figcaption>Ejemplo · un epígrafe</figcaption>', E],
    ['<p>prueba ·</p>', P],
    ['<p>pRuEbA · mayúsculas mezcladas</p>', P],
    [`<p>prueba ${cp(0x387)} punto griego (NFC lo pasa a ·)</p>`, P],
    ['<p>Hoy hacemos una PRUEBA · de sonido</p>', P],
    ['<img alt="Foto EJEMPLO · de la sala" src="/f.webp">', E],
    ['<title>PRUEBA · MuPa</title>', {}],
    // Los 6 reales.
    ['<title>Un buen ejemplo · de divulgación · MuPa</title>', {}],
    ['<meta property="og:title" content="Una prueba · de sonido">', {}],
    ['<img alt="Un ejemplo · de restauración en el taller" src="/f.webp">', {}],
    ['<p>Mirá: ejemplo · de ficha técnica</p>', {}],
    ['<p>Lo vimos. Ejemplo · de ficha técnica</p>', {}],
    ['<p>Fue, por así decirlo, prueba · y error</p>', {}],
  ]) probar(html, esperado)
})

// ---------- El «seis» del panel y del manual (VPI-02 de la verificación de la tanda 1, 16/11/2026)

// El número en letras y el ordinal del que sigue («las últimas seis»; «cuando publicás la séptima»). Si
// NOVEDADES_EN_LA_HOME pasa a un número que no está acá, se suma a esta tabla.
const EN_LETRAS = {
  2: ['dos', 'tercera'],
  3: ['tres', 'cuarta'],
  4: ['cuatro', 'quinta'],
  5: ['cinco', 'sexta'],
  6: ['seis', 'séptima'],
  7: ['siete', 'octava'],
  8: ['ocho', 'novena'],
  9: ['nueve', 'décima'],
  10: ['diez', 'undécima'],
  12: ['doce', 'decimotercera'],
}

/** El texto de un HTML, sin las etiquetas y en un renglón. */
const textoDe = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')

/** Lo que no coincide entre la constante y lo que dicen el panel y el manual: una lista, vacía si dicen lo mismo. */
function problemasDelNumero(numero, panel, manual) {
  const letras = EN_LETRAS[numero]
  if (!letras) return [`NOVEDADES_EN_LA_HOME vale ${numero} y la tabla EN_LETRAS de esta prueba no lo tiene: sumalo`]
  const [cardinal, ordinal] = letras
  const problemas = []
  const enElPanel = /salen las últimas (\p{L}+) publicadas/u.exec(sinComentarios(panel).replace(/\s+/g, ' '))?.[1]
  if (!enElPanel) problemas.push('panel/src/pantallas/Novedades.jsx: no encuentro «salen las últimas … publicadas» en la ayuda (si la frase cambió, cambiá esta prueba)')
  else if (enElPanel !== cardinal) problemas.push(`panel/src/pantallas/Novedades.jsx dice «las últimas ${enElPanel} publicadas» y NOVEDADES_EN_LA_HOME vale ${numero} («${cardinal}»)`)
  const texto = textoDe(manual)
  const enElManual = /[Ll]as últimas (\p{L}+) novedades publicadas salen también en la página principal/u.exec(texto)?.[1]
  if (!enElManual) problemas.push('docs/manual/manual.html: no encuentro «Las últimas … novedades publicadas salen también en la página principal» (si la frase cambió, cambiá esta prueba)')
  else if (enElManual !== cardinal) problemas.push(`docs/manual/manual.html dice «las últimas ${enElManual}» y NOVEDADES_EN_LA_HOME vale ${numero} («${cardinal}»)`)
  const laQueSigue = /[Cc]uando publicás la (\p{L}+),/u.exec(texto)?.[1]
  if (!laQueSigue) problemas.push('docs/manual/manual.html: no encuentro «Cuando publicás la …,» (si la frase cambió, cambiá esta prueba)')
  else if (laQueSigue !== ordinal) problemas.push(`docs/manual/manual.html dice «cuando publicás la ${laQueSigue}» y con ${numero} en la página principal tiene que decir «la ${ordinal}»`)
  return problemas
}

test('el control del «seis»: con otro número en la constante, o con otro en el panel o en el manual, falla (VPI-02)', () => {
  const panel = "// las últimas ocho publicadas (un comentario no cuenta)\n<p>\n  En la página principal y en Divulgación salen las últimas seis publicadas; una actividad…\n</p>"
  const manual = '<p>Las <strong>últimas seis</strong> novedades publicadas salen también en la <strong>página principal</strong> y\n en <strong>Divulgación</strong>. Cuando publicás la séptima, la más vieja deja de salir ahí.</p>'
  assert.deepEqual(problemasDelNumero(6, panel, manual), [])
  // La constante cambia y los textos quedan viejos: los tres lugares.
  assert.equal(problemasDelNumero(5, panel, manual).length, 3)
  assert.match(problemasDelNumero(5, panel, manual).join('\n'), /«cinco»[\s\S]*«cinco»[\s\S]*«la sexta»/)
  // Uno solo de los textos cambia.
  assert.match(problemasDelNumero(6, panel.replace('seis', 'cinco'), manual)[0], /Novedades\.jsx dice «las últimas cinco publicadas»/)
  assert.match(problemasDelNumero(6, panel, manual.replace('seis', 'ocho'))[0], /manual\.html dice «las últimas ocho»/)
  assert.match(problemasDelNumero(6, panel, manual.replace('séptima', 'sexta'))[0], /tiene que decir «la séptima»/)
  // La frase ya no está, o el número no está en la tabla: también falla (no pasa callada).
  assert.equal(problemasDelNumero(6, '<p>Otra ayuda.</p>', '<p>Otro manual.</p>').length, 3)
  assert.match(problemasDelNumero(11, panel, manual)[0], /la tabla EN_LETRAS de esta prueba no lo tiene/)
})

test('el panel y el manual dicen en letras NOVEDADES_EN_LA_HOME, y el manual, el ordinal que sigue (VPI-02)', () => {
  assert.ok(Number.isInteger(NOVEDADES_EN_LA_HOME), `NOVEDADES_EN_LA_HOME no es un entero: ${NOVEDADES_EN_LA_HOME}`)
  const problemas = problemasDelNumero(NOVEDADES_EN_LA_HOME, leer('panel', 'src', 'pantallas', 'Novedades.jsx'), leer('docs', 'manual', 'manual.html'))
  assert.deepEqual(problemas, [], problemas.join('\n'))
})
