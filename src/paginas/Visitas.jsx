import { resumirHorario } from '../../compartido/horarios.js'
import HeroPagina from '../components/HeroPagina.jsx'
import { FlechaDerecha, FlechaDiagonal } from '../components/Iconos.jsx'
import { Accesibilidad, Brujula, Cerebro, Info, Ojo, Oreja, Reloj } from '../components/IconosTarjetas.jsx'
import Seccion from '../components/Seccion.jsx'
import TextoCorreo from '../components/TextoCorreo.jsx'
import TextoRico from '../components/TextoRico.jsx'
import {
  correoPublico,
  enlaceDelMapa,
  enlaceTelefono,
  mapaInsertado,
  renglonesDireccion,
} from '../components/datosMuseo.js'
import { seccionDe } from '../components/navegacion.js'
import {
  BOTON_TARJETA_ENLACE,
  BOTON_TARJETA_TEXTO,
  CLASES_TEXTO_TABLERO,
  DATO_TARJETA,
  ENLACE_DATO,
  ENLACE_FLECHA,
  ICONO_TARJETA,
  ROTULO_TARJETA,
  ROTULO_TARJETA_BORDE,
  SECCION_CUADRO,
  TARJETA_BORDE,
  TEXTO_TABLERO,
  TEXTO_TARJETA,
} from '../components/tablero.js'
import { contacto, visitas } from '../content.js'

// /visitas: la página de la diseñadora de después de la reunión (Figma, secciones "Web ajustes reunión 1" y "Web
// Mobile": 3766:2139 a 1440 y 3766:2831 a 402; 22/12/2026, decisiones RE1 a RE4 del desarrollador). Hasta entonces era la
// del tablero "Web" (2846:997, 03/11/2026, V1 a V9), de la que siguen el hero, "Cómo llegar" y "Museo accesible": RE1 y
// RE2 reemplazan lo que V1, V2 y V9 decían de las tarifas y de la compra de entradas. Va dentro de Layout (el header
// absolute encima de la foto, el <main>, el pie): acá, sus siete partes.
//
// 1. El hero (HeroPagina.jsx, el común de las páginas internas): la foto del pincel y el h1 "Visitá el MuPa".
// 2. "Entradas y reservas / Planificá tu visita": dos tarjetas con borde.
//    - "Comprá tus entradas online", con "Comprar tickets": la compra externa del panel (estado.museo.compra, que llega
//      solo si está activa; data-entradas: la analítica la mide con origen "pagina"). Sin ella la tarjeta no se dibuja y
//      la otra queda sola, en su media fila (lo que no hay no se dibuja, V6).
//    - "Reservá el turno de tu escuela", con "Reservar turno": con el aspecto del botón pero como texto (RE3, como DV9 e
//      IN2: ni <a> ni <button>, sin foco ni cursor de mano), hasta que el museo diga adónde lleva. Con una dirección en
//      content.js (entradas.escuelas.url) pasa a ser un enlace.
// 3. "Horarios y cupos / Cuándo visitar", fija en content.js (RE2): el horario semanal del panel no la cambia. Un solo
//    HTML: una <table> que desde md es la tabla del cuadro de escritorio (tres columnas de 180, 220 y lo que queda, con 24
//    entre sí, y una línea arriba de cada fila) y debajo de md, las tarjetas del de celular, con el detalle de los cupos
//    (la cuarta columna, que desde md no está: md:hidden en su encabezado y en sus celdas). Los role van escritos
//    porque el CSS le cambia el display, y ahí Safari deja de contarla como tabla; en las tarjetas los encabezados no se
//    ven y el lector de pantalla los lee (max-md:sr-only).
// 4. "Tarifas / Cuadro tarifario": una tarjeta por tarifa visible del panel, en su orden (RE2; estado.datos.tarifas,
//    server/paginas.js, cargarVisitas, con el precio ya como texto); una gratuita dice "Gratis" y la condición va debajo
//    del precio. Sin ninguna, la sección no se dibuja (plan 6.1): el "Valor a confirmar" del cuadro no se publica. Entran
//    las que haya (hasta 50): cuatro columnas desde xl, dos de md a xl y una debajo.
// 5. "Antes de venir / Servicios, normas y transporte": tres tarjetas fijas (RE2, relleno), en tres columnas desde md.
// 6. "Información práctica / Cómo llegar": las tarjetas Dirección, Horarios y Contacto y el mapa.
//    - Los datos son los que carga el museo en el panel y ya vienen en estado.museo (datosMuseo.js): la dirección en
//      renglones; el horario resumido (compartido/horarios.js: los días con las mismas franjas juntos, los cerrados al
//      final) sin sus notas, sin la tabla de la semana ni "Hoy" (V3); el teléfono (tel: si es un solo número) y el correo
//      público (mailto:). Una tarjeta sin datos no se dibuja; con una o dos, van en las primeras columnas (V6).
//    - La tarjeta Horarios lleva un id: es adonde lleva "Horarios" de la barra de hoy del celular (BarraHoy.jsx, que
//      escribe el mismo id en su enlace: lo comprueba layout.test.js). El aire al llegar es el padding de la tarjeta; de
//      md a lg, donde no lo tiene, 24 de margen.
//    - Contacto lleva además "Ir a Contacto" (/contacto, si la página existe): el tablero no lo trae (desvío a confirmar
//      con la diseñadora; con el teclado y el lector, es el camino al formulario). Los enlaces miden 44 de alto (el
//      texto, 28): si el primero es un enlace, el bloque sube 8 px (-mt-2), así el primer renglón queda a la altura del de
//      las otras tarjetas, como en el tablero.
//    - El mapa es el <iframe> de "Insertar mapa" de Datos del museo, como en /contacto (la misma CSP: frame-src deja
//      www.google.com), con su title y lazy (V5); el tablero trae una captura fija. 1280x400 a 1440 y 354x260 a 402.
//      Debajo, "Abrir en Google Maps" si el museo cargó esa dirección (desvío: el tablero no lo trae; sirve para el
//      teclado y el lector, que no usan el mapa). Lenis le saca el puntero al mapa mientras la página se desliza
//      (lenis.css): la rueda sigue moviendo la página.
//    - Sin ninguna tarjeta, ni mapa, ni "Abrir en Google Maps", la sección entera no se dibuja (plan 6.1). Con solo
//      "Abrir en Google Maps", sale con ese enlace solo (desvío de V6, anotado en CLAUDE.md).
// 7. "Museo accesible / Un museo para descubrir todos los días" (siempre: sus textos son del tablero): el texto y la foto
//    (600x360 con esquinas de 16 a 1440; 354x360, recortada a los costados, a 402) y las cuatro tarjetas de recursos.
//    - De md a lg, el texto y la foto lado a lado, con la foto de 360 de alto como en el celular: la regla de los bloques
//      de texto y foto (BloqueTextoFoto.jsx). Hasta el 28/12/2026 esto y las tres tarjetas de servicios iban ahí en una
//      columna (V22D-03 de la verificación, pedido del desarrollador; no hay cuadro de tablet).
//    - El texto es el texto con formato "Accesibilidad" del panel (estado.datos.accesibilidad), con el párrafo del tablero
//      (Regular 18/30 en crema); si el museo no lo cargó, los dos párrafos del tablero (content.js), el segundo en gris
//      como en el tablero (V4). El del panel va todo en crema: el editor no tiene "texto secundario" (desvío a confirmar
//      con la diseñadora).
//    - Las tarjetas son fijas (content.js) con íconos que corresponden a cada tema (los del tablero son de relleno: V4,
//      IconosTarjetas.jsx; desvío a confirmar con la diseñadora).
//
// Medidas: cada parte es una Seccion.jsx (el rótulo y, a 24, el h2 Thin 64; a 16 debajo de lg) con el aire de
// SECCION_CUADRO (80 arriba y abajo desde lg y 56 debajo de md) y el contenido a 48 de la cabecera (32 debajo de md). El
// celular es el de los cuadros hasta 767 (O1 y D1).
// - Las tarjetas de "Cómo llegar" y de "Museo accesible" no tienen fondo propio: el del tablero es el de la página
//   (#010101) y no se ve; su padding sí (corre el texto 40 y 32 px respecto del título, también en el cuadro de celular;
//   debajo de 360 px, 24, para que entre el texto). De md a lg van sin padding, alineadas con el título. Entre lg y xl
//   (1024 a 1279): las de información, con 24 a los costados (40 desde xl), y los recursos, en dos columnas (cuatro desde
//   xl): con las medidas del tablero, a 1024 el texto de los recursos medía 128 px y partía "audiodescripciones".
// - Tres colores del cuadro no se copian, por contraste (desvío a confirmar con la diseñadora): el precio va en crema
//   pleno y "Contenido a confirmar" al 60 % (el cuadro, los dos al 50 %: 4,36:1), y el texto del botón en #010101 (D4).
// - Los rótulos de las secciones van en mayúsculas, como los del resto del sitio (el cuadro trae sin ellas los de las
//   cuatro secciones nuevas).
// - Las fotos que no son del primer pantallazo (la de accesibilidad) van lazy; la del hero es el LCP.
// - Al imprimir, los textos en crema de las tarjetas y de los cupos van en gris (print:text-muted: los que llevan
//   transparencia quedaban casi invisibles, V22D-02, y los demás, los títulos y el precio, más claros que ellos,
//   REV1-03) y ninguna tarjeta con borde ni fila de los cupos se parte entre dos hojas (break-inside-avoid): tablero.js,
//   TARJETA_BORDE.
// Encabezados: el h1 del hero, un h2 por sección y un h3 por tarjeta. Los subtítulos del texto del panel van en h3
// (nivelSubtitulo), debajo del h2 de su sección. La tabla no lleva ninguno: cada fila tiene su día de encabezado.
// Lo que sigue sin mostrarse (V1): el aviso general, la nota de las tarifas, la de los horarios, el horario de la semana
// con "Hoy", "Cómo llegar" y las normas del panel y el texto del botón de compra. Aviso.jsx, BotonCompra.jsx,
// ListaTarifas.jsx y TablaHorarios.jsx siguen sin usar y sin borrar (C1 del desarrollador, 09/11/2026).

const e = visitas.entradas
const c = visitas.cupos
const t = visitas.tarifas
const s = visitas.servicios
const p = visitas.practica
const a = visitas.accesible

// Los íconos de las tarjetas de "Museo accesible", por la clave de content.js.
const ICONOS = { fisica: Accesibilidad, visual: Ojo, auditiva: Oreja, neurodivergencia: Cerebro }

// "Planificá tu visita": dos tarjetas de 620 con 40 entre sí a 1440. El botón, siempre abajo de su tarjeta.
const LISTA_ENTRADAS = 'mt-8 grid gap-6 md:mt-12 md:grid-cols-2 md:gap-8 lg:gap-10'
const TARJETA_ENTRADA = `${TARJETA_BORDE} gap-5 p-6 lg:p-10`
const TITULO_ENTRADA = 'text-2xl leading-[1.875rem] font-normal text-paper lg:text-[2rem] lg:leading-10 print:text-muted'
const TEXTO_ENTRADA = 'text-base leading-5 font-normal text-paper/75 text-pretty print:text-muted'

// "Cuándo visitar": la tabla desde md y las tarjetas debajo (los anchos de columna incluyen los 24 de separación).
const TABLA = 'mt-8 block w-full text-left md:mt-12 md:table md:table-fixed'
const CABEZA = 'max-md:sr-only'
const FILA_CABEZA = 'md:border-t md:border-paper/20'
const COLUMNA = 'font-mono text-xs leading-4 font-medium text-paper/60 md:py-5 md:pr-6 md:align-top print:text-muted'
const COLUMNA_DIA = `${COLUMNA} md:w-51`
const COLUMNA_FRANJA = `${COLUMNA} md:w-61`
const COLUMNA_DETALLE = `${COLUMNA} md:hidden`
const CUERPO = 'flex flex-col gap-4 md:table-row-group'
const FILA =
  'flex break-inside-avoid flex-col gap-2 rounded-2xl border border-paper/25 p-5 md:table-row md:rounded-none ' +
  'md:border-0 md:border-t md:border-paper/20 md:p-0'
const DIA =
  'font-mono text-xs leading-4 font-medium text-paper/60 uppercase md:py-5 md:pr-6 md:align-top md:font-body ' +
  'md:text-base md:leading-5 md:font-normal md:text-paper/80 md:normal-case print:text-muted'
const FRANJA = 'text-base leading-5 font-normal text-paper/80 text-pretty md:py-5 md:pr-6 md:align-top print:text-muted'
const MODALIDAD = 'text-lg leading-[1.4375rem] font-extrabold text-paper md:py-5 md:align-top md:font-normal print:text-muted'
const DETALLE = 'text-[0.9375rem] leading-[1.1875rem] font-normal text-paper/75 text-pretty md:hidden print:text-muted'

// "Cuadro tarifario" y "Servicios, normas y transporte": la misma tarjeta, en cuatro columnas de 296 y en tres de 405 (la
// de servicios, con el padding del celular hasta lg: a 768 cada una mide 219). Lo que carga el museo se parte si una
// palabra no entra.
const LISTA_TARIFAS = 'mt-8 grid gap-4 md:mt-12 md:grid-cols-2 md:gap-8 xl:grid-cols-4'
const LISTA_SERVICIOS = 'mt-8 grid gap-4 md:mt-12 md:grid-cols-3 lg:gap-8'
const TARJETA_DATO = `${TARJETA_BORDE} gap-3 p-5 md:p-8`
const TARJETA_SERVICIO = `${TARJETA_BORDE} gap-3 p-5 lg:p-8`
const TITULO_DATO =
  'text-xl leading-[1.5625rem] font-normal text-paper wrap-anywhere md:text-2xl md:leading-[1.875rem] print:text-muted'
const PRECIO = 'text-base leading-5 font-normal text-paper wrap-anywhere print:text-muted'
const CONDICION = 'text-base leading-5 font-normal text-paper/75 wrap-anywhere text-pretty print:text-muted'
const A_CONFIRMAR = 'text-base leading-5 font-normal text-paper/60 print:text-muted'

// "Cómo llegar" y "Museo accesible".
const LISTA_INFO = 'mt-8 grid gap-6 md:mt-12 md:gap-10 lg:grid-cols-3'
const TARJETA_INFO =
  'flex min-w-0 flex-col gap-5 p-6 min-[22.5rem]:p-10 md:scroll-mt-6 md:p-0 lg:px-6 lg:py-10 xl:px-10'
const MAPA = 'block h-[16.25rem] w-full rounded-2xl border-0 bg-ink-soft md:h-[25rem]'
const TEXTO_Y_FOTO = 'mt-8 grid gap-6 md:mt-12 md:grid-cols-2 md:gap-8 lg:gap-x-20'
const FOTO_ACCESIBLE = 'block h-[22.5rem] w-full rounded-2xl object-cover lg:aspect-[5/3] lg:h-auto'
const LISTA_RECURSOS = 'mt-8 grid gap-6 md:mt-12 md:grid-cols-2 md:gap-8 xl:grid-cols-4'
const RECURSO = 'flex min-w-0 flex-col gap-5 p-6 min-[22.5rem]:p-8 md:p-0 lg:p-8'

// "9:00 a 13:00" no se parte en dos renglones (sí entre una franja y otra).
const sinCortes = (horas) => horas.replace(/(\d+:\d\d) a (\d+:\d\d)/g, '$1\u00a0a\u00a0$2')

/**
 * Una tarjeta de "Planificá tu visita": el rótulo, el título, el texto y, en children, su botón (enlace o texto).
 * @param {{ tarjeta: { rotulo: string, titulo: string, texto: string }, children: import('react').ReactNode }} props
 */
function TarjetaEntrada({ tarjeta, children }) {
  return (
    <li className={TARJETA_ENTRADA}>
      <p className={ROTULO_TARJETA_BORDE}>{tarjeta.rotulo}</p>
      <h3 className={TITULO_ENTRADA}>{tarjeta.titulo}</h3>
      <p className={TEXTO_ENTRADA}>{tarjeta.texto}</p>
      <div className="mt-auto">{children}</div>
    </li>
  )
}

/** "Cuándo visitar": las filas fijas de content.js (ver el punto 3 de arriba). El nombre de la tabla es el h2. */
function TablaCupos() {
  return (
    <table role="table" aria-labelledby="visitas-cupos" className={TABLA}>
      <thead role="rowgroup" className={CABEZA}>
        <tr role="row" className={FILA_CABEZA}>
          <th role="columnheader" scope="col" className={COLUMNA_DIA}>
            {c.columnas.dia}
          </th>
          <th role="columnheader" scope="col" className={COLUMNA_FRANJA}>
            {c.columnas.franja}
          </th>
          <th role="columnheader" scope="col" className={COLUMNA}>
            {c.columnas.modalidad}
          </th>
          <th role="columnheader" scope="col" className={COLUMNA_DETALLE}>
            {c.columnas.detalle}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup" className={CUERPO}>
        {c.filas.map((fila, i) => (
          <tr key={i} role="row" className={FILA}>
            <th role="rowheader" scope="row" className={DIA}>
              {fila.dia}
            </th>
            <td role="cell" className={FRANJA}>
              {fila.franja}
            </td>
            <td role="cell" className={MODALIDAD}>
              {fila.modalidad}
            </td>
            <td role="cell" className={DETALLE}>
              {fila.detalle}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * Una tarjeta de "Cómo llegar": el ícono y el rótulo en una fila, y 20 abajo el texto.
 * @param {{ Icono: (props: { className?: string }) => import('react').ReactNode, titulo: string, extra?: string,
 *   id?: string, children: import('react').ReactNode }} props  extra: clases del texto (Contacto lo pone en una
 *   columna); id: para llegar a la tarjeta con un enlace (el aire de arriba al llegar ya está en la tarjeta)
 */
function TarjetaInfo({ Icono, titulo, extra = '', id, children }) {
  return (
    <li id={id} className={TARJETA_INFO}>
      <div className="flex items-center gap-4">
        <span className={ICONO_TARJETA}>
          <Icono />
        </span>
        <h3 className={ROTULO_TARJETA}>{titulo}</h3>
      </div>
      <div className={extra ? `${DATO_TARJETA} ${extra}` : DATO_TARJETA}>{children}</div>
    </li>
  )
}

/**
 * @param {{ estado: { museo?: object | null, datos?: { accesibilidad?: object | null,
 *   tarifas?: { nombre: string, precio: string | null, condicion: string | null }[] } } }} props
 */
export default function Visitas({ estado }) {
  const museo = estado?.museo ?? null
  const compra = museo?.compra?.url ? museo.compra : null
  const tarifas = estado?.datos?.tarifas ?? []
  const direccion = renglonesDireccion(museo)
  const horario = resumirHorario(museo?.horarios).lineas
  const telefono = enlaceTelefono(museo?.telefono)
  const correo = correoPublico(museo?.emailPublico)
  const mapa = mapaInsertado(museo)
  const abrirMapa = enlaceDelMapa(museo)
  const paginaDeContacto = seccionDe('contacto')
  const hayContacto = Boolean(telefono || correo)
  const hayTarjetas = direccion.length > 0 || horario.length > 0 || hayContacto
  const accesibilidad = estado?.datos?.accesibilidad ?? null

  return (
    <>
      <HeroPagina id="visitas-titulo" titulo={visitas.hero.titulo} imagen={visitas.hero.imagen} />

      <Seccion className={SECCION_CUADRO} id="visitas-entradas" rotulo={e.rotulo} titulo={e.titulo}>
        <ul className={LISTA_ENTRADAS}>
          {compra ? (
            <TarjetaEntrada tarjeta={e.compra}>
              {/* data-entradas: el clic lo mide la analítica (clic_entradas, con origen "pagina": src/analitica.js). */}
              <a href={compra.url} data-entradas="" className={BOTON_TARJETA_ENLACE}>
                {e.compra.accion}
              </a>
            </TarjetaEntrada>
          ) : null}
          <TarjetaEntrada tarjeta={e.escuelas}>
            {e.escuelas.url ? (
              <a href={e.escuelas.url} className={BOTON_TARJETA_ENLACE}>
                {e.escuelas.accion}
              </a>
            ) : (
              <span className={BOTON_TARJETA_TEXTO}>{e.escuelas.accion}</span>
            )}
          </TarjetaEntrada>
        </ul>
      </Seccion>

      <Seccion className={SECCION_CUADRO} id="visitas-cupos" rotulo={c.rotulo} titulo={c.titulo}>
        <TablaCupos />
      </Seccion>

      {tarifas.length > 0 ? (
        <Seccion className={SECCION_CUADRO} id="visitas-tarifas" rotulo={t.rotulo} titulo={t.titulo}>
          <ul className={LISTA_TARIFAS}>
            {tarifas.map((tarifa, i) => (
              // El índice: dos tarifas pueden llamarse igual, y la lista no cambia en la página.
              <li key={i} className={TARJETA_DATO}>
                <p className={ROTULO_TARJETA_BORDE}>{t.categoria}</p>
                <h3 className={TITULO_DATO}>{tarifa.nombre}</h3>
                <p className={PRECIO}>{tarifa.precio ?? t.gratis}</p>
                {tarifa.condicion ? <p className={CONDICION}>{tarifa.condicion}</p> : null}
              </li>
            ))}
          </ul>
        </Seccion>
      ) : null}

      <Seccion className={SECCION_CUADRO} id="visitas-servicios" rotulo={s.rotulo} titulo={s.titulo}>
        <ul className={LISTA_SERVICIOS}>
          {s.tarjetas.map((tarjeta) => (
            <li key={tarjeta.titulo} className={TARJETA_SERVICIO}>
              <p className={ROTULO_TARJETA_BORDE}>{s.categoria}</p>
              <h3 className={TITULO_DATO}>{tarjeta.titulo}</h3>
              <p className={A_CONFIRMAR}>{tarjeta.texto}</p>
            </li>
          ))}
        </ul>
      </Seccion>

      {hayTarjetas || mapa || abrirMapa ? (
        <Seccion className={SECCION_CUADRO} id="visitas-practica" rotulo={p.rotulo} titulo={p.titulo}>
          {hayTarjetas ? (
            <ul className={LISTA_INFO}>
              {direccion.length > 0 ? (
                <TarjetaInfo Icono={Brujula} titulo={p.direccion}>
                  <address className="not-italic">
                    {direccion.map((renglon, i) => (
                      <span key={i} className="block">
                        {renglon}
                      </span>
                    ))}
                  </address>
                </TarjetaInfo>
              ) : null}
              {horario.length > 0 ? (
                <TarjetaInfo Icono={Reloj} titulo={p.horarios} id="visitas-horarios">
                  <ul>
                    {horario.map((l, i) => (
                      <li key={i}>{`${l.dias}: ${l.horas ? sinCortes(l.horas) : p.cerrado}`}</li>
                    ))}
                  </ul>
                </TarjetaInfo>
              ) : null}
              {hayContacto ? (
                <TarjetaInfo
                  Icono={Info}
                  titulo={p.contacto}
                  extra={(telefono ? telefono.href : correo) ? '-mt-2 flex flex-col items-start' : 'flex flex-col items-start'}
                >
                  {telefono ? (
                    telefono.href ? (
                      <a href={telefono.href} className={ENLACE_DATO}>
                        {telefono.texto}
                      </a>
                    ) : (
                      <p>{telefono.texto}</p>
                    )
                  ) : null}
                  {correo ? (
                    <a href={`mailto:${correo}`} aria-label={correo} className={ENLACE_DATO}>
                      <TextoCorreo correo={correo} />
                    </a>
                  ) : null}
                  {paginaDeContacto ? (
                    <a href={paginaDeContacto.ruta} className={`${ENLACE_FLECHA} mt-2`}>
                      {p.irAContacto}
                      <FlechaDerecha />
                    </a>
                  ) : null}
                </TarjetaInfo>
              ) : null}
            </ul>
          ) : null}

          {mapa || abrirMapa ? (
            <div className="mt-8 md:mt-12">
              {mapa ? <iframe src={mapa} title={contacto.mapa} loading="lazy" className={MAPA} /> : null}
              {abrirMapa ? (
                <p className={mapa ? 'mt-4' : undefined}>
                  <a href={abrirMapa} className={ENLACE_FLECHA}>
                    {contacto.abrirMapa}
                    <FlechaDiagonal />
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
        </Seccion>
      ) : null}

      <Seccion className={SECCION_CUADRO} id="visitas-accesible" rotulo={a.rotulo} titulo={a.titulo}>
        <div className={TEXTO_Y_FOTO}>
          <div className={`${TEXTO_TABLERO} min-w-0`}>
            {accesibilidad ? (
              <TextoRico texto={accesibilidad} nivelSubtitulo={3} clases={CLASES_TEXTO_TABLERO} />
            ) : (
              a.parrafos.map((parrafo, i) => (
                <p key={i} className={parrafo.secundario ? 'text-muted' : undefined}>
                  {parrafo.texto}
                </p>
              ))
            )}
          </div>
          <img
            src={a.imagen.src}
            srcSet={a.imagen.srcSet}
            sizes={a.imagen.sizes}
            width={a.imagen.ancho}
            height={a.imagen.alto}
            alt={a.imagen.alt}
            loading="lazy"
            decoding="async"
            fetchPriority="low"
            className={FOTO_ACCESIBLE}
          />
        </div>

        <ul className={LISTA_RECURSOS}>
          {a.tarjetas.map((tarjeta) => {
            const Icono = ICONOS[tarjeta.icono]
            return (
              <li key={tarjeta.titulo} className={RECURSO}>
                <span className={ICONO_TARJETA}>
                  <Icono />
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className={ROTULO_TARJETA}>{tarjeta.titulo}</h3>
                  <p className={TEXTO_TARJETA}>{tarjeta.texto}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </Seccion>
    </>
  )
}

// La página empieza con la foto del hero debajo del header (src/Raiz.jsx se lo pasa al Layout): con colores forzados
// en un tema claro el logo del header no se invierte sobre una foto (Logo.jsx, A11Y-08).
Visitas.sobreFoto = true
