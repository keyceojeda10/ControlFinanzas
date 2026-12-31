'use client'

// components/pantallas/Plantillas.jsx — T11-01 plantillas de WhatsApp.
//
// ══ SE LEE ANTES DE MANDARLO ═══════════════════════════════════════════════
//
// Hoy se pulsa «enviar resumen» y se abre WhatsApp con un mensaje que el cobrador
// NO HA LEÍDO, en el chat de una persona que le debe plata. Aquí el mensaje se ve
// entero, en una burbuja igual a la de WhatsApp, con los datos ya puestos y
// RESALTADOS: lo resaltado es lo que llenó el sistema, y es dónde mirar si el
// nombre sale mal o la cuota no cuadra.
//
// El verde de WhatsApp solo en el botón de envío. Es la excepción de marca
// externa que la receta permite, y solo ahí: si la burbuja, el botón y el icono
// fueran verdes, la pantalla dejaría de ser de Control Finanzas.

import { useState } from 'react'

/* Las dos acciones que viven DENTRO de la tarjeta del mensaje elegido.
   Discretas a proposito: el boton que manda es «Abrir WhatsApp», abajo. Estas
   son para antes de mandarlo. */
function AccionDelMensaje({ onClick, texto, icono, activo = false, hecho = false }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      height: 34, padding: '0 12px', flex: 'none',
      borderRadius: 'var(--cf-r-control)', cursor: 'pointer', font: 'inherit',
      fontSize: 12.5, fontWeight: 700,
      background: hecho ? 'var(--cf-green-pill-bg)' : activo ? 'var(--cf-fill)' : 'var(--cf-card)',
      border: `1px solid ${hecho ? 'var(--cf-green)' : 'var(--cf-border-strong)'}`,
      color: hecho ? 'var(--cf-green-dark)' : 'var(--cf-ink-2)',
    }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{icono}</svg>
      {texto}
    </button>
  )
}

const VERDE_WA = '#25D366'
const BURBUJA = '#DCF8C6'
const BURBUJA_DATO = '#C3ECAB'

export function Plantillas({
  cliente, detalle, nota = null,
  familias = [], familia, onFamilia,
  plantillas = [], elegida, onElegir,
  telefono,
  onEditarPlantillas, onAbrir, onCerrar,
  // La personalizacion, servida desde arriba: el panel ya montado, el texto
  // vivo y las dos acciones. La hoja no sabe de secciones ni de guardado; solo
  // los pinta donde toca.
  personalizando = false, onPersonalizar, panelSecciones = null,
  textoEditable = null, onTextoEditable, copiado = false, onCopiar,
}) {
  const [libre, setLibre] = useState('')
  const actual = plantillas.find((p) => p.id === elegida) ?? plantillas[0]
  const esLibre = Boolean(actual?.libre)
  const puedeEnviar = Boolean(telefono) && (!esLibre || libre.trim().length > 0)

  return (
    /* ⚠ `width: 100%` AQUI, EN LA RAIZ, o la hoja se encoge con su contenido.
       Este div es hijo de un contenedor `flex` y no tenia ancho: su tamaño lo
       decidia lo que hubiera dentro. Al elegir «mensaje libre» —una tarjeta
       corta— pasaba de 393px a 294 en movil y de 424 a 293 en PC, recostandose
       a un lado. Reportado DOS veces.
       Lo encontre recorriendo la cadena de anchos desde el textarea hacia
       arriba y buscando el primer elemento que mide menos que su padre. Antes
       lo atribui al `box-sizing` del textarea y luego a otros dos divs de mas
       abajo: las tres veces toque a ciegas y las tres el fallo siguio. */
    <div style={{
      width: '100%', minWidth: 0,
      height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column',
      color: 'var(--cf-ink)',
    }}>
      {/* ⚠ EL NOMBRE VA DENTRO DE LA HOJA, NO ENCIMA DEL VELO.
          Estaba fuera, sobre el velo gris con desenfoque, heredando `--cf-ink`
          —tinta oscura sobre gris oscuro—: en la captura del dueño «Pepito ·
          Debe $1.408.000 · 10 días de atraso» no se leía, y ese detalle es lo
          que decide QUÉ plantilla usar.
          Se movió al bloque de abajo, sobre fondo claro. Ver ahí. */}

      <div style={{
        flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column',
        background: 'var(--cf-surface)',
        borderRadius: 'var(--cf-r-sheet) var(--cf-r-sheet) 0 0',
        boxShadow: '0 -12px 32px rgba(20,20,28,.18)',
        overflow: 'hidden',
      }}>
        {/* 14px arriba, no 10: el tirador quedaba pegado al borde de la hoja. */}
        <div style={{ flex: 'none', padding: '14px 0 0', display: 'flex', flexDirection: 'column' }}>
          <span aria-hidden style={{
            width: 38, height: 4, borderRadius: 999, alignSelf: 'center', marginBottom: 14,
            background: 'var(--cf-border-strong)',
          }} />
          {/* 18px debajo del nombre: con 14 el primer chip de familia quedaba
              pegado al detalle del cliente. */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '0 22px 18px' }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {/* EL NOMBRE DEL CLIENTE ES EL TÍTULO, no «Escribirle por
                  WhatsApp»: el icono verde y el botón de abajo ya dicen que
                  esto es WhatsApp. Lo que hay que confirmar antes de mandar un
                  mensaje a alguien que debe plata es A QUIÉN se le escribe.
                  Y el detalle —cuánto debe, cuánto lleva de atraso— es lo que
                  decide qué plantilla usar. */}
              <span style={{
                fontFamily: 'var(--font-space-grotesk), system-ui',
                fontSize: 20, fontWeight: 600, letterSpacing: '-.02em',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{cliente}</span>
              <span className="cf-num" style={{ fontSize: 13, color: 'var(--cf-ink-3)' }}>
                {detalle || 'Se abre WhatsApp con el mensaje listo'}
              </span>
              {/* La nota del préstamo (15 nov 2026): «tener en cuenta antes de
                  enviarle un mensaje de cobro». Es para quien escribe; NO va
                  dentro del mensaje. */}
              {nota && (
                <span style={{
                  marginTop: 6, fontSize: 13, lineHeight: 1.35, color: 'var(--cf-ink)',
                  background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', borderRadius: 10,
                  padding: '7px 10px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                }}>
                  <span style={{ fontWeight: 700, color: 'var(--cf-ink-2)' }}>Tu nota: </span>{nota}
                </span>
              )}
            </div>
            {onCerrar && (
              <button type="button" onClick={onCerrar} aria-label="Cerrar" style={{
                background: 'none', border: 0, padding: 0, cursor: 'pointer',
                flex: 'none', marginTop: 3, display: 'inline-flex',
              }}>
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-2)"
                  strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            )}
          </div>
        </div>

        <div style={{
          /* ⚠ 14px ABAJO. Sin ellos la última tarjeta acaba pegada al filete de
             la barra de «Abrir WhatsApp» y se lee como si estuviera cortada.
             Reportado: «sale muy pegado al otro botón, no hay un espacio ahí». */
          flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 22px 14px',
          display: 'flex', flexDirection: 'column', gap: 12,
        }}>
          {/* Las familias son el orden del día: primero se cobra, luego se
              reclama, luego se negocia, y solo al final se ofrece más plata. */}
          <div style={{ flex: 'none', display: 'flex', gap: 7, overflowX: 'auto' }}>
            {familias.map((f) => {
              const activa = f.id === familia
              return (
                <button key={f.id} type="button" onClick={() => onFamilia?.(f.id)} style={{
                  display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 13px',
                  borderRadius: 11, cursor: 'pointer', font: 'inherit', fontSize: 12, flex: 'none',
                  background: activa ? 'var(--cf-ink)' : 'var(--cf-card)',
                  border: activa ? 'none' : '1px solid var(--cf-border)',
                  color: activa ? 'var(--cf-surface)' : 'var(--cf-ink-2)',
                  fontWeight: activa ? 700 : 600,
                }}>{f.etiqueta}</button>
              )
            })}
          </div>

          {plantillas.map((p) => {
            const marcada = p.id === (actual?.id)
            return (
              <div key={p.id} style={{
                flex: 'none', background: 'var(--cf-card)',
                border: marcada ? '1.5px solid var(--cf-gold)' : '1px solid var(--cf-border)',
                borderRadius: 'var(--cf-r-card)', padding: '16px 18px',
                boxShadow: marcada ? '0 0 0 3px var(--cf-gold-focus)' : 'none',
                display: 'flex', flexDirection: 'column', gap: marcada ? 12 : 10,
              }}>
                <button type="button" onClick={() => onElegir?.(p.id)} style={{
                  display: 'flex', alignItems: 'center', gap: 9, width: '100%',
                  background: 'none', border: 0, padding: 0, cursor: 'pointer',
                  font: 'inherit', color: 'inherit', textAlign: 'left',
                }}>
                  {marcada ? (
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      width: 20, height: 20, minWidth: 20, flex: 'none',
                      borderRadius: 999, background: 'var(--cf-gold)',
                    }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--cf-gold-ink)"
                        strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  ) : (
                    <span style={{
                      width: 20, height: 20, minWidth: 20, flex: 'none', borderRadius: 999,
                      border: '1.5px solid var(--cf-border-strong)',
                    }} />
                  )}
                  <span style={{ fontSize: 15, fontWeight: 700, flex: 1, minWidth: 0 }}>{p.titulo}</span>
                </button>

                {/* La burbuja solo en la marcada. Cuatro burbujas a la vez son un
                    muro; el resumen de una línea basta para elegir. */}
                {marcada && !p.libre && (
                  <>
                    {/* ⚠ AL PERSONALIZAR, EL CAMPO OCUPA EL SITIO DE LA BURBUJA.
                        El editor salia al final de la lista, muy por debajo del
                        mensaje: se pulsaba «Personalizar» y habia que bajar a
                        buscarlo, sin ver a la vez lo que se estaba editando.
                        Reportado: «tiene que salir junto con el mensaje». */}
                    {/* ⚠ SE ESCONDE SOLO SI HAY EDITOR QUE PONER EN SU SITIO.
                        Antes bastaba con `personalizando`, y cuando el texto
                        editable llegaba nulo —las 7 plantillas sin secciones—
                        se iba la burbuja y no venía nada: el mensaje se
                        EVAPORABA y el botón decía «Listo» sobre un hueco.
                        Que el editor salga es cosa de la hoja; que la burbuja
                        no se vaya al vacío es cosa de aquí. */}
                    {!(personalizando && textoEditable != null) && (
                    <div style={{
                      background: BURBUJA, borderRadius: '14px 14px 14px 4px', padding: '13px 15px',
                      /* ⚠ LA BURBUJA TIENE TOPE Y SCROLL PROPIO.
                         Sin él, el recordatorio —con su resumen de cuatro
                         líneas— medía 629px en un área de 636: ocupaba la
                         pantalla entera y empujaba «Personalizar» y «Copiar»
                         hasta los 944px, fuera de vista. Medido en el
                         navegador. Poner las acciones junto al mensaje no
                         servía de nada si el mensaje no cabe.
                         Con tope, el mensaje se sigue leyendo entero
                         —desplazándolo— y las acciones quedan siempre a mano. */
                      maxHeight: '42vh', overflowY: 'auto',
                    }}>
                      {/* ⚠ `pre-wrap` O EL MENSAJE SALE COMO UN LADRILLO.
                          Las plantillas del motor estructuran con SALTOS DE
                          LÍNEA: un rótulo «Resumen:» y debajo una línea por
                          cada cifra. Sin
                          esto el navegador los colapsa a espacios y todo queda
                          en un párrafo corrido e ilegible — reportado con
                          captura, y con razón. */}
                      <span style={{
                        fontSize: 14, lineHeight: 1.5, color: '#15161A',
                        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                      }}>
                        {(p.trozos ?? []).map((t, i) => t.dato ? (
                          <span key={i} style={{
                            background: BURBUJA_DATO, borderRadius: 4, padding: '0 3px',
                          }}>{t.texto}</span>
                        ) : (
                          <span key={i}>{t.texto}</span>
                        ))}
                      </span>
                    </div>
                    )}

                    {/* EL MENSAJE, EDITABLE, EN EL MISMO SITIO. Se retoca una
                        frase viendo el resultado, sin deshacer la plantilla. */}
                    {personalizando && textoEditable != null && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em',
                          textTransform: 'uppercase', color: 'var(--cf-ink-3)' }}>
                          Mensaje · {textoEditable.length} caracteres
                        </span>
                        <textarea
                          value={textoEditable}
                          onChange={(e) => onTextoEditable?.(e.target.value)}
                          rows={10}
                          style={{
                            boxSizing: 'border-box', width: '100%', resize: 'vertical',
                            borderRadius: '14px 14px 14px 4px', padding: '13px 15px',
                            background: BURBUJA, border: '1px solid var(--cf-border)',
                            font: 'inherit', fontSize: 14, lineHeight: 1.5, color: '#15161A',
                            outline: 'none',
                          }}
                        />
                      </div>
                    )}

                    {!personalizando && (
                      <span style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>
                        Lo resaltado se llena solo con los datos del cliente.
                      </span>
                    )}

                    {/* ══ LAS ACCIONES, JUNTO AL MENSAJE QUE AFECTAN ══
                        «Personalizar» estaba al FINAL de la lista, después de
                        todas las plantillas: había que bajar buscándolo. El
                        dueño: «mucha gente no va a encontrar esa opción».
                        Y «Copiar» no existía fuera del panel — no todo el mundo
                        quiere abrir WhatsApp: hay quien pega el mensaje en otro
                        chat o se lo manda a sí mismo.
                        Las dos van aquí, dentro de la tarjeta elegida y debajo
                        de su burbuja: donde se está mirando el mensaje. */}
                    {(onPersonalizar || onCopiar) && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                        {onPersonalizar && (
                          <AccionDelMensaje
                            onClick={onPersonalizar}
                            activo={personalizando}
                            texto={personalizando ? 'Listo' : 'Personalizar'}
                            icono={<path d="M4 21v-4L16.5 4.5a2.1 2.1 0 013 3L7 20l-3 1z" />}
                          />
                        )}
                        {onCopiar && (
                          <AccionDelMensaje
                            onClick={onCopiar}
                            hecho={copiado}
                            texto={copiado ? 'Copiado' : 'Copiar'}
                            icono={<><rect x="9" y="9" width="12" height="12" rx="2.2" /><path d="M5 15V5a2 2 0 012-2h10" /></>}
                          />
                        )}
                      </div>
                    )}

                    {/* El panel de secciones, DENTRO de la tarjeta y debajo de
                        sus acciones. Estaba al final de la lista, separado del
                        mensaje que configura. Es LA MISMA pieza que el modal de
                        siempre —`PanelSecciones`—, no una copia. */}
                    {personalizando && panelSecciones}

                    {/* Un hueco sin llenar se avisa ANTES de abrir WhatsApp: si no,
                        el mensaje sale raro y el cobrador no se entera. */}
                    {p.faltan?.length > 0 && (
                      <span style={{ fontSize: 12, color: 'var(--cf-red-dark)', lineHeight: 1.4 }}>
                        Le falta {p.faltan.join(', ')}. Revisa el mensaje antes de mandarlo.
                      </span>
                    )}
                  </>
                )}

                {marcada && p.libre && (
                  <textarea
                    value={libre}
                    onChange={(e) => setLibre(e.target.value)}
                    rows={3}
                    placeholder="Escribe el mensaje…"
                    style={{
                      // ⚠ `boxSizing: border-box` O EL MODAL SE DESCUADRA.
                      // Un `<textarea>` NO hereda el `box-sizing` del reset como
                      // los `div`: con `width:100%` y relleno de 13px por lado,
                      // acaba midiendo 100% + 28px y desborda su tarjeta. La hoja
                      // entera se estrecha y se recuesta a la izquierda.
                      // Reportado: «si se escoge mensaje libre se descuadra el
                      // modal, sale más angosto y pegado al lado izquierdo».
                      boxSizing: 'border-box',
                      width: '100%', resize: 'none', borderRadius: 12, padding: '11px 13px',
                      background: 'var(--cf-fill)', border: '1px solid var(--cf-border)',
                      font: 'inherit', fontSize: 14, lineHeight: 1.5, color: 'var(--cf-ink)',
                      outline: 'none',
                    }}
                  />
                )}

                {!marcada && p.resumen && (
                  <span style={{
                    fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-2)', paddingLeft: 29,
                  }}>{p.resumen}</span>
                )}
              </div>
            )
          })}


        </div>

        {/* ⚠ EL HUECO DE ABAJO SALE DE `env(safe-area-inset-bottom)`, no de un
            número fijo. Con 24px clavados, en un iPhone el botón queda debajo
            de la barra de Safari o de la raya del gesto de inicio: se veía
            asomar el borde verde y nada más. */}
        <div style={{
          flex: 'none',
          padding: '14px 22px calc(env(safe-area-inset-bottom, 0px) + 24px)',
          background: 'var(--cf-card)', borderTop: '1px solid var(--cf-border-strong)',
        }}>
          {/* Sin teléfono no hay a dónde mandarlo. Abrir un wa.me roto es peor
              que el botón apagado: parece que se mandó. */}
          <button
            type="button"
            disabled={!puedeEnviar}
            // ⚠ SE MANDA LO QUE SE ESTÁ VIENDO. Con `actual?.texto` a secas se
            // enviaría el mensaje ORIGINAL aunque se hubieran apagado secciones
            // o retocado el texto: la personalización sería decorativa y el
            // dueño no se enteraría hasta que el cliente recibiera otra cosa.
            onClick={() => onAbrir?.({
              plantilla: actual,
              texto: esLibre ? libre.trim() : (textoEditable ?? actual?.texto),
            })}
            style={{
              width: '100%', height: 52, border: 'none', borderRadius: 14,
              background: puedeEnviar ? VERDE_WA : 'var(--cf-fill-2)',
              color: puedeEnviar ? '#FFF' : 'var(--cf-ink-3)',
              cursor: puedeEnviar ? 'pointer' : 'default',
              font: 'inherit', fontSize: 16, fontWeight: 700,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
            }}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
            {telefono ? 'Abrir WhatsApp' : 'Este cliente no tiene teléfono'}
          </button>
        </div>
      </div>
    </div>
  )
}
