import { Descarga, Enlace, FlechaDerecha24, Video } from './IconosRecursos.jsx'
import {
  BAJADA,
  CONTENEDOR_TABLERO,
  ICONO_TARJETA,
  ROTULO_SECCION,
  ROTULO_TARJETA,
  SECCION_CUADRO,
  TEXTO_TARJETA,
  TITULO_SECCION,
} from './tablero.js'

// La sección de tarjetas de recursos del tablero "Web" de la diseñadora: "NEWSLETTER" de Divulgación (Figma 2857:5575,
// decisiones DV1 y DV9, 06/11/2026) y "Recursos / Propuesta pedagógica y talleres" de Educación (Figma 3766:2527,
// 22/12/2026, RE1; del 06/11 al 21/12/2026 era "Recursos educativos", 2851:104, y ese día la página fue sin ella, ED1).
// Medidas a 1440:
// - El h2 Thin 64 (TITULO_SECCION); con rótulo (Educación: "Recursos", Roboto Mono Medium 14/20 en mayúsculas,
//   ROTULO_SECCION), el h2 va 16 debajo del rótulo (no 24, como en las demás secciones: así en el tablero).
// - 16 abajo, la bajada (Regular 18/28 en gris, BAJADA; en un renglón a 1440: max-w-none le saca el tope de 42em de los
//   párrafos de index.css).
// - 48 abajo, tres tarjetas, como las de información de Visitas: tres columnas de 400 con 40 entre sí y 40 de padding
//   (entre lg y xl, 24 a los costados), sin fondo propio (el del tablero es el de la página). Cada una: el ícono de 24
//   en su cuadrado de 48 (ICONO_TARJETA, en crema; en Divulgación, en naranja: iconoNaranja), 24 abajo el rótulo
//   (ROTULO_TARJETA, un h3) y 8 abajo el texto (TEXTO_TARJETA), y 24 abajo la acción ("Ver talleres"…: Roboto Mono 14/20
//   crema con la flecha de 24 a 8).
// - La acción: sin url, como texto (un <p>, sin <a>, sin foco ni cursor de mano, con la flecha aria-hidden: ningún
//   control sin destino, DV9 e IN2); con url (cuando el museo pase el enlace o lo guarde el panel, IN3), como enlace con
//   el mismo aspecto, 44 de alto para el dedo (-my-3: ocupa los 20 del renglón) y el foco de ENLACE_FLECHA. Esa clase
//   va escrita entera, sin ENLACE_FLECHA: con text-base y text-sm juntas ganaría la que Tailwind ordena después.
// - Debajo de md, los cuadros de celular de las dos páginas (3774:11711 y 3766:3205, 22/12/2026): 56 arriba y abajo, 32
//   de la bajada a las tarjetas, de a una con 24 entre sí y 40 de padding (como en el cuadro, el contenido queda corrido
//   respecto del título: la caja no se ve), 24 debajo de 22,5rem (360 px). De md a lg, sin cuadro: las tres columnas de
//   escritorio (O1), con 24 entre sí y sin padding.
// - El h2 es el ancla de la sección (su id) y deja arriba, al llegar, el lugar del rótulo y el aire de la sección
//   (ANCLA): el header no es fijo, nada lo tapa. Del 16/11 (T6 de la tanda 1) al 21/12/2026 la franja de la Home llevaba a
//   /educacion#educacion-recursos; hoy no enlaza nadie, y el margen queda por si alguien enlaza a cualquiera de las dos.
// Encabezados: el h2 de la sección y un h3 por tarjeta.

// Los íconos de las tarjetas, por la clave de content.js.
const ICONOS = { descarga: Descarga, video: Video, enlace: Enlace }

/**
 * El margen de scroll del h2, que es el ancla de la sección: los 36 del rótulo (su renglón de 20 y los 16 hasta el h2)
 * y el aire de arriba de la sección (SECCION_CUADRO: 56; 64 desde md; 80 desde lg). Así, al llegar con un enlace, la
 * ventana arranca en el borde de la sección: el rótulo queda a la vista con su aire de siempre y de la sección anterior no
 * asoma nada (como el ancla de las salas de Exposiciones). En rem: crece con la letra, como el rótulo. La cuenta es la de
 * una sección con rótulo (Educación); el newsletter de Divulgación, que no tiene, lleva el mismo. Salvo en una ventana
 * alta (VS-02 de la verificación, 16/11/2026): la página termina antes y la sección queda más abajo, entera a la vista.
 */
const ANCLA = 'scroll-mt-23 md:scroll-mt-25 lg:scroll-mt-29'
const TITULO_SIN_ROTULO = `${TITULO_SECCION} ${ANCLA}`
const TITULO_CON_ROTULO = `${TITULO_SECCION} mt-4 ${ANCLA}`
const BAJADA_SECCION = `${BAJADA} mt-4 max-w-none`
const LISTA = 'mt-8 grid gap-6 md:mt-12 md:grid-cols-3 lg:gap-10'
const TARJETA = 'flex min-w-0 flex-col gap-6 p-6 min-[22.5rem]:p-10 md:p-0 lg:px-6 lg:py-10 xl:px-10'
const ICONO = 'size-6'
const ICONO_NARANJA = 'size-6 text-naranja'
const ACCION_TARJETA = 'flex items-center gap-2 font-mono text-sm leading-5 font-normal text-paper'
const ENLACE_TARJETA =
  '-my-3 inline-flex min-h-11 items-center gap-2 self-start rounded-sm font-mono text-sm leading-5 font-normal ' +
  'text-paper decoration-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 ' +
  'focus-visible:outline-blanco'

/**
 * @param {{ id: string, rotulo?: string | null, titulo: string, bajada: string,
 *   tarjetas: { icono: 'descarga' | 'video' | 'enlace', titulo: string, texto: string, accion: string,
 *     url?: string | null }[],
 *   iconoNaranja?: boolean }} props
 *   id: el del h2 (lo nombra la sección con aria-labelledby); tarjetas[].url: sin ella, la acción va como texto
 */
export default function SeccionRecursos({ id, rotulo = null, titulo, bajada, tarjetas, iconoNaranja = false }) {
  return (
    <section aria-labelledby={id} className={SECCION_CUADRO}>
      <div className={CONTENEDOR_TABLERO}>
        {rotulo ? <p className={ROTULO_SECCION}>{rotulo}</p> : null}
        <h2 id={id} className={rotulo ? TITULO_CON_ROTULO : TITULO_SIN_ROTULO}>
          {titulo}
        </h2>
        <p className={BAJADA_SECCION}>{bajada}</p>
        <ul className={LISTA}>
          {tarjetas.map((tarjeta) => {
            const Icono = ICONOS[tarjeta.icono]
            return (
              <li key={tarjeta.titulo} className={TARJETA}>
                <span className={ICONO_TARJETA}>
                  <Icono className={iconoNaranja ? ICONO_NARANJA : ICONO} />
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className={ROTULO_TARJETA}>{tarjeta.titulo}</h3>
                  <p className={TEXTO_TARJETA}>{tarjeta.texto}</p>
                </div>
                {tarjeta.url ? (
                  <a href={tarjeta.url} className={ENLACE_TARJETA}>
                    {tarjeta.accion}
                    <FlechaDerecha24 />
                  </a>
                ) : (
                  <p className={ACCION_TARJETA}>
                    {tarjeta.accion}
                    <FlechaDerecha24 />
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
