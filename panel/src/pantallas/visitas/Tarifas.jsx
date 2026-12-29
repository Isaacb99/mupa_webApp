// Las tarifas de Visitas (plan 5.3 y 5.4): la lista en el orden del sitio, con Editar, Subir, Bajar y Eliminar en
// cada una y "Agregar una tarifa" (un diálogo con el formulario). Cada acción se guarda en el momento. El orden va con
// botones, sin arrastrar (WCAG 2.5.7); después de mover una, el foco se queda en su botón (o en el otro, si ese ya no se
// puede usar).
// El resultado de una acción ("«General» quedó en el lugar 1 de 3", o el error) se muestra en la tarjeta de esa tarifa,
// debajo de sus botones, y la página se corre lo justo para que se vea, como en Usuarios: arriba de la lista (el error) o
// debajo (el "quedó"), con varias tarifas o en el celular quedaba fuera de la pantalla y parecía que no había pasado nada
// (VPAN22-01 de la verificación, 28/12/2026). Si la tarifa ya no está (se eliminó, o la borró otra persona), debajo de la
// lista. Para el lector, el "quedó" va siempre en la misma región role="status", debajo de la lista: la tarjeta cambia de
// lugar al moverla, y una región viva que se mueve puede no anunciarse.
// Eliminar pregunta antes y propone ocultarla en vez de borrarla: el id de la tarifa lo va a usar la venta de entradas
// (plan 3.6).
// En el sitio, las visibles son las tarjetas de "Cuadro tarifario" de la página de Visitas (RE2 del desarrollador,
// 22/12/2026; del 03/11 a esa fecha, V2, la pantalla no las pedía y el sitio no las mostraba). Sin ninguna visible, esa
// parte de la página no se dibuja.
// Una oculta tiene "Mostrar en el sitio" (el mismo cambio que Editar → "Visible en el sitio", en un botón).
// Lo escrito en el diálogo de una tarifa cuenta como cambio sin guardar de la pantalla (alCambiarSucio): irse a otra
// pantalla pregunta, cerrar o recargar la pestaña lo avisa el navegador y Escape pregunta antes de cerrar el diálogo.
// Cancelar lo descarta a propósito.
// Si un pedido del diálogo se queda sin respuesta (sin conexión o un error del servidor de por medio), puede haberse
// guardado igual: un alta no se repite, y lo que se corrigió mientras tanto se guarda (guardarTarifa.js). Si la persona
// cierra el diálogo, la lista se vuelve a pedir; también después de editar una que otra persona ya había borrado
// (VPAN22-04 de la verificación).
import { useCallback, useEffect, useRef, useState } from 'react'
import { esquemaTarifa } from '../../../../compartido/esquemas/tarifas.js'
import { leerPrecio, textoPrecio } from '../../../../compartido/precios.js'
import { api, quizasGuardo } from '../../api.js'
import { Aviso } from '../../componentes/Aviso.jsx'
import { Boton } from '../../componentes/Boton.jsx'
import { Campo } from '../../componentes/Campo.jsx'
import { Casilla } from '../../componentes/Casilla.jsx'
import { Confirmar } from '../../componentes/Confirmar.jsx'
import { Modal } from '../../componentes/Modal.jsx'
import { ResumenErrores, useEnvio } from '../../componentes/formulario.jsx'
import { aTexto, iguales, validarCon } from '../../formato.js'
import { crearGuardado } from './guardarTarifa.js'

const PREFIJO = 't-'
const ETIQUETAS = {
  nombre: 'Nombre',
  precio: 'Precio',
  condicion: 'Condición',
  gratuita: 'Gratuita',
  visible: 'Visible',
}
const MENSAJE_PRECIO = 'Escribí el precio en pesos, sin centavos (por ejemplo 3000).'
// El 409 de cambiar el orden, cuando la lista ya se volvió a pedir (el mismo texto que Exposiciones).
const LISTA_AL_DIA = 'La lista cambió mientras tanto (alguien agregó o eliminó una): ya está actualizada. Probá de nuevo.'

/**
 * El formulario de una tarifa (nueva o existente), dentro del diálogo (se monta al abrirse).
 * idsAntes: las tarifas que había al abrirlo (para reconocer un alta que se guardó sin respuesta); alDudar: avisa que la
 * lista puede haber quedado vieja (un pedido sin respuesta, o una tarifa que ya no existe).
 */
function FormularioTarifa({ tarifa, idsAntes, alGuardar, alCancelar, alCambiarSucio, alDudar }) {
  const [inicial] = useState(() => ({
    nombre: aTexto(tarifa?.nombre),
    gratuita: tarifa?.gratuita ?? false,
    precio: tarifa?.precio != null ? String(tarifa.precio) : '',
    condicion: aTexto(tarifa?.condicion),
    visible: tarifa?.visible ?? true,
  }))
  const [v, setV] = useState(inicial)
  const sucio = !iguales(v, inicial)
  useEffect(() => {
    alCambiarSucio?.('tarifa', sucio)
  }, [sucio, alCambiarSucio])
  // Al cerrarse el diálogo (guardada, cancelada o con Escape), lo que tenía ya no está.
  useEffect(() => () => alCambiarSucio?.('tarifa', false), [alCambiarSucio])
  const envio = useEnvio(null)
  const poner = (campo, valor) => setV((x) => ({ ...x, [campo]: valor }))
  const [guardar] = useState(() => crearGuardado(api, { id: tarifa?.id ?? null, idsAntes }))

  async function alEnviar(e) {
    e.preventDefault()
    const precio = v.gratuita ? null : leerPrecio(v.precio)
    if (Number.isNaN(precio)) {
      envio.mostrar({ precio: MENSAJE_PRECIO })
      return
    }
    const r0 = validarCon(esquemaTarifa, { ...v, precio })
    if (!r0.ok) {
      envio.mostrar(r0.errores, r0.general)
      return
    }
    const r = await envio.enviar(() => guardar(r0.datos))
    if (r.ok) alGuardar(r.datos.tarifa, r.datos.lista)
    else if (quizasGuardo(r.error) || r.error?.status === 404) alDudar?.()
  }

  return (
    <form onSubmit={alEnviar} noValidate className="grid gap-5">
      <ResumenErrores envio={envio} prefijo={PREFIJO} etiquetas={ETIQUETAS} />
      <Campo
        id={`${PREFIJO}nombre`}
        etiqueta="Nombre"
        obligatorio
        ayuda="Por ejemplo «Residentes locales», «Turistas nacionales» o «Jubilados y menores»."
        maxLength={80}
        autoComplete="off"
        value={v.nombre}
        onChange={(e) => poner('nombre', e.target.value)}
        error={envio.errores.nombre}
      />
      <Casilla
        id={`${PREFIJO}gratuita`}
        etiqueta="Gratuita"
        checked={v.gratuita}
        onChange={(e) => poner('gratuita', e.target.checked)}
        error={envio.errores.gratuita}
      />
      {v.gratuita ? null : (
        <Campo
          id={`${PREFIJO}precio`}
          etiqueta="Precio en pesos"
          obligatorio
          ayuda="Sin centavos, por ejemplo 3000 o 3.000."
          inputMode="numeric"
          autoComplete="off"
          className="max-w-60"
          value={v.precio}
          onChange={(e) => poner('precio', e.target.value)}
          error={envio.errores.precio}
        />
      )}
      <Campo
        id={`${PREFIJO}condicion`}
        etiqueta="Condición"
        ayuda="Opcional: quién la puede usar, por ejemplo «Con credencial»."
        maxLength={160}
        autoComplete="off"
        value={v.condicion}
        onChange={(e) => poner('condicion', e.target.value)}
        error={envio.errores.condicion}
      />
      <Casilla
        id={`${PREFIJO}visible`}
        etiqueta="Visible en el sitio"
        ayuda="Si la desmarcás, queda guardada pero el sitio no la muestra."
        checked={v.visible}
        onChange={(e) => poner('visible', e.target.checked)}
        error={envio.errores.visible}
      />
      <div className="mt-2 flex flex-wrap justify-end gap-3">
        <Boton variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
        <Boton type="submit" ocupado={envio.enviando}>
          {envio.enviando ? 'Guardando…' : 'Guardar la tarifa'}
        </Boton>
      </div>
    </form>
  )
}

/** @param {{ tarifas: object[], alCambiarSucio?: (clave: string, sucio: boolean) => void }} props */
export function Tarifas({ tarifas: iniciales, alCambiarSucio }) {
  const [tarifas, setTarifas] = useState(iniciales)
  // Lo escrito en el diálogo: para la pantalla (la pregunta al irse) y para el diálogo (la pregunta con Escape).
  const [formularioSucio, setFormularioSucio] = useState(false)
  const marcarSucio = useCallback(
    (clave, sucio) => {
      setFormularioSucio(sucio)
      alCambiarSucio?.(clave, sucio)
    },
    [alCambiarSucio],
  )
  // Un pedido del diálogo quedó sin respuesta (o la tarifa ya no existe): al cerrarlo, la lista se vuelve a pedir.
  const listaDudosa = useRef(false)
  // El resultado de la última acción: { id, tipo: 'ok' | 'error', texto } (id: la tarifa, para mostrarlo en su tarjeta).
  const [resultado, setResultado] = useState(null)
  const [editando, setEditando] = useState(null) // null | 'nueva' | tarifa
  const [borrando, setBorrando] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  // A dónde va el foco después del próximo dibujo: después de que el diálogo se cerró (si no, el foco volvería al
  // botón Eliminar de una tarifa que ya no está) y de que la lista se reordenó.
  const [foco, setFoco] = useState(null)
  useEffect(() => {
    if (!foco) return
    document.getElementById(foco)?.focus()
    setFoco(null)
  }, [foco])
  // Después del foco, y sin moverlo: que queden a la vista el botón que lo tiene (una tarifa nueva empuja "Agregar una
  // tarifa" para abajo) y el resultado; si no entran los dos, el resultado.
  const aviso = useRef(null)
  useEffect(() => {
    if (!resultado) return
    const enfocado = document.activeElement
    if (enfocado !== document.body) enfocado?.scrollIntoView({ block: 'nearest' })
    aviso.current?.scrollIntoView({ block: 'nearest' })
  }, [resultado])

  const idBoton = (accion, t) => `${PREFIJO}${accion}-${t.id}`
  const listo = (t, texto) => setResultado({ id: t.id, tipo: 'ok', texto })
  const fallo = (t, texto) => setResultado({ id: t.id, tipo: 'error', texto })
  // En su tarjeta; si la tarifa ya no está, debajo de la lista.
  const enSuTarjeta = resultado !== null && tarifas.some((t) => t.id === resultado.id)

  // Al abrir un diálogo, el resultado de la acción anterior ya no hace falta.
  function abrir(poner, valor) {
    setResultado(null)
    poner(valor)
  }

  /** Vuelve a pedir la lista: la devuelve, o null si no se pudo (queda la que había). */
  async function recargar() {
    try {
      const lista = await api.get('/tarifas')
      setTarifas(lista)
      return lista
    } catch {
      return null
    }
  }

  /** Después de volver a pedir la lista: si la tarifa ya no está, su botón tampoco, y el foco va a "Agregar una tarifa". */
  const enfocarSiNoEsta = (t, lista) => {
    if (lista && !lista.some((x) => x.id === t.id)) setFoco(`${PREFIJO}agregar`)
  }

  async function mover(t, delta) {
    if (ocupado) return
    const i = tarifas.findIndex((x) => x.id === t.id)
    const j = i + delta
    if (j < 0 || j >= tarifas.length) return
    const ids = tarifas.map((x) => x.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setOcupado(true)
    setResultado(null)
    try {
      const lista = await api.put('/tarifas/orden', { ids })
      setTarifas(lista)
      const lugar = lista.findIndex((x) => x.id === t.id)
      listo(t, `«${t.nombre}» quedó en el lugar ${lugar + 1} de ${lista.length}.`)
      // El foco, en el mismo botón; si ya no se puede usar (llegó arriba o abajo de todo), en el otro.
      const mismo = delta < 0 ? 'subir' : 'bajar'
      const otro = delta < 0 ? 'bajar' : 'subir'
      const extremo = delta < 0 ? lugar === 0 : lugar === lista.length - 1
      setFoco(idBoton(extremo ? otro : mismo, t))
    } catch (err) {
      const lista = err?.status === 409 ? await recargar() : null
      fallo(t, lista ? LISTA_AL_DIA : (err?.message ?? 'No se pudo cambiar el orden.'))
      enfocarSiNoEsta(t, lista)
    } finally {
      setOcupado(false)
    }
  }

  // Al cerrarse el diálogo, el foco vuelve solo a "Editar" o a "Agregar una tarifa".
  // lista: la que se leyó para reconocer un alta sin respuesta (ya la trae). Si hubo un pedido sin respuesta y no hizo
  // falta leerla, se vuelve a pedir.
  function alGuardarTarifa(t, lista) {
    const nueva = editando === 'nueva'
    const dudosa = listaDudosa.current
    listaDudosa.current = false
    setEditando(null)
    setTarifas((l) => lista ?? (nueva ? [...l, t] : l.map((x) => (x.id === t.id ? t : x))))
    if (dudosa && !lista) recargar()
    listo(t, nueva ? `Se agregó la tarifa «${t.nombre}» al final de la lista.` : `Se guardó la tarifa «${t.nombre}».`)
  }

  async function cerrarFormulario() {
    const t = editando
    setEditando(null)
    if (!listaDudosa.current) return
    listaDudosa.current = false
    const lista = await recargar()
    if (t !== 'nueva') enfocarSiNoEsta(t, lista)
  }

  async function eliminar(t) {
    setOcupado(true)
    setResultado(null)
    try {
      await api.delete(`/tarifas/${t.id}`)
      setBorrando(null)
      setTarifas((lista) => lista.filter((x) => x.id !== t.id))
      listo(t, `Se eliminó la tarifa «${t.nombre}».`)
      setFoco(`${PREFIJO}agregar`)
    } catch (err) {
      const lista = err?.status === 404 ? await recargar() : null
      setBorrando(null)
      fallo(t, err?.message ?? 'No se pudo eliminar la tarifa.')
      enfocarSiNoEsta(t, lista)
    } finally {
      setOcupado(false)
    }
  }

  /** Ocultar (desde Eliminar) o volver a mostrar (el botón de una oculta): el PUT con la tarifa completa. */
  async function cambiarVisible(t, visible) {
    if (ocupado) return
    setOcupado(true)
    setResultado(null)
    try {
      const { id, orden, ...datos } = t
      const cambiada = await api.put(`/tarifas/${id}`, { ...datos, visible })
      setBorrando(null)
      setTarifas((lista) => lista.map((x) => (x.id === t.id ? cambiada : x)))
      if (visible) {
        listo(t, `La tarifa «${t.nombre}» se volvió a mostrar en el sitio.`)
        // El botón que tenía el foco ya no está.
        setFoco(idBoton('editar', t))
      } else {
        listo(t, `La tarifa «${t.nombre}» quedó oculta: sigue guardada, pero el sitio no la muestra.`)
      }
    } catch (err) {
      const lista = err?.status === 404 ? await recargar() : null
      setBorrando(null)
      // Una de $ 0 cargada antes del 28/12/2026 ya no se guarda así: el mensaje del precio dice qué hacer.
      fallo(t, err?.campos?.precio ?? err?.message ?? (visible ? 'No se pudo mostrar la tarifa.' : 'No se pudo ocultar la tarifa.'))
      enfocarSiNoEsta(t, lista)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-tenue">
        La página de Visitas las muestra en este orden, en «Cuadro tarifario»: el nombre, el precio y la condición. Las
        ocultas quedan guardadas pero no se muestran. Si no hay ninguna visible, esa parte de la página no aparece.
      </p>
      <p>
        Cada cambio en las tarifas se guarda en el momento: al apretar «Guardar la tarifa», «Subir», «Bajar» o
        «Eliminar».
      </p>
      {tarifas.length ? (
        <ol className="grid gap-3">
          {tarifas.map((t, i) => (
            <li
              key={t.id}
              className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border-2 p-3 ${t.visible ? 'border-suave' : 'border-dashed border-linea bg-fondo-2'}`}
            >
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-bold wrap-anywhere">
                  {t.nombre}
                  {t.visible ? null : (
                    <span className="ml-2 rounded-sm bg-blanco px-1.5 text-sm font-semibold text-tenue">Oculta</span>
                  )}
                </p>
                <p className="wrap-anywhere">
                  {t.gratuita ? 'Gratuita' : textoPrecio(t.precio)}
                  {t.condicion ? <span className="text-tenue"> · {t.condicion}</span> : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {t.visible ? null : (
                  <Boton variante="secundario" ocupado={ocupado} onClick={() => cambiarVisible(t, true)}>
                    Mostrar en el sitio<span className="sr-only"> «{t.nombre}»</span>
                  </Boton>
                )}
                <Boton id={idBoton('editar', t)} variante="secundario" onClick={() => abrir(setEditando, t)}>
                  Editar<span className="sr-only"> «{t.nombre}»</span>
                </Boton>
                <Boton
                  id={idBoton('subir', t)}
                  variante="secundario"
                  disabled={i === 0}
                  ocupado={ocupado}
                  onClick={() => mover(t, -1)}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Subir<span className="sr-only"> «{t.nombre}»</span>
                </Boton>
                <Boton
                  id={idBoton('bajar', t)}
                  variante="secundario"
                  disabled={i === tarifas.length - 1}
                  ocupado={ocupado}
                  onClick={() => mover(t, 1)}
                  className="disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Bajar<span className="sr-only"> «{t.nombre}»</span>
                </Boton>
                <Boton variante="secundario" onClick={() => abrir(setBorrando, t)}>
                  Eliminar<span className="sr-only"> «{t.nombre}»</span>
                </Boton>
              </div>
              {resultado?.id === t.id ? (
                <div ref={aviso} className="basis-full">
                  {resultado.tipo === 'error' ? (
                    <Aviso tipo="error">{resultado.texto}</Aviso>
                  ) : (
                    // El lector lo escucha en la región de abajo.
                    <p aria-hidden="true" className="font-semibold wrap-anywhere text-ok">
                      {resultado.texto}
                    </p>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p>Todavía no hay tarifas.</p>
      )}
      {/* La región del "quedó" está siempre (vacía): así el lector la anuncia al cambiar. */}
      <p role="status" className="min-h-6 font-semibold wrap-anywhere text-ok">
        {resultado?.tipo === 'ok' ? <span className={enSuTarjeta ? 'sr-only' : undefined}>{resultado.texto}</span> : null}
      </p>
      {resultado?.tipo === 'error' && !enSuTarjeta ? (
        <div ref={aviso}>
          <Aviso tipo="error">{resultado.texto}</Aviso>
        </div>
      ) : null}
      <div>
        <Boton id={`${PREFIJO}agregar`} onClick={() => abrir(setEditando, 'nueva')}>
          Agregar una tarifa
        </Boton>
      </div>

      <Modal
        abierto={editando !== null}
        titulo={editando === 'nueva' ? 'Agregar una tarifa' : `Editar la tarifa «${editando?.nombre ?? ''}»`}
        alCerrar={cerrarFormulario}
        sucio={formularioSucio}
      >
        <FormularioTarifa
          tarifa={editando === 'nueva' ? null : editando}
          idsAntes={tarifas.map((t) => t.id)}
          alGuardar={alGuardarTarifa}
          alCancelar={cerrarFormulario}
          alCambiarSucio={marcarSucio}
          alDudar={() => {
            listaDudosa.current = true
          }}
        />
      </Modal>

      <Confirmar
        abierto={borrando !== null}
        titulo={`¿Eliminar la tarifa «${borrando?.nombre ?? ''}»?`}
        confirmar="Eliminar"
        peligro
        ocupado={ocupado}
        alCancelar={() => setBorrando(null)}
        alConfirmar={() => eliminar(borrando)}
      >
        <p>Se borra para siempre.</p>
        {borrando?.visible ? (
          <>
            <p>
              Si solo querés que no se vea en el sitio, ocultala: queda guardada y la podés volver a mostrar cuando
              quieras, con «Mostrar en el sitio».
            </p>
            <div>
              <Boton variante="secundario" ocupado={ocupado} onClick={() => cambiarVisible(borrando, false)}>
                Ocultarla en vez de eliminarla
              </Boton>
            </div>
          </>
        ) : (
          <p>Ya está oculta: el sitio no la muestra aunque no la elimines.</p>
        )}
      </Confirmar>
    </div>
  )
}
