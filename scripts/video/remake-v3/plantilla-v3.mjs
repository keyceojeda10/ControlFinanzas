// scripts/video/remake-v3/plantilla-v3.mjs
// Motor reutilizable del Estándar V3 de tutoriales (Control Finanzas).
// Genera HTML/CSS/SVG/GSAP determinista para HyperFrames + exportación web faststart.

import { execFileSync } from 'node:child_process'

export const STAGE_W = 742
export const STAGE_H = 1520
export const VIEWPORT_W = 412
export const VIEWPORT_H = 844

export const VOZ_OFICIAL = {
  id: 'dXtC3XhB9GtPusIpNtQx', // Hale — voz oficial Control Finanzas
  modelo: 'eleven_multilingual_v2',
  ajustes: {
    speed: 0.98,
    stability: 0.80,
    similarity_boost: 0.76,
    style: 0.58,
    use_speaker_boost: true,
  },
}

/**
 * Escala un rectángulo medido con getBoundingClientRect() en viewport 412x844
 * al stage interno exacto 742x1520 (factor 1.80096 idéntico en X e Y).
 */
export function scaleBox(raw, padX = 4, padY = 4, viewport = { width: VIEWPORT_W, height: VIEWPORT_H }) {
  const sx = STAGE_W / viewport.width
  const sy = STAGE_H / viewport.height
  const x = Math.max(2, Number((raw.x * sx - padX).toFixed(1)))
  const y = Math.max(2, Number((raw.y * sy - padY).toFixed(1)))
  const w = Math.min(STAGE_W - x - 2, Number((raw.w * sx + padX * 2).toFixed(1)))
  const h = Math.min(STAGE_H - y - 2, Number((raw.h * sy + padY * 2).toFixed(1)))
  const rx = Number(Math.min((raw.r ?? 12) * sx + 2, h / 2, w / 2).toFixed(1))
  const cx = Number((x + w / 2).toFixed(1))
  const cy = Number((y + h / 2).toFixed(1))
  return { x, y, w, h, rx, cx, cy }
}

/** CSS compartido del marco Obsidian-Glass Precision, header de pasos, spotlight y puntero. */
export function sharedStyles(prefix) {
  return `
    #root {
      position: absolute;
      inset: 0;
      overflow: hidden;
      font-family: 'Inter', sans-serif;
    }
    .${prefix}-top {
      position: absolute;
      top: 40px;
      left: 72px;
      right: 72px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      z-index: 15;
    }
    .${prefix}-steps {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 2px;
    }
    .${prefix}-dot {
      width: 28px;
      height: 5px;
      border-radius: 99px;
      background: rgba(255, 255, 255, 0.16);
    }
    .${prefix}-dot.done {
      background: rgba(245, 197, 24, 0.45);
    }
    .${prefix}-dot.active {
      width: 54px;
      background: linear-gradient(90deg, #F5C518 0%, #FFE07D 100%);
      box-shadow: 0 0 14px rgba(245, 197, 24, 0.55);
    }
    .${prefix}-kicker {
      color: #F5C518;
      font-size: 28px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .${prefix}-title {
      font-family: 'Montserrat', 'Inter', sans-serif;
      font-size: 44px;
      font-weight: 800;
      color: #FFFFFF;
      text-align: center;
      letter-spacing: -0.025em;
      line-height: 1.06;
    }
    .${prefix}-frame {
      position: absolute;
      top: 184px;
      left: 163px;
      width: 754px;
      height: 1532px;
      padding: 6px;
      border-radius: 40px;
      background: linear-gradient(
        152deg,
        rgba(255, 232, 165, 0.46) 0%,
        rgba(255, 255, 255, 0.18) 22%,
        rgba(38, 41, 52, 0.88) 54%,
        rgba(255, 255, 255, 0.10) 82%,
        rgba(245, 197, 24, 0.30) 100%
      );
      box-shadow:
        0 48px 120px rgba(0, 0, 0, 0.80),
        0 14px 36px rgba(0, 0, 0, 0.55),
        0 0 90px rgba(245, 197, 24, 0.08);
    }
    .${prefix}-glint {
      position: absolute;
      top: 1px;
      left: 50%;
      width: 196px;
      height: 2px;
      margin-left: -98px;
      border-radius: 99px;
      background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,244,210,0.85) 50%, rgba(255,255,255,0) 100%);
      pointer-events: none;
      z-index: 25;
    }
    .${prefix}-stage {
      position: relative;
      width: ${STAGE_W}px;
      height: ${STAGE_H}px;
      border-radius: 34px;
      overflow: hidden;
      background: #141519;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);
    }
    .${prefix}-screen {
      position: absolute;
      inset: 0;
      width: ${STAGE_W}px;
      height: ${STAGE_H}px;
      display: block;
      object-fit: fill;
    }
    .${prefix}-veil {
      position: absolute;
      inset: 0;
      width: ${STAGE_W}px;
      height: ${STAGE_H}px;
      pointer-events: none;
      opacity: 0;
      z-index: 12;
    }
    .${prefix}-pointer {
      position: absolute;
      left: 0;
      top: 0;
      width: 56px;
      height: 56px;
      margin-left: -28px;
      margin-top: -28px;
      border-radius: 999px;
      background: radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.52), rgba(255, 255, 255, 0.18));
      border: 2.5px solid rgba(255, 255, 255, 0.96);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.50), 0 0 18px rgba(245, 197, 24, 0.30);
      opacity: 0;
      pointer-events: none;
      z-index: 20;
    }
    .${prefix}-ripple {
      position: absolute;
      left: 0;
      top: 0;
      width: 62px;
      height: 62px;
      margin-left: -31px;
      margin-top: -31px;
      border-radius: 999px;
      border: 2.5px solid rgba(245, 197, 24, 0.92);
      opacity: 0;
      pointer-events: none;
      z-index: 19;
    }
  `
}

export function stepDotsHtml(prefix, activeIndex, totalSteps = 5) {
  return Array.from({ length: totalSteps }, (_, i) => i + 1)
    .map((n) => `<div class="${prefix}-dot${n < activeIndex ? ' done' : n === activeIndex ? ' active' : ''}"></div>`)
    .join('')
}

export function spotlightSvg(prefix, initBox) {
  return `
      <svg id="${prefix}-veil" class="${prefix}-veil" viewBox="0 0 ${STAGE_W} ${STAGE_H}" preserveAspectRatio="none">
        <defs>
          <mask id="${prefix}-spot-mask">
            <rect x="0" y="0" width="${STAGE_W}" height="${STAGE_H}" fill="white" />
            <rect id="${prefix}-hole" x="${initBox.x}" y="${initBox.y}" width="${initBox.w}" height="${initBox.h}" rx="${initBox.rx}" fill="black" />
          </mask>
          <filter id="${prefix}-ring-glow" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect x="0" y="0" width="${STAGE_W}" height="${STAGE_H}" fill="rgba(9, 10, 15, 0.54)" mask="url(#${prefix}-spot-mask)" />
        <rect
          id="${prefix}-ring"
          x="${initBox.x}" y="${initBox.y}" width="${initBox.w}" height="${initBox.h}" rx="${initBox.rx}"
          fill="none"
          stroke="rgba(245, 197, 24, 0.92)"
          stroke-width="2.5"
          filter="url(#${prefix}-ring-glow)"
        />
      </svg>
  `
}

export function setHoleAndRing(prefix, b, at, dur = 0.55) {
  const attrs = `{ x: ${b.x}, y: ${b.y}, width: ${b.w}, height: ${b.h}, rx: ${b.rx} }`
  if (dur === 0) {
    return `
      tl.set("#${prefix}-hole", { attr: ${attrs} }, ${at});
      tl.set("#${prefix}-ring", { attr: ${attrs} }, ${at});`
  }
  return `
    tl.to("#${prefix}-hole", { attr: ${attrs}, duration: ${dur}, ease: "power3.inOut" }, ${at});
    tl.to("#${prefix}-ring", { attr: ${attrs}, duration: ${dur}, ease: "power3.inOut" }, ${at});`
}

export function tapAnim(prefix, targetBox, startX, startY, glideAt, tapAt, hideAt = null) {
  return `
    tl.fromTo("#${prefix}-pointer", { opacity: 0, x: ${startX}, y: ${startY}, scale: 1.15 }, { opacity: 1, x: ${targetBox.cx}, y: ${targetBox.cy}, scale: 1, duration: ${(tapAt - glideAt).toFixed(2)}, ease: "power3.out", immediateRender: false }, ${glideAt});
    tl.to("#${prefix}-pointer", { scale: 0.76, duration: 0.13, ease: "power2.in" }, ${tapAt});
    tl.to("#${prefix}-pointer", { scale: 1, duration: 0.18, ease: "power2.out" }, ${(tapAt + 0.14).toFixed(2)});
    tl.fromTo("#${prefix}-ripple", { x: ${targetBox.cx}, y: ${targetBox.cy}, opacity: 0.92, scale: 0.48 }, { opacity: 0, scale: 2.15, duration: 0.65, ease: "power2.out", immediateRender: false }, ${(tapAt + 0.02).toFixed(2)});
    ${hideAt != null ? `tl.to("#${prefix}-pointer", { opacity: 0, duration: 0.25, ease: "power2.out" }, ${hideAt});` : ''}
  `
}

export function buildCaptionsHtml(allCues, totalDur) {
  const captionDivs = allCues
    .map((c, idx) => {
      const next = allCues[idx + 1]
      const rawEnd = c.end + 0.14
      const clampedEnd = next ? Math.min(rawEnd, next.start - 0.04) : rawEnd
      const dur = Math.max(0.35, Number((clampedEnd - c.start).toFixed(2)))
      const safeText = c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      return `    <div id="cap-${idx + 1}" class="clip cap-box" data-start="${c.start}" data-duration="${dur}">
      <div class="cap-pill">${safeText}</div>
    </div>`
    })
    .join('\n')

  return `<template>
  <style>
    #root { position: absolute; inset: 0; overflow: hidden; font-family: 'Inter', sans-serif; pointer-events: none; }
    .cap-box { position: absolute; left: 72px; right: 72px; bottom: 58px; display: flex; justify-content: center; align-items: center; }
    .cap-pill {
      display: inline-block; max-width: 920px; padding: 16px 30px; border-radius: 18px;
      background: rgba(12, 13, 18, 0.92); border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55); color: #FFFFFF;
      font-size: 32px; font-weight: 700; line-height: 1.24; text-align: center; letter-spacing: -0.01em;
    }
  </style>
  <div id="root" data-composition-id="captions" data-width="1080" data-height="1920">
${captionDivs}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.to({}, { duration: ${totalDur} }, 0);
    window.__timelines["captions"] = tl;
  </script>
</template>`
}

/**
 * Convierte un master 1080x1920 a la versión ligera web 720x1280 con faststart
 * y extrae una portada JPG limpia en el segundo indicado.
 */
export function exportarWebFaststart(masterMp4, destMp4, destJpg, posterSec = 12) {
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', masterMp4,
    '-vf', 'scale=720:1280:flags=lanczos',
    '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    destMp4,
  ])
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-ss', String(posterSec),
    '-i', destMp4,
    '-vframes', '1',
    '-q:v', '3',
    destJpg,
  ])
}
