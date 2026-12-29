// El cliente de la API del panel (panel/src/api.js), las rutas de vuelta (panel/src/navegacion.js) y qué hacer después
// de un reingreso (panel/src/reingreso.js), que son código sin React ni DOM: se prueban acá con un fetch falso (plan
// 5.1) y, la subida de fotos (api.subir, E3.1), con un XMLHttpRequest falso. Sin base y sin navegador. La lógica del
// achique de fotos (panel/src/achicarFoto.js) está en fotos.test.js. Desde E3.3 y E3.4, también lo que el panel sabe
// de los contenidos (panel/src/contenidos.js) y lo que manda una ficha (panel/src/pantallas/contenido/valores.js).
// Desde la limpieza del 27/10/2026: el reintento de una subida ante el 503 de la cola (API-07) y lo que manda Visitas
// al guardar los textos, en la forma canónica (panel/src/pantallas/visitas/cuerpoTextos.js, COD-09). Desde la corrección
// del mismo día: las subidas de una página van de a una (LIM-02) y el panel corta la que tarda demasiado en subir
// (LIM-01). Desde la Visitas del tablero "Web" (03/11/2026, V2): lo que la pantalla Visitas sabe sin React
// (panel/src/pantallas/visitas/partes.js, cuerpoHorario.js y cuerpoTextos.js), que pide y manda solo lo que el sitio
// muestra. Desde el 28/12/2026 (VPAN22-01 a VPAN22-05 de la verificación): guardar una tarifa cuando la respuesta de un alta
// se pierde (guardarTarifa.js) y, leyendo la pantalla, que el resultado de cada acción salga en la tarjeta de esa tarifa.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import {
  crearApi,
  ErrorApi,
  ESPERA_MAX_S,
  esTemporalVencida,
  PREFIJO_API,
  quizasGuardo,
  repartirError,
  segundosDeEspera,
  SESION_TERMINADA,
  SIN_CONEXION,
  TOPE_SUBIDA_PANEL_MS,
} from '../../panel/src/api.js'
import { MENSAJE_SUBIDA_LENTA, TOPE_RECEPCION_MS } from '../../compartido/fotos.js'
import { TIPOS_NOVEDAD } from '../../compartido/esquemas/contenido.js'
import { BYTES_MAX, bytesDe } from '../../compartido/esquemas/textoRico.js'
import { esquemaHorarios } from '../../compartido/esquemas/horarios.js'
import { esquemaCambioMuseo } from '../../compartido/esquemas/museo.js'
import { validarCon } from '../../panel/src/formato.js'
import { cuerpoDe as cuerpoDeHorario, estadoDe as estadoDeHorario } from '../../panel/src/pantallas/visitas/cuerpoHorario.js'
import { cuerpoDeTextos, PREFIJO_TEXTOS, TEXTOS } from '../../panel/src/pantallas/visitas/cuerpoTextos.js'
import { crearGuardado } from '../../panel/src/pantallas/visitas/guardarTarifa.js'
import { CAMPOS_COMPRA, faltaGuardar, PARTES, PREFIJO_COMPRA } from '../../panel/src/pantallas/visitas/partes.js'
import {
  CONTENIDOS,
  consultaDe,
  leerFiltros,
  SIN_PAGINAS_TODAVIA,
  textosDelSitio,
  traerTodas,
} from '../../panel/src/contenidos.js'
import { AYUDA, esDeLaSeccion, rutaSinBase, SECCIONES, seccionesPara, volverSeguro } from '../../panel/src/navegacion.js'
import {
  CAMPOS_FICHA,
  comparable,
  cuerpoDe,
  fusionarGuardado,
  valoresDe,
} from '../../panel/src/pantallas/contenido/valores.js'
import { queHacerAlReingresar } from '../../panel/src/reingreso.js'

/** Un fetch falso que responde lo que se le pide, en orden, y anota cada pedido. */
function fetchFalso(...respuestas) {
  const pedidos = []
  const fn = async (url, opciones) => {
    pedidos.push({ url, ...opciones })
    const r = respuestas.shift()
    if (typeof r === 'function') return r()
    if (r instanceof Error) throw r
    return r
  }
  return Object.assign(fn, { pedidos })
}

const json = (status, cuerpo) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })

describe('api.js', () => {
  test('GET: la ruta bajo /administracion/api, con la cookie (same-origin), sin cuerpo; devuelve el data', async () => {
    const f = fetchFalso(json(200, { data: { hola: 1 } }))
    const api = crearApi({ fetch: f })
    assert.deepEqual(await api.get('/estado'), { hola: 1 })
    const [p] = f.pedidos
    assert.equal(p.url, `${PREFIJO_API}/estado`)
    assert.equal(PREFIJO_API, '/administracion/api')
    assert.equal(p.method, 'GET')
    assert.equal(p.credentials, 'same-origin')
    assert.equal(p.body, undefined)
    assert.equal(p.headers['Content-Type'], undefined)
    assert.equal(p.headers.Accept, 'application/json')
  })

  test("POST, PUT y PATCH: siempre Content-Type JSON y un cuerpo, '{}' si no lleva datos; DELETE solo con cuerpo", async () => {
    const f = fetchFalso(...Array.from({ length: 6 }, () => json(200, { data: null })))
    const api = crearApi({ fetch: f })
    await api.post('/usuarios/3/clave-temporal')
    await api.put('/cuenta', { nombre: 'Ana' })
    await api.patch('/usuarios/3', { activo: false })
    await api.delete('/sesion')
    await api.delete('/algo', { ids: [1] })
    await api.post('/x', null)
    const [post, put, patch, del, delConCuerpo, postNull] = f.pedidos
    assert.equal(post.headers['Content-Type'], 'application/json')
    assert.equal(post.body, '{}')
    assert.equal(put.body, '{"nombre":"Ana"}')
    assert.equal(patch.method, 'PATCH')
    assert.equal(patch.headers['Content-Type'], 'application/json')
    assert.equal(del.body, undefined)
    assert.equal(del.headers['Content-Type'], undefined)
    assert.equal(delConCuerpo.body, '{"ids":[1]}')
    assert.equal(delConCuerpo.headers['Content-Type'], 'application/json')
    assert.equal(postNull.body, '{}')
  })

  test('400: ErrorApi con el mensaje y los campos de la API', async () => {
    const api = crearApi({ fetch: fetchFalso(json(400, { error: 'Revisá los datos.', campos: { nombre: 'Escribí el nombre.' } })) })
    const err = await api.put('/cuenta', { nombre: '' }).catch((e) => e)
    assert.ok(err instanceof ErrorApi)
    assert.equal(err.status, 400)
    assert.equal(err.message, 'Revisá los datos.')
    assert.deepEqual(err.campos, { nombre: 'Escribí el nombre.' })
    assert.equal(err.debeCambiarClave, false)
  })

  test('401: abre el reingreso y, si la persona vuelve a entrar, repite el mismo pedido', async () => {
    const f = fetchFalso(json(401, { error: 'Tenés que iniciar sesión.' }), json(200, { data: { guardado: true } }))
    const motivos = []
    const api = crearApi({
      fetch: f,
      reingresar: async (err) => {
        motivos.push(err.message)
        return true
      },
    })
    assert.deepEqual(await api.put('/museo', { telefono: '1' }), { guardado: true })
    assert.deepEqual(motivos, ['Tenés que iniciar sesión.'])
    assert.equal(f.pedidos.length, 2)
    assert.equal(f.pedidos[1].body, '{"telefono":"1"}')
    assert.equal(f.pedidos[1].method, 'PUT')
  })

  test('401: si la persona cierra el diálogo, el pedido termina con el 401 (y el mensaje de la temporal vencida llega)', async () => {
    const vencida = 'La contraseña temporal venció. Pedile otra a un administrador.'
    const recibidos = []
    const api = crearApi({
      fetch: fetchFalso(json(401, { error: vencida })),
      reingresar: async (err) => {
        recibidos.push(err.message)
        return false
      },
    })
    const err = await api.get('/estado').catch((e) => e)
    assert.equal(err.status, 401)
    assert.equal(err.message, vencida)
    assert.deepEqual(recibidos, [vencida])
    assert.ok(esTemporalVencida(err))
    assert.ok(!esTemporalVencida(new ErrorApi(401, 'Tenés que iniciar sesión.')))
    assert.ok(!esTemporalVencida(new ErrorApi(400, vencida)))
  })

  test('401 en un pedido que guarda, si la persona no vuelve a entrar: dice qué pasó y qué hacer', async () => {
    const reingresar = async () => false
    const terminada = crearApi({ fetch: fetchFalso(json(401, { error: 'Tenés que iniciar sesión.' })), reingresar })
    const err = await terminada.put('/museo', { telefono: '1' }).catch((e) => e)
    assert.equal(err.status, 401)
    assert.equal(err.message, SESION_TERMINADA)
    assert.match(SESION_TERMINADA, /no se hizo/)
    assert.deepEqual(repartirError(err, ['telefono']), { errores: {}, mensaje: SESION_TERMINADA })
    // La temporal vencida sale tal cual (el diálogo ya dijo qué hacer).
    const vencida = 'La contraseña temporal venció. Pedile otra a un administrador.'
    const conVencida = crearApi({ fetch: fetchFalso(json(401, { error: vencida })), reingresar })
    assert.equal((await conVencida.put('/cuenta/clave', {}).catch((e) => e)).message, vencida)
  })

  test('401 con sinReingreso (ingresar, la sesión al arrancar): no abre el diálogo', async () => {
    let llamado = false
    const api = crearApi({
      fetch: fetchFalso(json(401, { error: 'Correo o contraseña incorrectos.' })),
      reingresar: async () => {
        llamado = true
        return true
      },
    })
    const err = await api.post('/sesion', { email: 'a@b.c', clave: 'x' }, { sinReingreso: true }).catch((e) => e)
    assert.equal(err.status, 401)
    assert.equal(err.message, 'Correo o contraseña incorrectos.')
    assert.equal(llamado, false)
  })

  test('403 con debeCambiarClave: avisa (lleva a Cambiar la contraseña) y tira el error; un 403 de rol, no', async () => {
    const avisos = []
    const api = crearApi({
      fetch: fetchFalso(
        json(403, { error: 'Tenés que cambiar la contraseña temporal antes de seguir.', debeCambiarClave: true }),
        json(403, { error: 'No tenés permiso para esto.' }),
      ),
      alDebeCambiarClave: (err) => avisos.push(err.status),
    })
    const temporal = await api.get('/estado').catch((e) => e)
    assert.equal(temporal.debeCambiarClave, true)
    const rol = await api.get('/usuarios').catch((e) => e)
    assert.equal(rol.status, 403)
    assert.equal(rol.debeCambiarClave, false)
    assert.deepEqual(avisos, [403])
  })

  test('sin conexión: ErrorApi con status 0 y "Sin conexión, reintentá."; un AbortError sale tal cual', async () => {
    const api = crearApi({ fetch: fetchFalso(new TypeError('Failed to fetch')) })
    const err = await api.put('/museo', {}).catch((e) => e)
    assert.ok(err instanceof ErrorApi)
    assert.equal(err.status, 0)
    assert.equal(err.sinConexion, true)
    assert.equal(err.message, SIN_CONEXION)

    const cancelado = Object.assign(new Error('cancelado'), { name: 'AbortError' })
    const otra = crearApi({ fetch: fetchFalso(cancelado) })
    assert.equal(await otra.get('/estado').catch((e) => e), cancelado)
  })

  test('una respuesta que no es JSON (un 502 del proxy): un texto según el código, sin campos', async () => {
    const api = crearApi({
      fetch: fetchFalso(
        new Response('<html>Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }),
        new Response('Too many', { status: 429, headers: { 'Content-Type': 'text/plain' } }),
        new Response('{roto', { status: 500, headers: { 'Content-Type': 'application/json' } }),
      ),
    })
    const e502 = await api.get('/estado').catch((e) => e)
    assert.equal(e502.status, 502)
    assert.match(e502.message, /no está disponible/)
    assert.equal(e502.campos, null)
    assert.equal((await api.get('/estado').catch((e) => e)).message, 'Demasiados intentos. Esperá 15 minutos.')
    assert.match((await api.get('/estado').catch((e) => e)).message, /Algo salió mal/)
  })

  test('409 con faltan (fotos que ya no están): el ErrorApi trae los ids; sin faltan, null', async () => {
    const api = crearApi({
      fetch: fetchFalso(
        json(409, { error: 'Una de las fotos ya no está guardada.', campos: { fotos: 'x' }, faltan: [12, 'no', 40] }),
        json(409, { error: 'Otra cosa.' }),
      ),
    })
    await assert.rejects(api.put('/novedades/1/galeria', { fotos: [12] }), (err) => err.status === 409 && err.faltan.join() === '12,40')
    await assert.rejects(api.put('/novedades/1', {}), (err) => err.faltan === null)
  })

  test('quizasGuardo: sin conexión o un 5xx (no se sabe si se guardó); un 4xx o un 409, no', () => {
    for (const status of [0, 500, 502, 503, 504]) assert.equal(quizasGuardo(new ErrorApi(status, 'x')), true, status)
    for (const status of [400, 401, 403, 404, 409, 429]) assert.equal(quizasGuardo(new ErrorApi(status, 'x')), false, status)
    assert.equal(quizasGuardo(new Error('de programación')), false)
    assert.equal(quizasGuardo(null), false)
  })

  test('configurar() cambia los ganchos después de creada (main.jsx los pone cuando ya hay router)', async () => {
    const api = crearApi({ fetch: fetchFalso(json(401, { error: 'x' }), json(200, { data: 1 })) })
    api.configurar({ reingresar: async () => true })
    assert.equal(await api.get('/estado'), 1)
  })
})

/**
 * Un XMLHttpRequest falso: cada instancia toma la próxima respuesta de la lista ({ status, json, progreso } o 'red'
 * para un error de red) y anota lo que se le pidió. Responde en un microtask, después de avisar el progreso.
 */
function xhrFalso(...respuestas) {
  const pedidos = []
  class Xhr {
    constructor() {
      this.upload = {}
      this.cabeceras = {}
      this.status = 0
      this.responseText = ''
      this.respuesta = respuestas.shift()
      pedidos.push(this)
    }
    open(metodo, url) {
      Object.assign(this, { metodo, url })
    }
    setRequestHeader(nombre, valor) {
      this.cabeceras[nombre] = valor
    }
    getResponseHeader(nombre) {
      if (nombre.toLowerCase() === 'retry-after') return this.respuesta?.retryAfter ?? null
      return nombre.toLowerCase() === 'content-type' && this.respuesta?.json !== undefined ? 'application/json; charset=utf-8' : null
    }
    abort() {
      this.abortado = true
      queueMicrotask(() => this.onabort?.())
    }
    send(cuerpo) {
      this.cuerpo = cuerpo
      queueMicrotask(() => {
        if (this.abortado) return
        const r = this.respuesta
        if (r === 'red') return this.onerror?.()
        for (const loaded of r.progreso ?? []) this.upload.onprogress?.({ lengthComputable: true, loaded, total: 100 })
        this.upload.onload?.()
        this.status = r.status
        this.responseText = r.json === undefined ? 'no es json' : JSON.stringify(r.json)
        this.onload?.()
      })
    }
  }
  return Object.assign(Xhr, { pedidos })
}

describe('api.subir (la subida de fotos, con XMLHttpRequest)', () => {
  test('POST del formulario tal cual, a /administracion/api/fotos, con Accept JSON; progreso, "procesando" y el data', async () => {
    const Xhr = xhrFalso({ status: 201, json: { data: { id: 7 } }, progreso: [10, 45, 100] })
    const api = crearApi({ xhr: Xhr })
    const formulario = { soy: 'un FormData' }
    const progreso = []
    let procesando = 0
    const foto = await api.subir('/fotos', formulario, { alProgreso: (f) => progreso.push(f), alProcesar: () => procesando++ })
    assert.deepEqual(foto, { id: 7 })
    const [p] = Xhr.pedidos
    assert.deepEqual([p.metodo, p.url], ['POST', '/administracion/api/fotos'])
    assert.equal(p.cuerpo, formulario)
    assert.deepEqual(p.cabeceras, { Accept: 'application/json' }, 'sin Content-Type: lo pone el navegador (multipart)')
    assert.deepEqual(progreso, [0.1, 0.45, 1, 1])
    assert.equal(procesando, 1)
  })

  test('401: reingreso y la subida se repite entera; si no vuelve, SESION_TERMINADA', async () => {
    const Xhr = xhrFalso({ status: 401, json: { error: 'Tenés que iniciar sesión.' } }, { status: 201, json: { data: { id: 8 } } })
    let reingresos = 0
    const api = crearApi({ xhr: Xhr, reingresar: async () => ++reingresos > 0 })
    assert.deepEqual(await api.subir('/fotos', {}), { id: 8 })
    assert.equal(Xhr.pedidos.length, 2)
    assert.equal(reingresos, 1)

    const sinVolver = crearApi({ xhr: xhrFalso({ status: 401, json: { error: 'Tenés que iniciar sesión.' } }), reingresar: async () => false })
    await assert.rejects(sinVolver.subir('/fotos', {}), (err) => err.status === 401 && err.message === SESION_TERMINADA)
  })

  test('403 con debeCambiarClave avisa; 413 y 415 con su mensaje y sus campos; sin red, status 0; abortar sale tal cual', async () => {
    let avisos = 0
    const api = crearApi({
      xhr: xhrFalso(
        { status: 403, json: { error: 'Cambiala.', debeCambiarClave: true } },
        { status: 413, json: { error: 'La foto pesa 25 MB; el máximo es 20 MB.', campos: { foto: 'La foto pesa 25 MB; el máximo es 20 MB.' } } },
        { status: 415, json: { error: 'HEIC', campos: { foto: 'HEIC' } } },
        'red',
        { status: 502 },
        { status: 201, json: { data: {} } },
      ),
      alDebeCambiarClave: () => avisos++,
    })
    await assert.rejects(api.subir('/fotos', {}), (err) => err.status === 403 && err.debeCambiarClave)
    assert.equal(avisos, 1)
    await assert.rejects(api.subir('/fotos', {}), (err) => err.status === 413 && err.campos.foto === 'La foto pesa 25 MB; el máximo es 20 MB.')
    await assert.rejects(api.subir('/fotos', {}), (err) => err.status === 415 && err.message === 'HEIC')
    await assert.rejects(api.subir('/fotos', {}), (err) => err.status === 0 && err.message === SIN_CONEXION)
    await assert.rejects(api.subir('/fotos', {}), (err) => err.status === 502 && err.campos === null)
    const control = new AbortController()
    const enCurso = api.subir('/fotos', {}, { signal: control.signal })
    control.abort()
    await assert.rejects(enCurso, (err) => err.name === 'AbortError')
    // Con la señal ya abortada, ni se arma el pedido.
    await assert.rejects(api.subir('/fotos', {}, { signal: control.signal }), (err) => err.name === 'AbortError')
  })

  test('503 con Retry-After (la cola de subidas llena, API-07): avisa la espera, espera y reintenta UNA vez', async () => {
    const lleno = { status: 503, json: { error: 'Hay muchas fotos subiéndose.', campos: { foto: 'Hay muchas.' } }, retryAfter: '10' }
    const esperas = []
    const esperar = async (ms) => {
      esperas.push(ms)
    }
    // El segundo intento sale bien.
    const Xhr = xhrFalso(lleno, { status: 201, json: { data: { id: 9 } } })
    const avisos = []
    const api = crearApi({ xhr: Xhr, esperar })
    assert.deepEqual(await api.subir('/fotos', {}, { alEsperar: (s) => avisos.push(s) }), { id: 9 })
    assert.equal(Xhr.pedidos.length, 2)
    assert.deepEqual([esperas, avisos], [[10_000], [10]])
    // Una sola vez: si el segundo también da 503, sale el error (con su Retry-After).
    const dos = xhrFalso(lleno, lleno, { status: 201, json: { data: {} } })
    await assert.rejects(crearApi({ xhr: dos, esperar }).subir('/fotos', {}), (err) => err.status === 503 && err.reintentarEn === 10)
    assert.equal(dos.pedidos.length, 2)
    // Sin Retry-After (la base caída, un 503 del proxy) o con una espera de más de ESPERA_MAX_S: no reintenta.
    for (const r of [{ status: 503, json: { error: 'Sin base.' } }, { ...lleno, retryAfter: String(ESPERA_MAX_S + 1) }, { ...lleno, retryAfter: 'Wed, 21 Oct 2026 07:28:00 GMT' }]) {
      const uno = xhrFalso(r, { status: 201, json: { data: {} } })
      await assert.rejects(crearApi({ xhr: uno, esperar }).subir('/fotos', {}), (err) => err.status === 503)
      assert.equal(uno.pedidos.length, 1, JSON.stringify(r))
    }
    // Cancelar durante la espera (la de verdad): AbortError, sin segundo intento.
    const control = new AbortController()
    const cancelada = xhrFalso(lleno, { status: 201, json: { data: {} } })
    const enCurso = crearApi({ xhr: cancelada }).subir('/fotos', {}, { signal: control.signal, alEsperar: () => control.abort() })
    await assert.rejects(enCurso, (err) => err.name === 'AbortError')
    assert.equal(cancelada.pedidos.length, 1)
    // Lo que se lee del Retry-After: solo segundos.
    assert.deepEqual(['10', ' 30 ', '0', '', null, '1.5', '-3', 'Wed, 21 Oct 2026 07:28:00 GMT'].map(segundosDeEspera), [10, 30, 0, null, null, null, null, null])
    // Los pedidos comunes también traen el Retry-After en el error.
    const conFetch = crearApi({ fetch: fetchFalso(new Response(JSON.stringify({ error: 'x' }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '60' } })) })
    await assert.rejects(conFetch.get('/estado'), (err) => err.status === 429 && err.reintentarEn === 60)
  })

  test('el archivo que no termina de subir a tiempo (LIM-01): el panel corta la subida, con el mismo error que el servidor', async () => {
    // El tope del panel, antes que el del servidor (que empieza a contar cuando llega el pedido).
    assert.equal(TOPE_SUBIDA_PANEL_MS, TOPE_RECEPCION_MS - 10_000)
    // Un XMLHttpRequest que manda y nunca termina de subir (una conexión muy lenta); o que termina de subir enseguida
    // y responde mucho después (el procesado: el tope ya no corre).
    const pedidos = []
    class Xhr {
      constructor() {
        this.upload = {}
        this.status = 0
        this.responseText = ''
        pedidos.push(this)
      }
      open() {}
      setRequestHeader() {}
      getResponseHeader(nombre) {
        return nombre.toLowerCase() === 'content-type' ? 'application/json' : null
      }
      abort() {
        this.abortado = true
        queueMicrotask(() => this.onabort?.())
      }
      send(cuerpo) {
        this.cuerpo = cuerpo
        if (cuerpo === 'procesa-lento') {
          queueMicrotask(() => this.upload.onload?.())
          setTimeout(() => {
            this.status = 201
            this.responseText = JSON.stringify({ data: { id: 1 } })
            this.onload?.()
          }, 80)
        }
      }
    }
    const api = crearApi({ xhr: Xhr, topeSubidaMs: 30 })
    const inicio = Date.now()
    await assert.rejects(
      api.subir('/fotos', 'lenta'),
      (err) => err instanceof ErrorApi && err.status === 400 && err.message === MENSAJE_SUBIDA_LENTA && err.campos?.foto === MENSAJE_SUBIDA_LENTA,
    )
    assert.ok(Date.now() - inicio < 1000)
    assert.equal(pedidos[0].abortado, true, 'el panel cortó la subida')
    assert.equal(pedidos.length, 1, 'y no la reintenta')
    // Terminó de subir antes del tope: el procesado puede tardar más.
    assert.deepEqual(await api.subir('/fotos', 'procesa-lento'), { id: 1 })
    // Cancelar la sigue dando AbortError (no el error de lenta).
    const control = new AbortController()
    const cancelada = api.subir('/fotos', 'lenta', { signal: control.signal })
    await new Promise((r) => setTimeout(r, 5))
    control.abort()
    await assert.rejects(cancelada, (err) => err.name === 'AbortError')
  })

  test('de a una por página (LIM-02): la segunda espera su turno sin mandar nada, lo avisa y sube cuando termina la primera', async () => {
    // Un XMLHttpRequest que responde cuando la prueba lo dice.
    const enviados = []
    class Xhr {
      constructor() {
        this.upload = {}
        this.status = 0
        this.responseText = ''
      }
      open() {}
      setRequestHeader() {}
      getResponseHeader(nombre) {
        return nombre.toLowerCase() === 'content-type' ? 'application/json' : null
      }
      abort() {
        queueMicrotask(() => this.onabort?.())
      }
      send(cuerpo) {
        this.cuerpo = cuerpo
        enviados.push(this)
      }
      responder(status, json) {
        this.upload.onload?.()
        this.status = status
        this.responseText = JSON.stringify(json)
        this.onload?.()
      }
    }
    const tick = () => new Promise((r) => setTimeout(r, 0))
    const cuerpos = () => enviados.map((x) => x.cuerpo)
    const api = crearApi({ xhr: Xhr })
    const eventos = []
    const anotar = (quien) => ({
      alEnEspera: () => eventos.push(`${quien} en espera`),
      alProgreso: (f) => eventos.push(`${quien} ${f}`),
    })
    // La portada y, enseguida, una foto de la galería (dos SubirFoto en la misma ficha).
    const portada = api.subir('/fotos', 'portada', anotar('portada'))
    const galeria = api.subir('/fotos', 'galeria', anotar('galeria'))
    await tick()
    assert.deepEqual(cuerpos(), ['portada'], 'la segunda no manda nada mientras sube la primera')
    assert.deepEqual(eventos, ['galeria en espera'])
    enviados[0].responder(201, { data: { id: 1 } })
    assert.deepEqual(await portada, { id: 1 })
    await tick()
    assert.deepEqual(cuerpos(), ['portada', 'galeria'])
    // "portada 1": terminó de subir; "galeria 0": le tocó (SubirFoto vuelve a mostrar "Subiendo…").
    assert.deepEqual(eventos, ['galeria en espera', 'portada 1', 'galeria 0'])
    enviados[1].responder(201, { data: { id: 2 } })
    assert.deepEqual(await galeria, { id: 2 })

    // Si la que sube falla, la siguiente sube igual.
    const falla = api.subir('/fotos', 'mala')
    const sigue = api.subir('/fotos', 'buena')
    await tick()
    enviados[2].responder(400, { error: 'La foto tardó demasiado en llegar.' })
    await assert.rejects(falla, (err) => err.status === 400)
    await tick()
    assert.equal(enviados[3].cuerpo, 'buena')
    enviados[3].responder(201, { data: { id: 3 } })
    assert.deepEqual(await sigue, { id: 3 })

    // Cancelar mientras espera: AbortError sin mandar nada, y la que viene después no se traba.
    const control = new AbortController()
    const primera = api.subir('/fotos', 'a')
    const cancelada = api.subir('/fotos', 'b', { signal: control.signal })
    const ultima = api.subir('/fotos', 'c')
    await tick()
    control.abort()
    await assert.rejects(cancelada, (err) => err.name === 'AbortError')
    assert.deepEqual(cuerpos().slice(4), ['a'])
    enviados[4].responder(201, { data: { id: 4 } })
    await primera
    await tick()
    assert.deepEqual(cuerpos().slice(4), ['a', 'c'], 'la cancelada no se mandó; la siguiente sí')
    enviados[5].responder(201, { data: { id: 5 } })
    assert.deepEqual(await ultima, { id: 5 })

    // Otra página (otra instancia, como otra pestaña) tiene su propia fila: ahí decide el servidor (503 y Retry-After).
    const otra = crearApi({ xhr: Xhr })
    const deAca = api.subir('/fotos', 'aca')
    const deOtra = otra.subir('/fotos', 'otra')
    await tick()
    assert.deepEqual(cuerpos().slice(6), ['aca', 'otra'])
    enviados[6].responder(201, { data: { id: 6 } })
    enviados[7].responder(201, { data: { id: 7 } })
    await Promise.all([deAca, deOtra])
  })
})

describe('los textos de Visitas: lo que se manda (COD-09)', () => {
  /** Un texto con muchos enlaces, como lo da el editor (con target, rel y class en cada uno). */
  function conEnlaces(n, marca) {
    const content = []
    for (let i = 0; i < n; i++) {
      content.push({ type: 'text', text: `enlace ${marca}${i}`, marks: [{ type: 'link', attrs: { href: `https://mupa.ar/${marca}/${i}`, target: '_blank', rel: 'noopener noreferrer nofollow', class: null } }] })
      content.push({ type: 'text', text: ' y ' })
    }
    return { type: 'doc', content: [{ type: 'paragraph', attrs: { textAlign: null }, content }] }
  }

  test('tres textos cerca del tope, con cientos de enlaces: se manda la forma canónica, que entra en los 300 kB', () => {
    const valores = { comoLlegar: conEnlaces(560, 'a'), normas: conEnlaces(560, 'b'), accesibilidad: conEnlaces(560, 'c') }
    const crudo = new TextEncoder().encode(JSON.stringify(valores)).length
    const v = cuerpoDeTextos(valores, ['comoLlegar', 'normas', 'accesibilidad'])
    assert.equal(v.ok, true, JSON.stringify(v.errores))
    const mandado = bytesDe(v.datos)
    // El JSON del editor pasaba los 300 kB del pedido (el 413 genérico); la forma canónica entra.
    assert.ok(crudo > 300 * 1024, `crudo ${crudo}`)
    assert.ok(mandado < 300 * 1024, `mandado ${mandado}`)
    for (const campo of Object.keys(valores)) {
      const enlace = v.datos[campo].content[0].content[0].marks[0]
      assert.deepEqual(Object.keys(enlace.attrs), ['href'], 'sin target, rel ni class')
      assert.ok(bytesDe(v.datos[campo]) <= BYTES_MAX && bytesDe(v.datos[campo]) > BYTES_MAX * 0.8, `${campo}: ${bytesDe(v.datos[campo])}`)
    }
    // Uno que en su forma canónica pasa del tope: 400 en su campo (no el 413 genérico).
    const grande = cuerpoDeTextos({ normas: conEnlaces(700, 'd') }, ['normas'])
    assert.equal(grande.ok, false)
    assert.match(grande.errores.normas, /demasiado formato/)
  })
})

// Desde la Visitas del tablero "Web" (03/11/2026; V2 del desarrollador) la pantalla pide solo lo que el sitio muestra:
// el horario (sin las notas), el texto de accesibilidad y la compra (sin el texto del botón) y, desde el 22/12/2026
// (RE2), otra vez las tarifas (sin su nota), entre el horario y la accesibilidad. Lo que no pide no se manda vacío: queda
// como estaba (la prueba con la base, en visitas.test.js).
describe('la pantalla Visitas: solo lo que el sitio muestra (V2)', () => {
  test('las partes, en el orden de la pantalla; "Falta guardar" nombra solo esas', () => {
    assert.deepEqual(PARTES, [
      ['horario', 'Horario semanal'],
      ['tarifa', 'la tarifa que estás escribiendo'],
      [`${PREFIJO_TEXTOS}accesibilidad`, 'Accesibilidad'],
      [PREFIJO_COMPRA, 'Compra de entradas'],
    ])
    assert.equal(faltaGuardar({}), null)
    assert.equal(faltaGuardar({ horario: false, 'co-': false }), null)
    assert.equal(faltaGuardar({ 'co-': true }), 'Falta guardar: Compra de entradas.')
    assert.equal(
      faltaGuardar({ 'co-': true, horario: true, 'tx-accesibilidad': true }),
      'Falta guardar: Horario semanal, Accesibilidad y Compra de entradas.',
    )
    // Lo escrito en el diálogo de una tarifa (Tarifas.jsx avisa con la clave 'tarifa'), solo y con todo lo demás a la vez:
    // una sola pregunta.
    assert.equal(faltaGuardar({ tarifa: true }), 'Falta guardar: la tarifa que estás escribiendo.')
    assert.equal(
      faltaGuardar({ 'co-': true, tarifa: true, horario: true, 'tx-accesibilidad': true }),
      'Falta guardar: Horario semanal, la tarifa que estás escribiendo, Accesibilidad y Compra de entradas.',
    )
    // Las claves de lo que la pantalla no tiene (la nota de las tarifas, el aviso, los otros dos textos) no se nombran.
    for (const vieja of ['nt-', 'av-', 'tx-comoLlegar', 'tx-normas']) {
      assert.equal(faltaGuardar({ [vieja]: true }), null, vieja)
    }
    assert.equal(faltaGuardar({ 'av-': true, horario: true }), 'Falta guardar: Horario semanal.')
  })

  test('la pantalla y el Inicio usan lo de las tarifas: la clave de "Falta guardar", el pedido, la parte y "Para completar" (RE2)', () => {
    const fuente = (...ruta) => readFileSync(new URL(`../../panel/src/pantallas/${ruta.join('/')}`, import.meta.url), 'utf8')
    const pantalla = fuente('Visitas.jsx')
    assert.match(pantalla, /api\.get\('\/tarifas', opciones\)/)
    assert.match(pantalla, /<Tarifas tarifas=\{tarifas\} alCambiarSucio=\{marcar\} \/>/)
    // Las cuatro partes, en el orden de PARTES.
    assert.deepEqual([...pantalla.matchAll(/<Seccion id="([^"]*)" titulo="([^"]*)">/g)].map((m) => m[1]), ['visitas-horario', 'visitas-tarifas', 'visitas-accesible', 'visitas-compra'])
    // Una sola pregunta para toda la pantalla (React Router admite un bloqueo por vez).
    assert.equal(pantalla.split('useCambiosSinGuardar(').length - 1, 1)
    const tarifas = fuente('visitas', 'Tarifas.jsx')
    assert.match(tarifas, /alCambiarSucio\?\.\('tarifa', sucio\)/)
    assert.doesNotMatch(tarifas, /useCambiosSinGuardar/)
    // Los códigos de /estado (server/api/estado.js) tienen su texto en el Inicio: si no, el pendiente no se vería.
    const inicio = fuente('Inicio.jsx')
    const delServidor = [...readFileSync(new URL('../api/estado.js', import.meta.url), 'utf8').matchAll(/paraCompletar\.push\('([A-Za-z]+)'\)/g)].map((m) => m[1])
    assert.deepEqual(delServidor, ['direccion', 'telefono', 'emailPublico', 'emailDestinoContacto', 'horario', 'tarifas'])
    const tabla = inicio.slice(inicio.indexOf('const PARA_COMPLETAR = {'), inicio.indexOf('// Las tareas diarias'))
    for (const codigo of delServidor) assert.match(tabla, new RegExp(`^  ${codigo}: \\{`, 'm'), codigo)
  })

  test('las tarifas: el resultado de cada acción, en la tarjeta de esa tarifa y a la vista; lo largo se parte; el 409 del orden dice que la lista ya está al día', () => {
    const fuente = (ruta) => readFileSync(new URL(`../../panel/src/pantallas/${ruta}`, import.meta.url), 'utf8')
    const tarifas = fuente('visitas/Tarifas.jsx')
    // En la tarjeta de la tarifa (VPAN22-01): el error, o el "quedó" (que el lector escucha en la región de abajo). La
    // página se corre lo justo para que se vea.
    const tarjeta = tarifas.slice(tarifas.indexOf('{tarifas.map((t, i) => ('), tarifas.indexOf('</ol>'))
    assert.match(tarjeta, /\{resultado\?\.id === t\.id \? \(\s*<div ref=\{aviso\} className="basis-full">\s*\{resultado\.tipo === 'error' \? \(\s*<Aviso tipo="error">\{resultado\.texto\}<\/Aviso>/)
    assert.match(tarjeta, /<p aria-hidden="true" className="font-semibold wrap-anywhere text-ok">\s*\{resultado\.texto\}/)
    assert.match(tarifas, /if \(!resultado\) return\s[^}]*\{ block: 'nearest' \}\)\s*aviso\.current\?\.scrollIntoView\(\{ block: 'nearest' \}\)\s*\}, \[resultado\]\)/)
    // Ningún aviso arriba de la lista: ahí quedaba fuera de la pantalla.
    assert.doesNotMatch(tarifas.slice(tarifas.indexOf('  return (\n    <div className="grid gap-4">'), tarifas.indexOf('<ol ')), /<Aviso /)
    // La región viva, siempre en la página.
    assert.match(tarifas, /<p role="status" className="min-h-6 font-semibold wrap-anywhere text-ok">/)
    // Un nombre o una condición sin espacios no ensanchan la pantalla (VPAN22-02): break-words no alcanza en una fila flex.
    assert.match(tarjeta, /<p className="font-bold wrap-anywhere">\s*\{t\.nombre\}/)
    assert.match(tarjeta, /<p className="wrap-anywhere">\s*\{t\.gratuita \?/)
    assert.doesNotMatch(tarifas, /break-words/)
    // El mismo texto que Exposiciones, que explica el manual.
    const alDia = 'La lista cambió mientras tanto (alguien agregó o eliminó una): ya está actualizada. Probá de nuevo.'
    assert.ok(tarifas.includes(`'${alDia}'`))
    assert.ok(fuente('Exposiciones.jsx').includes(`'${alDia}'`))
  })

  // Lo que la prueba de guardarTarifa.js (abajo) no ve: que la pantalla lo use bien. Ocho cosas que se podían romper sin que
  // fallara nada (REV1-01 de la re-verificación, 28/12/2026; la octava, en herramientas.test.js). Lee la fuente, con los
  // espacios juntos.
  test('las tarifas: la pantalla usa guardarTarifa.js y vuelve a pedir la lista cuando puede haber quedado vieja (REV1-01)', () => {
    const tarifas = readFileSync(new URL('../../panel/src/pantallas/visitas/Tarifas.jsx', import.meta.url), 'utf8').replace(/\s+/g, ' ')
    const tiene = (trozo, que) => assert.ok(tarifas.includes(trozo), que)
    // Uno por diálogo abierto (useState): si se arma en cada envío, no recuerda el alta sin respuesta y la repite.
    tiene('const [guardar] = useState(() => crearGuardado(api, { id: tarifa?.id ?? null, idsAntes }))', 'crearGuardado, una vez por diálogo')
    tiene('const r = await envio.enviar(() => guardar(r0.datos))', 'el envío lo usa')
    // Las que había al abrirlo: sin ellas, tomaría por la del alta una que ya estaba.
    tiene('idsAntes={tarifas.map((t) => t.id)}', 'idsAntes')
    // Sin respuesta, o la tarifa ya no existe: la lista queda en duda, y al cerrar el diálogo se vuelve a pedir.
    tiene('if (r.ok) alGuardar(r.datos.tarifa, r.datos.lista) else if (quizasGuardo(r.error) || r.error?.status === 404) alDudar?.()', 'alDudar')
    tiene('alDudar={() => { listaDudosa.current = true }}', 'listaDudosa')
    tiene(
      'const t = editando setEditando(null) if (!listaDudosa.current) return listaDudosa.current = false ' +
        "const lista = await recargar() if (t !== 'nueva') enfocarSiNoEsta(t, lista) }",
      'cerrarFormulario vuelve a pedir la lista',
    )
    assert.equal(tarifas.split('={cerrarFormulario}').length - 1, 2, 'Cancelar y Escape cierran igual')
    // Si la tarifa ya no está, su botón tampoco: el foco va a "Agregar una tarifa".
    tiene('if (lista && !lista.some((x) => x.id === t.id)) setFoco(`${PREFIJO}agregar`)', 'enfocarSiNoEsta')
    // El lector escucha el "quedó" en la región de abajo; a la vista está en la tarjeta, o ahí si la tarifa ya no está.
    tiene(
      "{resultado?.tipo === 'ok' ? <span className={enSuTarjeta ? 'sr-only' : undefined}>{resultado.texto}</span> : null} </p>",
      'la región del "quedó"',
    )
    tiene(
      "{resultado?.tipo === 'error' && !enSuTarjeta ? ( <div ref={aviso}> <Aviso tipo=\"error\">{resultado.texto}</Aviso> </div> ) : null}",
      'el error de una tarifa que ya no está',
    )
    // Ocultar o mostrar una de $ 0 de antes del 28/12/2026: el mensaje del precio, no "Revisá los datos.".
    tiene('fallo(t, err?.campos?.precio ?? err?.message ?? (visible ?', 'el mensaje del precio')
  })

  test('guardar una tarifa cuya alta quedó sin respuesta: no se repite, y lo que se corrigió mientras tanto se guarda (VPAN22-03)', async () => {
    const sinConexion = () => new ErrorApi(0, SIN_CONEXION)
    // Una API falsa con su lista. perder: el próximo pedido que guarda llega ('despues') o no ('antes'), pero su respuesta se pierde.
    const apiFalsa = (tarifas = []) => {
      const pedidos = []
      let id = 100
      const a = { tarifas, pedidos, perder: null }
      const responder = (hacer) => {
        const { perder } = a
        a.perder = null
        if (perder === 'antes') throw sinConexion()
        const r = hacer()
        if (perder === 'despues') throw sinConexion()
        return structuredClone(r)
      }
      a.get = async (ruta) => (pedidos.push(`GET ${ruta}`), structuredClone(a.tarifas))
      a.post = async (ruta, datos) => {
        pedidos.push(`POST ${ruta}`)
        return responder(() => (a.tarifas.push({ id: ++id, ...datos, orden: a.tarifas.length + 1 }), a.tarifas.at(-1)))
      }
      a.put = async (ruta, datos) => {
        pedidos.push(`PUT ${ruta}`)
        return responder(() => {
          const t = a.tarifas.find((x) => `/tarifas/${x.id}` === ruta)
          if (!t) throw new ErrorApi(404, 'No existe esa tarifa.')
          return Object.assign(t, datos)
        })
      }
      return a
    }
    const datos = (extra = {}) => ({ nombre: 'General', gratuita: false, precio: 2000, condicion: null, visible: true, ...extra })
    const deLaBase = (a) => a.tarifas.map(({ id, orden, ...t }) => t)
    const otra = { id: 7, ...datos({ nombre: 'Otra' }), orden: 1 }
    const nuevo = (a) => crearGuardado(a, { idsAntes: a.tarifas.map((t) => t.id) })

    // Con respuesta: un POST y nada más; una que existe, un PUT.
    let a = apiFalsa([otra])
    assert.equal((await nuevo(a)(datos())).tarifa.id, 101)
    assert.deepEqual(a.pedidos, ['POST /tarifas'])
    a = apiFalsa([structuredClone(otra)])
    assert.equal((await crearGuardado(a, { id: 7, idsAntes: [7] })(datos({ precio: 1 }))).tarifa.precio, 1)
    assert.deepEqual(a.pedidos, ['PUT /tarifas/7'])

    // Se guardó y la respuesta se perdió; se reintenta sin tocar nada: queda una sola, sin otro pedido que guarde.
    a = apiFalsa([structuredClone(otra)])
    let guardar = nuevo(a)
    a.perder = 'despues'
    await assert.rejects(guardar(datos()), { status: 0 })
    let r = await guardar(datos())
    assert.equal(r.tarifa.id, 101)
    assert.deepEqual(r.lista.map((t) => t.id), [7, 101])
    assert.deepEqual(a.pedidos, ['POST /tarifas', 'GET /tarifas'])

    // Lo mismo, pero corrigiendo el precio, la condición o el nombre: lo corregido va a esa misma, y la lista ya lo trae.
    for (const correccion of [{ precio: 2500, condicion: 'Corregida' }, { nombre: 'General 2026' }, { gratuita: true, precio: null }, { visible: false }]) {
      a = apiFalsa([structuredClone(otra)])
      guardar = nuevo(a)
      a.perder = 'despues'
      await assert.rejects(guardar(datos()), { status: 0 })
      r = await guardar(datos(correccion))
      assert.deepEqual(a.pedidos, ['POST /tarifas', 'GET /tarifas', 'PUT /tarifas/101'])
      assert.deepEqual(deLaBase(a), [datos({ nombre: 'Otra' }), datos(correccion)])
      assert.deepEqual(r.lista, a.tarifas)
    }

    // También la corrección se queda sin respuesta: se reconoce haya llegado o no.
    for (const como of ['antes', 'despues']) {
      a = apiFalsa([structuredClone(otra)])
      guardar = nuevo(a)
      a.perder = 'despues'
      await assert.rejects(guardar(datos()), { status: 0 })
      a.perder = como
      await assert.rejects(guardar(datos({ precio: 2500 })), { status: 0 })
      await guardar(datos({ precio: 3000 }))
      assert.deepEqual(deLaBase(a), [datos({ nombre: 'Otra' }), datos({ precio: 3000 })], como)
    }

    // No había llegado: se manda otra vez. Y una con los mismos datos que ya estaba al abrir el diálogo, o una de otra persona
    // con el mismo nombre y otro precio, no son la del alta: nunca se les escribe encima.
    a = apiFalsa([{ id: 7, ...datos(), orden: 1 }])
    guardar = nuevo(a)
    a.perder = 'antes'
    await assert.rejects(guardar(datos()), { status: 0 })
    a.tarifas.push({ id: 50, ...datos({ precio: 9 }), orden: 2 })
    await guardar(datos({ precio: 2500 }))
    assert.deepEqual(a.pedidos, ['POST /tarifas', 'GET /tarifas', 'POST /tarifas'])
    assert.deepEqual(a.tarifas.map((t) => [t.id, t.precio]), [[7, 2000], [50, 9], [101, 2500]])

    // Un error con respuesta (el tope de 50) no deja dudas: al reintentar no se mira la lista.
    a = apiFalsa()
    a.post = async () => { throw new ErrorApi(409, 'Ya hay 50 tarifas.') }
    guardar = nuevo(a)
    await assert.rejects(guardar(datos()), { status: 409 })
    await assert.rejects(guardar(datos()), { status: 409 })
    assert.deepEqual(a.pedidos, [])
  })

  test('un solo texto, el de accesibilidad, con la ayuda de lo que pasa si queda vacío; se manda solo ese', () => {
    assert.deepEqual(
      TEXTOS.map((t) => [t.campo, t.etiqueta]),
      [['accesibilidad', 'Accesibilidad']],
    )
    assert.match(TEXTOS[0].ayuda, /si lo dejás vacío, el sitio muestra el texto que vino con el diseño/)
    const doc = (texto) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: texto }] }] })
    // Aunque los valores traigan los otros dos (como los devuelve GET /museo), el cuerpo lleva solo el de la pantalla.
    const v = cuerpoDeTextos(
      { comoLlegar: doc('En colectivo.'), normas: doc('Sin comida.'), accesibilidad: doc('Rampas.') },
      TEXTOS.map((t) => t.campo),
    )
    assert.equal(v.ok, true, JSON.stringify(v.errores))
    assert.deepEqual(Object.keys(v.datos), ['accesibilidad'])
  })

  test('la compra: activa y su dirección; el texto del botón no se manda', () => {
    assert.deepEqual(CAMPOS_COMPRA, ['compraActiva', 'compraUrl'])
    // Lo que manda FormularioMuseo: los valores de sus campos, sacados del museo de GET /museo (que trae todo).
    const museo = { compraActiva: true, compraUrl: 'https://example.com/entradas', compraTexto: 'Entradas' }
    const v = validarCon(esquemaCambioMuseo, Object.fromEntries(CAMPOS_COMPRA.map((c) => [c, museo[c]])))
    assert.equal(v.ok, true, JSON.stringify(v.errores))
    assert.deepEqual(v.datos, { compraActiva: true, compraUrl: 'https://example.com/entradas' })
  })

  test('el horario: la nota de cada día no se ve pero viaja como vino, también la de un día cerrado', () => {
    const dias = [
      { dia: 1, abierto: false, franjas: [], nota: 'Cerrado por mantenimiento' },
      { dia: 2, abierto: true, franjas: [{ abre: '09:00', cierra: '13:00' }], nota: 'Visitas guiadas a las 11' },
      { dia: 3, abierto: true, franjas: [{ abre: '09:00', cierra: '13:00' }], nota: null },
      ...[4, 5, 6, 7].map((dia) => ({ dia, abierto: false, franjas: [], nota: null })),
    ]
    const estado = estadoDeHorario(dias)
    // Sin cambios, el cuerpo es lo que vino (así no hay "cambios sin guardar" por la nota).
    assert.deepEqual(cuerpoDeHorario(estado), { dias })
    // Se abre el jueves (con una franja para escribir) y se cambia el martes: las notas siguen.
    estado[3] = { ...estado[3], abierto: true, franjas: [{ abre: '', cierra: '' }] }
    assert.deepEqual(cuerpoDeHorario(estado).dias[3], { dia: 4, abierto: true, franjas: [], nota: null })
    estado[3].franjas = [{ abre: '10:00', cierra: '12:00' }]
    estado[1] = { ...estado[1], franjas: [{ abre: '10:00', cierra: '14:00' }] }
    const v = validarCon(esquemaHorarios, cuerpoDeHorario(estado))
    assert.equal(v.ok, true, JSON.stringify(v.errores))
    assert.deepEqual(
      v.datos.dias.map((d) => d.nota),
      ['Cerrado por mantenimiento', 'Visitas guiadas a las 11', null, null, null, null, null],
    )
    assert.deepEqual(v.datos.dias[1].franjas, [{ abre: '10:00', cierra: '14:00' }])
    // Un día abierto sin franjas en la pantalla arranca con una vacía, que no se manda.
    const abiertoSinFranjas = estadoDeHorario([{ dia: 1, abierto: true, franjas: [], nota: 'x' }])
    assert.deepEqual(abiertoSinFranjas[0].franjas, [{ abre: '', cierra: '' }])
    assert.deepEqual(cuerpoDeHorario(abiertoSinFranjas).dias[0], { dia: 1, abierto: true, franjas: [], nota: 'x' })
  })
})

describe('repartirError', () => {
  test('los campos van a su campo; el 400 genérico no se repite arriba', () => {
    const err = new ErrorApi(400, 'Revisá los datos.', { campos: { nombre: 'Escribí el nombre.', email: 'Correo inválido.' } })
    assert.deepEqual(repartirError(err, ['nombre', 'email']), {
      errores: { nombre: 'Escribí el nombre.', email: 'Correo inválido.' },
      mensaje: null,
    })
  })

  test('un campo que el formulario no tiene (o el "_" de zod) va al mensaje general', () => {
    const err = new ErrorApi(400, 'Revisá los datos.', { campos: { nombre: 'Muy largo.', _: 'No hay nada para cambiar.' } })
    assert.deepEqual(repartirError(err, ['nombre']), { errores: { nombre: 'Muy largo.' }, mensaje: 'No hay nada para cambiar.' })
    // Sin lista de campos: todos a su campo.
    assert.deepEqual(repartirError(err).errores, { nombre: 'Muy largo.', _: 'No hay nada para cambiar.' })
  })

  test('409 de un repetido: junto al campo; 409 del último admin, 429, 401 y sin conexión: arriba', () => {
    const repetido = new ErrorApi(409, 'Ya hay una cuenta con ese correo.', { campos: { email: 'Ya hay una cuenta con ese correo.' } })
    assert.deepEqual(repartirError(repetido, ['email']), { errores: { email: 'Ya hay una cuenta con ese correo.' }, mensaje: null })
    for (const err of [
      new ErrorApi(409, 'No se puede: es el único administrador activo.'),
      new ErrorApi(429, 'Demasiados intentos. Esperá 15 minutos.'),
      new ErrorApi(401, 'Correo o contraseña incorrectos.'),
      new ErrorApi(0, SIN_CONEXION),
    ]) {
      assert.deepEqual(repartirError(err, ['email']), { errores: {}, mensaje: err.message })
    }
  })

  test('un error que no es de la API (un error de programación): un mensaje genérico, sin el detalle', () => {
    const r = repartirError(new TypeError("Cannot read properties of undefined (reading 'x')"))
    assert.deepEqual(r.errores, {})
    assert.match(r.mensaje, /Algo salió mal/)
  })
})

describe('navegacion.js', () => {
  test('AYUDA: el manual en PDF del panel (lo sirve server/panel.js), con un nombre que empieza con lo que se ve', () => {
    assert.equal(AYUDA.href, '/administracion/manual.pdf')
    assert.equal(AYUDA.texto, 'Ayuda')
    // El nombre accesible es texto + aclaracion (WCAG 2.5.3: contiene la etiqueta visible, al principio).
    assert.match(`${AYUDA.texto}${AYUDA.aclaracion}`, /^Ayuda: .*PDF.*otra pestaña/)
    assert.ok(Object.isFrozen(AYUDA))
  })

  test('volverSeguro: solo rutas del panel', () => {
    for (const ok of ['/', '/museo', '/usuarios?pagina=2', '/novedades/3#galeria']) assert.equal(volverSeguro(ok), ok)
    for (const mal of [
      null,
      undefined,
      '',
      'museo',
      '//evil.example',
      '/\\evil.example',
      'https://evil.example/',
      '/museo\nSet-Cookie: x',
      '/ingresar',
      '/ingresar?volver=/x',
      '/salir',
      '/cambiar-clave',
      `/${'a'.repeat(2001)}`,
    ]) {
      assert.equal(volverSeguro(mal), null, JSON.stringify(mal))
    }
  })

  test('rutaSinBase: saca /administracion de la URL de un loader', () => {
    assert.equal(rutaSinBase('http://localhost:5300/administracion/museo?x=1', '/administracion'), '/museo?x=1')
    assert.equal(rutaSinBase('http://localhost:5300/administracion', '/administracion'), '/')
    assert.equal(rutaSinBase('http://localhost:5300/administracion/', '/administracion'), '/')
    assert.equal(rutaSinBase('http://localhost:5300/administracionx', '/administracion'), '/administracionx')
  })

  test('la barra: Mensajes y Usuarios solo para admin, en el mismo lugar para todos', () => {
    assert.deepEqual(seccionesPara('editor').map((s) => s.texto), [
      'Inicio',
      'Novedades',
      'Exposiciones',
      'Visitas',
      'Datos del museo',
    ])
    assert.deepEqual(seccionesPara('admin').map((s) => s.texto), [
      'Inicio',
      'Novedades',
      'Exposiciones',
      'Visitas',
      'Datos del museo',
      'Mensajes',
      'Usuarios',
    ])
    // Las fichas de muestras y salas son de Exposiciones.
    const exposiciones = SECCIONES.find((s) => s.a === '/exposiciones')
    assert.ok(esDeLaSeccion(exposiciones, '/muestras/12'))
    assert.ok(esDeLaSeccion(exposiciones, '/salas/nueva'))
    assert.ok(!esDeLaSeccion(exposiciones, '/muestrasx'))
    assert.ok(!esDeLaSeccion(SECCIONES.find((s) => s.a === '/novedades'), '/muestras/12'))
    assert.equal(SECCIONES[0].a, '/')
  })
})

describe('reingreso.js', () => {
  const sesion = (id, rol) => ({ usuario: { id, nombre: `Persona ${id}`, email: `p${id}@example.com`, rol } })

  test('otra cuenta: el panel vuelve a empezar (lo de la pantalla era de la anterior, también después de "Ahora no")', () => {
    assert.equal(queHacerAlReingresar(sesion(1, 'admin'), sesion(2, 'editor')), 'otra-cuenta')
    // Mismo rol, otra persona: lo escrito por la primera no se guarda a nombre de la segunda.
    assert.equal(queHacerAlReingresar(sesion(1, 'editor'), sesion(2, 'editor')), 'otra-cuenta')
  })

  test('la misma persona con otro rol: se repite el pedido y la pantalla se vuelve a cargar', () => {
    assert.equal(queHacerAlReingresar(sesion(1, 'admin'), sesion(1, 'editor')), 'otro-rol')
    assert.equal(queHacerAlReingresar(sesion(1, 'editor'), sesion(1, 'admin')), 'otro-rol')
  })

  test('la misma persona y el mismo rol (o ninguna sesión conocida): se repite el pedido y nada más', () => {
    assert.equal(queHacerAlReingresar(sesion(1, 'admin'), sesion(1, 'admin')), 'igual')
    assert.equal(queHacerAlReingresar(null, sesion(1, 'admin')), 'igual')
  })
})

describe('contenidos.js y la ficha (E3.3 y E3.4)', () => {
  test('leerFiltros: lo que no sirve en la dirección queda vacío y la página en 1; consultaDe saca lo vacío', () => {
    const p = (texto) => new URLSearchParams(texto)
    assert.deepEqual(leerFiltros(p('estado=publicado&tipo=actividad&q=%20taller%20&pagina=3'), TIPOS_NOVEDAD), {
      estado: 'publicado',
      tipo: 'actividad',
      q: 'taller',
      pagina: 3,
    })
    assert.deepEqual(leerFiltros(p('estado=otro&tipo=evento&pagina=-2'), TIPOS_NOVEDAD), { estado: '', tipo: '', q: '', pagina: 1 })
    assert.deepEqual(leerFiltros(p('tipo=noticia&pagina=x'), null), { estado: '', tipo: '', q: '', pagina: 1 })
    assert.equal(leerFiltros(p(`q=${'a'.repeat(300)}`), null).q.length, 100)
    assert.equal(consultaDe({ estado: '', tipo: 'noticia', q: 'año 2026', pagina: 1 }), '?tipo=noticia&q=a%C3%B1o+2026')
    assert.equal(consultaDe({ estado: '', q: '', pagina: 2 }), '?pagina=2')
    assert.equal(consultaDe({}), '')
  })

  test('traerTodas: página por página, de a 100, hasta la última', async () => {
    const pedidos = []
    const api = {
      get: async (ruta) => {
        pedidos.push(ruta)
        const pagina = Number(new URLSearchParams(ruta.split('?')[1]).get('pagina'))
        return { items: [pagina], paginas: 3 }
      },
    }
    assert.deepEqual(await traerTodas(api, '/salas'), [1, 2, 3])
    assert.deepEqual(pedidos, ['/salas?por=100&pagina=1', '/salas?por=100&pagina=2', '/salas?por=100&pagina=3'])
  })

  test('cuerpoDe: lo que no es del tipo va vacío, la inscripción con https, la dirección vacía en null', () => {
    const ficha = {
      tipo: 'actividad',
      titulo: 'Taller',
      slug: 'taller',
      resumen: null,
      cuerpo: null,
      eventoInicio: '2026-11-20T18:30',
      eventoFin: null,
      lugar: 'Patio',
      costo: null,
      enlaceInscripcion: null,
    }
    const valores = { ...valoresDe('novedades', ficha), enlaceInscripcion: 'forms.gle/abc', slug: '  ' }
    const cuerpo = cuerpoDe('novedades', valores, { id: 7 })
    assert.deepEqual(cuerpo, {
      tipo: 'actividad',
      titulo: 'Taller',
      slug: null,
      resumen: '',
      portadaId: 7,
      cuerpo: null,
      eventoInicio: '2026-11-20T18:30',
      eventoFin: null,
      lugar: 'Patio',
      costo: '',
      enlaceInscripcion: 'https://forms.gle/abc',
    })
    const noticia = cuerpoDe('novedades', { ...valores, tipo: 'noticia' }, null)
    assert.deepEqual([noticia.eventoInicio, noticia.lugar, noticia.enlaceInscripcion, noticia.portadaId], [null, null, null, null])
    const muestra = cuerpoDe(
      'muestras',
      { ...valoresDe('muestras', { tipo: 'permanente', titulo: 'M', fechaInicio: '2026-01-01', salaId: 4 }), slug: 'm' },
      null,
    )
    assert.deepEqual([muestra.fechaInicio, muestra.salaId, muestra.descripcion], [null, 4, null])
    assert.deepEqual(Object.keys(cuerpoDe('salas', valoresDe('salas', { nombre: 'Sala' }), null)).sort(), [
      'descripcion',
      'nombre',
      'portadaId',
      'resumen',
      'slug',
    ])
  })

  test('comparable: espacios, el párrafo vacío del editor y las claves en otro orden no son cambios', () => {
    const guardada = {
      nombre: 'Sala 1',
      slug: 'sala-1',
      resumen: 'Resumen',
      descripcion: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hola' }] }] },
    }
    const base = comparable('salas', cuerpoDe('salas', valoresDe('salas', guardada), null))
    // Como lo da el editor: con un párrafo vacío al final y las claves en otro orden.
    const delEditor = {
      content: [{ content: [{ text: 'Hola', type: 'text' }], type: 'paragraph' }, { type: 'paragraph' }],
      type: 'doc',
    }
    const v = { ...valoresDe('salas', guardada), nombre: ' Sala 1 ', resumen: 'Resumen ', texto: delEditor }
    assert.equal(JSON.stringify(comparable('salas', cuerpoDe('salas', v, null))), JSON.stringify(base))
    const cambiado = { ...v, resumen: 'Otro' }
    assert.notEqual(JSON.stringify(comparable('salas', cuerpoDe('salas', cambiado, null))), JSON.stringify(base))
    // Un valor todavía inválido (una fecha a medio escribir) se compara tal cual.
    const m = valoresDe('muestras', { tipo: 'temporal', titulo: 'M', slug: 'm' })
    assert.equal(comparable('muestras', cuerpoDe('muestras', { ...m, fechaInicio: '2026-13-01' }, null)).fechaInicio, '2026-13-01')
  })

  test('CONTENIDOS: rutas del panel y de la API, coherentes con los campos de la ficha', () => {
    assert.equal(CONTENIDOS.novedades.ficha(3), '/novedades/3')
    assert.equal(CONTENIDOS.salas.lista, '/exposiciones?pestana=salas')
    for (const [tipo, c] of Object.entries(CONTENIDOS)) {
      assert.equal(c.tipo, tipo)
      assert.ok(CAMPOS_FICHA[tipo].includes(c.campoTitulo), tipo)
      assert.ok(CAMPOS_FICHA[tipo].includes(c.campoTexto), tipo)
      assert.equal(CAMPOS_FICHA[tipo].includes('fotos'), c.conGaleria, tipo)
    }
  })

  test('fusionarGuardado: lo del servidor solo en lo que no se tocó mientras se guardaba (COD-02)', () => {
    const ficha = {
      id: 1,
      tipo: 'noticia',
      titulo: 'Título arreglado',
      resumen: 'Resumen',
      slug: 'titulo-arreglado',
      cuerpo: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Guardado.' }] }] },
    }
    const enviados = { ...valoresDe('novedades', { ...ficha, titulo: ' Título arreglado ', slug: null }), texto: { mandado: true } }
    // Nada se tocó: todo lo del servidor, también el texto (la forma canónica) y la dirección que armó.
    const sinTocar = fusionarGuardado('novedades', enviados, enviados, ficha)
    assert.equal(sinTocar.titulo, 'Título arreglado')
    assert.equal(sinTocar.slug, 'titulo-arreglado')
    assert.deepEqual(sinTocar.texto, ficha.cuerpo)
    // Mientras se guardaba se escribió en el texto y en el resumen: eso queda; lo demás, del servidor.
    const escrito = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Guardado. Y más.' }] }] }
    const durante = { ...enviados, resumen: 'Otro resumen', texto: escrito }
    const fusion = fusionarGuardado('novedades', durante, enviados, ficha)
    assert.equal(fusion.texto, escrito)
    assert.equal(fusion.resumen, 'Otro resumen')
    assert.equal(fusion.titulo, 'Título arreglado')
    // Si ya es igual a lo del servidor, devuelve el mismo objeto (no vuelve a dibujar).
    assert.equal(fusionarGuardado('novedades', sinTocar, sinTocar, ficha), sinTocar)
  })

  test('textosDelSitio: sin las páginas no dice que ya está en el sitio (FLU-04); desde E4, sí', () => {
    const sin = textosDelSitio(CONTENIDOS.novedades, false)
    for (const texto of Object.values(sin)) assert.doesNotMatch(texto, /ya está en el sitio|salen al sitio|ya no está en el sitio/)
    assert.equal(sin.publicada, `Publicada. ${SIN_PAGINAS_TODAVIA}`)
    assert.equal(sin.guardadaPublicada, 'Guardado.')
    const con = textosDelSitio(CONTENIDOS.muestras, true)
    assert.equal(con.publicada, 'Publicada: la muestra ya está en el sitio.')
    // Por defecto, la constante de compartido/contenidos.js: prendida desde E4.2 y E4.4 (las páginas ya están).
    assert.deepEqual(textosDelSitio(CONTENIDOS.salas), textosDelSitio(CONTENIDOS.salas, true))
    assert.equal(textosDelSitio(CONTENIDOS.novedades).publicada, 'Publicada: la novedad ya está en el sitio.')
  })
})
