# Configuración Oficial de Video Tutoriales — Estándar V3 (Control Finanzas)

> **Aprobado por el dueño el 26 dic 2026** sobre el Piloto V3 (*Registrar un pago*).
> Toda nueva producción o remake de tutoriales de Control Finanzas debe seguir este estándar sin desviaciones visuales ni pedagógicas.

---

## 1. Formato, Resolución y Entrega Web

| Parámetro | Master (HyperFrames) | Entrega Web Producción (`/home/cf-videos/profe/`) |
|---|---|---|
| Resolución | `1080 × 1920` (vertical 9:16) | `720 × 1280` (vertical 9:16) |
| FPS | `30 fps` | `30 fps` |
| Video codec | H.264 (`standard`) | `libx264`, `-crf 23`, `-preset slow`, `-pix_fmt yuv420p` |
| Audio codec | AAC 44.1 kHz | `aac -b:a 128k` |
| Streaming | — | **`-movflags +faststart` OBLIGATORIO** (arranque instantáneo en 3G/4G) |
| Portada (`.jpg`) | Frame limpio del paso principal | `720 × 1280`, JPG calidad 86 (`< 120 KB`) |
| Peso objetivo | `8 – 15 MB` | **`2.5 – 5.5 MB`** |
| Duración objetivo | `45 – 80 s` (nunca > 90 s; si pasa de 90 s, dividir en 2 videos) | Igual |

---

## 2. Voz Oficial y Caché (ElevenLabs)

- **Voz:** `Hale` — ID `dXtC3XhB9GtPusIpNtQx`
- **Modelo:** `eleven_multilingual_v2`
- **Endpoint:** `POST /v1/text-to-speech/{id}/with-timestamps?output_format=mp3_44100_128`
- **Ajustes cerrados (ritmo calmado y didáctico):**
  ```json
  {
    "speed": 0.98,
    "stability": 0.80,
    "similarity_boost": 0.76,
    "style": 0.58,
    "use_speaker_boost": true
  }
  ```
- **Clave local:** `~/.config/cf/elevenlabs.env` (`ELEVENLABS_API_KEY`)
- **Caché permanente:** `/home/keyce/Desktop/videos-tutoriales/.voz-cache/` (hash SHA-1 de `voz + modelo + ajustes + texto` → re-renders cuestan **0 caracteres**).
- **Respiro entre escenas:** `+1.05 s` después del final de cada beat de voz (`0.30 s` entrada + `0.75 s` asimilación visual).
- **SFX táctiles (generados con FFmpeg):**
  - `sfx-tap.mp3`: seno `860 Hz`, `65 ms`, volumen `0.18` (sincronizado al segundo exacto del toque del puntero).
  - `sfx-ok.mp3`: doble tono `640 Hz → 960 Hz`, volumen `0.16` (solo en confirmaciones exitosas de dinero).

---

## 3. Reglas Pedagógicas Obligatorias ("Cero Teletransportaciones")

1. **Nunca cambiar de pantalla por arte de magia:** antes de mostrar una pantalla, hoja o modal nuevo, el video SIEMPRE muestra la pantalla anterior, ilumina el botón exacto donde se entra, desliza el puntero, hace el toque (onda + `sfx-tap`) y ENTONCES entra la nueva pantalla.
2. **Enseñar todas las vías reales cuando existan:** ej. en pagos, explicar tanto la vía rápida (`Cobrar hoy`) como la vía general (`Préstamos` / `Clientes`).
3. **Cifras 100% coherentes al peso de principio a fin:** mismo cliente sintético (`Carlos Mendoza`, `María Fernanda Rojas`, negocio `Inversiones El Dorado` — **nunca datos reales de clientes**), mismo monto de cuota (`$30.000`), saldo que baja exactamente (`$210.000 → $180.000`), recibo con el mismo valor y `Caja` reflejando el mismo `+$30.000`.
4. **Cero mascota "Profe Fino" y cero zooms que recorten:** la app real es la protagonista absoluta (`object-fit: fill` a escala exacta, 0 píxeles recortados del segundo 0 al final).
5. **Subtítulos siempre activos:** legibles en la calle sin audio (`32 px` Inter Bold, pill oscura `rgba(12,13,18,0.92)` a `bottom: 58px`, máx 42 caracteres por línea, sincronizados palabra a palabra con `with-timestamps`).

---

## 4. Sistema Visual Cerrado (Obsidian-Glass Precision + Spotlight Quirúrgico)

Toda la geometría y estilos viven encapsulados en `scripts/video/remake-v3/plantilla-v3.mjs`:

- **Lienzo raíz:** `1080 × 1920`, fondo `#0B0C10` con doble resplandor dorado ambiental tenue + cuadrícula arquitectónica `54 × 54 px` (`rgba(255,255,255,0.022)`).
- **Cabecera editorial (`top: 40px`):**
  - Barra de progreso de `N` pasos (pastilla activa dorada de `54×5px`, completadas dorado tenue, pendientes blanco al 16%).
  - Kicker uppercase `28px` (`#F5C518` o `#86EFAC` en cierre).
  - Título `Montserrat 800`, `44px`, blanco puro.
- **Marco Obsidian-Glass Precision (`754 × 1532`, `top: 184px`, `left: 163px`, `padding: 6px`, `border-radius: 40px`):**
  - Bisel metálico gradiente champán/titanio (`152deg`) + destello especular superior (`196×2px`) + sombra profunda multicapa.
  - **Viewport interno exacto:** `742 × 1520` (`border-radius: 34px`), que es exactamente `1.80096×` el viewport móvil de Playwright (`412 × 844` @ `deviceScaleFactor: 2` → PNGs de `824 × 1688`).
- **Spotlight quirúrgico medido por DOM (nunca a ojo):**
  - El script de captura Playwright guarda `getBoundingClientRect()` + `borderRadius` de cada elemento objetivo en `coords.json`.
  - Si un modal se expande dinámicamente tras un clic (ej. chips de Nequi/Daviplata), se mide el desplazamiento exacto para que el recorte siga al elemento al píxel.
  - Doble capa SVG sincronizada: máscara oscura (`rgba(9,10,15,0.54)`) + borde fino dorado luminoso (`stroke-width: 2.5px`, `rgba(245,197,24,0.92)`, `feGaussianBlur stdDeviation="4"`).
  - Puntero táctil minimalista de cristal (`56×56px`, gradiente radial translúcido + aro blanco `2.5px`) + onda expansiva dorada al tocar.

---

## 5. Checklist de Calidad antes de Publicar Cualquier Video

1. `npx hyperframes check --json` → `0` errores en `lint`, `runtime`, `contrast`, `audio`.
2. `npx hyperframes snapshot --at "<tiempos clave>"` → inspección visual obligatoria de CADA spotlight en `contact-sheet.jpg` (confirmar que ningún borde corta texto ni queda desplazado).
3. Render master `1080×1920` + exportación web `720×1280` con `-movflags +faststart` + portada `.jpg`.
4. Actualizar `duracion`, `capitulos` y `actualizado` en `lib/tutoriales/catalogo.json`.
5. Copiar a `public/videos/profe/<serie>/<slug>.mp4` y `.jpg` y sincronizar al VPS:
   ```bash
   rsync -av public/videos/profe/ root@69.62.87.141:/home/cf-videos/profe/
   ```
6. **Nunca** hacer `git add` de archivos `.mp4` en `public/videos/profe/` (está en `.gitignore`).
