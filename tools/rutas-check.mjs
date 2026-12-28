#!/usr/bin/env node
// Revisa las rutas del sitio publicado: códigos, tipos, cabeceras de seguridad, noindex, canonical, cookies y
// compresión (plan 13.4 y 10.1, paso 8). Solo hace pedidos GET y HEAD, sin sesión: no escribe nada en el sitio.
// Se corre después de cada deploy, en la revisión mensual y el día del corte del dominio (plan 11.2).
//
//   node tools/rutas-check.mjs --url https://mupa-web.onrender.com/     antes del corte: espera noindex en todo (el
//                                                                       relleno, si queda, es un aviso)
//   node tools/rutas-check.mjs --url https://mupa.ar/                   después del corte: sin noindex, los otros
//                                                                       hosts (http, www, onrender.com) con 301 y
//                                                                       ninguna página con relleno (es una falla)
//   node tools/rutas-check.mjs --url http://127.0.0.1:5183/ --canonica http://127.0.0.1:5183/   la producción local
//   node tools/rutas-check.mjs --url http://127.0.0.1:5183/ --host mupa.ar    el ensayo del corte en local: el servidor
//                                                                       con URL_PUBLICA=https://mupa.ar/ y la base
//                                                                       (con SIN_BASE no arranca en mupa.ar)
//
// Qué recorre: las rutas fijas de la tabla de server/rutas-publicas.js y todas las URL del sitemap (las de las muestras
// y novedades publicadas), la página 2 de /novedades si existe, la 404 real, las redirecciones (paginación, barras,
// /index.html, /preview), robots.txt, sitemap.xml, /salud y /salud/base, el archivo de Search Console, los íconos, el
// JS y el CSS públicos (con hash, un año e immutable; sin zod ni el editor; el JS de la Home contra el tope del plan
// 6.2), /administracion/ (no-store, noindex y su CSP), la API del panel sin sesión (401), una foto inexistente (404 y
// no-store) y una real si alguna página la usa (immutable, ETag, 304, la maestra 404). Y, en el HTML de cada página
// (las fijas, las del sitemap y la página 2 de /novedades), las marcas del relleno y del contenido de ejemplo. Y la
// audioguía (24/11/2026, especificación de las audioguías, 9.4), en su sección: sin un QR, /audioguia y /audioguia?v=ad
// (403, o la 404 del sitio si está apagada, y lo dice: «Todo bien» con la nota «apagada»), HTML, private, no-store,
// Vary: Cookie, noindex en la cabecera y en el meta también en el host canónico, Referrer-Policy no-referrer, la CSP
// pública y sin Set-Cookie; un QR que no vale (con y sin ?v=ad), 303 a /audioguia?motivo=codigo sin cookie; /Audioguia,
// 404; el audio sin t, 403 o 404 con no-store; y que el sitemap no la nombre. Con --audioguia-codigo-archivo (un QR de
// verdad), el camino entero: el 303 con la cookie de día y el Location sin el código, la página en 200 con la cookie y
// en 403 sin ella, el primer audio con Range (206, Content-Range, Accept-Ranges, sin Content-Encoding, private), sin t
// 403, la prueba del borde de Render (el mismo audio dos veces y una con t cambiado, que tiene que dar 403; ninguna
// respuesta con cf-cache-status: HIT ni Age mayor que 0) y la de audiodescripción (el QR con ?v=ad, el 303 con v=ad, el
// h1 de la versión, la cookie de preferencia y el primer audio en -ad). Esos pedidos con un código o un token van aparte
// de «ninguna respuesta pone Set-Cookie» (el QR válido y la página con ?v= sí la ponen) y la herramienta nunca escribe
// la URL, el código ni el token (dice «el QR (recepcion)»), tampoco en el --json. Con --audioguia-codigo-viejo-archivo,
// un QR de una versión anterior: 303 a /audioguia?motivo=codigo, sin cookie.
//
// Qué espera:
// - noindex (cabecera X-Robots-Tag y <meta name="robots">) en todo, salvo cuando el host del pedido es el de la URL
//   canónica (mupa.ar): ahí, en ninguna página (la 404 lleva el meta igual: nunca se indexa). El panel, siempre.
//   --esperar-noindex o --esperar-indexable lo fuerzan.
// - canonical (y og:url) de cada página = la URL canónica + la ruta: https://mupa.ar/… (--canonica para otra).
// - ninguna respuesta con Set-Cookie (ni las públicas ni el panel sin sesión) y ninguna con X-Powered-By.
// - CSP pública en el sitio y la del panel en /administracion; nosniff; Referrer-Policy; HSTS si es https (de al
//   menos un día y sin includeSubDomains, plan 9).
// - compresión (Brotli o gzip) en el HTML, el JS y el CSS: la pone el borde de Render (Express no comprime). Contra
//   127.0.0.1 o localhost falta y es solo un aviso; para probarla en local, tools/servir.mjs --proxy delante.
// - ninguna página con las MARCAS del relleno ni del contenido de ejemplo (16/11/2026; DV10 e IN4: antes del corte
//   del dominio hay que reemplazarlos o sacarlos). Se buscan en el HTML completo de cada página (el <head>, lo que se
//   ve y el estado del SSR) los huecos de src/content.js («[—]», «[Nombre del integrante]», «[Rol]», «[Título
//   pendiente]» y, desde el 22/12/2026, «Contenido a confirmar» y «(cifra a confirmar)») y el comienzo de lo que cargan
//   la semilla de ejemplo, el museo de SIN_BASE=maximo y las pruebas («EJEMPLO ·» y «PRUEBA ·»): MARCAS_DE_RELLENO,
//   más abajo. Es una FALLA cuando el sitio se revisa como el público e indexable (no se espera noindex) y la URL
//   canónica no es local: https://mupa.ar/ después del corte, y también su ensayo en local con --host mupa.ar. En los
//   demás casos (Render antes del corte, la producción local con su canónica local) es un solo AVISO, con cuántas
//   páginas, cuáles y qué marcas. --relleno falla|avisa|no (o
//   --relleno=falla) lo fuerza: contra Render ANTES del corte, para que frene, --relleno falla.
//   Cómo se buscan (desde la corrección del 16/11/2026, VH-04 de la verificación de la tanda 1; hasta entonces, tal
//   cual en el HTML): en el texto de la página sin sus etiquetas y, aparte, dentro de cada etiqueta (los atributos),
//   con las entidades básicas resueltas y los espacios juntados (también el espacio duro y los saltos). Así cuenta una
//   marca partida por el formato («EJEMPLO» en negrita y « · texto» afuera, un enlace, un <wbr>, un <br>, un
//   comentario de React, un &nbsp;), y ninguna aparición se cuenta dos veces. Las etiquetas de formato no separan el
//   texto; las demás (un párrafo, un título, un ítem) lo cortan: el final de un párrafo y el comienzo del siguiente
//   no arman una marca. En el estado del SSR, los textos con formato (el JSON de TipTap, partido en un trozo en cada
//   cambio de formato) se leen como en la página: cada documento, como su texto, con los trozos de un párrafo
//   seguidos, el corte entre dos párrafos y un espacio en un salto de renglón (VD-02, 26/11/2026: hasta entonces «Es un
//   **buen** ejemplo · de…» no contaba en lo que se ve y sí en el estado, donde « ejemplo · de…» empezaba un trozo).
//   «EJEMPLO ·» y «PRUEBA ·» valen también en minúsculas («Ejemplo · …», «prueba · borrar»), pero solo al comienzo de
//   un texto (un título, un párrafo, un atributo, un valor del JSON: antes, sin los espacios ni los invisibles de ancho
//   cero, no hay nada, o está el corte entre dos textos, una comilla o un >, o un signo que abre: «(», «[», «¡», «¿»,
//   una raya, un guion, una viñeta, «*», «#» o un emoji). RT-02, 19/11/2026: hasta entonces contaban también a mitad
//   de una frase, «Un buen ejemplo · de divulgación»; y VD-01, 26/11/2026: entre el 19 y el 26/11, detrás de un signo
//   que abre no contaban, «(prueba · no publicar)», «🧪 prueba · borrar». Escritas tal cual, en mayúsculas, cuentan
//   en cualquier lugar, también a mitad de una frase. Las dos formas, salvo delante de « MuPa» cuando « MuPa» cierra
//   el texto, que es como termina el <title> de una página («… a prueba · MuPa» y «MUSEO A PRUEBA · MuPa» no son
//   marcas; «Ejemplo · MuPa abre los sábados», sí: VD-03, 26/11/2026; hasta entonces la excepción valía en cualquier
//   lugar y solo en minúsculas). Sigue sin ver: la marca sin el espacio («EJEMPLO·»), con otro signo («[-]», «•»), en
//   la 404 (no se lee) o escrita con un escape de JSON. Un contenido real que tenga una marca («completá el campo
//   [Rol]», «PRUEBA · Simulacro…») cuenta igual: hay que cambiarle el texto (o --relleno avisa|no, que apaga toda la
//   guarda). El «×N» de cada marca son las VECES que aparece en el HTML de esa página (un título cuenta en el <title>,
//   las etiquetas para compartir, el JSON-LD, lo que se ve y el estado), no cuántos contenidos la tienen. En modo
//   aviso, las páginas con marcas no son comprobaciones (van juntas en el aviso): por eso el total cambia con el modo.
// - lo que esa comprobación NO ve (VH-01): el relleno que es texto corrido, sin marca (los bloques copiados del tablero
//   en Divulgación, Educación, Circuitos y Recorrer San Juan, las fotos). «ok» en esa sección quiere decir «sin las
//   marcas», no «sin relleno». Por eso la herramienta lee src/content.js de ESTA copia del repo (como lee
//   server/rutas-publicas.js), cuenta sus comentarios «RELLENO DEL TABLERO:» y lo dice siempre: en la información del
//   final y, mientras quede alguno, con un AVISO. Nunca es una falla (que falle por ellos en el corte es una decisión pendiente del
//   desarrollador), y el número es el de esta copia del repo, que puede no ser lo publicado.
//
// Opciones:
//   --url URL                  el sitio a revisar (obligatoria)
//   --canonica URL             la URL pública del sitio (URL_PUBLICA); por defecto https://mupa.ar/
//   --host HOST                el Host que se manda (por defecto, el de --url): para probar en local cómo responde
//                              a mupa.ar sin tocar el DNS (con URL_PUBLICA=https://mupa.ar/ en el servidor)
//   --esperar-noindex | --esperar-indexable
//   --relleno falla|avisa|no   qué hacer con las marcas del relleno y del contenido de ejemplo: una falla por página
//                              que las tiene, un solo aviso, o no buscarlas. Por defecto, falla si se espera indexable
//                              y la canónica no es local, y avisa en los demás casos. Vale también --relleno=falla.
//                              Una opción que empieza con --rel y no es esta (--rellleno, --rellenos), un valor que
//                              no es ninguno de los tres, o dos --relleno distintos: corta con código 1 (VH-03: antes
//                              --relleno=falla y --rellleno falla se ignoraban y quedaba el modo por defecto)
//   --sin-base                el servidor corre con SIN_BASE: /salud/base y la API del panel dan 503
//   --redirige URL             (repetible) una URL de otro host que tiene que dar 301/308 a la misma ruta en --url.
//                              Si --url es la canónica en https://mupa.ar/ y no se pasa ninguna, se revisan
//                              http://mupa.ar/, https://www.mupa.ar/ y https://mupa-web.onrender.com/ (con su
//                              /administracion/); si el servicio de Render tiene otro nombre, pasar su URL
//   --sin-otros-hosts          no revisar esas redirecciones
//   --tope-js BYTES            el JS de la Home, sin comprimir (por defecto 342000, plan 6.2)
//   --max-paginas N            revisar solo las primeras N URL del sitemap
//   --detalle                  mostrar también lo que dio bien (y, en el aviso del relleno, todas las páginas: sin
//                              --detalle nombra hasta 12 y dice cuántas más)
//   --json ARCHIVO             guardar el resultado completo (con el relleno página por página, en «relleno», y
//                              cuántos comentarios «RELLENO DEL TABLERO:» tiene src/content.js, en
//                              «relleno.comentariosEnContentJs»)
//   --audioguia-codigo-archivo ARCHIVO   un archivo FUERA del repo con la URL de un QR de verdad (la de la PC:
//                              tools/salida/audioguias/qr/urls.txt, que trae los 12: se usa el de Recepción), o - para
//                              pegarla sin eco. Nunca la URL en la línea de comandos ni en una variable (quedaría en el
//                              historial: E5-13); si se la pasa, corta con código 1
//   --audioguia-codigo-viejo-archivo ARCHIVO   lo mismo, con un QR de una versión anterior de los códigos
// Una opción que no es ninguna de estas, también si empieza con una raya tipográfica o el signo menos en vez de los
// guiones («—relleno falla», pegado de un documento), corta con código 1 y lo dice (RT-07, 17/11/2026).
// Sale con 0 si todo dio bien (los avisos no cuentan) y con 1 si algo falló o el sitio no respondió.
import { readFileSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

// --- Opciones ---
const argv = process.argv.slice(2)
const tiene = (n) => argv.includes(n)
const opcion = (n, porDefecto = null) => {
  const i = argv.indexOf(n)
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : porDefecto
}
const opciones = (n) => argv.flatMap((a, i) => (a === n && i + 1 < argv.length ? [argv[i + 1]] : []))
const conBarra = (u) => (u.endsWith('/') ? u : u + '/')

if (!opcion('--url') || tiene('--ayuda') || tiene('-h')) {
  console.log('Uso: node tools/rutas-check.mjs --url https://mupa-web.onrender.com/ [--canonica https://mupa.ar/]')
  console.log('     [--host HOST] [--esperar-noindex|--esperar-indexable] [--relleno falla|avisa|no] [--sin-base]')
  console.log('     [--redirige URL]… [--sin-otros-hosts] [--tope-js 342000] [--max-paginas N] [--detalle] [--json archivo]')
  console.log('')
  console.log('  --relleno   las marcas del relleno («[—]», «[Nombre del integrante]», «[Rol]», «[Título pendiente]»,')
  console.log('              «Contenido a confirmar», «(cifra a confirmar)») y del contenido de ejemplo («EJEMPLO ·»,')
  console.log('              «PRUEBA ·») en el HTML de las páginas: "falla" (una por página que las tiene), "avisa" (un')
  console.log('              solo aviso) o "no" (no las busca); vale también')
  console.log('              --relleno=falla. Por defecto, falla si se espera indexable y la canónica no es local')
  console.log('              (https://mupa.ar/ después del corte) y avisa en los demás casos (Render antes del corte, la')
  console.log('              producción local). El relleno sin marca no lo ve: dice cuántos comentarios «RELLENO DEL')
  console.log('              TABLERO:» tiene src/content.js.')
  console.log('  --audioguia-codigo-archivo ARCHIVO|-   la URL de un QR de verdad, en un archivo fuera del repo (o - para')
  console.log('              pegarla sin eco), nunca en la línea de comandos: el camino entero de la audioguía')
  console.log('  --audioguia-codigo-viejo-archivo ARCHIVO|-   lo mismo con un QR de una versión anterior (tiene que no valer)')
  console.log('  Las demás opciones, en el encabezado de tools/rutas-check.mjs y en tools/README.md.')
  process.exit(opcion('--url') ? 0 : 1)
}
const esLocal = (nombre) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i.test(nombre)
const BASE = conBarra(new URL(opcion('--url')).href)
const ORIGEN = new URL(BASE).origin
const CANONICA = conBarra(new URL(opcion('--canonica', 'https://mupa.ar/')).href)
const HOST = (opcion('--host') ?? new URL(BASE).host).toLowerCase()
const ES_HTTPS = new URL(BASE).protocol === 'https:'
const ES_LOCAL = esLocal(new URL(BASE).hostname)
const ESPERA_NOINDEX = tiene('--esperar-noindex') ? true : tiene('--esperar-indexable') ? false : HOST !== new URL(CANONICA).host
// El relleno y el contenido de ejemplo: una falla en el sitio público e indexable (no se espera noindex y la canónica
// no es local: https://mupa.ar/ después del corte, o su ensayo con --host mupa.ar); un aviso en los demás casos.
// La opción se lee aparte de las demás (VH-03 de la verificación de la tanda 1, 16/11/2026): vale «--relleno valor» y
// «--relleno=valor», y lo que empieza con --rel y no es exactamente eso (--rellleno falla, --rellenos, --relleno-falla)
// corta con código 1 en vez de ignorarse: quien pidió que fallara no puede quedarse, sin saberlo, con el modo por
// defecto. Ninguna otra opción empieza con --rel; lo que es el valor de otra opción (la URL, el archivo) no se mira.
// Desde la ronda 3 de la corrección (RT-07 de la re-verificación, 17/11/2026), cualquier otra cosa que empiece con un
// guion, una raya tipográfica (U+2010 a U+2015: «—relleno falla», pegado de un documento o de un chat que cambió «--»
// por una raya) o el signo menos (U+2212) y no sea una opción de esta lista también corta con código 1, como en
// menu-check.mjs: antes se ignoraba sin aviso y quedaba el modo por defecto (contra Render antes del corte, «Todo bien.»).
const OPCIONES_CON_VALOR = [
  '--url',
  '--canonica',
  '--host',
  '--relleno',
  '--redirige',
  '--tope-js',
  '--max-paginas',
  '--json',
  '--audioguia-codigo-archivo',
  '--audioguia-codigo-viejo-archivo',
]
const OPCIONES_SOLAS = ['--esperar-noindex', '--esperar-indexable', '--sin-base', '--sin-otros-hosts', '--detalle', '--ayuda', '-h']
const MODOS_DE_RELLENO = ['falla', 'avisa', 'no']
const rellenosPedidos = [] // el valor de cada --relleno de la línea de comandos (null: sin valor)
for (const [i, a] of argv.entries()) {
  if (i > 0 && OPCIONES_CON_VALOR.includes(argv[i - 1])) continue
  if (a === '--relleno') rellenosPedidos.push(i + 1 < argv.length ? argv[i + 1] : null)
  else if (a.startsWith('--relleno=')) rellenosPedidos.push(a.slice('--relleno='.length))
  else if (/^--?rel/i.test(a)) {
    console.error(`Opción desconocida: ${a}. ¿Quisiste decir --relleno falla|avisa|no (o --relleno=falla)?`)
    process.exit(1)
  } else if (/^[‐-―−]/.test(a)) {
    const comoOpcion = a.replace(/^[-‐-―−]+/, '--')
    console.error(`Opción desconocida: ${a}: empieza con una raya o un signo menos, no con guiones (¿se pegó de un documento?). Escribila con dos guiones: ${comoOpcion}`)
    process.exit(1)
  } else if (a.startsWith('-') && !OPCIONES_CON_VALOR.includes(a) && !OPCIONES_SOLAS.includes(a)) {
    console.error(`Opción desconocida: ${a}. Las opciones, con node tools/rutas-check.mjs --ayuda y en el encabezado de tools/rutas-check.mjs.`)
    process.exit(1)
  }
}
const rellenoInvalido = rellenosPedidos.find((v) => !MODOS_DE_RELLENO.includes(v))
if (rellenoInvalido !== undefined) {
  console.error(`--relleno: se esperaba falla, avisa o no${rellenoInvalido ? ` (llegó "${rellenoInvalido}")` : ''}.`)
  process.exit(1)
}
if (new Set(rellenosPedidos).size > 1) {
  console.error(`--relleno: está más de una vez, con valores distintos (${rellenosPedidos.join(', ')}).`)
  process.exit(1)
}
const RELLENO_PEDIDO = rellenosPedidos[0] ?? null
const MODO_RELLENO = RELLENO_PEDIDO ?? (!ESPERA_NOINDEX && !esLocal(new URL(CANONICA).hostname) ? 'falla' : 'avisa')
const SIN_BASE = tiene('--sin-base')
const TOPE_JS = Number(opcion('--tope-js', '342000'))
const MAX_PAGINAS = opcion('--max-paginas') ? Number(opcion('--max-paginas')) : Infinity
const DETALLE = tiene('--detalle')
const UA = 'mupa-rutas-check/1.0'

// Las rutas de la tabla del sitio (server/rutas-publicas.js), leídas como texto: así la herramienta no carga el
// servidor ni sus dependencias. Las fijas se revisan siempre; las de parámetros, con las URL del sitemap.
const AQUI = dirname(fileURLToPath(import.meta.url))
const TABLA = [...readFileSync(resolve(AQUI, '..', 'server', 'rutas-publicas.js'), 'utf8').matchAll(/patron:\s*'([^']+)'/g)].map(
  (m) => m[1],
)
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const FIJAS = TABLA.filter((p) => !p.includes(':'))
function rutaDeLaTabla(ruta) {
  const pedidas = ruta.split('/').filter(Boolean)
  return TABLA.find((patron) => {
    const partes = patron.split('/').filter(Boolean)
    return partes.length === pedidas.length && partes.every((p, i) => (p.startsWith(':') ? SLUG.test(pedidas[i]) : p === pedidas[i]))
  })
}

// Las marcas del relleno y del contenido de ejemplo, que no pueden llegar al sitio público (DV10 e IN4). Literales:
// - los huecos entre corchetes de src/content.js, cada uno al lado de su comentario «RELLENO DEL TABLERO:» (los cuatro
//   de El Museo: desde el 22/12/2026 el sitio publica solo los documentales «[Título pendiente]»; las cifras «[—]» ya
//   tienen su número, y «[Nombre del integrante]» y «[Rol]» quedan en elMuseoPersonas, sin uso: siguen en la lista por si
//   vuelven). Un hueco nuevo de ese tipo en content.js se suma acá;
// - los textos «a confirmar» de src/content.js, también junto a su «RELLENO DEL TABLERO:» (22/12/2026, los cuadros de
//   después de la reunión): «Contenido a confirmar», en las tres tarjetas de «Servicios, normas y transporte» de Visitas,
//   y «(cifra a confirmar)», en las cifras de El Museo;
// - «EJEMPLO ·», con lo que empieza todo lo que cargan la semilla de ejemplo (server/db/semillas/ejemplo.js) y el
//   museo de SIN_BASE=maximo (server/museo.js), y «PRUEBA ·», con lo que titulan su contenido las pruebas y los
//   recorridos de verificación.
// Se buscan en el HTML completo de la página: una novedad «EJEMPLO · …» cuenta en el <title>, las etiquetas para
// compartir, el JSON-LD, lo que se ve y el estado del SSR. El slug no lleva la marca: ni el sitemap ni las direcciones.
// La lista tiene su guarda en npm test (server/pruebas/herramientas.test.js, VH-06, 16/11/2026): un hueco entre
// corchetes o un texto «a confirmar» de src/content.js que no esté acá, o una constante de ejemplo (server/museo.js, la
// semilla) que deje de empezar con una de estas marcas, la hace fallar. Esa prueba lee este renglón como texto: la lista va en un renglón.
// Y otra (RT-02, 19/11/2026; con VD-01 a VD-03 desde el 26/11/2026) corre la búsqueda: toma el código de acá a
// «const textoDeMarcas» y lo ejecuta suelto, así que ese tramo no puede usar nada que se declare afuera de él.
const MARCAS_DE_RELLENO = ['[—]', '[Nombre del integrante]', '[Rol]', '[Título pendiente]', 'Contenido a confirmar', '(cifra a confirmar)', 'EJEMPLO ·', 'PRUEBA ·']
// Las dos que son el comienzo de un texto cargado valen también en minúsculas («Ejemplo · …», «prueba · borrar»:
// VH-04), pero solo al COMIENZO de un texto (RT-02, 19/11/2026): lo que va antes, sin los espacios ni los invisibles de
// ancho cero, es nada, el corte entre dos textos, una comilla o un > (ABRE_UN_TEXTO, más abajo), o termina en un signo
// que abre o en un emoji (ABRE_CON_UN_SIGNO: «(prueba · no publicar)», «¡Prueba · borrar!», «🧪 prueba · borrar
// después»; VD-01, 26/11/2026: con RT-02 habían dejado de contar). Así no marcan contenido real que las tiene a mitad
// de una frase («Un buen ejemplo · de divulgación», «A prueba · de agua», «Por ejemplo · los cinodontes…»: hasta el
// 19/11 contaban, y en el corte eran una falla por página) ni pegadas a otra palabra («contraprueba ·»); detrás de un
// punto, como en una frase («Lo vimos. Ejemplo · …», «1. prueba ·»), tampoco. Escritas tal cual, en mayúsculas, cuentan
// en cualquier lugar, como antes, también a mitad de una frase. Las dos formas, salvo delante de « MuPa» cuando « MuPa»
// CIERRA el texto (SIGUE_MUPA): así termina el <title> de toda página interna, «<Título> · MuPa» (server/seo.js), y con
// él el og:title y el nombre del JSON-LD. VD-03, 26/11/2026: hasta ese día la excepción valía en cualquier lugar y solo
// para las minúsculas, así que «Ejemplo · MuPa abre los sábados» (una marca de verdad) no contaba en ningún lado, y el
// <title> de un título real en mayúsculas que termina en «PRUEBA», «MUSEO A PRUEBA · MuPa», contaba (en el corte, una
// falla).
const SIN_DISTINGUIR_MAYUSCULAS = new Set(['EJEMPLO ·', 'PRUEBA ·'])

// Una etiqueta (con sus atributos entre comillas, que pueden traer un «>»), un comentario o el <!doctype>.
const ETIQUETA = /<!--[\s\S]*?-->|<![^<>]*>|<\/?([A-Za-z][A-Za-z0-9-]*)(?:[^<>"']|"[^"]*"|'[^']*')*>/g
// Las etiquetas que van adentro de un renglón de texto: sacarlas no separa las palabras (las de formato del editor,
// un enlace, un <wbr>). Un <br> cuenta como un espacio. Las demás (un párrafo, un título, un ítem, un <script>) cortan
// el texto: una marca no se arma con el final de un párrafo y el comienzo del siguiente («…por ejemplo» y, en el
// párrafo de abajo, «· primer punto» no es una marca).
const EN_LINEA = new Set('a abbr b bdi bdo cite code data del dfn em i ins kbd mark q s samp small span strong sub sup time u var wbr'.split(' '))
// Las entidades básicas: las del escape de HTML, el espacio duro, las de los caracteres de las marcas y las numéricas.
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', mdash: '—', lsqb: '[', rsqb: ']', lbrack: '[', rbrack: ']' }
const resolverEntidades = (texto) =>
  texto.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,9}));/g, (entidad, decimal, hexa, nombre) => {
    if (nombre) return ENTIDADES[nombre] ?? entidad
    const codigo = decimal ? Number(decimal) : parseInt(hexa, 16)
    return codigo > 0 && codigo <= 0x10ffff && !(codigo >= 0xd800 && codigo <= 0xdfff) ? String.fromCodePoint(codigo) : entidad
  })

// Lo que separa dos pedazos de texto que no se leen seguidos (U+0001: no es un espacio ni está en ninguna marca).
const CORTE = '\u0001'

/**
 * Los dos textos de una página donde se buscan las marcas (VH-04, 16/11/2026): el texto sin las etiquetas (lo que se
 * ve y lo que va adentro de los <script>: el JSON-LD y el estado) y, aparte, el código de las etiquetas (los atributos:
 * alt, aria-label, title, el content de un <meta>). Los dos, con las entidades resueltas y los espacios juntados
 * (\s incluye el espacio duro, U+00A0, y los saltos). Como son dos partes distintas del HTML, una aparición no se
 * cuenta dos veces; y lo que antes se encontraba tal cual en el HTML sigue estando en una de las dos.
 */
function textosDeLaPagina(html) {
  const texto = []
  const marcado = []
  let desde = 0
  for (const m of html.matchAll(ETIQUETA)) {
    texto.push(html.slice(desde, m.index))
    const etiqueta = m[1]?.toLowerCase()
    if (etiqueta === 'br') texto.push(' ')
    else if (etiqueta && !EN_LINEA.has(etiqueta)) texto.push(CORTE)
    marcado.push(m[0])
    desde = m.index + m[0].length
  }
  texto.push(html.slice(desde))
  // Entre una etiqueta y la siguiente, el mismo corte: una marca no se arma con los atributos de dos etiquetas.
  return [texto.join(''), marcado.join(CORTE)].map((t) => resolverEntidades(t).replace(/\s+/g, ' '))
}

// Lo que sigue a «EJEMPLO ·» o «prueba ·» cuando « MuPa» CIERRA el texto (VD-03, 26/11/2026): « MuPa» y después
// nada, el corte entre dos textos (CORTE, U+0001), una comilla de cierre (recta, ” o ’, o una angular, », y la recta
// escapada de un valor del JSON, \", la del estado cuando el texto la trae) o un espacio antes de cualquiera de ellos.
// Así termina el <title> «<Título> · MuPa» (server/seo.js), el og:title (content="… · MuPa") y el nombre del JSON-LD.
// Seguido de cualquier otra cosa («Ejemplo · MuPa abre los sábados», «prueba · MuPa en vacaciones», «MuPaleo») no es
// el final del título y la marca cuenta. Se mira en los 8 caracteres que siguen a la marca.
const SIGUE_MUPA = /^ MuPa ?(?:$|[\u0001"'\u201D\u2019\u00BB]|\\")/u
// Lo que puede ir justo antes (sin contar los espacios ni los invisibles: NO_SE_VE) de una marca en minúsculas para que
// cuente: el corte entre dos textos (CORTE: un título, un párrafo, una etiqueta), una comilla recta (la de un
// atributo, o la de un valor del JSON-LD y del estado), una tipográfica de apertura (“ o ‘), una angular de apertura
// o un >. Nada antes (el comienzo del texto) también vale. O un signo que abre (ABRE_CON_UN_SIGNO).
const ABRE_UN_TEXTO = new Set([CORTE, '"', "'", '«', '“', '‘', '>'])
// Los signos que abren un texto (VD-01, 26/11/2026): paréntesis, corchete, ¡, ¿, la raya (U+2014), la semirraya
// (U+2013), el guion, la viñeta (U+2022), el asterisco, el numeral o un emoji (\p{Extended_Pictographic}, con o sin el
// selector de variación U+FE0F después). Se prueba contra lo que termina en el último carácter que se ve (un emoji con
// su selector ocupa hasta 3 unidades de UTF-16: alcanza con mirar 4).
const ABRE_CON_UN_SIGNO = /(?:[(\[¡¿\u2014\u2013\u2022*#-]|\p{Extended_Pictographic}\uFE0F?)$/u
// Lo que no cuenta al mirar qué va antes de una marca en minúsculas (VD-01, 26/11/2026): el espacio (ya juntados en
// uno) y los invisibles de ancho cero, U+200B a U+200D, U+2060 y U+FEFF (este último ya es un espacio para \s). Van con
// su código: un invisible escrito tal cual en el código no se ve.
const NO_SE_VE = /[ \u200B-\u200D\u2060\uFEFF]/u
const BUSCADORES = new Map(
  [...SIN_DISTINGUIR_MAYUSCULAS].map((marca) => [marca, new RegExp(marca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')]),
)

/** ¿La marca que empieza en «desde» está al comienzo de un texto? (RT-02 y VD-01: ver SIN_DISTINGUIR_MAYUSCULAS). */
function alComienzo(texto, desde) {
  let i = desde - 1
  while (i >= 0 && NO_SE_VE.test(texto[i])) i--
  if (i < 0 || ABRE_UN_TEXTO.has(texto[i])) return true
  return ABRE_CON_UN_SIGNO.test(texto.slice(Math.max(0, i - 3), i + 1))
}

/**
 * Cuántas veces está una marca en un texto. Escrita tal cual, en cualquier lugar; «Ejemplo ·» o «prueba ·» en
 * minúsculas, solo al comienzo de un texto (RT-02, 19/11/2026, y VD-01, 26/11/2026); las dos, salvo delante de
 * « MuPa» cuando « MuPa» cierra el texto (VD-03, 26/11/2026). Ver SIN_DISTINGUIR_MAYUSCULAS.
 */
function vecesEn(texto, marca) {
  const buscador = BUSCADORES.get(marca)
  if (!buscador) return texto.split(marca).length - 1
  let veces = 0
  for (const m of texto.matchAll(buscador)) {
    const fin = m.index + m[0].length
    if (SIGUE_MUPA.test(texto.slice(fin, fin + 8))) continue
    if (m[0] === marca || alComienzo(texto, m.index)) veces++
  }
  return veces
}

// Los textos con formato en el estado del SSR (VD-02, 26/11/2026). En el <script id="estado"> (server/ssr.js), un
// texto con formato (el cuerpo de una novedad, la descripción de una sala o de una muestra, «Accesibilidad») va como
// el JSON de TipTap (compartido/esquemas/textoRico.js: documento > párrafo, subtítulo o lista > elemento > párrafo >
// texto o salto), partido en un nodo de texto en cada cambio de formato. En la página, «Es un <strong>buen</strong>
// ejemplo · de…» se lee seguido y la marca está a mitad de una frase; en el estado, « ejemplo · de…» es un texto
// aparte, empieza con una comilla y contaba como el comienzo de un texto (en el corte, esa ficha fallaba). Por eso,
// antes de buscar, cada documento del estado se reemplaza por su texto, leído como la página: los textos de un párrafo
// o un subtítulo, seguidos y sin nada entre ellos; entre dos bloques (y entre los elementos de una lista y sus
// párrafos), el corte; y un salto de renglón (hardBreak), un espacio, como el <br> en textosDeLaPagina. Si el estado no
// se puede leer como JSON, queda como estaba.
const EN_UN_RENGLON = new Set(['paragraph', 'heading'])
/** El texto de un nodo de TipTap, leído como la página. */
function textoDeNodo(nodo) {
  if (!nodo || typeof nodo !== 'object') return ''
  if (nodo.type === 'text') return typeof nodo.text === 'string' ? nodo.text : ''
  if (nodo.type === 'hardBreak') return ' '
  return (Array.isArray(nodo.content) ? nodo.content : []).map(textoDeNodo).join(EN_UN_RENGLON.has(nodo.type) ? '' : CORTE)
}
/**
 * El valor con cada documento de TipTap (un objeto con type "doc" y content) cambiado por su texto; cuenta.documentos
 * suma uno por cada documento.
 */
function sinDocumentos(valor, cuenta) {
  if (Array.isArray(valor)) return valor.map((v) => sinDocumentos(v, cuenta))
  if (!valor || typeof valor !== 'object') return valor
  if (valor.type === 'doc' && Array.isArray(valor.content)) {
    cuenta.documentos++
    return textoDeNodo(valor)
  }
  return Object.fromEntries(Object.entries(valor).map(([clave, v]) => [clave, sinDocumentos(v, cuenta)]))
}
const ESTADO = /(<script id="estado" type="application\/json">)([\s\S]*?)(<\/script>)/
/**
 * El HTML con el estado del SSR leído como la página (VD-02): el mismo JSON, con los documentos de TipTap cambiados
 * por su texto y escrito como lo escribe el servidor (jsonEnScript de server/seo.js: «<», U+2028 y U+2029 como
 * escapes); el corte, que JSON.stringify escribe como el escape \u0001, va tal cual (salvo que el escape sea el de una
 * barra invertida escrita en el texto; un U+0001 de otro texto del estado, que el servidor no deja guardar, también
 * pasaría a ser un corte). Sin documentos, o si no se puede leer, el estado queda como estaba, carácter por carácter.
 */
function estadoComoLaPagina(html) {
  return html.replace(ESTADO, (todo, abre, json, cierra) => {
    let valor
    try {
      valor = JSON.parse(json)
    } catch {
      return todo
    }
    const cuenta = { documentos: 0 }
    const sinDocs = sinDocumentos(valor, cuenta)
    if (!cuenta.documentos) return todo
    const plano = JSON.stringify(sinDocs)
      .replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
      .replace(/(?<=(?:^|[^\\])(?:\\\\)*)\\u0001/g, CORTE)
    return abre + plano + cierra
  })
}

/**
 * Las marcas de relleno que trae un HTML, cada una con cuántas veces aparece (veces en el HTML, no contenidos):
 * [[marca, veces], …]. Los textos con formato del estado, leídos como la página (VD-02: estadoComoLaPagina).
 */
function marcasDeRelleno(html) {
  const textos = textosDeLaPagina(estadoComoLaPagina(html.normalize('NFC')))
  return MARCAS_DE_RELLENO.map((marca) => [marca, textos.reduce((n, texto) => n + vecesEn(texto, marca), 0)]).filter(([, veces]) => veces)
}
const textoDeMarcas = (marcas) => marcas.map(([marca, veces]) => `«${marca}» ×${veces}`).join(', ')

// El relleno SIN marca, que la búsqueda de arriba no ve (VH-01, 16/11/2026): los comentarios «RELLENO DEL TABLERO:»
// de src/content.js de esta copia del repo (cada texto o foto de relleno lleva uno al lado: DV10 e IN4), contados
// como texto, sin cargar el archivo. null si no se pudo leer. Se informa siempre; nunca es una falla.
const ARCHIVO_DE_RELLENO = 'src/content.js'
function contarComentariosDeRelleno() {
  try {
    const codigo = readFileSync(resolve(AQUI, '..', ...ARCHIVO_DE_RELLENO.split('/')), 'utf8')
    return (codigo.match(/^[ \t]*\/\/ RELLENO DEL TABLERO:/gm) ?? []).length
  } catch {
    return null
  }
}
const COMENTARIOS_DE_RELLENO = contarComentariosDeRelleno()
const textoDeComentarios =
  COMENTARIOS_DE_RELLENO === null
    ? `no se pudo leer ${ARCHIVO_DE_RELLENO} de esta copia del repo`
    : COMENTARIOS_DE_RELLENO === 0
      ? `${ARCHIVO_DE_RELLENO} no tiene ningún comentario «RELLENO DEL TABLERO:»`
      : `${ARCHIVO_DE_RELLENO} tiene ${COMENTARIOS_DE_RELLENO} ${COMENTARIOS_DE_RELLENO === 1 ? 'comentario' : 'comentarios'} «RELLENO DEL TABLERO:»`

// --- Pedidos ---
const agentes = { 'http:': new http.Agent({ keepAlive: true }), 'https:': new https.Agent({ keepAlive: true }) }
const conCookie = [] // las respuestas que pusieron Set-Cookie
const conPoweredBy = []
const sinCompresion = []

/**
 * Un pedido sin seguir redirecciones, con Accept-Encoding: br, gzip (como un navegador). Devuelve el estado, las
 * cabeceras (en minúsculas), el cuerpo ya descomprimido y lo que ocupaba por la red. Con privado (una etiqueta: los
 * pedidos de la audioguía con un código o un token), fuera de la lista de Set-Cookie y sin la URL en ninguna lista.
 */
function pedir(url, { metodo = 'GET', cabeceras = {}, host = null, privado = null } = {}) {
  const u = new URL(url)
  const mod = u.protocol === 'https:' ? https : http
  const propias = { 'User-Agent': UA, 'Accept-Encoding': 'br, gzip', Accept: '*/*', ...cabeceras }
  // El Host forzado vale solo para el sitio que se revisa, no para los otros hosts.
  if (host && u.origin === ORIGEN) propias.Host = host
  return new Promise((ok, mal) => {
    const req = mod.request(u, { method: metodo, headers: propias, agent: agentes[u.protocol], timeout: 20_000 }, (res) => {
      const partes = []
      res.on('data', (c) => partes.push(c))
      res.on('error', mal)
      res.on('end', () => {
        const crudo = Buffer.concat(partes)
        const codificacion = String(res.headers['content-encoding'] ?? '').toLowerCase()
        let cuerpo = crudo
        try {
          if (codificacion === 'br') cuerpo = zlib.brotliDecompressSync(crudo)
          else if (codificacion === 'gzip') cuerpo = zlib.gunzipSync(crudo)
          else if (codificacion === 'deflate') cuerpo = zlib.inflateSync(crudo)
        } catch {
          // Un cuerpo que no se puede descomprimir queda crudo; la comprobación que lo lea va a fallar.
        }
        const r = { url, status: res.statusCode, h: res.headers, cuerpo, texto: cuerpo.toString('utf8'), bytesRed: crudo.length, codificacion }
        if (privado) {
          if (r.h['x-powered-by']) conPoweredBy.push(`${metodo} ${privado}`)
        } else {
          if (r.h['set-cookie']) conCookie.push(`${metodo} ${rel(url)}`)
          if (r.h['x-powered-by']) conPoweredBy.push(`${metodo} ${rel(url)}`)
        }
        ok(r)
      })
    })
    req.on('timeout', () => req.destroy(new Error('sin respuesta en 20 s')))
    req.on('error', mal)
    req.end()
  })
}
const rel = (url) => (url.startsWith(ORIGEN) ? url.slice(ORIGEN.length) || '/' : url)
const enBase = (ruta) => BASE + ruta.replace(/^\//, '')

// --- Resultados ---
const resultados = [] // { seccion, nombre, estado: 'ok' | 'mal' | 'aviso', detalle }
let seccion = ''
function comprobar(nombre, condicion, detalle = '') {
  resultados.push({ seccion, nombre, estado: condicion ? 'ok' : 'mal', detalle: condicion ? '' : String(detalle) })
  return Boolean(condicion)
}
const avisar = (nombre, detalle) => resultados.push({ seccion, nombre, estado: 'aviso', detalle: String(detalle) })
const info = []
// La sección de las marcas del relleno y una nota por sección para su línea del informe (VH-01 y VH-07, 16/11/2026).
const SECCION_RELLENO = 'Marcas de relleno y de ejemplo'
const notasDeSeccion = new Map()

/** Pide y, si no responde, lo anota como falla y devuelve null. */
async function pedirO(nombre, url, opcionesPedido = {}) {
  try {
    return await pedir(url, { host: HOST, ...opcionesPedido })
  } catch (err) {
    comprobar(`${nombre}: responde`, false, err.message)
    return null
  }
}

// --- Comprobaciones comunes ---
const tipo = (r) => String(r.h['content-type'] ?? '')
const cache = (r) => String(r.h['cache-control'] ?? '')
const decodificar = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')

function estado(nombre, r, esperado) {
  const lista = [].concat(esperado)
  return comprobar(`${nombre}: estado ${lista.join(' o ')}`, lista.includes(r.status), `llegó ${r.status}`)
}
function tipoEs(nombre, r, patron, texto) {
  return comprobar(`${nombre}: Content-Type ${texto}`, patron.test(tipo(r)), `llegó "${tipo(r) || '(nada)'}"`)
}
function cacheTiene(nombre, r, ...partes) {
  const valor = cache(r).toLowerCase()
  return comprobar(`${nombre}: Cache-Control ${partes.join(', ')}`, partes.every((p) => valor.includes(p)), `llegó "${cache(r) || '(nada)'}"`)
}

/** Lo que llevan todas las respuestas de Express (helmet común): nosniff, Referrer-Policy y HSTS en https. */
function cabecerasComunes(nombre, r) {
  comprobar(`${nombre}: X-Content-Type-Options nosniff`, r.h['x-content-type-options'] === 'nosniff', r.h['x-content-type-options'] ?? '(nada)')
  comprobar(
    `${nombre}: Referrer-Policy strict-origin-when-cross-origin`,
    r.h['referrer-policy'] === 'strict-origin-when-cross-origin',
    r.h['referrer-policy'] ?? '(nada)',
  )
  if (ES_HTTPS) {
    const hsts = String(r.h['strict-transport-security'] ?? '')
    const maxAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0)
    comprobar(`${nombre}: HSTS de al menos un día`, maxAge >= 86_400, hsts || '(nada)')
    comprobar(`${nombre}: HSTS sin includeSubDomains`, !/includesubdomains/i.test(hsts), hsts)
  }
}

/** noindex por cabecera según el host (el panel lo lleva siempre: se revisa aparte). */
function robotsPorCabecera(nombre, r) {
  const valor = String(r.h['x-robots-tag'] ?? '')
  if (ESPERA_NOINDEX) comprobar(`${nombre}: X-Robots-Tag noindex`, /noindex/i.test(valor), valor || '(nada)')
  else comprobar(`${nombre}: sin X-Robots-Tag`, !valor, valor)
}

const directivas = (csp) =>
  Object.fromEntries(
    String(csp ?? '')
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((p) => p[0])
      .map(([n, ...f]) => [n.toLowerCase(), f]),
  )

function cspPublica(nombre, r) {
  const csp = r.h['content-security-policy']
  if (!comprobar(`${nombre}: CSP pública`, csp, '(nada)')) return
  const d = directivas(csp)
  const igual = (dir, valor) => JSON.stringify(d[dir] ?? null) === JSON.stringify(valor)
  comprobar(`${nombre}: CSP default-src 'self'`, igual('default-src', ["'self'"]), (d['default-src'] ?? []).join(' '))
  comprobar(`${nombre}: CSP object-src 'none'`, igual('object-src', ["'none'"]), (d['object-src'] ?? []).join(' '))
  comprobar(`${nombre}: CSP frame-ancestors 'self'`, igual('frame-ancestors', ["'self'"]), (d['frame-ancestors'] ?? []).join(' '))
  comprobar(`${nombre}: CSP base-uri 'self'`, igual('base-uri', ["'self'"]), (d['base-uri'] ?? []).join(' '))
  comprobar(`${nombre}: CSP form-action 'self'`, igual('form-action', ["'self'"]), (d['form-action'] ?? []).join(' '))
  const scripts = d['script-src'] ?? []
  comprobar(
    `${nombre}: CSP script-src sin 'unsafe-inline' ni 'unsafe-eval'`,
    scripts.length && !scripts.some((f) => /unsafe-(inline|eval)/.test(f)),
    scripts.join(' ') || '(sin script-src)',
  )
}

function cspDelPanel(nombre, r) {
  const csp = r.h['content-security-policy']
  if (!comprobar(`${nombre}: CSP del panel`, csp, '(nada)')) return
  const d = directivas(csp)
  comprobar(`${nombre}: CSP del panel default-src 'self'`, (d['default-src'] ?? []).join(' ') === "'self'", (d['default-src'] ?? []).join(' '))
  comprobar(`${nombre}: CSP del panel frame-ancestors 'none'`, (d['frame-ancestors'] ?? []).join(' ') === "'none'", (d['frame-ancestors'] ?? []).join(' '))
  comprobar(`${nombre}: CSP del panel sin terceros`, !/https?:/i.test(csp), csp)
  comprobar(
    `${nombre}: CSP del panel script-src sin 'unsafe-inline'`,
    !(d['script-src'] ?? []).some((f) => /unsafe-(inline|eval)/.test(f)),
    (d['script-src'] ?? []).join(' '),
  )
}

/** Brotli o gzip en lo que vale la pena comprimir (HTML, JS, CSS de más de 1 kB). */
function compresion(r) {
  if (r.cuerpo.length < 1024 || r.codificacion === 'br' || r.codificacion === 'gzip') return
  sinCompresion.push(rel(r.url))
}

// --- Las secciones ---

async function salud() {
  seccion = 'Salud'
  const r = await pedirO('/salud', enBase('/salud'))
  if (!r) return false
  estado('/salud', r, 200)
  tipoEs('/salud', r, /^text\/plain/, 'text/plain')
  comprobar('/salud: dice "ok"', r.texto.trim() === 'ok', r.texto.slice(0, 80))
  cacheTiene('/salud', r, 'no-store')
  cabecerasComunes('/salud', r)
  const b = await pedirO('/salud/base', enBase('/salud/base'))
  if (b) {
    if (SIN_BASE) estado('/salud/base (SIN_BASE)', b, 503)
    else {
      estado('/salud/base', b, 200)
      let base = null
      try {
        base = JSON.parse(b.texto).base
      } catch {}
      comprobar('/salud/base: la base responde', base === 'ok', b.texto.slice(0, 120))
    }
    tipoEs('/salud/base', b, /^application\/json/, 'application/json')
    cacheTiene('/salud/base', b, 'no-store')
  }
  // DEPURAR_IP tiene que quedar apagada después de la prueba de trust proxy (plan 10.1, paso 4).
  const ip = await pedirO('/salud/ip', enBase('/salud/ip'))
  if (ip) comprobar('/salud/ip apagada (DEPURAR_IP=0)', ip.status === 404, `llegó ${ip.status}`)
  return true
}

/** robots.txt y sitemap.xml; devuelve las rutas del sitemap (sin la URL canónica adelante). */
async function buscadores() {
  seccion = 'robots.txt y sitemap.xml'
  const r = await pedirO('/robots.txt', enBase('/robots.txt'))
  if (r) {
    estado('/robots.txt', r, 200)
    tipoEs('/robots.txt', r, /^text\/plain/, 'text/plain')
    comprobar('/robots.txt: User-agent: * y Allow: /', /^User-agent: \*$/m.test(r.texto) && /^Allow: \/$/m.test(r.texto), r.texto)
    comprobar('/robots.txt: sin Disallow (el panel se excluye con su noindex, plan 6.5)', !/^Disallow:\s*\S/im.test(r.texto), r.texto)
    comprobar(
      `/robots.txt: Sitemap: ${CANONICA}sitemap.xml`,
      r.texto.split(/\r?\n/).includes(`Sitemap: ${CANONICA}sitemap.xml`),
      r.texto.split(/\r?\n/).find((l) => /^Sitemap:/i.test(l)) ?? '(sin Sitemap)',
    )
    robotsPorCabecera('/robots.txt', r)
  }
  const s = await pedirO('/sitemap.xml', enBase('/sitemap.xml'))
  if (!s) return []
  if (!estado('/sitemap.xml', s, 200)) return []
  tipoEs('/sitemap.xml', s, /^application\/xml/, 'application/xml')
  cacheTiene('/sitemap.xml', s, 'no-cache')
  compresion(s)
  comprobar('/sitemap.xml: es un urlset', /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(s.texto), s.texto.slice(0, 200))
  const locs = [...s.texto.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => decodificar(m[1]))
  const fuera = locs.filter((l) => !l.startsWith(CANONICA))
  comprobar(`/sitemap.xml: todas las URL empiezan con ${CANONICA}`, !fuera.length, fuera.slice(0, 5).join(', '))
  const rutas = locs.filter((l) => l.startsWith(CANONICA)).map((l) => '/' + l.slice(CANONICA.length))
  comprobar('/sitemap.xml: sin /administracion', !rutas.some((p) => /^\/administracion(\/|$)/i.test(p)), rutas.join(', '))
  const faltan = FIJAS.filter((f) => !rutas.includes(f))
  comprobar(`/sitemap.xml: las ${FIJAS.length} páginas fijas de la tabla`, !faltan.length, `faltan ${faltan.join(', ')}`)
  const ajenas = rutas.filter((p) => !rutaDeLaTabla(p.split('?')[0]))
  comprobar('/sitemap.xml: cada URL es una ruta de la tabla', !ajenas.length, ajenas.slice(0, 5).join(', '))
  comprobar('/sitemap.xml: sin repetidas', new Set(rutas).size === rutas.length, `${rutas.length - new Set(rutas).size} repetidas`)
  info.push(`sitemap: ${locs.length} URL (${rutas.filter((p) => !FIJAS.includes(p)).length} de contenidos)`)
  return rutas
}

const assetsVistos = new Set()
const fotosVistas = new Set()
let jsDeLaHome = null
const paginasLeidas = [] // las rutas cuyo HTML se leyó (las que dieron 200), en el orden en que respondieron
const conRelleno = new Map() // ruta -> [[marca, veces], …], solo las páginas que traen alguna marca

/** Una página pública: 200, HTML, no-cache, cabeceras, noindex según el host, canonical y lo que lleva adentro. */
async function revisarPagina(ruta, { canonicaEsperada = CANONICA + ruta.slice(1) } = {}) {
  const r = await pedirO(ruta, enBase(ruta), { cabeceras: { Accept: 'text/html' } })
  if (!r) return null
  if (!estado(ruta, r, 200)) return r
  tipoEs(ruta, r, /^text\/html;\s*charset=utf-8/i, 'text/html; charset=utf-8')
  cacheTiene(ruta, r, 'no-cache')
  cabecerasComunes(ruta, r)
  cspPublica(ruta, r)
  robotsPorCabecera(ruta, r)
  compresion(r)
  const html = r.texto
  const meta = /<meta name="robots" content="([^"]*)"/i.exec(html)?.[1] ?? ''
  if (ESPERA_NOINDEX) comprobar(`${ruta}: <meta name="robots"> noindex`, /noindex/i.test(meta), meta || '(nada)')
  else comprobar(`${ruta}: sin <meta name="robots"> noindex`, !/noindex/i.test(meta), meta)
  const canonicas = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => decodificar(m[1]))
  comprobar(`${ruta}: un solo canonical`, canonicas.length === 1, `${canonicas.length}`)
  comprobar(`${ruta}: canonical ${canonicaEsperada}`, canonicas[0] === canonicaEsperada, canonicas[0] ?? '(nada)')
  const ogUrl = /<meta property="og:url" content="([^"]*)"/.exec(html)?.[1]
  if (ogUrl) comprobar(`${ruta}: og:url igual al canonical`, decodificar(ogUrl) === canonicaEsperada, decodificar(ogUrl))
  const ogImagen = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1]
  if (ogImagen) comprobar(`${ruta}: og:image con la URL canónica`, decodificar(ogImagen).startsWith(CANONICA), decodificar(ogImagen))
  comprobar(`${ruta}: <title>`, /<title>[^<]+<\/title>/.test(html), '(sin título)')
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length
  comprobar(`${ruta}: un solo h1`, h1 === 1, `${h1}`)
  for (const [i, m] of [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].entries()) {
    let valido = true
    try {
      JSON.parse(m[1])
    } catch {
      valido = false
    }
    comprobar(`${ruta}: JSON-LD ${i + 1} es JSON válido`, valido, m[1].slice(0, 120))
  }
  comprobar(`${ruta}: trae el estado del SSR`, /<script id="estado" type="application\/json">/.test(html), '(sin #estado)')
  // El correo de destino del formulario nunca sale del servidor (plan 8).
  comprobar(`${ruta}: sin el correo de destino del formulario`, !/emailDestinoContacto|email_destino_contacto/.test(html), '(aparece)')
  // Las URL relativas de la landing (plan 13.3) no pueden volver.
  comprobar(`${ruta}: sin "./assets" ni href="./"`, !html.includes('"./assets') && !html.includes('href="./"'), '(aparecen)')
  // El relleno y el contenido de ejemplo: acá solo se anota; se informa al final (relleno()), según el modo.
  paginasLeidas.push(ruta)
  if (MODO_RELLENO !== 'no') {
    const marcas = marcasDeRelleno(html)
    if (marcas.length) conRelleno.set(ruta, marcas)
  }
  for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+\.(?:js|css))"/g)) assetsVistos.add(m[1])
  for (const m of html.matchAll(/\/fotos\/[0-9a-f]{16}\/(?:480|960|1600)\.webp/g)) fotosVistas.add(m[0])
  if (ruta === '/') {
    const entrada = /<script type="module"[^>]*src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1]
    const precargas = [...html.matchAll(/<link rel="modulepreload"[^>]*href="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])
    jsDeLaHome = entrada ? [entrada, ...precargas] : []
    comprobar('/: el JS de la página (script type="module")', entrada, '(no está)')
  }
  return r
}

async function paginas(rutasDelSitemap) {
  seccion = 'Páginas'
  const lista = [...new Set([...FIJAS, ...rutasDelSitemap])].slice(0, FIJAS.length + MAX_PAGINAS)
  if (lista.length < new Set([...FIJAS, ...rutasDelSitemap]).size) avisar('Páginas', `se revisaron ${lista.length} (--max-paginas)`)
  const resultadosPaginas = await enParalelo(lista, 4, (ruta) => revisarPagina(ruta))
  // La página 2 de /novedades, si la hay: con su número en el canonical.
  const novedades = resultadosPaginas[lista.indexOf('/novedades')]
  const segunda = novedades && /href="\/novedades\?pagina=2"/.test(novedades.texto)
  if (segunda) await revisarPagina('/novedades?pagina=2', { canonicaEsperada: `${CANONICA}novedades?pagina=2` })
  info.push(`páginas: ${lista.length + (segunda ? 1 : 0)}`)
  // HEAD (lo usan algunos robots y monitores).
  const h = await pedirO('HEAD /', BASE, { metodo: 'HEAD' })
  if (h) {
    estado('HEAD /', h, 200)
    tipoEs('HEAD /', h, /^text\/html/, 'text/html')
  }
  // El orden de la lista (las fijas, las del sitemap y la página 2 de /novedades), no el de llegada de las respuestas.
  const orden = [...lista, '/novedades?pagina=2']
  paginasLeidas.sort((a, b) => orden.indexOf(a) - orden.indexOf(b))
}

/**
 * Las marcas del relleno y del contenido de ejemplo que se encontraron en el HTML de las páginas (revisarPagina), y
 * el relleno sin marca, que no se ve en el sitio: cuántos comentarios «RELLENO DEL TABLERO:» tiene src/content.js (en
 * la información y, mientras quede alguno, en un aviso aparte; nunca una falla: VH-01, 16/11/2026). En modo «falla», una
 * falla por cada página que lo trae, con sus marcas y cuántas veces; en modo «avisa», un solo aviso con cuántas
 * páginas, cuáles y qué marcas (hasta 12 páginas; con --detalle, todas; el --json las lleva siempre). Las páginas
 * limpias cuentan como una comprobación que dio bien en los dos modos. Dónde se arregla cada cosa va al final, con
 * la información.
 */
function relleno() {
  if (MODO_RELLENO === 'no') {
    info.push(`relleno y contenido de ejemplo: no se buscó (--relleno no); ${textoDeComentarios}`)
    return
  }
  // El título dice lo que la sección ve: las marcas. «ok» acá no es «sin relleno» (VH-01).
  seccion = SECCION_RELLENO
  const con = paginasLeidas.filter((ruta) => conRelleno.has(ruta))
  for (const ruta of paginasLeidas) {
    const marcas = conRelleno.get(ruta)
    if (!marcas) comprobar(`${ruta}: sin marcas de relleno ni de contenido de ejemplo`, true)
    else if (MODO_RELLENO === 'falla') comprobar(`${ruta}: sin marcas de relleno ni de contenido de ejemplo`, false, textoDeMarcas(marcas))
  }
  if (con.length) {
    const halladas = new Set(con.flatMap((ruta) => conRelleno.get(ruta).map(([marca]) => marca)))
    // Las de ejemplo (las que terminan en «·») las carga el panel; las demás están escritas en src/content.js.
    const deEjemplo = (marca) => SIN_DISTINGUIR_MAYUSCULAS.has(marca)
    if ([...halladas].some((marca) => !deEjemplo(marca))) {
      info.push('relleno: los huecos entre corchetes y los textos «a confirmar» se reemplazan o se sacan en src/content.js (cada uno, al lado de su «RELLENO DEL TABLERO:»)')
    }
    if ([...halladas].some(deEjemplo)) {
      info.push('relleno: lo que empieza con «EJEMPLO ·» o «PRUEBA ·» se cambia o se elimina en el panel (con SIN_BASE=maximo, es el museo de ejemplo)')
    }
    // VH-07: el número no es una cantidad de contenidos.
    info.push(
      'relleno: «×N» son las veces que la marca aparece en el HTML de esa página (un título cuenta en el <title>, las ' +
        'etiquetas para compartir, el JSON-LD, lo que se ve y el estado), no cuántos contenidos la tienen',
    )
  }
  if (con.length && MODO_RELLENO === 'avisa') {
    // En este modo las páginas con marcas no son comprobaciones (van juntas en un aviso): la línea de la sección lo
    // dice, así «0/0» no se lee como «todo bien» (VH-07).
    notasDeSeccion.set(seccion, `páginas sin marcas (${con.length} con marcas: el aviso de abajo)`)
    const cuantas = `${con.length} de ${paginasLeidas.length} ${paginasLeidas.length === 1 ? 'página' : 'páginas'}`
    const TOPE = 12
    const mostradas = DETALLE ? con : con.slice(0, TOPE)
    const resto = con.length - mostradas.length
    avisar(
      `relleno o contenido de ejemplo en ${cuantas} (hay que reemplazarlo o sacarlo antes del corte del dominio: ` +
        'en el sitio público e indexable es una falla; ×N: veces en el HTML de la página, no contenidos)',
      mostradas.map((ruta) => `${ruta}: ${textoDeMarcas(conRelleno.get(ruta))}`).join('; ') +
        (resto ? `; y ${resto} más (--detalle las lista todas)` : ''),
    )
  }
  // El relleno sin marca (VH-01): siempre en la información y, mientras quede alguno, con un aviso. Nunca una falla.
  info.push(`relleno sin marca: ${textoDeComentarios} (esta comprobación no lo ve: busca solo las marcas)`)
  if (COMENTARIOS_DE_RELLENO !== 0) {
    avisar(
      'esta comprobación ve solo los huecos con marca y el contenido de ejemplo: el relleno sin marca no lo ve',
      COMENTARIOS_DE_RELLENO === null
        ? `${textoDeComentarios}: no se sabe cuánto relleno sin marca queda`
        : `${textoDeComentarios} (DV10 e IN4: hay que reemplazarlos o sacarlos antes del corte del dominio; ` +
            'el número es el de esta copia del repo, que puede no ser lo publicado)',
    )
  }
}

async function redireccionesY404() {
  seccion = 'Redirecciones y 404'
  const redirige = async (ruta, destino) => {
    const r = await pedirO(ruta, enBase(ruta))
    if (!r) return
    estado(ruta, r, 301)
    const loc = r.h.location ? new URL(r.h.location, enBase(ruta)) : null
    comprobar(`${ruta}: Location ${destino}`, loc && loc.origin === ORIGEN && loc.pathname + loc.search === destino, r.h.location ?? '(nada)')
  }
  await redirige('/novedades?pagina=1', '/novedades')
  await redirige('/index.html', '/')
  await redirige('/preview/', '/')
  await redirige('/exposiciones/', '/exposiciones')
  await redirige('/exposiciones//', '/exposiciones')
  // Nunca un Location que lleve a otro sitio (plan 11.2): //evil.com/ va a /evil.com o da 404.
  const evil = await pedirO('//evil.com/', `${ORIGEN}//evil.com/`)
  if (evil) {
    const loc = evil.h.location
    comprobar(
      '//evil.com/: no redirige afuera',
      evil.status === 404 || (evil.status === 301 && loc && !loc.startsWith('//') && new URL(loc, BASE).origin === ORIGEN),
      `${evil.status} ${loc ?? ''}`,
    )
  }
  const azar = Math.random().toString(36).slice(2, 8)
  const r404 = await pedirO('404', enBase(`/rutas-check-no-existe-${azar}`), { cabeceras: { Accept: 'text/html' } })
  if (r404) {
    estado('404', r404, 404)
    tipoEs('404', r404, /^text\/html/, 'text/html')
    cspPublica('404', r404)
    cabecerasComunes('404', r404)
    comprobar('404: <meta name="robots"> noindex (nunca se indexa)', /<meta name="robots" content="[^"]*noindex/i.test(r404.texto), '(sin noindex)')
    comprobar('404: sin canonical', !/rel="canonical"/.test(r404.texto), '(tiene canonical)')
    comprobar('404: con la página del sitio (enlaces a las secciones)', /href="\/exposiciones"/.test(r404.texto), '(sin enlaces)')
  }
  for (const ruta of [
    `/exposiciones/rutas-check-${azar}`,
    `/novedades/rutas-check-${azar}`,
    '/novedades?pagina=abc',
    '/novedades?pagina=999999',
    '/api/usuarios',
    '/.vite/manifest.json',
    '/.htaccess',
    '/index.htm',
  ]) {
    const r = await pedirO(ruta, enBase(ruta))
    if (r) estado(ruta, r, 404)
  }
  const falta = await pedirO('/assets/ (falta)', enBase(`/assets/rutas-check-${azar}.js`))
  if (falta) {
    estado('/assets/ que no existe', falta, 404)
    tipoEs('/assets/ que no existe', falta, /^text\/plain/, 'text/plain (no la página del sitio)')
  }
  // public/ (plan 2.4, punto 7, y 6.5): el archivo de Search Console tiene que seguir dando 200.
  for (const [ruta, patron, texto] of [
    ['/google19017c966a32aec2.html', /^text\/html/, 'text/html'],
    ['/favicon.svg', /^image\/svg\+xml/, 'image/svg+xml'],
    ['/favicon.ico', /^image\/(x-icon|vnd\.microsoft\.icon)/, 'image/x-icon'],
    ['/apple-touch-icon.png', /^image\/png/, 'image/png'],
    ['/og.jpg', /^image\/jpeg/, 'image/jpeg'],
  ]) {
    const r = await pedirO(ruta, enBase(ruta))
    if (!r) continue
    estado(ruta, r, 200)
    tipoEs(ruta, r, patron, texto)
    // Un día; los .html sin caché (server/app.js, estaticosDelBuild).
    cacheTiene(ruta, r, ruta.endsWith('.html') ? 'no-cache' : 'max-age=86400')
  }
}

/** El JS y el CSS públicos: un año e immutable, comprimidos, sin zod ni el editor, y el tope del JS de la Home. */
async function assets() {
  seccion = 'JS y CSS públicos'
  const pendientes = [...assetsVistos]
  const vistos = new Map()
  const marcas = [
    ['zod', /ZodError|_zod\b/],
    ['el editor (TipTap y ProseMirror)', /ProseMirror|tiptap/],
    ['rutas del panel', /\/administracion/],
  ]
  while (pendientes.length) {
    const ruta = pendientes.shift()
    if (vistos.has(ruta)) continue
    const r = await pedirO(ruta, enBase(ruta))
    vistos.set(ruta, r)
    if (!r || !estado(ruta, r, 200)) continue
    const esJs = ruta.endsWith('.js')
    tipoEs(ruta, r, esJs ? /^(application|text)\/javascript/ : /^text\/css/, esJs ? 'JavaScript' : 'text/css')
    cacheTiene(ruta, r, 'max-age=31536000', 'immutable')
    compresion(r)
    if (!esJs) continue
    for (const [nombre, patron] of marcas) comprobar(`${ruta}: sin ${nombre}`, !patron.test(r.texto), '(aparece)')
    // Las partes que se piden con import() dinámico (una por página, plan 6.2) y las que lista el precargador de Vite.
    for (const m of r.texto.matchAll(/[`"']\.\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:js|css))[`"']/g)) pendientes.push(`/assets/${m[1]}`)
    for (const m of r.texto.matchAll(/["'`]assets\/([A-Za-z0-9_.-]+\.(?:js|css))["'`]/g)) pendientes.push(`/assets/${m[1]}`)
  }
  const bytes = (rutas) => rutas.reduce((s, ruta) => s + (vistos.get(ruta)?.cuerpo.length ?? 0), 0)
  const js = [...vistos.keys()].filter((r) => r.endsWith('.js'))
  const css = [...vistos.keys()].filter((r) => r.endsWith('.css'))
  if (jsDeLaHome?.length) {
    const home = bytes(jsDeLaHome)
    comprobar(`JS de la Home hasta ${TOPE_JS} B sin comprimir (plan 6.2)`, home <= TOPE_JS, `${home} B`)
    const red = jsDeLaHome.reduce((s, ruta) => s + (vistos.get(ruta)?.bytesRed ?? 0), 0)
    info.push(`JS de la Home: ${home} B (${red} B por la red, ${jsDeLaHome.length} archivos)`)
  }
  info.push(`JS público: ${js.length} archivos, ${bytes(js)} B; CSS: ${bytes(css)} B`)
}

async function panel() {
  seccion = 'Panel (/administracion)'
  const r = await pedirO('/administracion/', enBase('/administracion/'), { cabeceras: { Accept: 'text/html' } })
  if (r && estado('/administracion/', r, 200)) {
    tipoEs('/administracion/', r, /^text\/html/, 'text/html')
    cacheTiene('/administracion/', r, 'no-store')
    comprobar('/administracion/: X-Robots-Tag noindex (siempre, también en mupa.ar)', /noindex/i.test(r.h['x-robots-tag'] ?? ''), r.h['x-robots-tag'] ?? '(nada)')
    comprobar('/administracion/: X-Frame-Options DENY', r.h['x-frame-options'] === 'DENY', r.h['x-frame-options'] ?? '(nada)')
    cabecerasComunes('/administracion/', r)
    cspDelPanel('/administracion/', r)
    compresion(r)
    const js = /<script type="module"[^>]*src="(\/administracion\/assets\/[^"]+\.js)"/.exec(r.texto)?.[1]
    if (comprobar('/administracion/: su JS', js, '(no está)')) {
      const a = await pedirO(js, enBase(js))
      if (a && estado(js, a, 200)) {
        cacheTiene(js, a, 'max-age=31536000', 'immutable')
        compresion(a)
      }
    }
  }
  const sinBarra = await pedirO('/administracion', enBase('/administracion'))
  if (sinBarra) estado('/administracion', sinBarra, [200, 301])
  const barras = await pedirO('/administracion//api/estado', enBase('/administracion//api/estado'))
  if (barras) {
    estado('/administracion//api/estado', barras, 301)
    comprobar('/administracion//api/estado: Location a la ruta colapsada', /\/administracion\/api\/estado$/.test(barras.h.location ?? ''), barras.h.location ?? '(nada)')
  }
  // La API sin sesión: 401 en JSON (sin base, 503), no-store y noindex.
  for (const ruta of ['/administracion/api/estado', '/administracion/api/usuarios', '/administracion/api/sesion']) {
    const a = await pedirO(ruta, enBase(ruta), { cabeceras: { Accept: 'application/json' } })
    if (!a) continue
    estado(ruta, a, SIN_BASE ? 503 : 401)
    tipoEs(ruta, a, /^application\/json/, 'application/json')
    cacheTiene(ruta, a, 'no-store')
    comprobar(`${ruta}: X-Robots-Tag noindex`, /noindex/i.test(a.h['x-robots-tag'] ?? ''), a.h['x-robots-tag'] ?? '(nada)')
  }
}

async function fotos() {
  seccion = 'Fotos'
  for (const ruta of ['/fotos/0123456789abcdef/960.webp', '/fotos/no-es-una-clave/960.webp']) {
    const r = await pedirO(ruta, enBase(ruta))
    if (!r) continue
    estado(ruta, r, 404)
    cacheTiene(ruta, r, 'no-store')
    robotsPorCabecera(ruta, r)
  }
  const una = [...fotosVistas][0]
  if (!una) {
    info.push('fotos: ninguna página usa una foto (sin contenido publicado): no se revisó una real')
    return
  }
  const r = await pedirO(una, enBase(una))
  if (!r || !estado(`foto real ${una}`, r, 200)) return
  tipoEs('foto real', r, /^image\/webp$/, 'image/webp')
  cacheTiene('foto real', r, 'public', 'max-age=31536000', 'immutable')
  comprobar('foto real: ETag', r.h.etag, '(nada)')
  comprobar('foto real: nosniff', r.h['x-content-type-options'] === 'nosniff', r.h['x-content-type-options'] ?? '(nada)')
  comprobar('foto real: Content-Length', Number(r.h['content-length'] ?? 0) === r.cuerpo.length && r.cuerpo.length > 0, r.h['content-length'] ?? '(nada)')
  robotsPorCabecera('foto real', r)
  if (r.h.etag) {
    const otra = await pedirO('foto real con If-None-Match', enBase(una), { cabeceras: { 'If-None-Match': r.h.etag } })
    if (otra) estado('foto real con If-None-Match', otra, 304)
  }
  const og = una.replace(/[^/]+$/, 'og.jpg')
  const rOg = await pedirO(og, enBase(og))
  if (rOg) {
    estado('og.jpg de la foto', rOg, 200)
    tipoEs('og.jpg de la foto', rOg, /^image\/jpeg$/, 'image/jpeg')
  }
  const maestra = una.replace(/[^/]+$/, '2400.webp')
  const rM = await pedirO(maestra, enBase(maestra))
  if (rM) {
    estado('la maestra (2400.webp) no se publica', rM, 404)
    cacheTiene('la maestra', rM, 'no-store')
  }
}

/** Los otros hosts (http, www, el de Render) tienen que mandar a la misma ruta en el sitio (plan 11.2). */
async function otrosHosts() {
  if (tiene('--sin-otros-hosts')) return
  let lista = opciones('--redirige')
  if (!lista.length && BASE === CANONICA && CANONICA === 'https://mupa.ar/') {
    lista = ['http://mupa.ar/', 'https://www.mupa.ar/', 'https://mupa-web.onrender.com/', 'https://mupa-web.onrender.com/administracion/']
    info.push('otros hosts: los de siempre (si el servicio de Render tiene otro nombre, --redirige <su URL>)')
  }
  if (!lista.length) return
  seccion = 'Otros hosts'
  for (const url of lista) {
    let r
    try {
      r = await pedir(url)
    } catch (err) {
      comprobar(`${url}: responde`, false, err.message)
      continue
    }
    const u = new URL(url)
    const destino = BASE + u.pathname.slice(1) + u.search
    comprobar(`${url}: 301 o 308`, [301, 308].includes(r.status), `llegó ${r.status}`)
    comprobar(`${url}: Location ${destino}`, r.h.location && new URL(r.h.location, url).href === destino, r.h.location ?? '(nada)')
  }
}

async function enParalelo(items, n, fn) {
  const salida = []
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        salida[k] = await fn(items[k], k)
      }
    }),
  )
  return salida
}

// --- La audioguía (especificación de las audioguías, 9.4; 24/11/2026) ---
// Su propio router, fuera de la tabla de rutas y del sitemap (server/audioguia/rutas.js): noindex siempre (también en
// el host canónico), Referrer-Policy no-referrer y, la página, private, no-store y Vary: Cookie. Sin código, lo que
// se puede ver de afuera: /audioguia sin permiso (403, o la 404 del sitio si está apagada, y lo dice), el QR que no
// vale (303 a /audioguia?motivo=codigo, sin cookie), las mayúsculas y el audio sin token. Con
// --audioguia-codigo-archivo, el camino entero con un QR de verdad, siempre con Range (nunca un audio entero), y la
// prueba del borde de Render (que no guarde el audio: un HIT o un Age mayor que 0 es una falla). Esos pedidos van
// aparte de «ninguna respuesta pone Set-Cookie» (el QR válido y la página con ?v= SÍ la ponen) y nunca se escribe la
// URL, el código ni el token: se dice «el QR (<espacio>)», y en el --json tampoco están.

/** La forma de un código de QR (server/audioguia/firma.js, FORMA_DEL_CODIGO), copiada: la herramienta no carga el servidor. */
const FORMA_DEL_CODIGO_QR = /^([a-z0-9-]{1,40})\.([1-9][0-9]{0,2})\.([A-Za-z0-9_-]{22})$/
/** Un código con la forma y una firma que no vale: el inválido de siempre (no es un secreto). */
const CODIGO_INVALIDO = 'recepcion.1.AAAAAAAAAAAAAAAAAAAAAA'
const DESTINO_INVALIDO = '/audioguia?motivo=codigo'

/**
 * Lee un QR de un archivo o de la entrada (-), nunca de la línea de comandos (E5-13: quedaría en el historial). Acepta
 * la URL sola o el urls.txt de npm run audioguia-urls (<espacio><TAB><url>, un renglón por espacio): ahí toma el de
 * Recepción, o el primero. Devuelve { espacio, ruta } (la ruta, /audioguia/q/<código>, sin el origen), o corta con 1.
 */
async function leerQrDe(nombreOpcion, valor) {
  if (/^https?:\/\//i.test(valor) || valor.includes('/audioguia/q/')) {
    console.error(`${nombreOpcion} recibe un ARCHIVO con la URL del QR (o - para pegarla), nunca la URL: quedaría en el historial de la terminal.`)
    process.exit(1)
  }
  let texto
  try {
    texto = valor === '-' ? await leerEntrada(nombreOpcion) : readFileSync(valor, 'utf8')
  } catch (err) {
    console.error(`${nombreOpcion}: no se pudo leer el archivo (${err.code ?? err.message}).`)
    process.exit(1)
  }
  const urls = []
  for (const renglon of texto.replace(/^﻿/, '').split(/\r?\n/)) {
    const m = /(?:https?:\/\/[^\s/]+)?(\/audioguia\/q\/([^\s?#/]+))/.exec(renglon)
    if (m) urls.push({ ruta: m[1], codigo: decodeURIComponent(m[2]) })
  }
  const elegida = urls.find((u) => u.codigo.startsWith('recepcion.')) ?? urls[0]
  const forma = elegida && FORMA_DEL_CODIGO_QR.exec(elegida.codigo)
  if (!forma) {
    console.error(`${nombreOpcion}: el archivo no trae la URL de un QR de la audioguía (…/audioguia/q/<espacio>.<versión>.<firma>).`)
    process.exit(1)
  }
  return { espacio: forma[1], ruta: elegida.ruta }
}

/** La entrada entera; si es una terminal, sin eco (lo que se pega no se ve), hasta Enter. */
function leerEntrada(nombreOpcion) {
  const entrada = process.stdin
  if (!entrada.isTTY) {
    return new Promise((ok, mal) => {
      const partes = []
      entrada.on('data', (c) => partes.push(c))
      entrada.on('end', () => ok(Buffer.concat(partes).toString('utf8')))
      entrada.on('error', mal)
    })
  }
  process.stderr.write(`${nombreOpcion}: pegá la URL del QR (no se muestra) y Enter: `)
  return new Promise((ok) => {
    let texto = ''
    entrada.setRawMode(true)
    entrada.resume()
    entrada.setEncoding('utf8')
    const alLeer = (c) => {
      for (const letra of c) {
        if (letra === '\r' || letra === '\n') {
          entrada.setRawMode(false)
          entrada.pause()
          entrada.off('data', alLeer)
          process.stderr.write('\n')
          return ok(texto)
        }
        if (letra === '\u0003') process.exit(130)
        if (letra === '\u007f' || letra === '\b') texto = texto.slice(0, -1)
        else texto += letra
      }
    }
    entrada.on('data', alLeer)
  })
}

const CODIGO_QR = opcion('--audioguia-codigo-archivo')
const CODIGO_VIEJO = opcion('--audioguia-codigo-viejo-archivo')
if (CODIGO_QR === '-' && CODIGO_VIEJO === '-') {
  console.error('--audioguia-codigo-archivo y --audioguia-codigo-viejo-archivo no pueden leer los dos de la entrada (-).')
  process.exit(1)
}
const QR = CODIGO_QR ? await leerQrDe('--audioguia-codigo-archivo', CODIGO_QR) : null
const QR_VIEJO = CODIGO_VIEJO ? await leerQrDe('--audioguia-codigo-viejo-archivo', CODIGO_VIEJO) : null

/** Un pedido de la audioguía con un código o un token: fuera de la lista de Set-Cookie y sin la URL en ningún lado. */
async function pedirPrivado(etiqueta, ruta, opcionesPedido = {}) {
  try {
    return await pedir(enBase(ruta), { host: HOST, privado: etiqueta, ...opcionesPedido })
  } catch (err) {
    comprobar(`${etiqueta}: responde`, false, err.message)
    return null
  }
}

/** Lo que llevan todas las respuestas de la audioguía (server/audioguia/rutas.js) y helmet. */
function cabecerasDeAudioguia(nombre, r) {
  comprobar(`${nombre}: X-Robots-Tag noindex, nofollow (siempre, también en el host canónico)`, /noindex/i.test(r.h['x-robots-tag'] ?? '') && /nofollow/i.test(r.h['x-robots-tag'] ?? ''), r.h['x-robots-tag'] ?? '(nada)')
  comprobar(`${nombre}: Referrer-Policy no-referrer`, r.h['referrer-policy'] === 'no-referrer', r.h['referrer-policy'] ?? '(nada)')
  comprobar(`${nombre}: X-Content-Type-Options nosniff`, r.h['x-content-type-options'] === 'nosniff', r.h['x-content-type-options'] ?? '(nada)')
  if (ES_HTTPS) {
    const maxAge = Number(/max-age=(\d+)/i.exec(String(r.h['strict-transport-security'] ?? ''))?.[1] ?? 0)
    comprobar(`${nombre}: HSTS de al menos un día`, maxAge >= 86_400, r.h['strict-transport-security'] ?? '(nada)')
  }
}

/** La página de la audioguía (403 o 200): HTML, private, no-store, Vary: Cookie, noindex también en el meta y la CSP pública. */
function paginaDeAudioguia(nombre, r) {
  tipoEs(nombre, r, /^text\/html;\s*charset=utf-8/i, 'text/html; charset=utf-8')
  cacheTiene(nombre, r, 'private', 'no-store')
  comprobar(`${nombre}: Vary: Cookie`, /(^|,)\s*cookie\s*(,|$)/i.test(String(r.h.vary ?? '')), r.h.vary ?? '(nada)')
  cabecerasDeAudioguia(nombre, r)
  cspPublica(nombre, r)
  comprobar(`${nombre}: <meta name="robots"> noindex`, /<meta name="robots" content="[^"]*noindex/i.test(r.texto), '(sin noindex)')
  comprobar(`${nombre}: sin canonical`, !/rel="canonical"/.test(r.texto), '(tiene canonical)')
  comprobar(`${nombre}: un solo h1`, (r.texto.match(/<h1[\s>]/g) ?? []).length === 1, `${(r.texto.match(/<h1[\s>]/g) ?? []).length}`)
}

const cookiesDe = (r) => [].concat(r.h['set-cookie'] ?? [])
const estadoDeLaPagina = (html) => {
  try {
    return JSON.parse(/<script id="estado" type="application\/json">(.*?)<\/script>/s.exec(html)?.[1] ?? 'null')
  } catch {
    return null
  }
}
const textoDelH1 = (html) => decodificar((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '').replace(/<[^>]+>/g, '')).replace(/­/g, '')
const primerSrc = (html) => decodificar(/<audio [^>]*src="([^"]*)"/.exec(html)?.[1] ?? '')

/** El borde (Render, con Cloudflare delante): ninguna respuesta del audio puede venir guardada. */
function sinElBorde(nombre, r) {
  const cache = String(r.h['cf-cache-status'] ?? '')
  const edad = Number(r.h.age ?? 0)
  comprobar(`${nombre}: el borde no lo guardó (sin cf-cache-status: HIT ni Age)`, !/^hit$/i.test(cache) && !(edad > 0), `cf-cache-status: ${cache || '(nada)'}, Age: ${r.h.age ?? '(nada)'}`)
}

async function audioguia(rutasDelSitemap) {
  seccion = 'Audioguía'
  comprobar('el sitemap no la nombra', !rutasDelSitemap.some((p) => p.startsWith('/audioguia')), rutasDelSitemap.filter((p) => p.startsWith('/audioguia')).join(', '))
  const pagina = await pedirO('/audioguia', enBase('/audioguia'), { cabeceras: { Accept: 'text/html' } })
  if (!pagina) return
  const mayusculas = await pedirO('/Audioguia', enBase('/Audioguia'))
  if (mayusculas) estado('/Audioguia (distingue mayúsculas)', mayusculas, 404)

  if (pagina.status === 404) {
    // Apagada (sin AUDIOGUIA_CLAVE o sin ninguna estación válida): todo lo suyo es la 404 del sitio, sin cookies.
    notasDeSeccion.set(seccion, 'apagada')
    info.push('audioguía: apagada (sin AUDIOGUIA_CLAVE o sin ninguna estación grabada): sus rutas dan la 404 del sitio')
    for (const ruta of ['/audioguia?v=ad', '/audioguia/sala-1', `/audioguia/q/${CODIGO_INVALIDO}`, '/audioguia/pista/07']) {
      const r = await pedirO(ruta, enBase(ruta))
      if (r) estado(`${ruta} (apagada)`, r, 404)
    }
    if (QR || QR_VIEJO) comprobar('con un código: la audioguía tiene que estar prendida', false, 'se pasó un QR y /audioguia da la 404 del sitio')
    return
  }

  // Prendida.
  info.push(`audioguía: prendida${QR ? '' : ' (sin --audioguia-codigo-archivo: solo lo que se ve sin un QR)'}`)
  if (estado('/audioguia sin permiso', pagina, 403)) paginaDeAudioguia('/audioguia sin permiso', pagina)
  const conV = await pedirO('/audioguia?v=ad', enBase('/audioguia?v=ad'), { cabeceras: { Accept: 'text/html' } })
  if (conV && estado('/audioguia?v=ad sin permiso', conV, 403)) {
    paginaDeAudioguia('/audioguia?v=ad sin permiso', conV)
    // Sin permiso no se elige versión: el h1 es el de siempre (la de preferencia no se pone: ver Set-Cookie, abajo).
    comprobar('/audioguia?v=ad sin permiso: sin ningún <audio>', !/<audio[\s>]/.test(conV.texto), '(tiene audios)')
  }
  for (const ruta of [`/audioguia/q/${CODIGO_INVALIDO}`, `/audioguia/q/${CODIGO_INVALIDO}?v=ad`]) {
    const r = await pedirO(ruta, enBase(ruta))
    if (!r || !estado(`${ruta} (no vale)`, r, 303)) continue
    comprobar(`${ruta}: Location ${DESTINO_INVALIDO}`, r.h.location === DESTINO_INVALIDO, r.h.location ?? '(nada)')
    cacheTiene(ruta, r, 'no-store')
    cabecerasDeAudioguia(ruta, r)
  }
  const sinT = await pedirO('/audioguia/pista/07 sin t', enBase('/audioguia/pista/07'))
  if (sinT) {
    estado('/audioguia/pista/07 sin t', sinT, [403, 404])
    cacheTiene('/audioguia/pista/07 sin t', sinT, 'no-store')
    comprobar('/audioguia/pista/07 sin t: no es el audio', !/^audio\//.test(tipo(sinT)), tipo(sinT))
  }

  if (QR_VIEJO) {
    const n = `el QR viejo (${QR_VIEJO.espacio})`
    const r = await pedirPrivado(n, QR_VIEJO.ruta)
    if (r && estado(n, r, 303)) {
      comprobar(`${n}: Location ${DESTINO_INVALIDO}`, r.h.location === DESTINO_INVALIDO, r.h.location?.includes('/q/') ? '(otra)' : (r.h.location ?? '(nada)'))
      comprobar(`${n}: sin Set-Cookie`, !cookiesDe(r).length, `${cookiesDe(r).length} cookies`)
    }
  }
  if (!QR) return

  // El camino entero con un QR de verdad.
  const n = `el QR (${QR.espacio})`
  const firma = QR.ruta.split('.').at(-1)
  const qr = await pedirPrivado(n, QR.ruta)
  if (!qr || !estado(n, qr, 303)) return
  cacheTiene(n, qr, 'no-store')
  cabecerasDeAudioguia(n, qr)
  const destino = qr.h.location ?? ''
  comprobar(`${n}: el Location no lleva el código`, destino && !destino.includes(firma) && !destino.includes('/q/'), '(lo lleva)')
  comprobar(
    `${n}: Location a la página del espacio, con r=1`,
    new RegExp(`^/audioguia/${QR.espacio}\\?r=1(#espacio-${QR.espacio})?$`).test(destino),
    destino.includes(firma) ? '(con el código)' : destino || '(nada)',
  )
  const nombreCookie = ES_HTTPS ? '__Secure-mupa_audioguia' : 'mupa_audioguia'
  const deDia = cookiesDe(qr).find((c) => c.startsWith(`${nombreCookie}=`))
  if (!comprobar(`${n}: la cookie de día (${nombreCookie})`, deDia, `${cookiesDe(qr).length} cookies, ninguna ${nombreCookie}`)) return
  comprobar(
    `${n}: la cookie con Path=/audioguia, HttpOnly, SameSite=Lax${ES_HTTPS ? ' y Secure' : ''}, Max-Age y sin Domain`,
    /;\s*Path=\/audioguia(;|$)/.test(deDia) && /;\s*HttpOnly/i.test(deDia) && /;\s*SameSite=Lax/i.test(deDia) && /;\s*Max-Age=\d+/.test(deDia) &&
      !/;\s*Domain=/i.test(deDia) && (ES_HTTPS ? /;\s*Secure/i.test(deDia) : !/;\s*Secure/i.test(deDia)),
    deDia.split(';').slice(1).join(';').trim(),
  )
  const cookie = deDia.split(';')[0]
  const rutaPagina = destino.split('#')[0]
  const con = await pedirPrivado(`la página del QR (${QR.espacio})`, rutaPagina, { cabeceras: { Accept: 'text/html', Cookie: cookie } })
  if (!con || !estado(`la página del QR (${QR.espacio}) con la cookie`, con, 200)) return
  paginaDeAudioguia(`la página del QR (${QR.espacio}) con la cookie`, con)
  comprobar(`la página del QR (${QR.espacio}): sin Set-Cookie (sin v)`, !cookiesDe(con).length, `${cookiesDe(con).length} cookies`)
  comprobar(`la página del QR (${QR.espacio}): con acceso en el estado`, estadoDeLaPagina(con.texto)?.datos?.acceso === true, '(sin acceso)')
  const sinCookie = await pedirPrivado(`la página del QR (${QR.espacio}) sin la cookie`, rutaPagina, { cabeceras: { Accept: 'text/html' } })
  if (sinCookie) estado(`la página del QR (${QR.espacio}) sin la cookie`, sinCookie, 403)

  // El audio de la primera estación, siempre con Range (dos bytes).
  const src = primerSrc(con.texto)
  if (!comprobar('la página tiene audios con su token (?t=)', /^\/audioguia\/pista\/\d{2}\?t=/.test(src), src ? '(otra forma)' : '(ningún <audio>)')) return
  const rango = { cabeceras: { Range: 'bytes=0-1' } }
  const a1 = await pedirPrivado('el audio de la primera estación', src, rango)
  if (a1 && estado('el audio con su token y Range', a1, 206)) {
    tipoEs('el audio', a1, /^audio\/mpeg/, 'audio/mpeg')
    comprobar('el audio: Content-Range bytes 0-1/…', /^bytes 0-1\/\d+$/.test(a1.h['content-range'] ?? ''), a1.h['content-range'] ?? '(nada)')
    comprobar('el audio: Accept-Ranges bytes', a1.h['accept-ranges'] === 'bytes', a1.h['accept-ranges'] ?? '(nada)')
    comprobar('el audio: sin Content-Encoding (ni el borde lo comprime)', !a1.h['content-encoding'], a1.h['content-encoding'])
    comprobar('el audio: dos bytes, no el archivo entero', a1.cuerpo.length === 2, `${a1.cuerpo.length} B`)
    cacheTiene('el audio', a1, 'private')
    comprobar('el audio: Cross-Origin-Resource-Policy same-origin', a1.h['cross-origin-resource-policy'] === 'same-origin', a1.h['cross-origin-resource-policy'] ?? '(nada)')
    cabecerasDeAudioguia('el audio', a1)
    sinElBorde('el audio (1.º pedido)', a1)
  }
  const a2 = await pedirPrivado('el audio otra vez', src, rango)
  if (a2) {
    estado('el audio otra vez, con su token', a2, 206)
    sinElBorde('el audio (2.º pedido)', a2)
  }
  const sinToken = src.split('?')[0]
  const a3 = await pedirPrivado('el audio sin t', sinToken, rango)
  if (a3) {
    estado('el audio sin t', a3, 403)
    cacheTiene('el audio sin t', a3, 'no-store')
  }
  // El mismo audio con el token cambiado (la última letra): si el borde lo hubiera guardado, daría el audio.
  const tocado = src.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))
  const a4 = await pedirPrivado('el audio con t cambiado', tocado, rango)
  if (a4) {
    estado('el audio con t cambiado (el borde no lo sirve de lo guardado)', a4, 403)
    sinElBorde('el audio con t cambiado', a4)
  }

  // La versión con audiodescripción: el mismo QR con ?v=ad.
  const nAd = `el QR (${QR.espacio}) con ?v=ad`
  const qrAd = await pedirPrivado(nAd, `${QR.ruta}?v=ad`)
  if (!qrAd || !estado(nAd, qrAd, 303)) return
  const destinoAd = qrAd.h.location ?? ''
  comprobar(`${nAd}: Location con v=ad y sin el código`, /[?&]v=ad(&|#|$)/.test(destinoAd) && !destinoAd.includes(firma), destinoAd.includes(firma) ? '(con el código)' : destinoAd || '(nada)')
  comprobar(`${nAd}: la cookie de día`, cookiesDe(qrAd).some((c) => c.startsWith(`${nombreCookie}=`)), `${cookiesDe(qrAd).length} cookies`)
  comprobar(`${nAd}: sin la cookie de preferencia (se pone en la página)`, !cookiesDe(qrAd).some((c) => c.startsWith('mupa_audioguia_version=')), '(la pone)')
  const ad = await pedirPrivado(`la página con ?v=ad (${QR.espacio})`, destinoAd.split('#')[0], { cabeceras: { Accept: 'text/html', Cookie: cookie } })
  if (!ad || !estado(`la página con ?v=ad (${QR.espacio})`, ad, 200)) return
  paginaDeAudioguia(`la página con ?v=ad (${QR.espacio})`, ad)
  comprobar('la página con ?v=ad: el h1 «Audioguía con audiodescripción»', textoDelH1(ad.texto) === 'Audioguía con audiodescripción', textoDelH1(ad.texto) || '(sin h1)')
  const preferencia = cookiesDe(ad).find((c) => c.startsWith('mupa_audioguia_version='))
  comprobar(
    'la página con ?v=ad: la cookie de preferencia (ad, Path=/audioguia, HttpOnly, SameSite=Lax, 180 días)',
    preferencia && /^mupa_audioguia_version=ad;/.test(preferencia) && /;\s*Path=\/audioguia(;|$)/.test(preferencia) &&
      /;\s*HttpOnly/i.test(preferencia) && /;\s*SameSite=Lax/i.test(preferencia) && /;\s*Max-Age=15552000(;|$)/.test(preferencia),
    preferencia ?? '(no la pone)',
  )
  comprobar('la página con ?v=ad: el primer audio es el de audiodescripción (-ad)', /^\/audioguia\/pista\/\d{2}-ad\?t=/.test(primerSrc(ad.texto)), '(no es -ad)')
}

// --- Recorrido ---
const inicio = Date.now()
console.log(`rutas-check · ${BASE}${HOST !== new URL(BASE).host ? ` (Host: ${HOST})` : ''}`)
const TEXTO_RELLENO = { falla: 'el relleno es una falla', avisa: 'el relleno es un aviso', no: 'el relleno no se busca' }[MODO_RELLENO]
const cabecera = [
  `canonical ${CANONICA}`,
  ESPERA_NOINDEX ? 'se espera noindex' : 'se espera indexable (host público)',
  `${TEXTO_RELLENO}${RELLENO_PEDIDO ? ' (--relleno)' : ''}`,
  SIN_BASE ? 'sin base' : null,
]
console.log(`  ${cabecera.filter(Boolean).join(' · ')}`)
if (!(await salud())) {
  console.log('\nEl sitio no responde: no se revisó nada más.')
  process.exit(1)
}
const rutasDelSitemap = await buscadores()
await paginas(rutasDelSitemap)
relleno()
await redireccionesY404()
await assets()
await panel()
await fotos()
await audioguia(rutasDelSitemap)
await otrosHosts()

seccion = 'En todas las respuestas'
comprobar(`ninguna respuesta pone Set-Cookie (sin sesión; los pedidos de la audioguía con un QR, aparte)`, !conCookie.length, conCookie.slice(0, 8).join(', '))
comprobar('ninguna respuesta lleva X-Powered-By', !conPoweredBy.length, conPoweredBy.slice(0, 8).join(', '))
if (sinCompresion.length) {
  const detalle = `${sinCompresion.length} sin Brotli ni gzip: ${sinCompresion.slice(0, 6).join(', ')}${sinCompresion.length > 6 ? '…' : ''}`
  if (ES_LOCAL) avisar('compresión (en local, Express no comprime: lo hace el borde de Render; para probarla, tools/servir.mjs --proxy)', detalle)
  else comprobar('compresión en el HTML, el JS y el CSS (plan 10.1, paso 6)', false, detalle)
} else comprobar('compresión en el HTML, el JS y el CSS', true)
for (const a of Object.values(agentes)) a.destroy()

// --- Informe ---
const secciones = [...new Set(resultados.map((r) => r.seccion))]
console.log('')
for (const s of secciones) {
  const de = resultados.filter((r) => r.seccion === s)
  const bien = de.filter((r) => r.estado === 'ok').length
  const malas = de.filter((r) => r.estado === 'mal')
  const avisos = de.filter((r) => r.estado === 'aviso')
  // Una sección sin ninguna comprobación (solo avisos) no dice «ok»: «--» (VH-07: «ok 0/0» arriba de un aviso).
  const comprobadas = de.length - avisos.length
  const nota = notasDeSeccion.get(s)
  console.log(`  ${s.padEnd(34, '.')} ${malas.length ? 'MAL' : comprobadas ? 'ok ' : '-- '} ${bien}/${comprobadas}${nota ? ` ${nota}` : ''}`)
  for (const r of de) {
    if (r.estado === 'mal') console.log(`      MAL   ${r.nombre}${r.detalle ? ` — ${r.detalle}` : ''}`)
    else if (r.estado === 'aviso') console.log(`      AVISO ${r.nombre}${r.detalle ? ` — ${r.detalle}` : ''}`)
    else if (DETALLE) console.log(`      ok    ${r.nombre}`)
  }
}
const total = resultados.filter((r) => r.estado !== 'aviso').length
const fallas = resultados.filter((r) => r.estado === 'mal').length
const avisos = resultados.filter((r) => r.estado === 'aviso').length
console.log('')
for (const linea of info) console.log(`  · ${linea}`)
console.log(
  `\nResumen: ${total} comprobaciones, ${fallas} ${fallas === 1 ? 'falla' : 'fallas'}, ${avisos} ${avisos === 1 ? 'aviso' : 'avisos'} (${((Date.now() - inicio) / 1000).toFixed(1)} s). ${fallas ? 'HAY QUE REVISAR.' : 'Todo bien.'}`,
)
const archivo = opcion('--json')
if (archivo) {
  writeFileSync(
    archivo,
    JSON.stringify(
      {
        url: BASE,
        host: HOST,
        canonica: CANONICA,
        esperaNoindex: ESPERA_NOINDEX,
        fecha: new Date().toISOString(),
        fallas,
        avisos,
        total,
        info,
        // El relleno, página por página (también las que el aviso no llegó a nombrar).
        relleno: {
          modo: MODO_RELLENO,
          forzado: Boolean(RELLENO_PEDIDO),
          marcas: MARCAS_DE_RELLENO,
          // El relleno sin marca: los comentarios «RELLENO DEL TABLERO:» de src/content.js de esta copia del repo
          // (null si no se pudo leer). No es lo que sirve el sitio: es lo que queda por reemplazar o sacar.
          comentariosEnContentJs: COMENTARIOS_DE_RELLENO,
          paginasLeidas: paginasLeidas.length,
          paginas: paginasLeidas.filter((ruta) => conRelleno.has(ruta)).map((ruta) => ({ ruta, marcas: Object.fromEntries(conRelleno.get(ruta)) })),
        },
        resultados,
      },
      null,
      2,
    ),
  )
}
process.exit(fallas ? 1 : 0)
