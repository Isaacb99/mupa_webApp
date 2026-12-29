import BloqueTextoFoto from '../components/BloqueTextoFoto.jsx'
import HeroPagina from '../components/HeroPagina.jsx'
import { recorrer } from '../content.js'

// /recorrer-san-juan: "Qué hacer cerca del MuPa", la página nueva de la diseñadora (Figma, "Web ajustes reunión 1",
// 3768:687 a 1440 y 3768:1009 a 402; 22/12/2026, RE1, RE3 y RE4 del desarrollador). Va dentro de Layout (el header
// absolute encima de la foto, el <main>, el pie): acá, la página COMPLETA, como el cuadro, con el relleno marcado en
// src/content.js (recorrer, "RELLENO DEL TABLERO:"). Se arma como Circuitos, sin componentes propios:
// - El hero (HeroPagina.jsx con la bajada en 32/40, bajadaJusta, como el cuadro) sobre la proyección al aire libre frente
//   al museo (la foto del cuadro no alcanza). En los teléfonos la bajada también se ve (bajadaEnCelular), aunque el cuadro
//   de celular no la trae: es la única frase que explica la página (28/12/2026, pedido del desarrollador).
// - Un BloqueTextoFoto por lugar (recorrer.lugares, filas: IN3): Parque de Mayo, con la lista y "Conexión MuPa" (el
//   apartado), Centro Cívico, Teatro del Bicentenario y "Qué hacer en San Juan". El id de cada h2, recorrer-<slug>, es
//   también el ancla.
// - "Ver en el mapa", "Ver cartelera" y "Ver agenda oficial" no tienen destino en el archivo: van como texto con la flecha
//   (IN2), así que en el <main> no hay ningún enlace ni botón. Con url en la fila pasan a ser enlaces solos.
// - No está en el menú: va en el pie y en la 404 (RE4: navegacion.otras de src/content.js); el pie la marca con
//   aria-current y el header, ninguna sección.
// - Las fotos de los lugares, lazy y con prioridad baja (la misma en los cuatro, relleno: el alt, solo en el primero); la
//   del hero es el LCP.
// - Encabezados: el h1 del hero, un h2 por lugar y el h3 de "Conexión MuPa".
// - No lee la base (server/paginas.js, cargarFija): sale igual con la base caída. La analítica: solo page_view (y
//   clic_entradas desde el menú: D14).

const { hero, lugares } = recorrer

export default function RecorrerSanJuan() {
  return (
    <>
      <HeroPagina
        id="recorrer-san-juan-titulo"
        titulo={hero.titulo}
        bajada={hero.bajada}
        bajadaJusta
        bajadaEnCelular
        imagen={hero.imagen}
      />
      {lugares.map(({ slug, nombre, ...lugar }) => (
        <BloqueTextoFoto key={slug} id={'recorrer-' + slug} titulo={nombre} {...lugar} />
      ))}
    </>
  )
}

// La página empieza con la foto del hero debajo del header (src/Raiz.jsx se lo pasa al Layout): con colores forzados
// en un tema claro el logo del header no se invierte sobre una foto (Logo.jsx, A11Y-08).
RecorrerSanJuan.sobreFoto = true
