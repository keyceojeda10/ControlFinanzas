# Plan Maestro de Tutoriales V3 — Ubicación, Timing y Remake

> **Configuración visual y técnica guardada en el repo:**
> - Especificación cerrada: [CONFIG-V3.md](file:///home/keyce/Desktop/Control%20Finanzas/scripts/video/remake-v3/CONFIG-V3.md)
> - Motor reutilizable HyperFrames + `faststart`: [plantilla-v3.mjs](file:///home/keyce/Desktop/Control%20Finanzas/scripts/video/remake-v3/plantilla-v3.mjs)
> - Piloto V3 aprobado: [piloto-registrar-pago-v3.mp4](file:///home/keyce/.gemini/antigravity/brain/9e5ebb05-add2-4d2b-bee8-f61e81177740/piloto-registrar-pago-v3.mp4)

---

## 1. Diagnóstico Real en Producción (Datos de `Evento`)

El análisis de **1.030 aperturas reales** en `153` organizaciones reveló que el mayor problema **no era solo el formato viejo con Fino**, sino **dónde estaban puestos los botones de video**:

| Canal actual (`via`) | Aperturas | Superan el 25% | Cierre accidental (≤ 2 s) | Diagnóstico real |
|---|---:|---:|---:|---|
| **`aviso`** (`AvisoPrimeraVez`) | 61 | **75,4%** | **9,5%** | **Mejor canal de la app.** Aparece justo antes de una acción crítica; quien toca sí quiere aprender. |
| **`ayuda`** (`HojaAyudaProfe` / Biblioteca) | 357 | **72,5%** | **9,3%** | **Mayor volumen y altísima intención.** El usuario entra porque buscó ayuda. |
| **`pastilla`** (Pastilla única en cabecera) | 137 | **51,1%** | ~35% | Funciona bien, visible sin estorbar. |
| **`minuto`** (`▶` en menús de acciones) | 183 | **49,7%** | **80,0% en menú `+`** | **Doble comportamiento:** útil en `Gestión`, pero en el menú del **`+`** (`MenuCrear`) es trampa de pulgar. |
| **`enlace`** (`EnlaceProfe` dentro de formularios) | 262 | **15,3%** | **93,6% en `RegistrarCobro`** | **Bug crítico de UX.** En `RegistrarCobro`, el enlace `¿Cómo se cobra?` tiene `height: 44px` con `margin: -13px` justo sobre el campo del monto: **147 de 157 aperturas se cerraron en ≤ 2 s** porque el usuario quería tocar el monto o el lápiz. |

### Otros 4 bugs técnicos detectados hoy en el sistema
1. **Hitbox invasivo en `EnlaceProfe` (`PiezasProfe.jsx:221`):** `margin: '-13px -8px -13px 0'` invade los campos y botones de arriba/abajo.
2. **Trampa de pulgar en `MenuCrear.jsx` (menú `+`):** el botón `▶` de `44×44 px` dentro de filas de `54 px` recibe toques accidentales del pulgar derecho (80% rebote en *Crear cliente*, 58% en *Prestar*).
3. **Animación de 6 s en `PastillaProfe`:** al entrar por primera vez a una pantalla, la pastilla se expande a `"3 videos por ver"` durante 6 segundos, apretando cabeceras en teléfonos de 360–390 px, y depende de `localStorage` (`cf:profe:avisadas`).
4. **Telemetría y UX del reproductor (`ReproductorProfe.jsx`):**
   - `tuto_visto` no guarda `via`, rompiendo la medición de conversión por canal.
   - En móvil, el video arranca pequeño dentro de la hoja inferior (obligó a 122 usuarios a tocar *Pantalla completa*).
   - Las rutas nuevas 2026 (`/whatsapp`, `/socios`, `/cobradores/[id]`) no tienen tutorial ni texto de retorno en `VOLVER` (`lib/tutoriales/profe.js`).
   - Los copies de `NovedadProfe` y textos internos aún mencionan *"el profe"*, cuando el nuevo estándar ya no usa a Fino.

---

## 2. Arquitectura Correcta: Ubicación (Cero Bugs ni Toques Accidentales)

| Pieza | Dónde SÍ va | Dónde NO va (cambios) |
|---|---|---|
| **1. Pastilla compacta en cabecera (`PastillaProfe`)** | Esquina superior derecha de cada pantalla (y barra lateral en PC). Abre directo si hay 1 video o abre `HojaAyudaProfe` si hay varios. | Nunca en onboarding (`useSilencioProfe`), nunca en flujos de pago de suscripción ni modales encima. |
| **2. Tarjeta de primera vez (`AvisoPrimeraVez`)** | Arriba de la acción, **solo una vez** (controlado en servidor) en las 4 acciones donde equivocarse cuesta plata o bloquea la adopción:<br>• Primer préstamo (`/prestamos/nuevo`)<br>• Primer cierre de caja (dueño y cobrador en `/caja`)<br>• Primer uso de **Socios** (`/socios` — cuando tiene 0 socios)<br>• Primer cobro en `/cobros-hoy` (si `0` pagos registrados en la cuenta) | Nunca en modal emergente bloqueante; siempre en flujo con botón claro *"Ver en 1:15"* y *"Ya sé cómo"*. |
| **3. Enlace contextual (`EnlaceProfe`)** | **Solo** en cabeceras de sección con separación limpia (`margin: 0`, sin negativos) y donde el usuario realmente duda (ej. *Modos de interés*, *Préstamo que ya venía*, *¿Cómo se paga el plan?*). | **Eliminar de adentro de la caja del monto en `RegistrarCobro.jsx`** (causaba el 93,6% de toques accidentales). Mover ese acceso a la cabecera del modal de pago, lejos del input numérico. |
| **4. Botón de minuto (`BotonMinutoProfe`)** | **Solo** dentro de la hoja de *Gestión del préstamo* (donde hay 8 acciones secundarias y ~70% de intención real). | **Quitar del menú rápido `+` (`MenuCrear.jsx`)** para eliminar el 80% de toques accidentales al cobrar o crear cliente. |
| **5. Biblioteca (`/tutoriales` y `Configuración › Ayuda`)** | Acceso permanente desde `Más › Tutoriales`, agrupado por bloques claros (*Empieza aquí*, *Día a día*, *Crece tu negocio*) + interruptores para apagar/prender botones y avisos. | — |

---

## 3. Reglas de Timing y Anti-Colisión

1. **Cero pop-ups automáticos al abrir la app:** retirar la apertura automática de `NovedadProfe` sobre la marcha (75 usuarios la cerraron sin verla). La presentación de los nuevos tutoriales va en una tarjeta discreta o en la pastilla sin secuestrar la pantalla.
2. **Pulso sutil en la pastilla (sin romper layout):** en lugar de expandir el texto `"3 videos por ver"` por 6 segundos apretando la cabecera, mostrar **solo un pulso dorado discreto de 2 segundos** en el punto indicador la primera vez que entra a una pantalla con videos sin ver.
3. **Prioridad estricta de capas (anti-bug):**
   - Nunca abrir un video ni aviso si hay un `[role="dialog"]` abierto (salvo que el usuario pulse explícitamente un botón de ayuda dentro de esa hoja).
   - Respetar siempre `useSilencioProfe()` durante el asistente de cuenta nueva.
   - Al salir de un video con botón de tarea (`hacerTarea`), mantener `salirDeHojaHacia()` para no chocar con `history.back()`.
4. **Reproductor optimizado para formato vertical V3:**
   - En móvil, darle protagonismo vertical inmediato al video (`~62%` de alto visible de entrada con capítulos limpios abajo) para que se lea perfecto sin tener que buscar el botón de pantalla completa.
   - Todos los MP4 exportados con **`720×1280` + `-movflags +faststart`** (peso `2,5–5 MB`) → arranque en `< 0,5 s` incluso en 4G en la calle.
   - Pasar `via` también en `tuto_visto` y `tuto_cerrado` para medir retención real por ubicación.

---

## 4. Plan de Remake: Los 15 Tutoriales Imprescindibles (Regla 80/20)

De los 59 videos viejos, el **Top 12 concentra >82% de las aperturas reales** y 3 funciones clave de 2026 hoy no tienen video. Todos se producen con el **Estándar V3** (`plantilla-v3.mjs`, sin Fino, sin recortes, spotlight al píxel, voz `Hale` 0.98).

### Bloque 1 · Imprescindibles del Día a Día (6 videos — máxima prioridad)

| # | ID en catálogo | Título | Aperturas reales | Duración vieja → V3 | Qué cubre |
|---|---|---|---:|---:|---|
| 1 | `prestamos-registrar-pago` | **Registrar un pago** | **183** (#1) | 88 s → **79 s** ✅ | **Piloto V3 ya aprobado.** Vía 1 (`Cobrar hoy` efectivo + `Otro` transferencia) + Recibo WA + Vía 2 (`Préstamos`/`Clientes`) + Caja al peso. |
| 2 | `inicio-instalar` | **Instalar la app en tu celular** | **72** (#2 · 35 tareas) | 83 s → **~50 s** | Paso a paso claro Android (Chrome) + iPhone (Safari) para tener el ícono como app nativa. |
| 3 | `prestamos-crear` | **Crear un préstamo** | **64** (#3 · 90% retención en aviso) | 152 s → **~75 s** | Nuevo wizard 2026: elegir cliente, monto, chips de tasa/plazo (`No sé` abierto), cuota en vivo y confirmación. |
| 4 | `inicio-inicio` | **Cómo usar tu Inicio** | **61** (#4) | 64 s → **~60 s** | Lectura rápida del día (recaudado, falta hoy, barra de accesos, tarjeta resumen PNG y buscador). |
| 5 | `clientes-crear-cliente` | **Crear un cliente** | **43** (#5) | 124 s → **~55 s** | Nuevo wizard homologado: datos esenciales, teléfono para WhatsApp, dirección, ruta y guardar sin fricción. |
| 6 | `caja-caja` | **Tu Caja y el cierre del día** | **26** (#10) | **202 s** → **~75 s** | Cómo se arma el saldo, efectivo vs transferencia (el fajo), gastos y Ritual de Cierre del día. |

### Bloque 2 · Alta Demanda, Migración y Ventas (6 videos)

| # | ID en catálogo | Título | Aperturas reales | Duración V3 | Qué cubre |
|---|---|---|---:|---:|---|
| 7 | `prestamos-renovar` | **Renovar un préstamo (tanqueo)** | 28 (#8) | **~60 s** | Nuevo flujo 2026: tarjeta *Listo para renovar*, elegir *Total* vs *Plata en mano* y deslizar para confirmar. |
| 8 | `prestamos-ya-venia` | **Pasar un préstamo que ya venía** | 27 (#9) | **~60 s** | Cómo registrar lo que el cliente ya pagó antes (abono previo) sin dañar la caja del día. |
| 9 | `inicio-plan` | **Cómo activar o renovar tu plan** | 23 (#14 · ventas) | **~65 s** | Planes mensual y anual (ahorro 2 meses), pago con Wompi / Nequi / tarjeta y activación al instante. |
| 10 | `prestamos-modos` | **Modos de interés: cuál elegir** | 17 (#20 · soporte) | **~75 s** | Diferencia práctica con cifras reales entre *Fijo*, *Sobre saldo* y *Abierto / solo intereses*. |
| 11 | `cartera-cuaderno` | **Pasa tu cuaderno o Excel en minutos** | 19 (combinado) | **~65 s** | Subir foto de libreta o archivo Excel para migrar cartera sin digitar uno por uno. |
| 12 | `cobradores-dia` | **Rutas y el día del cobrador** | 25 (combinado) | **~70 s** | Crear ruta, asignar cobrador y cómo cobra el cobrador en la calle hasta entregar su caja. |

### Bloque 3 · Nuevas Funciones Premium 2026 (3 videos NUEVOS)

| # | ID nuevo | Pantalla | Duración V3 | Qué cubre |
|---|---|---|---:|---|
| 13 | `whatsapp-centro` | `/whatsapp` | **~55 s** | Centro de Cobro WhatsApp: cola de hoy, clientes en mora, plantillas listas y envío en 1 toque. |
| 14 | `socios-gestion` | `/socios` | **~65 s** | Crear un socio, asignar % de ganancia directo al crear un préstamo y liquidar utilidades. |
| 15 | `cobradores-control` | `/cobradores/[id]` | **~60 s** | Auditoría antifraude GPS (pagos lejos / ráfagas) + liquidación automática de salario y comisiones. |

> **Presupuesto ElevenLabs:** quedan **9.701 caracteres** disponibles hoy. El Bloque 1 restante (5 videos) consume ~`3.800` caracteres (sobran ~`5.900` para el Bloque 2).
> **Qué pasa con los otros ~44 videos secundarios:** siguen disponibles en la Biblioteca sin romperse; los obsoletos de funciones ya absorbidas por los 15 principales se pueden ocultar limpiamente del catálogo cuando terminemos el Bloque 2.

---

## 5. Orden de Ejecución Recomendado

1. **Paso 1 · Arreglo de Ubicación, Timing y Reproductor + Publicar Piloto V3:**
   - Aplicar los fixes de ubicación y timing (`RegistrarCobro.jsx`, `MenuCrear.jsx`, `PiezasProfe.jsx`, `ProfeProvider.jsx`, `ReproductorProfe.jsx`, `lib/tutoriales/profe.js`) + pruebas Vitest.
   - Exportar el Piloto V3 (*Registrar un pago*) a `720×1280` `faststart` + portada `.jpg`, subirlo a `/home/cf-videos/profe/prestamos/` y actualizar `catalogo.json`.
   - Desplegar en una sola tanda limpia con `scripts/deploy-externo.sh`.
2. **Paso 2 · Producir Bloque 1 (los 5 videos imprescindibles restantes)** usando `scripts/video/remake-v3/plantilla-v3.mjs`, revisar contact-sheets y subir el lote completo en 1 `rsync`.
3. **Paso 3 · Producir Bloques 2 y 3 (9 videos)** y retirar del catálogo los videos viejos que ya quedaron superados.
