'use client'

// components/pantallas/RegistrarCobro.jsx — turno 2 · 04 y turno 8 · 01.
//
// LA PANTALLA MÁS USADA DEL SISTEMA, y la única que se opera de pie, con una mano
// y sol de frente. Es también la única del rediseño donde un número equivocado no
// es un número feo: es un cobro mal registrado.
//
// ── ES UNA HOJA INFERIOR, NO UNA PANTALLA COMPLETA ──────────────────────────
//
// Yo la había construido de pantalla completa, con su propia cabecera de cerrar y
// chips. Las dos láminas la dibujan como hoja sobre la ficha oscurecida al 42%,
// con el asa de 38×4 arriba: el préstamo se sigue viendo detrás, y eso importa
// porque el cobrador está mirando a quién le cobra mientras teclea.
//
// Por eso este archivo exporta DOS piezas y ninguna cabecera: el cuerpo y el pie.
// `HojaInferior` ya pone el asa, el título, el subtítulo, la X y la ranura de
// acción, con las mismas medidas de la lámina. Repetir la cabecera aquí daría dos
// títulos y dos X, que es exactamente lo que pasó en la ficha con la barra de
// acción duplicada.
//
// ── EL ORDEN, QUE ES LO QUE DE VERDAD CAMBIA ────────────────────────────────
//
// El pie de T02-04: «Hoy el modal abre con siete tipos de pago en una rejilla y la
// tabla de cuotas futuras arriba. Aquí primero el monto, luego a qué se aplica en
// tres opciones, y lo raro —recargo, descuento, abono por días— plegado.»
//
//   1 · MONTO, con anillo dorado. Es lo único que hay que teclear.
//   2 · Tres atajos: Cuota · Mitad · Todo.
//   3 · ¿A qué se aplica? Cuota · Capital · Interés.
//   4 · ¿Cómo te pagó? — T08-01, campo nuevo.
//   5 · Después de este pago. LO NUEVO: el saldo y el estado ANTES de confirmar.
//   6 · Lo raro, en un enlace.
//   7 · Confirmar $X, con el monto EN el botón, y el recibo por WhatsApp.
//
// ── T08-01 MANDA DONDE CHOCAN ───────────────────────────────────────────────
//
// Turno 8 es posterior al 2. Donde difieren gana la de 8: los atajos dicen «Cuota
// / Mitad / Todo» a secas, el monto va a 38px sin el caret dibujado —el caret de
// verdad lo pone el navegador—, el enlace de lo raro va DESPUÉS del resumen, y el
// interruptor dice «Enviar recibo al confirmar».
//
// ── LOS MEDIOS NO SON NEQUI Y DAVIPLATA ─────────────────────────────────────
//
// La lámina dibuja «Efectivo · Nequi · Daviplata · Banco», que es Colombia. En el
// modelo real `MetodoPago` es una lista POR ORGANIZACIÓN: cada negocio crea sus
// cuentas y les pone el nombre que quiere, y el sistema atiende 12 países. Así que
// las casillas se pintan con las cuentas REALES de la org —Efectivo siempre primero
// y por defecto, «el 90% de los casos» según el pie—. Con la lista fija de la
// lámina, un negocio de Perú vería dos cuentas que no tiene y ninguna de las suyas.
//
// El icono es el LOGO DE MARCA cuando la cuenta se llama como una que tenemos
// dibujada (Nequi, Daviplata, Bancolombia) y la inicial de color cuando no. Los
// dos caminos hacen falta: el logo porque se reconoce sin leer, y la inicial
// porque «Yape» o «Banco Bogotá» no tienen logo y con un icono genérico las
// cuatro casillas se verían iguales.

import { PlataformaIcon } from '@/components/ui/LogoPlataforma'
import DeslizarParaConfirmar from '@/components/cf/DeslizarParaConfirmar'
import { useRef } from 'react'
/* ⚠ «¿DEDO O RATÓN?» VIVE EN `lib/tactil.js`, no aquí. Estaba escrito en este
   fichero y privado, así que las otras pantallas de cobro no podían alcanzarlo
   y confirmaban el dinero de otra forma. */
import { useTactil } from '@/lib/tactil'
import { EnlaceProfe } from '@/components/tutoriales/PiezasProfe'
//
// ── LO QUE NO ESTÁ AQUÍ: «NO PAGÓ» ──────────────────────────────────────────
//
// La versión que yo tenía ofrecía «No pagó» como tercera opción de «qué pasó», con
// un argumento que sigue siendo bueno: si no cabe, el cobrador se salta al cliente
// y el dato se pierde. Pero no pertenece a esta hoja: aquí se entra desde la ficha,
// habiendo decidido ya que hay plata que registrar. «No pagó» es una respuesta del
// recorrido —cobrar hoy y modo ruta—, y ahí es donde tiene que estar.

const ORO = '#E7A400'

/* Etiqueta de sección. Se repite cuatro veces, y escribirla cuatro veces son
   cuatro sitios donde se desincroniza.

   ESTILO «MI CUENTA» (18 nov 2026). Eran 10px en mayúsculas —«¿CÓMO TE
   PAGÓ?»—; el dueño pidió llevar a los modales lo que hizo legible el índice de
   Configuración: cada pregunta escrita como se dice, a 15px. `suave` es para la
   de dentro de la tarjeta del monto, que va sobre la cifra y no compite con ella. */
function Rotulo({ children, suave = false }) {
  return (
    <span style={{
      fontSize: suave ? 13 : 15, fontWeight: 600, letterSpacing: suave ? 0 : '-.01em',
      color: suave ? 'var(--cf-ink-3)' : 'var(--cf-ink)', flex: 'none',
    }}>{children}</span>
  )
}

/* Una fila de opciones que se reparten el ancho a partes iguales. Los atajos de
   monto y el «¿a qué se aplica?» son la misma pieza con dos alturas y dos formas
   de marcar el activo, y la diferencia no es decorativa:

   · los atajos marcan en DORADO SUAVE (`--cf-gold-tint`, borde al 35%), porque son
     una ayuda para escribir;
   · «¿a qué se aplica?» marca en NEGRO, porque sí es una decisión y cambia dónde
     entra la plata. */
function Opciones({ opciones = [], activo, onElegir, alto = 40, marca = 'oro', fmt = null }) {
  /* «¿A QUÉ SE APLICA?» ES UN SOLO CONTROL (18 nov 2026): una pista gris con el
     elegido en negro, no tres cajas sueltas. Con tres cajas al lado de los
     atajos se leían dos filas de «Cuota» —la de dorado y la de negro— y el dueño
     las veía como la misma pregunta repetida. */
  const segmentado = marca === 'negro'
  return (
    <div style={{
      display: 'flex', gap: segmentado ? 4 : 8, flex: 'none',
      ...(segmentado ? { padding: 4, borderRadius: 16, background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' } : {}),
    }}>
      {opciones.map((o) => {
        const on = o.id === activo
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onElegir?.(o)}
            aria-pressed={on}
            style={{
              flex: 1, minWidth: 0, minHeight: segmentado ? alto - 8 : alto, borderRadius: segmentado ? 12 : 14, cursor: 'pointer',
              display: 'inline-flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
              font: 'inherit', fontSize: segmentado ? 14 : 13, fontWeight: on ? 700 : 600,
              /* A dos renglones si no cabe: a 412 px «Todo lo que debe» salía
                 cortado por los dos lados (el `ellipsis` no funciona en un
                 `inline-flex`). Cabe en los 40 px de alto. */
              whiteSpace: 'normal', lineHeight: 1.15, textAlign: 'center', padding: '0 6px',
              // `--cf-surface` es el `#F4F4F1` de la lámina. Mi primera versión puso
              // `--cf-bg`, que NO EXISTE: el CSS lo resuelve a nada y queda el color
              // heredado sobre negro. Una variable inventada no falla en ningún sitio.
              ...(segmentado
                ? on
                  ? { background: 'var(--cf-ink)', color: 'var(--cf-surface)', border: 'none', boxShadow: '0 1px 3px rgba(20,20,28,.18)' }
                  : { background: 'none', color: 'var(--cf-ink-2)', border: 'none' }
                : on
                  ? {
                      // ⚠ `--cf-gold-dark`, NO `--cf-gold-ink`.
                      // `gold-ink` es marrón oscuro (#3A2900) y NO tiene variante
                      // oscura: sirve sobre dorado SÓLIDO. Pero el fondo de aquí
                      // es `gold-tint`, que en tema oscuro es un dorado al 14%
                      // sobre carbón — o sea, oscuro. Marrón sobre oscuro no se
                      // lee: el dueño mandó la captura con «Cuota» casi
                      // invisible. `gold-dark` sí se aclara en oscuro (#F5B824).
                      background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)',
                      border: `1px solid color-mix(in srgb, ${ORO} 35%, transparent)`,
                    }
                  : { background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }),
            }}
          >
            <span>{o.etiqueta}</span>
            {/* LA CIFRA DEBAJO DEL ATAJO, si el atajo la trae y no la dice ya
                («Interés del mes $50.000» la lleva escrita). Con «Cuota» a secas
                había que subir la vista al número para saber qué ponía. */}
            {fmt && Number(o.monto) > 0 && !/\d/.test(String(o.etiqueta)) && (
              <span className="cf-num" style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-.02em' }}>{fmt(o.monto)}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* El icono de billete. Efectivo es el único medio con icono propio: no es una
   cuenta, así que no tiene inicial que lo represente. */
function IconoEfectivo({ activo }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
         stroke={activo ? 'var(--cf-gold-dark)' : 'var(--cf-ink-2)'}
         strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  )
}

/* Una casilla de medio: icono arriba, nombre abajo, y el elegido con el mismo
   anillo dorado que el campo de monto.

   EL LOGO DE MARCA cuando existe (Nequi, Daviplata, Bancolombia), y la inicial
   de color cuando no. La lámina T08-01 dibuja círculos con letra —«N», «D»—
   porque son cuentas de mentira; con las de verdad el cobrador reconoce el logo
   antes de leer, que es el punto de una fila que se opera de pie y con prisa.
   El respaldo NO se quita: «Yape» o «Banco Bogotá» no tienen logo dibujado y
   con un icono genérico las cuatro casillas se verían iguales. */
function Medio({ nombre, inicial, color, plataforma, efectivo, activo, onClick }) {
  const logo = plataforma ? <PlataformaIcon plataforma={plataforma} size={22} /> : null
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      /* EN DOS COLUMNAS, el logo al lado del nombre (18 nov 2026). En cuatro
         casillas de 62px «Bancolombia» salía «Bancolom-bia» partida por el
         guion: una cuenta que el cobrador lee mal es plata en la cuenta
         equivocada. A dos columnas caben enteros hasta «Banco de Bogotá». */
      style={{
        minWidth: 0, display: 'flex', flexDirection: 'row',
        alignItems: 'center', gap: 10, padding: '0 14px', minHeight: 52, borderRadius: 14,
        cursor: 'pointer', font: 'inherit', background: 'var(--cf-card)',
        border: activo ? `1.5px solid ${ORO}` : '1px solid var(--cf-border)',
        boxShadow: activo ? '0 0 0 3px rgba(231,164,0,.13)' : 'none',
      }}
    >
      {efectivo ? <IconoEfectivo activo={activo} /> : logo || (
        <span aria-hidden style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 22, height: 22, borderRadius: 999, flex: 'none',
          background: color || 'var(--cf-ink-3)', color: '#FFF',
          fontSize: 11, fontWeight: 700,
        }}>{inicial}</span>
      )}
      {/* EL NOMBRE CABE ENTERO, aunque sea en dos líneas. Con una sola línea y
          elipsis, «Bancolombia» salía «Bancolo…» —lo vi en la captura— y ahí el
          cobrador no lo distingue de «Banco Bogotá». Los nombres de la lámina son
          cortos porque son de mentira; las cuentas de verdad las nombra cada negocio
          y no caben en 62px. */}
      {/* Parte por PALABRAS, no por letras. Con `break-word` a secas
          «Bancolombia» —que es una sola palabra— salía cortada en «Bancolomb /
          ia», que se lee peor que las dos cosas que este comentario evitaba. Con
          el logo encima ya no hace falta romperla: si no cabe, se encoge. */}
      <span style={{
        fontSize: 15, fontWeight: activo ? 700 : 600, lineHeight: 1.2, flex: 1, minWidth: 0,
        // `gold-dark`, no `gold-ink`: la tarjeta del medio de pago es CLARA en
        // tema claro y OSCURA en oscuro, así que el marrón fijo desaparecía.
        // «Efectivo» salía negro sobre negro en la captura del dueño.
        color: activo ? 'var(--cf-gold-dark)' : 'var(--cf-ink-2)',
        textAlign: 'left', overflowWrap: 'break-word', hyphens: 'none',
      }}>{nombre}</span>
    </button>
  )
}

/**
 * El CUERPO de la hoja. Va como `children` de `HojaInferior`, que ya pone el
 * relleno lateral de 22 y el hueco entre bloques.
 */
export default function RegistrarCobro({
  monto = '', moneda = '$', onMonto,
  /* `notaCuota` = { texto, tono: 'parcial' | 'extra' } cuando el monto NO es la
     cuota justa. La compone quien monta la hoja con la misma regla que guarda
     el servidor (lib/dinero/cuota-de-referencia.js). Soporte del 12 oct 2026:
     $200.000 de una cuota de $450.000 se confirmaba sin que nada lo dijera. */
  notaCuota = null,
  atajos = [], atajoActivo, onAtajo,
  aplicaciones = [], aplicacion, onAplicacion,
  // `explicacion` = { titulo, texto, cifra: { etiqueta, valor } | null }. La
  // compone quien monta la hoja: aquí no se sabe qué hace cada tipo de pago.
  explicacion = null,
  /* Va PEGADO a la explicación, no como un campo suelto más abajo: es una
     consecuencia de lo que acaba de leer —«le compra tiempo»— y separarlo lo
     convertiría en un interruptor que nadie relaciona con nada. Lo compone
     quien monta la hoja; aquí no se sabe qué significa aplazar en este modo. */
  extraExplicacion = null,
  medios = [], medio, onMedio,
  despues = [],
  // La nota solo se pinta si le dan `onNota`: en un pago normal no va.
  nota = '', onNota,
  onLoRaro, textoLoRaro = 'Recargo, descuento y abono por días',
  /* Un aviso que NO es del pago sino del teléfono (hoy: «se guardará sin
     ubicación»). Va abajo, donde no compite con el monto. Lo compone quien monta
     la hoja; aquí no se sabe qué puede fallarle al aparato. */
  aviso = null,
  /* La nota del préstamo (15 nov 2026): lo que se pactó —«paga los 20»—. Va
     ARRIBA, antes del monto: es lo que hay que leer antes de cobrar. Es otra
     cosa que `nota`, que es la del pago que se está registrando. */
  notaPrestamo = null,
  /* Cómo se escribe una cifra, para poner la de cada atajo debajo de su nombre
     («Cuota $81.000»). Sin ella los atajos salen como antes, solo el nombre. */
  fmtAtajo = null,
}) {
  const campoMonto = useRef(null)
  /* El lápiz pone el cursor en el número y lo deja seleccionado: «a la gente no
     se le hace fácil saber que picando el número puede cambiar la cuota». */
  const editarMonto = () => {
    const el = campoMonto.current
    if (!el) return
    el.focus()
    try { el.select() } catch {}
  }
  return (
    <>
      {notaPrestamo && (
        <div style={{
          flex: 'none', display: 'flex', gap: 8, alignItems: 'flex-start',
          background: 'var(--cf-fill)', border: '1px solid var(--cf-border)',
          borderRadius: 12, padding: '10px 12px', color: 'var(--cf-ink)',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
            strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none', marginTop: 2, color: 'var(--cf-ink-3)' }}>
            <path d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
            <path d="M19.5 7.125L16.862 4.487M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
          </svg>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.35, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{notaPrestamo}</p>
        </div>
      )}
      {/* Ayuda de video separada ARRIBA de la caja del monto (auditoría 26 dic 2026):
          antes vivía dentro del recuadro dorado encima del input y el 93,6 % de las
          aperturas (147/157) eran toques accidentales al intentar escribir el valor. */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', flex: 'none' }}>
        <EnlaceProfe id="prestamos-registrar-pago" junto="el título de la hoja" pregunta="¿Cómo se cobra?" />
      </div>
      {/* ── 1 · EL MONTO ───────────────────────────────────────────────────
          El anillo dorado va aquí y en ningún otro sitio de la hoja: es el único
          campo que hay que teclear, y en una pantalla que se opera de pie con sol
          de frente eso tiene que encontrarse sin buscarlo. */}
      <div style={{
        flex: 'none', background: 'var(--cf-card)', borderRadius: 'var(--cf-r-card)',
        border: `1.5px solid ${ORO}`, boxShadow: '0 0 0 3px rgba(231,164,0,.13)',
        padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 11,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Rotulo suave>Monto que recibiste</Rotulo>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
          <span style={{ fontSize: 23, fontWeight: 600, color: 'var(--cf-ink-3)', flex: 'none' }}>
            {moneda}
          </span>
          {/* `type=text` con `inputMode=decimal`: un `type=number` RECHAZA el
              separador decimal que no coincide con el locale del teléfono, y este
              sistema atiende 12 países. Ya pasó una vez.
              Y es CONTROLADO. La versión vieja usaba `defaultValue`, así que los
              atajos no podían escribir en él: tocar «Todo» no cambiaba nada. */}
          <input
            ref={campoMonto}
            value={monto}
            onChange={(e) => onMonto?.(e.target.value)}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Monto que recibiste"
            // `cf-campo-grande`: sin ella la regla de los 16px de iOS —que va con
            // `!important`— pisaba el 38 de aquí abajo y el monto salía más
            // pequeño que las cifras del resumen. Solo pasa por debajo de 1024px,
            // que es donde mira el dueño.
            className="cf-fig cf-campo-grande"
            style={{
              flex: 1, minWidth: 0, border: 0, background: 'none', padding: 0,
              outline: 'none', font: 'inherit',
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 38, fontWeight: 600, letterSpacing: '-.035em', lineHeight: 1,
              color: 'var(--cf-ink)',
            }}
          />
          <button type="button" onClick={editarMonto} aria-label="Cambiar el monto" style={{
            width: 40, height: 40, borderRadius: 12, flex: 'none', alignSelf: 'center', cursor: 'pointer',
            border: '1px solid var(--cf-border)', background: 'var(--cf-fill)', color: 'var(--cf-ink-2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M16.9 3.6a2 2 0 012.8 2.8L8.5 17.6 4 19l1.4-4.5L16.9 3.6z" /><path d="M14.5 6l3.5 3.5" />
            </svg>
          </button>
        </div>
        {notaCuota ? (
          <span role="status" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
            <span style={{
              fontSize: 13, fontWeight: 600, lineHeight: 1.4,
              color: notaCuota.tono === 'parcial' ? 'var(--cf-gold-dark)' : 'var(--cf-ink-2)',
            }}>{notaCuota.texto}</span>
            {/* Lo que se puede hacer con eso, cuando hay algo: «Cambiar a abono a
                capital» si paga de más (DETALLES-PRESTAMOS #34). */}
            {notaCuota.accion && (
              <button type="button" onClick={notaCuota.accion.onPulsar} style={{
                minHeight: 36, padding: '0 12px', borderRadius: 10, font: 'inherit',
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
                background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)',
              }}>{notaCuota.accion.texto}</button>
            )}
          </span>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>¿Te pagó otro valor? Toca el número y escríbelo.</span>
        )}
        {atajos.length > 0 && (
          <Opciones opciones={atajos} activo={atajoActivo} onElegir={onAtajo} alto={fmtAtajo ? 56 : 40} marca="oro" fmt={fmtAtajo} />
        )}
      </div>

      {/* ── 2 · ¿A QUÉ SE APLICA? ─────────────────────────────────────────
          Solo con más de una opción: en un préstamo de un solo pago no hay cuota
          contra la que aplicar, y un selector de una opción es una pregunta cuya
          respuesta ya se sabe. */}
      {aplicaciones.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Rotulo>¿A qué se aplica?</Rotulo>
            {/* Abono a capital o solo interés: el video de lo que está eligiendo. */}
            <EnlaceProfe
              id={aplicacion === 'intereses' ? 'prestamos-intereses' : 'prestamos-abono-capital'}
              junto={aplicacion === 'intereses' ? '«Interés» (en «¿A qué se aplica?»)' : '«Capital» (en «¿A qué se aplica?»)'}
              pregunta="¿Cuál elijo?"
            />
          </div>
          <Opciones opciones={aplicaciones} activo={aplicacion} onElegir={onAplicacion} alto={48} marca="negro" />
        </div>
      )}

      {/* ── 2b · QUÉ HACE LO QUE ACABAS DE ELEGIR ─────────────────────────
          Solo aparece fuera de «Cuota»: cobrar la cuota no necesita explicación,
          pero «Capital» e «Interés» mueven la plata a sitios distintos y antes eso
          solo se decía en el formulario viejo. Sin esta línea las tres opciones se
          ven iguales y la diferencia solo se descubre después de guardar. */}
      {explicacion && (
        <div style={{
          flex: 'none', background: 'var(--cf-fill)', border: '1px solid var(--cf-border)',
          borderRadius: 'var(--cf-r-card)', padding: '13px 15px',
          display: 'flex', flexDirection: 'column', gap: 5,
        }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--cf-ink)' }}>
            {explicacion.titulo}
          </span>
          <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-3)' }}>
            {explicacion.texto}
          </span>
          {explicacion.cifra && (
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginTop: 2 }}>
              <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>{explicacion.cifra.etiqueta}</span>
              <span className="cf-fig" style={{
                fontSize: 15, fontWeight: 600, letterSpacing: '-.02em', color: 'var(--cf-green-dark)',
              }}>{explicacion.cifra.valor}</span>
            </div>
          )}
          {extraExplicacion}
        </div>
      )}

      {aviso}

      {/* ── 3 · ¿CÓMO TE PAGÓ? (T08-01, campo nuevo) ─────────────────────── */}
      {medios.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 'none' }}>
          <Rotulo>¿Cómo te pagó?</Rotulo>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {medios.map((m) => (
              <Medio
                key={m.id}
                nombre={m.nombre}
                inicial={m.inicial}
                color={m.color}
                plataforma={m.plataforma}
                efectivo={m.efectivo}
                activo={m.id === medio}
                onClick={() => onMedio?.(m)}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── 4 · DESPUÉS DE ESTE PAGO ─────────────────────────────────────
          LO NUEVO de la pantalla: el saldo y el estado resultantes se ven ANTES de
          confirmar, no después de haber cobrado.

          Es una PROYECCIÓN, y los textos los compone `lib/adaptadores/pago.js`, que
          está probado por casos. Ninguna fila se enseña si su dato de partida no
          llegó: un «quedará al día» inventado es peor que no decir nada, porque es
          la línea que el cobrador lee para decidir si insiste o se va. */}
      {despues.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 'none' }}>
          <Rotulo>Después de este pago</Rotulo>
          {/* Filas a lo ancho con su filete, como el índice de Configuración. */}
          <div style={{
            background: 'var(--cf-card)', borderRadius: 'var(--cf-r-card)',
            border: '1px solid var(--cf-border)', overflow: 'hidden',
          }}>
          {despues.map((f, i) => (
            <div key={f.clave} style={{
              display: 'flex', flexDirection: 'column', gap: 3, flex: 'none',
              padding: '14px 16px', borderTop: i === 0 ? 0 : '1px solid var(--cf-border)',
            }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontSize: 15, color: 'var(--cf-ink-2)', flex: 'none' }}>{f.etiqueta}</span>
                <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, flex: 'none' }}>
                  {/* El antes TACHADO. Sin él, el dueño ve un número y no sabe si
                      mejoró ni cuánto. */}
                  {f.antes && (
                    <span className="cf-num" style={{
                      fontSize: 13, color: 'var(--cf-ink-4)', textDecoration: 'line-through',
                    }}>{f.antes}</span>
                  )}
                  <span
                    className={f.antes ? 'cf-fig' : undefined}
                    style={{
                      fontSize: f.antes ? 19 : 15,
                      fontWeight: f.antes ? 600 : 700,
                      letterSpacing: f.antes ? '-.02em' : undefined,
                      // El estado va en su color; el resto en tinta normal. El tono
                      // lo decide el adaptador por PLATA, no por días.
                      color: f.tono === 'mora' ? 'var(--cf-red-dark)'
                        : f.tono === 'atraso' ? 'var(--cf-gold-dark)'
                        : f.tono === 'aldia' ? 'var(--cf-green-dark)'
                        : 'var(--cf-ink)',
                    }}
                  >{f.valor}</span>
                </span>
              </div>
              {f.nota && (
                <span style={{ fontSize: 12, color: 'var(--cf-ink-3)', textAlign: 'right' }}>
                  {f.nota}
                </span>
              )}
            </div>
          ))}
          </div>
        </div>
      )}

      {/* ── 4b · LA NOTA, CUANDO EL TIPO LA PIDE ──────────────────────────
          En capital e interés el formulario viejo dejaba apuntar por qué, y eso
          queda en el historial. NO es obligatoria —solo lo es en recargo y
          descuento, que tienen su propia hoja—, así que va después del resumen y
          sin anillo: quien no la necesita no la ve como un paso más. */}
      {onNota && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 'none' }}>
          <Rotulo>Nota (opcional)</Rotulo>
          <input
            value={nota}
            onChange={(e) => onNota(e.target.value)}
            type="text"
            autoComplete="off"
            placeholder="Para qué fue este abono"
            aria-label="Nota"
            style={{
              height: 52, borderRadius: 14, padding: '0 16px', width: '100%',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
              outline: 'none', font: 'inherit', fontSize: 16, color: 'var(--cf-ink)',
            }}
          />
        </div>
      )}

      {/* ── 5 · LO RARO, EN UN ENLACE ────────────────────────────────────
          Recargo, descuento y abono por días. Hoy son tres de los siete tipos de
          una rejilla que abre POR DELANTE del monto; aquí van detrás de una línea,
          porque son el caso raro y quien los necesita los busca. */}
      {onLoRaro && (
        <button type="button" onClick={onLoRaro} style={{
          flex: 'none', alignSelf: 'flex-start', minHeight: 44, padding: '0 2px', border: 0,
          background: 'none', cursor: 'pointer', font: 'inherit',
          fontSize: 14, fontWeight: 700, color: 'var(--cf-gold-dark)', textAlign: 'left',
        }}>{textoLoRaro}</button>
      )}
    </>
  )
}

/**
 * El PIE de la hoja. Va en la ranura `accion` de `HojaInferior`, que ya pone el
 * fondo blanco, el filete de arriba y el relleno de la lámina.
 *
 * Se envuelve en columna porque esa ranura es `flex` en fila con hueco de 10: el
 * botón y la línea del recibo van uno debajo del otro.
 */
export function PieRegistrarCobro({
  textoConfirmar = 'Confirmar', onConfirmar, confirmando = false, deshabilitado = false, error,
  recibo = true, onRecibo, deslizar = false,
  // El monto formateado: con él, el número se arma mientras se desliza.
  cifra = null,
}) {
  const muerto = confirmando || deshabilitado
  const tactil = useTactil()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9, width: '100%' }}>
      {error && (
        <span role="alert" style={{ fontSize: 13, color: 'var(--cf-red-dark)', textAlign: 'center' }}>
          {error}
        </span>
      )}

      {/* En el teléfono se DESLIZA: el cobrador guarda con el pulgar y un toque de
          más no puede ser un pago. Con ratón no hay ese riesgo y arrastrar sería
          un estorbo, así que queda el botón. */}
      {deslizar && tactil ? (
        <DeslizarParaConfirmar
          texto={textoConfirmar}
          cifra={cifra}
          onConfirmar={() => onConfirmar?.()}
          confirmando={confirmando}
          deshabilitado={deshabilitado}
        />
      ) : (
      /* CON EL MONTO EN EL BOTÓN. «Confirmar» a secas obliga a subir a comprobar
          qué se escribió, y ésta es la pantalla que se opera con una mano. */
      <button type="button" onClick={onConfirmar} disabled={muerto} style={{
        height: 52, width: '100%', border: 'none', borderRadius: 14,
        background: ORO, color: 'var(--cf-gold-ink)', font: 'inherit',
        fontSize: 16, fontWeight: 700,
        cursor: muerto ? 'not-allowed' : 'pointer',
        opacity: muerto ? 0.55 : 1,
      }}>{confirmando ? 'Guardando…' : textoConfirmar}</button>
      )}

      {onRecibo && (
        <button type="button" onClick={() => onRecibo(!recibo)} aria-pressed={recibo} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          border: 0, background: 'none', cursor: 'pointer', font: 'inherit', padding: 0,
        }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="#25D366" style={{ flex: 'none' }}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--cf-ink-2)' }}>
            Enviar recibo al confirmar
          </span>
          {/* `--cf-green` y no el literal `#12A150`: esta fila va sobre fondo de
              tarjeta, así que el token resuelve bien en los dos temas. En un bloque
              permanentemente oscuro haría falta el `#2FBE6A` a mano, que es donde me
              he equivocado dos veces. */}
          <span aria-hidden style={{
            width: 36, height: 20, borderRadius: 999, flex: 'none', padding: 2,
            display: 'inline-flex', alignItems: 'center',
            justifyContent: recibo ? 'flex-end' : 'flex-start',
            background: recibo ? 'var(--cf-green)' : 'var(--cf-fill-2)',
            transition: 'background .15s',
          }}>
            <span style={{ width: 16, height: 16, borderRadius: 999, background: '#FFF' }} />
          </span>
        </button>
      )}
    </div>
  )
}
