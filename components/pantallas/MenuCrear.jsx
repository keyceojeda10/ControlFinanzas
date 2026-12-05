'use client'

import { Fragment } from 'react'
import { Icono as IconoDelSistema } from '@/components/armazon/iconos'
import { BotonMinutoProfe } from '@/components/tutoriales/PiezasProfe'

// components/pantallas/MenuCrear.jsx — turno 43·01, adenda 07 §4.
//
// ⚠️ ESTA ES LA IMPLEMENTACIÓN DE T43-01. NO HAY OTRA.
// El 30 jul 2026 se construyó un `MenuMas.jsx` contra la misma lámina sin
// comprobar que este archivo ya existía: mismos cuatro grupos, mismas cifras,
// mismos destinos en rejilla, mismo Lucas al pie. Se borró. Antes de construir
// una pantalla, buscar en `components/pantallas/` si ya está — los nombres no
// siempre coinciden con el número de lámina (aquí «Crear» y la lámina es «el
// menú del +»).
//
// El menú del +. Va sobre el BLOQUE OSCURO del sistema; el dorado a pantalla
// completa que tenía antes está revocado y explicado más abajo, junto a los
// colores.
//
// ⚠️ NO EXISTE EN ESCRITORIO. Ahí esa acción vive en el botón dorado de cada
// pantalla; un menú a pantalla completa en 1440 sería un salto en falso.
//
// TRES REGLAS:
//
//  1. LOS DESTINOS SE VEN DISTINTOS DE LAS ACCIONES. "Ir a" es rejilla de dos
//     columnas, filas más bajas y SIN FLECHA. Una acción hace algo; un destino
//     solo lleva. Si se ven iguales, el usuario los trata igual.
//  2. CADA OPCIÓN TRAE SU CIFRA. Con la cifra al lado el menú se vuelve panel y
//     el dueño decide sin entrar. Mismo criterio que la pantalla "Más".
//  3. LUCAS ES UNA TARJETA COMO LAS DEMÁS, no un objeto aparte: no es una
//     acción más, pero tampoco un parche pegado al pie.

/* ══ ⚠ EL DORADO A PANTALLA COMPLETA, REVOCADO ═══════════════════════════
 *
 * Aquí decía «LA ÚNICA PANTALLA DEL SISTEMA CON EL DORADO COMO SUPERFICIE», y
 * el dueño lo tumbó viéndolo en el teléfono: «el fondo del menú abierto me
 * parece bastante repelente ese color naranja».
 *
 * Y la regla ya estaba escrita en DESIGN.md, dos veces:
 *
 *   «El dorado #E7A400 se reserva a TRES COSAS: el monto principal de la
 *    pantalla, la acción primaria y el foco del campo activo. Nada más.»
 *   «Cuando una pantalla no tiene monto, no tiene nada dorado salvo su botón.»
 *
 * Este menú no tiene monto. La excepción se justificaba con «es el momento en
 * que la app pregunta», que es una razón de ánimo, no de sistema — y se pagaba
 * cara: la tabla de contraste de DESIGN.md existe casi entera por esta
 * pantalla, donde los dos textos más pequeños daban 2,61:1 y 2,98:1 y había que
 * ir subiendo alfas a mano hasta que pasaran.
 *
 * ── LO QUE VA EN SU LUGAR ──────────────────────────────────────────────────
 *
 * EL BLOQUE OSCURO, que es la superficie pesada que el sistema ya tiene: la
 * misma del panel de «Recaudado hoy» y la de la ficha del cliente. Sus valores
 * son literales y no tokens a propósito, igual que en `BloqueOscuro`: dentro
 * del bloque no manda el tema, manda que el fondo es negro.
 *
 * Tres cosas que se ganan y no son de gusto:
 *   · sobre una app clara, un plano casi negro se lee como UNA CAPA ENCIMA, que
 *     es lo que un menú a pantalla completa tiene que decir;
 *   · el dorado vuelve a ser acento —los iconos de lo que mueve plata y la X—
 *     en vez de ser el papel;
 *   · el contraste deja de depender de alfas medidos: todos los colores son
 *     opacos y el peor par queda en 5,02:1.
 */
const SUPERFICIE = '#15161A'
const TARJETA    = '#1E1F24'   // NO negro puro: el borde tiene que verse
/* La tarjeta y la hoja están a 1,10 de contraste entre sí —son dos oscuros—,
   así que sin el filete las tarjetas se funden con el fondo y las filas quedan
   flotando. Es la misma nota que lleva `BloqueOscuro`. */
const BORDE      = '1px solid rgba(255,255,255,.10)'
const LINEA      = '1px solid rgba(255,255,255,.09)'
const TEXTO      = '#F3F3F6'   // 14,85:1 sobre la tarjeta
const TEXTO_2    = '#A3A8B2'   //  6,89:1 · cifras al pie de cada fila
const ROTULO     = '#8A8E98'   //  5,02:1 · rótulos de grupo, 10px
const FLECHA     = '#6E727A'   //  3,41:1 · es un grafismo, mínimo 3:1
const CHIP_BG    = 'rgba(255,255,255,.07)'
const CHIP_FG    = '#A3A8B2'
const CHIP_ORO_BG = 'rgba(245,184,36,.14)'
const CHIP_ORO_FG = '#F5B824'

/* LOS ICONOS SON LOS DEL SISTEMA (`armazon/iconos.jsx`), no unos propios.
   Este menú dibujaba los suyos y por eso «La caja» era aquí una caja 3D, en «Más»
   un cajón y en la barra lateral una tarjeta; «Cobrar hoy» era un visto aquí y un
   reloj en el resto. El dueño, 20 sep 2026: «el cliente lo tiene en su memoria,
   busca por el icono». Lo que se HACE va por `accion`; a donde se VA, por `ruta`. */
const ICONOS = {
  pago: { accion: 'pago' }, qr: { accion: 'qr' }, prestar: { accion: 'prestar' }, cliente: { accion: 'clienteNuevo' },
  gasto: { ruta: '/gastos' }, cartera: { ruta: '/migrador' },
  cobrar: { ruta: '/cobros-hoy' }, caja: { ruta: '/caja' }, miplata: { ruta: '/capital' }, plan: { ruta: '/configuracion/plan' },
  lucas: { ruta: '/asistente' },
}

function Icono({ nombre, tam = 20 }) {
  return <IconoDelSistema {...ICONOS[nombre]} size={tam} grosor={1.8} />
}

function Rotulo({ children }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, letterSpacing: '.11em', textTransform: 'uppercase',
      color: ROTULO, padding: '0 4px', flex: 'none',
    }}>{children}</span>
  )
}

/* Una ACCIÓN: alta, ancho completo, con flecha. Hace algo. */
/* `video`: el id del video del profe de esta acción. El minuto va a la derecha
   con fondo propio (Adenda 6, C): tocar la fila hace la acción, tocar el
   minuto abre el video. Así se ve cómo crear un cliente SIN tener que entrar
   primero a crearlo (Carlos, 19 oct 2026). */
function Accion({ icono, nombre, cifra, destacada, alto = 56, primera, onClick, video }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', width: '100%', flex: 'none', borderTop: primera ? 0 : LINEA }}>
    <button type="button" onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 13, flex: 1, minWidth: 0,
      minHeight: destacada ? 62 : alto, padding: '0 15px', cursor: 'pointer', textAlign: 'left',
      background: 'none', border: 0,
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 37, minWidth: 37, height: 37, borderRadius: 12, flex: 'none',
        background: destacada ? CHIP_ORO_BG : CHIP_BG,
        color: destacada ? CHIP_ORO_FG : CHIP_FG,
      }}>
        <Icono nombre={icono} />
      </span>

      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{
          fontSize: 15, fontWeight: 600, color: TEXTO, lineHeight: 1.25,
        }}>{nombre}</span>
        {cifra && (
          <span className="cf-num" style={{ fontSize: 12, color: TEXTO_2, lineHeight: 1.35 }}>{cifra}</span>
        )}
      </span>

      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={FLECHA}
        strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
    {video && <BotonMinutoProfe id={video} oscuro style={{ marginRight: 9 }} />}
    </div>
  )
}

/* Un DESTINO: bajo, media columna, SIN FLECHA. Solo lleva. */
function Destino({ icono, nombre, cifra, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 calc(50% - 5px)', minWidth: 0,
      minHeight: 52, padding: '0 12px', cursor: 'pointer', textAlign: 'left',
      background: TARJETA, border: BORDE, borderRadius: 14,
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 30, minWidth: 30, height: 30, borderRadius: 9, flex: 'none',
        background: CHIP_BG, color: CHIP_FG,
      }}>
        <Icono nombre={icono} tam={17} />
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{
          fontSize: 14, fontWeight: 600, color: TEXTO, lineHeight: 1.2,
        }}>{nombre}</span>
        {cifra && (
          <span className="cf-num" style={{
            fontSize: 11, color: TEXTO_2, lineHeight: 1.3, marginTop: 1,
          }}>{cifra}</span>
        )}
      </span>
    </button>
  )
}

export default function MenuCrear({
  fecha, hora,
  cobrosPendientes, plataLista, cajaEstado, diasPlan,
  cobrosCorto, plataCorto,
  ejemploLucas = '¿cuánto recaudé esta semana?',
  onIr, onCerrar, onEscanear,
  // Qué se viene a hacer desde la pantalla en la que se está: 'crear' en
  // Clientes, 'sale' en Préstamos. El armazón es el único que sabe dónde
  // estamos, así que lo manda él.
  aqui = null,
  /* ── EL COBRADOR NO VE LO DEL DUEÑO (DETALLES-COBRADORES #11, 27 oct 2026) ──
     El menú no miraba el rol. Al cobrador le salían «Capital» («No tienes
     acceso a esta sección»), «Pasar mi cartera» (lo devolvía al Inicio sin
     decir nada) y «Mi plan», donde podía llegar a pagar o suscribir el plan
     del dueño. Las tres son del dueño. Lo que pide permiso (`puede`) se
     esconde sin él, como en el resto de la app: tocarlo para leer «No tienes
     permiso» no enseña nada. Sin estas props (la galería de /estilo) sale todo. */
  esCobrador = false,
  puede = {},
}) {
  const ir = (d) => () => onIr?.(d)
  const prestar = puede.prestar !== false
  const gasto = puede.gasto !== false
  const clienteNuevo = puede.clienteNuevo !== false

  // Agrupadas por lo que le pasa a la plata, no por tipo de objeto: el dueño
  // piensa «entra» o «sale», no «entidad Pago» o «entidad Gasto».
  const grupos = [
    {
      id: 'entra', rotulo: 'Entra plata',
      filas: <>
        {/* `/cobrar` NO EXISTE, y era 404. Un pago se registra desde el
            prestamo o desde la lista de hoy, asi que se va a la lista: ahi
            esta a quien hay que cobrarle, que es lo que se venia a hacer. */}
        <Accion icono="pago" nombre="Registrar un pago" cifra={cobrosPendientes} destacada primera onClick={ir('/cobros-hoy')} video="prestamos-registrar-pago" />
        {/* El escaner NO ES UNA RUTA, es un modal. `/qr` daba 404. */}
        <Accion icono="qr" nombre="Escanear un QR" onClick={onEscanear} />
      </>,
    },
    {
      id: 'sale', rotulo: 'Sale plata',
      filas: (prestar || gasto) && <>
        {prestar && <Accion icono="prestar" nombre="Prestarle a alguien" cifra={plataLista} destacada primera onClick={ir('/prestamos/nuevo')} video="prestamos-crear" />}
        {/* `/gastos/nuevo` tampoco existe: el gasto se anota en una hoja
            dentro de /gastos. */}
        {gasto && <Accion icono="gasto" nombre="Anotar un gasto" primera={!prestar} onClick={ir('/gastos?anotar=1')} video="caja-gastos" />}
      </>,
    },
    {
      id: 'crear', rotulo: 'Crear',
      filas: (clienteNuevo || !esCobrador) && <>
        {clienteNuevo && <Accion icono="cliente" nombre="Un cliente nuevo" alto={54} primera onClick={ir('/clientes/nuevo')} video="clientes-crear-cliente" />}
        {/* ── ⚠ PASAR LA CARTERA, AQUÍ Y NO SOLO EN «MÁS» ──────────────────
            Estaba únicamente en «Más herramientas», entre otras once entradas.
            Y es la acción que decide si el prestamista se queda: el 73 % se
            atasca en cinco clientes o menos, y quien no pasa su cuaderno no
            llega a usar nada de lo demás.

            Va en «Crear» y no en «Ir a» porque eso es lo que hace: crea
            clientes, solo que de treinta en treinta. Una sola entrada y no dos
            —foto y Excel— porque el migrador ya pregunta por cuál entras: dos
            aquí serían dos decisiones antes de empezar. */}
        {!esCobrador && (
          <Accion icono="cartera" nombre="Pasar mi cartera"
            cifra="De una foto, del cuaderno o de un Excel"
            alto={54} primera={!clienteNuevo} onClick={ir('/migrador')} video="cartera-cuaderno" />
        )}
      </>,
    },
  ].filter((g) => g.filas)

  // El grupo de la pantalla en la que se esta, primero. `aqui` lo manda el
  // armazon, que es el unico que sabe donde estamos.
  const GRUPOS = aqui
    ? [...grupos.filter((g) => g.id === aqui), ...grupos.filter((g) => g.id !== aqui)]
    : grupos

  return (
    <div style={{
      position: 'absolute', inset: 0, background: SUPERFICIE, color: TEXTO,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>
      {/* Cada bloque sube 10px al abrir, uno detrás de otro: el menú «llega» en
          vez de aparecer de golpe. Solo `transform` y `opacity`, y nada si el
          teléfono pide menos movimiento. El contenido es visible sin animación:
          si no corre, no se queda nada escondido. */}
      <style>{`
        @keyframes cf-menu-sube { from { opacity: 0; transform: translate3d(0, 10px, 0) } to { opacity: 1; transform: none } }
        .cf-menu-sube { animation: cf-menu-sube .38s cubic-bezier(.16,1,.3,1) backwards; }
        @media (prefers-reduced-motion: reduce) { .cf-menu-sube { animation: none; } }
      `}</style>
      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto',
        display: 'flex', flexDirection: 'column', gap: 9,
        padding: '22px 16px 100px',
      }}>
        <span style={{
          fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 24, fontWeight: 600,
          letterSpacing: '-.02em', color: TEXTO, padding: '0 4px', flex: 'none',
        }}>¿Qué vas a hacer?</span>
        <span className="cf-num" style={{ fontSize: 12, color: TEXTO_2, padding: '0 4px', marginTop: -5, flex: 'none' }}>
          {/* Sin fecha ni hora NO se pinta el separador: quedaba un «·»
              suelto bajo el título, que parece un fallo de render. */}
          {[fecha, hora].filter(Boolean).join(' · ')}
        </span>

        {/* ── LUCAS, ARRIBA Y CON FORMA DE «PREGÚNTAME» ──
            Estaba al PIE, debajo de cuatro grupos: había que desplazar para
            verlo. El dueño, 20 sep 2026: «la opción de Lucas solamente se
            encuentra en el menú FAB y está hasta abajo… no creo que se vea tan
            relevante como realmente puede llegar a ser… yo creo que la gente ni
            siquiera lo está usando». Ahora es lo primero, y tiene forma de barra
            de pregunta —no de una fila más— porque es OTRA manera de usar la
            app: en vez de buscar el botón, se pide. Los grupos de debajo no se
            mueven: salen en los tutoriales. */}
        {/* `/lucas` era 404: la ruta se llama `/asistente`. */}
        <button type="button" onClick={ir('/asistente')} className="cf-menu-sube" style={{
          display: 'flex', alignItems: 'center', gap: 12, width: '100%', flex: 'none', marginTop: 8,
          minHeight: 60, padding: '0 8px 0 12px', cursor: 'pointer', textAlign: 'left',
          background: 'rgba(245,184,36,.09)', border: '1px solid rgba(245,184,36,.34)', borderRadius: 999,
        }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 38, minWidth: 38, height: 38, borderRadius: 999, flex: 'none',
            // Claro con «la voz» oscura y su barra dorada: sobre el dorado se perdía (spec 2026-12-05).
            background: '#F3F3F6', color: '#15161A',
          }}>
            <Icono nombre="lucas" tam={19} />
          </span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: TEXTO, lineHeight: 1.25 }}>Pregúntale a Lucas</span>
            <span style={{ fontSize: 12.5, color: TEXTO_2, lineHeight: 1.3 }}>«{ejemploLucas}»</span>
          </span>
          <span aria-hidden="true" style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 40, minWidth: 40, height: 40, borderRadius: 999, flex: 'none', color: CHIP_ORO_FG,
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
          </span>
        </button>

        {/* ── LO QUE SE VIENE A HACER DESDE ESTA PANTALLA, ARRIBA ──
            El menu era siempre el mismo, en el mismo orden. Desde «Clientes» se
            pulsaba el + y lo primero era «Registrar un pago»: «Un cliente
            nuevo» quedaba en el TERCER grupo, cuarta fila. Desde una pantalla
            que se llama Clientes, eso no es encontrar el boton de crear
            cliente — el usuario dijo, con razon, que no lo veia.

            Ahora el grupo que corresponde a la pantalla sube al principio. El
            resto no se mueve ni se quita: sigue estando todo, y quien ya sabia
            donde buscarlo lo encuentra igual, solo que un poco mas abajo. */}
        {GRUPOS.map((g, n) => (
          <Fragment key={g.id}>
            <span style={{ height: 5, flex: 'none' }} />
            <Rotulo>{g.rotulo}</Rotulo>
            <div className="cf-menu-sube" style={{
              background: TARJETA, border: BORDE, borderRadius: 18, overflow: 'hidden', flex: 'none',
              animationDelay: `${60 + n * 45}ms`,
            }}>
              {g.filas}
            </div>
          </Fragment>
        ))}

        <span style={{ height: 5, flex: 'none' }} />
        <Rotulo>Ir a</Rotulo>
        <div className="cf-menu-sube" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: 'none', animationDelay: '200ms' }}>
          <Destino icono="cobrar"  nombre="Cobrar hoy" cifra={cobrosCorto} onClick={ir('/cobros-hoy')} />
          <Destino icono="caja"    nombre="La caja"    cifra={cajaEstado} onClick={ir('/caja')} />
          {!esCobrador && <Destino icono="miplata" nombre="Capital"    cifra={plataCorto} onClick={ir('/capital')} />}
          {/* Era `/plan` — 404. La pantalla vive bajo configuracion. */}
          {!esCobrador && <Destino icono="plan"    nombre="Mi plan"    cifra={diasPlan} onClick={ir('/configuracion/plan')} />}
        </div>

      </div>

      {/* El FAB se convierte en el botón de cerrar, EN EL MISMO SITIO. El pulgar
          ya está ahí: mover el objetivo sería castigar al que abrió el menú. */}
      <button type="button" onClick={onCerrar} aria-label="Cerrar" style={{
        // MISMAS COORDENADAS QUE LA PASTILLA, y por eso salen de los tokens y no
        // de un 22 escrito a mano: estaba a 22/22 y la pastilla a 16/18, asi que
        // el boton SE MOVIA SEIS PIXELES bajo el dedo al abrir el menu. El
        // comentario de aqui abajo decia «EN EL MISMO SITIO» y no lo estaba.
        position: 'absolute',
        right: 'var(--cf-nav-side)',
        bottom: 'calc(var(--cf-nav-inset) + env(safe-area-inset-bottom, 0px))',
        width: 62, height: 62, aspectRatio: '1', borderRadius: 999,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        /* ⚠ ERA `#15161A` CON LA X DORADA, y esa es exactamente la superficie
           que ahora tiene la hoja: el botón desaparecía. Sube un escalón y se
           le pone filete, que es como se separan dos oscuros en este sistema.
           La sombra deja de ser marrón (venía del fondo dorado). */
        background: '#26282F', border: '1px solid rgba(255,255,255,.16)',
        cursor: 'pointer',
        boxShadow: '0 6px 20px rgba(0,0,0,.45)',
        transform: 'translateZ(0)',   // GPU Mali: el radio rompe el rasterizado sin esto
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5B824"
          strokeWidth="2.6" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  )
}
