// Inicio (plan 5.2 y 8): avisos, "Para completar" y accesos directos, con lo que devuelve GET /administracion/api/estado
// (server/api/estado.js: códigos, no textos; los textos y los enlaces están acá). Desde E3.1, el aviso de espacio: las
// fotos van en la base y, desde el 80 % del espacio contratado (ESPACIO_BASE_MB), el Inicio lo dice, con lo que pasa si
// se llena: Render suspende la base y se caen el sitio (salvo la Home y Divulgación, sin sus novedades, y El Museo,
// Educación, Circuitos y, desde el 22/12/2026, Recorrer San Juan, que no leen la base: el texto lo dice desde el cierre
// de E6.3, con «El&nbsp;Museo» de corrido para que el nombre de la página no se parta en dos renglones, VPAN-01) y el
// panel (docs/operacion.md 6), así que el aviso de "llena" puede no llegar a verse y el del 80 % tiene que decirlo (E5-12 de la re-verificación
// de E5). Desde E4.9, el aviso del correo (plan 8, punto 4: los mensajes del formulario que no salen por correo, desde
// cuándo y cuántos, para los dos roles; el enlace a Mensajes, solo para un admin) y, en "Formulario de contacto", si
// está en el sitio. Los que no salieron por algo que no es la casilla (la base tardó en dar el destino, se guardaron
// tarde: CON-08 de la verificación de E4) van en un aviso aparte, que no habla de la casilla. "Para completar" vuelve a
// pedir las tarifas desde el 22/12/2026, cuando la página de Visitas volvió a mostrarlas (RE2 del desarrollador; del
// 03/11 a esa fecha no las pedía, V2).
import { useEffect, useState } from 'react'
import { Link, useLoaderData } from 'react-router'
import { api } from '../api.js'
import { Aviso, AvisoDeLlegada } from '../componentes/Aviso.jsx'
import { Encabezado } from '../componentes/Encabezado.jsx'
import { fechaHora } from '../formato.js'
import { borrarAviso, leerAviso, useSesion } from '../sesion.jsx'

/** El loader (rutas.jsx lo envuelve con la sesión). */
export const cargarInicio = ({ request }) => api.get('/estado', { signal: request.signal })

const PARA_COMPLETAR = {
  direccion: { texto: 'La dirección del museo', a: '/museo', donde: 'Datos del museo' },
  telefono: { texto: 'El teléfono', a: '/museo', donde: 'Datos del museo' },
  emailPublico: { texto: 'El correo público (el que se muestra en el sitio)', a: '/museo', donde: 'Datos del museo' },
  emailDestinoContacto: {
    texto: 'El correo al que llegan los mensajes del formulario de contacto',
    a: '/museo',
    donde: 'Datos del museo',
  },
  horario: { texto: 'El horario de visita: todavía no hay ningún día abierto', a: '/visitas', donde: 'Visitas' },
  tarifas: { texto: 'Las tarifas: todavía no hay ninguna visible', a: '/visitas', donde: 'Visitas' },
}

// Las tareas diarias (server/tareas.js, NOMBRES).
const TAREAS = {
  sesiones_vencidas: 'Borrar las sesiones vencidas',
  fotos_huerfanas: 'Borrar las fotos subidas que no se usan',
  mensajes_viejos: 'Borrar los mensajes del formulario de más de 180 días',
  casilla_correo: 'Probar la casilla de envío del formulario',
}

/** "Un mensaje" / "3 mensajes". */
const cuantosMensajes = (n) => (n === 1 ? 'Un mensaje' : `${n} mensajes`)

/** Desde qué parte del espacio de la base avisa el Inicio (las fotos van en la base). */
const AVISO_ESPACIO = 0.8

/** El porcentaje ocupado (entero) si pasa el aviso, o null. */
function espacioPorLlenarse(espacio) {
  if (!espacio?.totalMb) return null
  const parte = espacio.usadoMb / espacio.totalMb
  return parte >= AVISO_ESPACIO ? Math.round(parte * 100) : null
}

const ACCESOS = [
  { a: '/novedades', titulo: 'Novedades', texto: 'Noticias y actividades: talleres, charlas, visitas especiales.' },
  { a: '/exposiciones', titulo: 'Exposiciones', texto: 'Las muestras y las salas del museo, y su orden.' },
  { a: '/visitas', titulo: 'Visitas', texto: 'El horario, las tarifas, el texto de accesibilidad y la compra de entradas.' },
  { a: '/museo', titulo: 'Datos del museo', texto: 'Dirección, teléfono, correos, mapa y redes.' },
  { a: '/mensajes', titulo: 'Mensajes', texto: 'Los mensajes del formulario de contacto del sitio.', rol: 'admin' },
  { a: '/usuarios', titulo: 'Usuarios', texto: 'Cuentas del panel, roles y contraseñas temporales.', rol: 'admin' },
  { a: '/cuenta', titulo: 'Mi cuenta', texto: 'Tu nombre y tu contraseña.' },
]

export default function Inicio() {
  const estado = useLoaderData()
  const sesion = useSesion()
  const esAdmin = sesion?.usuario.rol === 'admin'
  const [aviso] = useState(leerAviso)
  useEffect(() => borrarAviso(), [])
  const faltan = estado.paraCompletar.filter((codigo) => PARA_COMPLETAR[codigo])
  const lleno = espacioPorLlenarse(estado.espacio)
  const correo = estado.correo ?? { estado: 'sin_configurar' }

  return (
    <>
      <Encabezado titulo="Inicio" />
      <AvisoDeLlegada texto={aviso} className="mb-6" />
      <p className="mb-8 text-lg">Hola, {sesion?.usuario.nombre}.</p>

      <div className="grid gap-4">
        {lleno != null ? (
          <Aviso
            tipo="atencion"
            titulo={lleno >= 100 ? 'La base de datos está llena' : 'La base de datos se está llenando'}
          >
            <p>
              Ocupa {estado.espacio.usadoMb} MB de {estado.espacio.totalMb} MB ({lleno} %). Las fotos son lo que más
              ocupa.{' '}
              {lleno >= 100 ? (
                <>
                  En cualquier momento casi todo el sitio puede dejar de verse (solo seguirían la página principal,
                  El&nbsp;Museo, Divulgación, Educación, Circuitos y Recorrer San Juan, sin las novedades) y el panel,
                  dejar de andar, hasta que se amplíe el espacio: avisale ya a quien mantiene el sitio.
                </>
              ) : (
                <>
                  Si se llena, casi todo el sitio deja de verse (solo siguen la página principal, El&nbsp;Museo,
                  Divulgación, Educación, Circuitos y Recorrer San Juan, sin las novedades) y el panel deja de andar
                  hasta que se amplíe el espacio: avisale ya a quien mantiene el sitio.
                </>
              )}
            </p>
          </Aviso>
        ) : null}
        {correo.estado === 'falla' ? (
          <Aviso tipo="atencion" titulo="Los mensajes del formulario de contacto no se están enviando por correo">
            <p>
              {correo.desde ? `Desde el ${fechaHora(correo.desde)}` : 'Hace un rato'}
              {correo.codigo ? ` (código ${correo.codigo})` : ''}.{' '}
              {correo.sinEnviar > 0 ? (
                <>
                  {cuantosMensajes(correo.sinEnviar)}{' '}
                  {correo.sinEnviar === 1 ? 'no salió' : 'no salieron'} por correo y{' '}
                  {correo.sinEnviar === 1 ? 'está guardado' : 'están guardados'} en{' '}
                  {esAdmin ? <Link to="/mensajes">Mensajes</Link> : 'Mensajes (los ve un administrador)'}.
                </>
              ) : (
                <>
                  Los mensajes que lleguen se guardan igual en{' '}
                  {esAdmin ? <Link to="/mensajes">Mensajes</Link> : 'Mensajes (los ve un administrador)'}.
                </>
              )}{' '}
              Si cambió la contraseña de la casilla de envío del sitio, hay que actualizarla donde está publicado el
              sitio (Render): avisale a quien mantiene el sitio.
            </p>
          </Aviso>
        ) : null}
        {correo.otraCausa > 0 ? (
          <Aviso
            tipo="atencion"
            titulo={
              correo.otraCausa === 1
                ? 'Un mensaje del formulario de contacto no salió por correo'
                : `${correo.otraCausa} mensajes del formulario de contacto no salieron por correo`
            }
          >
            <p>
              Fue por un problema momentáneo del sitio, no de la casilla de envío.{' '}
              {correo.otraCausa === 1 ? 'Está guardado' : 'Están guardados'} en{' '}
              {esAdmin ? <Link to="/mensajes">Mensajes</Link> : 'Mensajes (los ve un administrador)'}, con lo que pasó.
              Si vuelve a pasar seguido, avisale a quien mantiene el sitio.
            </p>
          </Aviso>
        ) : null}
        {estado.tareasFallidas.map((t) => (
          <Aviso key={t.tarea} tipo="atencion" titulo="Una tarea automática del sitio está fallando">
            <p>
              La tarea diaria «{TAREAS[t.tarea] ?? t.tarea}» viene fallando desde el {fechaHora(t.desde)}
              {t.codigo ? ` (código ${t.codigo})` : ''}. El sitio sigue andando; si el aviso sigue mañana, avisale a
              quien mantiene el sitio.
            </p>
          </Aviso>
        ))}
        {estado.unSoloAdmin ? (
          <Aviso tipo="atencion" titulo="Hay un solo administrador">
            {esAdmin ? (
              <p>
                Si esa cuenta no puede entrar, nadie puede dar de alta usuarios ni dar contraseñas temporales. Lo
                recomendable son dos: <Link to="/usuarios">hacé administradora a otra persona en Usuarios</Link>.
              </p>
            ) : (
              <p>
                Lo recomendable son dos, por si esa persona no puede entrar. Si hace falta, pedile al administrador
                que sume a alguien más.
              </p>
            )}
          </Aviso>
        ) : null}
      </div>

      <section aria-labelledby="para-completar" className="mt-10">
        <h2 id="para-completar" className="text-2xl font-bold">
          Para completar
        </h2>
        {faltan.length ? (
          <>
            <p className="mt-2 text-tenue">El sitio todavía no tiene estos datos:</p>
            <ul className="mt-3 grid gap-2">
              {faltan.map((codigo) => {
                const item = PARA_COMPLETAR[codigo]
                return (
                  <li
                    key={codigo}
                    className="flex flex-wrap items-center justify-between gap-x-4 rounded-md border-2 border-suave px-4 py-1"
                  >
                    <p className="py-2">{item.texto}.</p>
                    <Link to={item.a} className="inline-flex min-h-11 items-center">
                      Completar en {item.donde}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className="mt-2">Están cargados los datos básicos del museo, el horario y las tarifas.</p>
        )}
      </section>

      <section aria-labelledby="formulario-contacto" className="mt-10">
        <h2 id="formulario-contacto" className="text-2xl font-bold">
          Formulario de contacto
        </h2>
        {correo.estado === 'sin_configurar' ? (
          <p className="mt-2">
            El envío por correo de los mensajes del formulario de contacto todavía no está configurado. Lo configura
            quien mantiene el sitio: vos no tenés que hacer nada. Mientras tanto, el formulario no aparece en el sitio.
          </p>
        ) : !correo.formulario ? (
          <p className="mt-2">
            El formulario no aparece en el sitio porque falta el correo al que llegan los mensajes.{' '}
            {esAdmin ? (
              <Link to="/museo">Cargalo en Datos del museo</Link>
            ) : (
              'Lo carga un administrador en Datos del museo'
            )}
            .
          </p>
        ) : correo.estado === 'falla' ? (
          <p className="mt-2">
            El formulario está en el sitio, pero los mensajes no están saliendo por correo (mirá el aviso de arriba).
          </p>
        ) : (
          <p className="mt-2">
            El formulario está en el sitio y los mensajes llegan por correo.
            {esAdmin ? (
              <>
                {' '}
                También quedan en <Link to="/mensajes">Mensajes</Link>.
              </>
            ) : null}
          </p>
        )}
      </section>

      <section aria-labelledby="accesos" className="mt-10">
        <h2 id="accesos" className="text-2xl font-bold">
          Accesos directos
        </h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ACCESOS.filter((a) => !a.rol || esAdmin).map((a) => (
            <li key={a.a} className="rounded-md border-2 border-suave p-4">
              <Link to={a.a} className="inline-flex min-h-11 items-center text-lg font-bold">
                {a.titulo}
              </Link>
              <p className="mt-1 text-tenue">{a.texto}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
