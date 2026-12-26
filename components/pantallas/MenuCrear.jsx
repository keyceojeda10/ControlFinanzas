'use client'

import { Fragment } from 'react'
import { Icono as IconoDelSistema } from '@/components/armazon/iconos'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'

// components/pantallas/MenuCrear.jsx — Dock Flotante Despejado (Opción B, 26 dic 2026).
//
// ══ POR QUÉ SE REDISEÑÓ ═══════════════════════════════════════════════════
//
// En el diseño anterior a pantalla completa, la lista de cuatro bloques apilados
// llegaba hasta el pie en iPhone 11 y el botón circular `×` quedaba montado
// ENCIMA de «Mi plan», tapándolo. Además, «Registrar un pago» y «Prestarle a
// alguien» (el 90 % del uso diario) tenían el mismo peso visual que acciones
// ocasionales, y el círculo blanco de Lucas rompía la estética Obsidian & Gold.
//
// Ahora el menú abre como un DOCK FLOTANTE OBSIDIAN anclado físicamente POR
// ENCIMA del botón `×`:
//   · Tocar el `+` abre y tocar la `×` en el mismo punto abajo a la derecha
//     cierra (memoria muscular intacta), y tocar el fondo difuminado también
//     cierra. Es matemáticamente imposible que la `×` tape nada del dock.
//   · Arriba: barra de comando de Lucas resaltando su utilidad real (voz/texto).
//   · En el centro: 2 tarjetas protagonistas 50/50 (Registrar pago en oro +
//     Prestar en obsidiana) + lista compacta de 4 acciones operativas.
//   · Al pie del dock: riel de 4 accesos rápidos («Ir a») con sus cifras cortas.

const SUPERFICIE  = '#15161A'
const TARJETA     = '#1E1F24'   // NO negro puro: el borde tiene que verse
const BORDE       = '1px solid rgba(255,255,255,.10)'
const LINEA       = '1px solid rgba(255,255,255,.07)'
const TEXTO       = '#F3F3F6'   // 14,85:1 sobre la tarjeta
const TEXTO_2     = '#A3A8B2'   //  6,89:1 · cifras al pie de cada fila
const ROTULO      = '#8A8E98'   //  5,02:1 · rótulos de grupo, 10px
const FLECHA      = '#6E727A'   //  3,41:1 · grafismo, mínimo 3:1
const CHIP_BG     = 'rgba(255,255,255,.07)'
const CHIP_FG     = '#B4BAC7'
const CHIP_ORO_BG = 'rgba(245,184,36,.14)'
const CHIP_ORO_FG = '#F5B824'

/* LOS ICONOS SON LOS DEL SISTEMA (`armazon/iconos.jsx`), no unos propios. */
const ICONOS = {
  pago: { accion: 'pago' }, qr: { accion: 'qr' }, prestar: { accion: 'prestar' }, cliente: { accion: 'clienteNuevo' },
  gasto: { ruta: '/gastos' }, cartera: { ruta: '/migrador' },
  cobrar: { ruta: '/cobros-hoy' }, caja: { ruta: '/caja' }, miplata: { ruta: '/capital' }, plan: { ruta: '/configuracion/plan' },
  lucas: { ruta: '/asistente' },
}

function Icono({ nombre, tam = 20 }) {
  return <IconoDelSistema {...ICONOS[nombre]} size={tam} grosor={1.85} />
}

/* Una ACCIÓN: soporta variante hero (tarjetas 50/50 para Cobrar y Prestar)
   y variante compacta de lista para las acciones operativas.
   ⚠ SIN `BotonMinutoProfe` EN EL MENÚ DEL `+` (evita toques accidentales). */
function Accion({ icono, nombre, cifra, destacada, hero = null, acentoOro = false, onClick }) {
  if (hero) {
    const esOro = hero === 'oro'
    return (
      <button type="button" onClick={onClick} style={{
        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 8, flex: '1 1 0', minWidth: 0, minHeight: 84, padding: '12px 12px 11px',
        borderRadius: 16, cursor: 'pointer', textAlign: 'left',
        background: esOro ? '#F5C518' : TARJETA,
        border: esOro ? '1px solid #F5C518' : BORDE,
        color: esOro ? '#111215' : TEXTO,
      }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 34, minWidth: 34, height: 34, borderRadius: 10, flex: 'none',
          background: esOro ? 'rgba(17,18,21,.14)' : CHIP_ORO_BG,
          color: esOro ? '#111215' : CHIP_ORO_FG,
        }}>
          <Icono nombre={icono} tam={19} />
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, width: '100%' }}>
          <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2, color: esOro ? '#111215' : TEXTO }}>
            {nombre}
          </span>
          {cifra && (
            <span className="cf-num" style={{
              fontSize: 11, fontWeight: 600, lineHeight: 1.25,
              color: esOro ? 'rgba(17,18,21,.76)' : TEXTO_2,
            }}>
              {cifra}
            </span>
          )}
        </span>
      </button>
    )
  }

  return (
    <div className="cf-dock-row" style={{ display: 'flex', alignItems: 'center', width: '100%', flex: 'none' }}>
      <button type="button" onClick={onClick} style={{
        display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0,
        minHeight: 44, padding: '7px 12px', cursor: 'pointer', textAlign: 'left',
        background: 'none', border: 0,
      }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 32, minWidth: 32, height: 32, borderRadius: 10, flex: 'none',
          background: destacada || acentoOro ? CHIP_ORO_BG : CHIP_BG,
          color: destacada || acentoOro ? CHIP_ORO_FG : CHIP_FG,
        }}>
          <Icono nombre={icono} tam={17} />
        </span>

        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: TEXTO, lineHeight: 1.22 }}>
            {nombre}
          </span>
          {cifra && (
            <span className="cf-num" style={{ fontSize: 11, color: TEXTO_2, lineHeight: 1.3 }}>
              {cifra}
            </span>
          )}
        </span>

        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={FLECHA}
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  )
}

/* Indicador sutil de estado vivo para cada acceso del riel inferior. */
const TONO_PUNTO = {
  oro:    { dot: '#F5B824', text: '#F5B824', bg: 'rgba(245,184,36,.12)' },
  verde:  { dot: '#2FBE6A', text: '#4ADE80', bg: 'rgba(47,190,106,.12)' },
  rojo:   { dot: '#F0575C', text: '#F87171', bg: 'rgba(240,87,92,.14)' },
  neutro: { dot: '#8A8E98', text: TEXTO_2,   bg: 'rgba(255,255,255,.06)' },
}

/* Un DESTINO del riel inferior: compacto, ícono arriba, nombre + cápsula viva sutil, SIN FLECHA. */
function Destino({ icono, nombre, cifra, tono = 'neutro', onClick }) {
  const t = TONO_PUNTO[tono] || TONO_PUNTO.neutro
  return (
    <button type="button" onClick={onClick} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 4, flex: '1 1 0', minWidth: 0, minHeight: 68, padding: '8px 4px',
      cursor: 'pointer', textAlign: 'center',
      background: TARJETA, border: BORDE, borderRadius: 13,
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 24, height: 24, color: tono === 'oro' ? CHIP_ORO_FG : CHIP_FG, flex: 'none',
      }}>
        <Icono nombre={icono} tam={17} />
      </span>
      <span style={{ fontSize: 11, fontWeight: 600, color: TEXTO, lineHeight: 1.15 }}>
        {nombre}
      </span>
      {cifra && (
        <span className="cf-num" style={{
          display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%',
          padding: '2px 6px', borderRadius: 999,
          background: t.bg, color: t.text,
          fontSize: 9.5, fontWeight: 700, lineHeight: 1.2,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          <span aria-hidden="true" style={{ width: 5, height: 5, borderRadius: 999, background: t.dot, flex: 'none' }} />
          <span>{cifra}</span>
        </span>
      )}
    </button>
  )
}

export default function MenuCrear({
  fecha, hora,
  cobrosPendientes, plataLista, cajaEstado, diasPlan,
  cobrosCorto, plataCorto,
  tonos = {},
  ejemploLucas = 'Cobra, crea préstamos o consulta tu negocio por voz o texto',
  onIr, onCerrar, onEscanear,
  aqui = null,
  esCobrador = false,
  puede = {},
}) {
  const { esSencillo } = useModoSencillo()
  const ir = (d) => () => onIr?.(d)
  const prestar = puede.prestar !== false
  const gasto = puede.gasto !== false
  const clienteNuevo = puede.clienteNuevo !== false

  const grupos = [
    {
      id: 'sale',
      esHero: true,
      filas: <>
        <Accion icono="pago" nombre="Registrar un pago" cifra={cobrosPendientes || cobrosCorto} destacada hero="oro" onClick={ir('/cobros-hoy')} />
        {prestar && <Accion icono="prestar" nombre="Prestarle a alguien" cifra={plataLista || plataCorto} destacada hero="oscuro" onClick={ir('/prestamos/nuevo')} />}
      </>,
    },
    {
      id: 'crear',
      esHero: false,
      filas: (clienteNuevo || gasto || !esCobrador || true) && <>
        {clienteNuevo && <Accion icono="cliente" nombre="Un cliente nuevo" cifra={esSencillo ? 'Solo nombre y teléfono' : undefined} onClick={ir('/clientes/nuevo')} />}
        {gasto && <Accion icono="gasto" nombre="Anotar un gasto" primera={!prestar} onClick={ir('/gastos?anotar=1')} />}
        {!esSencillo && <Accion icono="qr" nombre="Escanear un QR" onClick={onEscanear} />}
        {!esCobrador && (
          <Accion icono="cartera" nombre="Pasar mi cartera"
            cifra="De una foto, del cuaderno o de un Excel"
            acentoOro onClick={ir('/migrador')} />
        )}
      </>,
    },
  ].filter((g) => g.filas)

  const GRUPOS = aqui === 'crear'
    ? [...grupos.filter((g) => g.id === 'crear'), ...grupos.filter((g) => g.id !== 'crear')]
    : grupos

  return (
    <div
      onClick={onCerrar}
      style={{
        position: 'absolute', inset: 0,
        background: 'rgba(9, 10, 14, 0.72)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        color: TEXTO,
        display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
        padding: '14px 12px calc(var(--cf-nav-inset, 18px) + env(safe-area-inset-bottom, 0px) + 74px)',
        overflow: 'hidden',
      }}
    >
      <style>{`
        @keyframes cf-dock-entra { from { opacity: 0; transform: translate3d(0, 14px, 0) scale(.985) } to { opacity: 1; transform: none } }
        .cf-dock-entra { animation: cf-dock-entra .28s cubic-bezier(.16,1,.3,1) backwards; }
        .cf-dock-row + .cf-dock-row { border-top: ${LINEA}; }
        @media (prefers-reduced-motion: reduce) { .cf-dock-entra { animation: none; } }
      `}</style>

      {/* Dock Flotante Obsidian: vive SIEMPRE físicamente encima del botón X */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="cf-dock-entra"
        style={{
          width: '100%', maxWidth: 440, margin: '0 auto',
          maxHeight: '100%', overflowY: 'auto',
          background: SUPERFICIE, border: BORDE, borderRadius: 24,
          padding: 14, display: 'flex', flexDirection: 'column', gap: 11,
        }}
      >
        {/* Cabecera compacta */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '2px 10px', padding: '0 2px' }}>
          <span style={{
            fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 17, fontWeight: 700,
            letterSpacing: '-.02em', color: TEXTO, whiteSpace: 'nowrap',
          }}>¿Qué vas a hacer?</span>
          {(fecha || hora) && (
            <span className="cf-num" style={{ fontSize: 11, color: TEXTO_2, whiteSpace: 'nowrap' }}>
              {[fecha, hora].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>

        {/* Barra de comando Lucas AI: arriba y destacando su utilidad real (voz y texto) */}
        <button type="button" onClick={ir('/asistente')} style={{
          display: 'flex', alignItems: 'center', gap: 11, width: '100%', flex: 'none',
          padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
          background: 'rgba(245,184,36,.10)', border: '1px solid rgba(245,184,36,.36)', borderRadius: 15,
        }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 36, minWidth: 36, height: 36, borderRadius: 11, flex: 'none',
            background: '#262319', border: '1px solid rgba(245,184,36,.38)', color: CHIP_ORO_FG,
          }}>
            <Icono nombre="lucas" tam={18} />
          </span>
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: TEXTO, lineHeight: 1.2 }}>Pregúntale a Lucas</span>
              <span style={{
                fontSize: 9.5, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase',
                padding: '2px 6px', borderRadius: 999,
                background: 'rgba(245,184,36,.18)', color: CHIP_ORO_FG,
              }}>IA · Voz y texto</span>
            </span>
            <span style={{ fontSize: 11.5, color: TEXTO_2, lineHeight: 1.3 }}>
              {ejemploLucas}
            </span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={CHIP_ORO_FG}
            strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>

        {/* Grupos de acciones: Hero 50/50 + lista compacta */}
        {GRUPOS.map((g, n) => (
          <Fragment key={g.id}>
            {g.esHero ? (
              <div style={{ display: 'flex', gap: 9, flex: 'none' }}>
                {g.filas}
              </div>
            ) : (
              <div style={{
                background: TARJETA, border: BORDE, borderRadius: 16, overflow: 'hidden', flex: 'none',
              }}>
                {g.filas}
              </div>
            )}
          </Fragment>
        ))}

        {/* Riel inferior de accesos rápidos («Ir a») con cifras cortas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 'none' }}>
          <span style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.11em', textTransform: 'uppercase',
            color: ROTULO, padding: '0 2px',
          }}>Ir a</span>
          <div style={{ display: 'flex', gap: 7 }}>
            {!esSencillo && <Destino icono="cobrar"  nombre="Cobrar hoy" cifra={cobrosCorto} tono={tonos.cobrar} onClick={ir('/cobros-hoy')} />}
            <Destino icono="caja"    nombre="La caja"    cifra={cajaEstado}  tono={tonos.caja}   onClick={ir('/caja')} />
            {!esCobrador && !esSencillo && <Destino icono="miplata" nombre="Capital"    cifra={plataCorto} tono={tonos.capital} onClick={ir('/capital')} />}
            {!esCobrador && <Destino icono="plan"    nombre="Mi plan"    cifra={diasPlan}   tono={tonos.plan}    onClick={ir('/configuracion/plan')} />}
          </div>
        </div>
      </div>

      {/* Pista discreta a la izquierda en la zona despejada inferior */}
      <span style={{
        position: 'absolute',
        left: 18,
        bottom: 'calc(var(--cf-nav-inset, 18px) + env(safe-area-inset-bottom, 0px) + 22px)',
        fontSize: 11.5, fontWeight: 500, color: 'rgba(255,255,255,.65)',
        pointerEvents: 'none',
      }}>
        Toca fuera o × para cerrar
      </span>

      {/* Botón X en las mismas coordenadas exactas del FAB +, 100% libre debajo del dock */}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onCerrar?.() }}
        aria-label="Cerrar"
        style={{
          position: 'absolute',
          right: 'var(--cf-nav-side)',
          bottom: 'calc(var(--cf-nav-inset) + env(safe-area-inset-bottom, 0px))',
          width: 62, height: 62, aspectRatio: '1', borderRadius: 999,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: '#22242C', border: '1.5px solid rgba(245,184,36,.45)',
          cursor: 'pointer',
          boxShadow: '0 6px 20px rgba(0,0,0,.45)',
          transform: 'translateZ(0)',
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5B824"
          strokeWidth="2.6" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  )
}
