import BloqueTextoFoto from '../components/BloqueTextoFoto.jsx'
import HeroPagina from '../components/HeroPagina.jsx'
import SeccionRecursos from '../components/SeccionRecursos.jsx'
import { educacion } from '../content.js'

// /educacion: la página de la diseñadora de después de la reunión (Figma, "Web ajustes reunión 1", 3766:2527 a 1440 y
// 3766:3205 a 402; 22/12/2026, RE1 y RE3 del desarrollador). La del tablero "Web" (2846:1561, 06/11/2026, IN1 a IN10) tenía
// "Recursos educativos" y la del 21/12/2026 (3722:3542, ED1) iba sin esa sección: ahora vuelve, con otro contenido. Va
// dentro de Layout (el header absolute encima de la foto, el <main>, el pie), con el relleno marcado en src/content.js
// ("RELLENO DEL TABLERO:", IN4):
// - El hero (HeroPagina.jsx, sin bajada): el h1 "Educación" sobre la foto de la restauradora (R-A del orquestador: la del
//   cuadro, los chicos, no alcanza y va en "Visitas Escolares", donde el cuadro pone a la paleontóloga; las fotos quedan
//   como estaban: desvío para la diseñadora).
// - "Visitas Escolares" (BloqueTextoFoto.jsx): el rótulo, el h2, los dos párrafos (el segundo en gris), la lista de
//   niveles, "Reservar turno" y la foto de los chicos de guardapolvo (R-B), lazy y con prioridad baja; la del hero es el
//   LCP. "Reservar turno" no tiene destino y va como texto con la flecha (RE3), hasta que el museo diga adónde lleva.
// - "Recursos / Propuesta pedagógica y talleres" (SeccionRecursos.jsx): la bajada y tres tarjetas, con el ícono en crema y
//   la acción como texto (IN2: sin destino en el archivo). En el <main> no hay ningún enlace ni botón. El id de su h2,
//   educacion-recursos, es el ancla que tuvo desde noviembre; la franja de la Home ya no lleva a ella (ED1).
// - Encabezados: el h1 del hero, un h2 por sección y un h3 por tarjeta.
// - No lee la base (server/paginas.js, cargarFija): sale igual con la base caída. La analítica: solo page_view (y
//   clic_entradas desde el menú: D14, IN8).

const { hero, escolares, recursos } = educacion

export default function Educacion() {
  return (
    <>
      <HeroPagina id="educacion-titulo" titulo={hero.titulo} imagen={hero.imagen} />
      <BloqueTextoFoto {...escolares} />
      <SeccionRecursos {...recursos} />
    </>
  )
}

// La página empieza con la foto del hero debajo del header (src/Raiz.jsx se lo pasa al Layout): con colores forzados
// en un tema claro el logo del header no se invierte sobre una foto (Logo.jsx, A11Y-08).
Educacion.sobreFoto = true
