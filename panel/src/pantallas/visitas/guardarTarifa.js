// Guardar lo escrito en el diálogo de una tarifa (Tarifas.jsx), sin React: lo prueba server/pruebas/panel-api.test.js.
// - Una que ya existe: PUT /tarifas/:id con la tarifa completa (repetirlo no hace daño).
// - Una nueva: POST /tarifas. Si se queda sin respuesta (sin conexión o un error del servidor de por medio), puede haberse
//   guardado igual. Antes de mandarla de nuevo se mira la lista: si está lo que se mandó (una que no estaba al abrir el
//   diálogo, con esos mismos datos), no se repite (si no, quedaba dos veces); y si mientras tanto la persona corrigió algo,
//   lo corregido va a esa misma con un PUT. Hasta el 28/12/2026 se la reconocía solo por el nombre y la corrección se
//   perdía: el sitio seguía con el precio viejo y el panel decía que se había guardado (VPAN22-03 de la verificación).
import { quizasGuardo } from '../../api.js'
import { iguales } from '../../formato.js'

/** Lo que la persona escribe de una tarifa (sin el id ni el orden), en un orden fijo para comparar. */
const loEscrito = ({ nombre, gratuita, precio, condicion, visible }) => ({ nombre, gratuita, precio, condicion, visible })

/**
 * Se arma al abrir el diálogo y se acuerda de los pedidos sin respuesta hasta que se cierra.
 * @param {{ get: Function, post: Function, put: Function }} api
 * @param {{ id?: number | null, idsAntes?: number[] }} opciones  id: la tarifa que se edita (null, una nueva); idsAntes:
 *   las que había al abrir el diálogo
 * @returns {(datos: object) => Promise<{ tarifa: object, lista?: object[] }>}  datos: los que ya validó el esquema; lista:
 *   la que se leyó para reconocer un alta sin respuesta, si hizo falta, ya con lo guardado
 */
export function crearGuardado(api, { id = null, idsAntes = [] }) {
  const antes = new Set(idsAntes)
  const sinRespuesta = [] // lo que se mandó y no se sabe si se guardó
  return async function guardar(datos) {
    if (id !== null) return { tarifa: await api.put(`/tarifas/${id}`, datos) }
    try {
      if (sinRespuesta.length) {
        const lista = await api.get('/tarifas')
        const ya = lista.find((t) => !antes.has(t.id) && sinRespuesta.some((d) => iguales(loEscrito(d), loEscrito(t))))
        if (ya) {
          if (iguales(loEscrito(ya), loEscrito(datos))) return { tarifa: ya, lista }
          const tarifa = await api.put(`/tarifas/${ya.id}`, datos)
          return { tarifa, lista: lista.map((t) => (t.id === tarifa.id ? tarifa : t)) }
        }
      }
      return { tarifa: await api.post('/tarifas', datos) }
    } catch (err) {
      // También el PUT de una corrección: la próxima vez, la lista dice cuál de las dos quedó.
      if (quizasGuardo(err)) sinRespuesta.push(datos)
      throw err
    }
  }
}
