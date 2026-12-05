'use client'

import { EnlaceProfe } from '@/components/tutoriales/PiezasProfe'
import MarcaLucas from '@/components/lucas/MarcaLucas'

// components/pantallas/TraerCartera.jsx — T22-00 «Trae tus préstamos y empezamos».
//
// ══ LA PANTALLA QUE DECIDE SI UN CLIENTE PAGA ══════════════════════════════
//
// Medido sobre la base real: los clientes cargados predicen el pago. Con 0
// clientes cargados la conversión es 0%; entre 51 y 150, el 74%. Y el 75% de las
// organizaciones se quedan atascadas en 5 clientes o menos.
//
// O sea: esta pantalla no es el paso previo al producto, ES el producto. Todo lo
// que se rediseñó antes —el panel, las rutas, los cobros— solo empieza a existir
// cuando esta pantalla se completa.
//
// ══ POR QUÉ TRES CAMINOS Y NO UNO ══════════════════════════════════════════
//
// Quien llega tiene su cartera en una libreta, en un Excel, o en la cabeza. Un
// único «crea tu primer cliente» obliga a los dos primeros a teclear cuarenta
// préstamos a mano, y ahí es donde se abandona.
//
// ⚠ ESTE PÁRRAFO DECÍA LO CONTRARIO DE LO QUE HACE LA PANTALLA. Describía el
// orden viejo —la foto primera y dorada— y se quedó sin actualizar cuando el
// dueño lo corrigió. El orden real, y el porqué con las cifras, está escrito
// junto a cada tarjeta más abajo: escribir el primero, luego la foto, luego el
// Excel. «Empezar de cero» ya no va última.
//
// ══ Y LA COLUMNA DERECHA NO ES DECORACIÓN ══════════════════════════════════
//
// «Cuando termines vas a ver» enseña el panel que va a tener, con las cifras en
// gris y a cero. Es lo que convierte «sube tu cartera» en una razón: se ve para
// qué sirve el trabajo que se está pidiendo.

const CARBON = '#15161A'

function Tarjeta({ children, destacada = false, style }) {
  return (
    <div style={{
      background: 'var(--cf-card)',
      border: destacada ? '1.5px solid var(--cf-gold)' : '1px solid var(--cf-border)',
      borderRadius: 'var(--cf-r-card)',
      padding: destacada ? '22px 24px' : '18px 20px',
      flex: 'none',
      ...style,
    }}>{children}</div>
  )
}

function Paso({ hecho, actual, texto }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 'none' }}>
      <span aria-hidden style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 24, height: 24, minWidth: 24, borderRadius: 999, flex: 'none',
        background: hecho ? 'var(--cf-gold)' : 'transparent',
        border: hecho ? 'none' : `2px solid ${actual ? 'var(--cf-gold)' : 'var(--cf-border-strong)'}`,
      }}>
        {hecho && (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--cf-gold-ink)"
            strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 13l4 4L19 7" />
          </svg>
        )}
      </span>
      <span style={{
        fontSize: 14.5,
        fontWeight: actual ? 700 : 600,
        color: hecho || actual ? 'var(--cf-ink)' : 'var(--cf-ink-4)',
      }}>{texto}</span>
    </div>
  )
}

export default function TraerCartera({
  nombre,
  onFoto, onWhatsApp, onExcel, onCero, onEscribirnos,
  // Dictarle el cuaderno a Lucas (Carlos, 5 dic 2026). Sin él, la tarjeta no sale.
  onLucas,
  // Volver al asistente del principio: solo en el Inicio, para quien salió de
  // él (por error o para mirar) sin cargar a nadie.
  onAsistente,
  // Lo que ya está hecho. Se pinta con lo que la app sabe, no con una lista fija:
  // quien llegó aquí ya creó la cuenta, y decirle que le falta es mentir.
  pasos = [],
  moneda = '$',
  // «Sin costo el primer mes» es una promesa comercial: solo se pinta si quien
  // monta la pantalla la pasa. Inventarla aquí sería comprometer al negocio.
  ayudaTexto,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ flex: 'none' }}>
        {nombre && (
          <span style={{
            display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '.09em',
            textTransform: 'uppercase', color: 'var(--cf-ink-3)',
          }}>Bienvenida, {nombre}</span>
        )}
        <h1 className="text-[26px] lg:text-[36px]" style={{
          fontFamily: 'var(--font-space-grotesk), system-ui',
          fontWeight: 600, letterSpacing: '-.025em', lineHeight: 1.1,
          color: 'var(--cf-ink)', margin: '4px 0 0',
        }}>Trae tus préstamos y empezamos</h1>
        {/* LA RAZON, no la instruccion. «Sube tu cartera» es una orden; esto
            dice por que, y da el criterio para elegir camino. */}
        <p className="text-[14px] lg:text-[16px]" style={{
          color: 'var(--cf-ink-2)', margin: '10px 0 0', maxWidth: '62ch', lineHeight: 1.55,
        }}>
          Escoge por dónde empezar. Lo que subas se guarda: puedes volver cuando quieras.
        </p>
      </div>

      {/* ⚠ UNA COLUMNA SIEMPRE (4 dic 2026). Con `lg:grid-cols-[1fr_360px]` y el
          asistente de ~510 px de ancho en PC, a las opciones les quedaban
          ~130 px: «Escribe tu primer cliente» partido en cuatro renglones. El
          breakpoint mira la ventana, no la caja donde se pinta. */}
      <div className="flex flex-col gap-3 lg:gap-5">
        <div className="flex flex-col gap-3">
          {/* ── ESCRIBIRLOS, PRIMERA Y LA ÚNICA DORADA ──────────────────────
              Aquí estaba la foto, con el rótulo «lo más rápido» y el único botón
              dorado, y «empezar de cero» iba de última con un texto que sonaba a
              rendirse: «voy metiendo los préstamos uno por uno».

              El dueño lo corrigió: «la opción recomendada por defecto debería
              ser manual». Y los datos le dan la razón — medido en producción:

                  clientes creados de a poco   5.026  (97%)
                  en ráfaga de 5+ por minuto     152  (3%)

              De los 78 negocios que llegaron a 10 clientes, NINGUNO cargó
              mayoritariamente en bloque. Estábamos recomendando de primeras la
              vía que usa el 3%, y a quien la rechazaba lo mandábamos a una
              opción redactada como si fuera darse por vencido. */}
          <Tarjeta destacada>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="text-[19px] lg:text-[21px]" style={{
                fontFamily: 'var(--font-space-grotesk), system-ui',
                fontWeight: 600, letterSpacing: '-.02em', color: 'var(--cf-ink)',
              }}>Escribe tu primer cliente</span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px',
                borderRadius: 999, background: 'var(--cf-gold-tint)',
                fontSize: 10, fontWeight: 700, letterSpacing: '.06em',
                textTransform: 'uppercase', color: 'var(--cf-gold-text)',
              }}>Recomendado</span>
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--cf-ink-2)', margin: '10px 0 0' }}>
              Nombre, teléfono y cuánto le prestaste. Empieza con los de esta semana;
              el resto entra a medida que cobras.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 16 }}>
              <button type="button" onClick={onCero} style={{
                height: 48, padding: '0 22px', borderRadius: 14, border: 0, cursor: 'pointer',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                font: 'inherit', fontSize: 15.5, fontWeight: 700,
              }}>Crear el primero</button>
            </div>
          </Tarjeta>

          {/* ── DÍCTASELO A LUCAS (Carlos, 5 dic 2026) ─────────────────────────
              Un camino MÁS, no en lugar de «Escribe tu primer cliente»: ese sigue
              siendo el recomendado (el 60 % de los que escogen camino van por ahí
              y es el que lleva al primer préstamo). Aquí el formulario lo llena
              Lucas: se le dice o se le escribe el préstamo como está en la
              libreta, él pregunta lo que falte (el modo de interés, el plazo) y
              deja cada uno en su tarjeta para confirmar. */}
          {onLucas && (
            <Tarjeta>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <span aria-hidden="true" style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, background: '#15161A', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MarcaLucas tam={20} sobreOscuro />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <p style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--cf-ink)', margin: 0 }}>Díctaselo a Lucas</p>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px',
                      borderRadius: 999, background: 'var(--cf-gold-tint)',
                      fontSize: 10, fontWeight: 700, letterSpacing: '.06em',
                      textTransform: 'uppercase', color: 'var(--cf-gold-dark)',
                    }}>Nuevo</span>
                  </div>
                  <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--cf-ink-3)', margin: '3px 0 0' }}>
                    Díctale tus préstamos como están en la libreta. Él pregunta lo que falte y tú confirmas.
                  </p>
                </div>
                <button type="button" onClick={onLucas} style={{
                  height: 44, padding: '0 18px', borderRadius: 13, flex: 'none', cursor: 'pointer',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  font: 'inherit', fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)',
                }}>Hablarle</button>
              </div>
            </Tarjeta>
          )}

          {/* ── LA FOTO: SIGUE SIENDO LO MÁS VISTOSO, Y VA MARCADA ───────────
              «Trata de destacar un poco más la opción de imagen, porque es algo
              novedoso, pero ojo, que la opción recomendada debería ser la
              manual». Son dos jerarquías distintas: el oro marca lo que se
              recomienda, la pastilla marca lo que es nuevo. A quien tiene la
              libreta llena de verdad le sigue ahorrando la tarde. */}
          <Tarjeta>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <p style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--cf-ink)', margin: 0 }}>
                    Tómale foto a tu libreta
                  </p>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px',
                    borderRadius: 999, background: 'var(--cf-gold-tint)',
                    fontSize: 10, fontWeight: 700, letterSpacing: '.06em',
                    textTransform: 'uppercase', color: 'var(--cf-gold-dark)',
                  }}>Nuevo</span>
                </div>
                <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--cf-ink-3)', margin: '3px 0 0' }}>
                  La IA lee los datos. Si tienes 40 préstamos en una libreta, unos 20 minutos.
                </p>
                {/* El video de esta opción, con la pregunta de quien duda (Adenda 6, B). */}
                <EnlaceProfe id="cartera-cuaderno" junto="«Subir fotos», en «Tómale foto a tu libreta»" pregunta="¿Cómo se hace?" style={{ margin: '0 0 -10px -8px' }} />
                {onWhatsApp && (
                  <button type="button" onClick={onWhatsApp} style={{
                    background: 'none', border: 0, padding: 0, marginTop: 8, cursor: 'pointer',
                    font: 'inherit', fontSize: 13, fontWeight: 700, color: 'var(--cf-gold-dark)',
                  }}>Mandarlas desde el teléfono</button>
                )}
              </div>
              <button type="button" onClick={onFoto} style={{
                height: 44, padding: '0 18px', borderRadius: 13, flex: 'none', cursor: 'pointer',
                background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                font: 'inherit', fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)',
              }}>Subir fotos</button>
            </div>
          </Tarjeta>

          {[
            { id: 'excel', titulo: 'Ya lo tengo en Excel', ayuda: 'Sube tu archivo y emparejamos las columnas contigo.', accion: 'Subir archivo', on: onExcel },
          ].filter((o) => o.on).map((o) => (
            <Tarjeta key={o.id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--cf-ink)', margin: 0 }}>{o.titulo}</p>
                  <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--cf-ink-3)', margin: '3px 0 0' }}>{o.ayuda}</p>
                  {o.id === 'excel' && (
                    <EnlaceProfe id="cartera-excel" junto="«Subir archivo», en «Ya lo tengo en Excel»" pregunta="¿Cómo se hace?" style={{ margin: '0 0 -10px -8px' }} />
                  )}
                </div>
                <button type="button" onClick={o.on} style={{
                  height: 44, padding: '0 18px', borderRadius: 13, flex: 'none', cursor: 'pointer',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  font: 'inherit', fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)',
                }}>{o.accion}</button>
              </div>
            </Tarjeta>
          ))}

          {/* «Puedes cerrar esto y volver cuando quieras» era una caja dorada
              aparte; desde el 4 dic 2026 lo dice la línea de arriba. */}

          {/* «Te ayudamos a subirla», en una fila y no en una tarjeta más: la
              usan 10 de cada 250 (medido 4 dic 2026) y en el teléfono era el
              sexto bloque de la pantalla. Lleva a lo mismo. */}
          {onEscribirnos && (
            <button type="button" onClick={onEscribirnos} style={{
              display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
              padding: '14px 16px', borderRadius: 'var(--cf-r-card)', cursor: 'pointer', font: 'inherit',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--cf-gold-dark)"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flex: 'none' }}>
                <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v2.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V16" />
              </svg>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>¿Te ayudamos a subirla?</span>
                <span style={{ display: 'block', fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-3)', marginTop: 2 }}>
                  {/* Desde el 12 oct 2026 hay un flujo detrás (lib/carga-asesor/); la carga la revisa y la carga el dueño. */}
                  {ayudaTexto ?? 'Sube las fotos del cuaderno, el Excel o el PDF tal cual. Lo leemos en unos minutos y te enseñamos lo que encontramos para que lo revises y lo cargues.'}
                </span>
              </span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-3)" strokeWidth="2" strokeLinecap="round" aria-hidden style={{ flex: 'none' }}><path d="M9 6l6 6-6 6" /></svg>
            </button>
          )}

          {onAsistente && (
            <button type="button" onClick={onAsistente} style={{
              alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'none', border: 0, padding: '6px 0', cursor: 'pointer', font: 'inherit',
              fontSize: 14, fontWeight: 600, color: 'var(--cf-ink-2)',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" /><path d="M3 3v5h5" />
              </svg>
              Volver a la guía de inicio
            </button>
          )}
        </div>

        {/* Solo en PC (4 dic 2026): en el teléfono eran dos bloques más debajo de
            las opciones, y el avance ya lo cuentan los puntos de arriba. */}
        <div className="hidden lg:flex flex-col gap-3">
          {/* ── PARA QUE SIRVE EL TRABAJO QUE SE PIDE ──
              El panel que va a tener, con las cifras a cero y en gris. Sin esto,
              «sube tu cartera» es una orden sin recompensa a la vista. */}
          <div style={{
            background: CARBON, borderRadius: 'var(--cf-r-card)', padding: '20px 22px',
            display: 'flex', flexDirection: 'column', gap: 14, flex: 'none',
          }}>
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
              textTransform: 'uppercase', color: '#A3A8B2',
            }}>Cuando termines vas a ver</span>
            <div>
              <span style={{ display: 'block', fontSize: 12.5, color: '#8A8E98' }}>Tu cartera en la calle</span>
              <span className="cf-fig" style={{
                display: 'block', fontFamily: 'var(--font-space-grotesk), system-ui',
                fontSize: 30, fontWeight: 600, letterSpacing: '-.03em', color: '#54585F', marginTop: 3,
              }}>{moneda}00.000.000</span>
            </div>
            <div style={{
              display: 'flex', gap: 24, paddingTop: 13,
              borderTop: '1px solid rgba(255,255,255,.09)',
            }}>
              <span>
                <span style={{ display: 'block', fontSize: 12, color: '#8A8E98' }}>A cobrar hoy</span>
                <span className="cf-fig" style={{ display: 'block', fontSize: 16, color: '#54585F', marginTop: 2 }}>{moneda}00.000</span>
              </span>
              <span>
                <span style={{ display: 'block', fontSize: 12, color: '#8A8E98' }}>En mora</span>
                <span className="cf-fig" style={{ display: 'block', fontSize: 16, color: '#54585F', marginTop: 2 }}>0</span>
              </span>
            </div>
            <span style={{ fontSize: 12.5, lineHeight: 1.5, color: '#A3A8B2' }}>
              Estas cifras se llenan solas con lo que subas. Nadie más ve tus datos.
            </span>
          </div>

          {pasos.length > 0 && (
            <Tarjeta>
              <span style={{
                display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
                textTransform: 'uppercase', color: 'var(--cf-ink-3)', marginBottom: 14,
              }}>Lo que ya hiciste</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {pasos.map((p) => <Paso key={p.texto} {...p} />)}
              </div>
            </Tarjeta>
          )}

        </div>
      </div>
    </div>
  )
}
