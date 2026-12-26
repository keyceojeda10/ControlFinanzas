// lib/avatars.js — Los avatares del perfil.
//
// ══ COLECCIÓN ILUSTRADA PROPIA (2026) ═══════════════════════════════════════
//
// 64 personajes originales ilustrados en estilo geométrico flat-shaded (4 packs
// de 16: Héroes parodia, Locos y leyendas, Heroínas/oficios/animales y Jefes/
// calle/mascotas). Viven como WebP ligeros (`256x256`, ~10 KB c/u) en
// `public/avatars/` y se sirven desde el mismo dominio (100 % offline-safe).
//
// ⚠ NO SE INCRUSTAN EN EL JS. Como archivos estáticos, el navegador descarga
// SOLO el elegido en la cabecera (~10 KB) y los demás en lazy-load únicamente
// cuando alguien abre el selector de perfil.
//
// ⚠ NADIE PIERDE EL AVATAR QUE YA ELIGIÓ. `HEREDADOS` traduce TODOS los juegos
// anteriores (símbolos, personajes viejos, dibujados y las 12 familias DiceBear)
// a personajes equivalentes de la colección nueva.

import { AVATARS as LISTA, AVATAR_CATEGORIES as CATS } from './avatars-lista'

export const AVATAR_CATEGORIES = CATS
export const AVATARS = LISTA.map((a) => ({ ...a, src: `/avatars/${a.id}.${a.ext || 'svg'}` }))

// Mapeo determinista de las familias DiceBear anteriores (1..12) hacia los 64 nuevos.
function mapFamilia(prefijo, destinos) {
  const out = {}
  for (let i = 1; i <= 12; i++) out[`${prefijo}-${i}`] = destinos[(i - 1) % destinos.length]
  return out
}

const HEREDADOS = {
  // ── Juego 1: símbolos ──
  lightning: 'parodia-8', bars: 'estilo-1', chart: 'estilo-1', crown: 'estilo-8',
  coin: 'parodia-4', diamond: 'estilo-9', gem: 'estilo-9', pyramid: 'leyenda-16',
  star: 'vip-3', eagle: 'vip-16', eye: 'estilo-16', bull: 'vip-15',

  // ── Juego 2: personajes viejos y caritas ──
  ironman: 'parodia-1', capitan: 'parodia-4', spiderman: 'parodia-2', wolverine: 'leyenda-1',
  pantera: 'parodia-3', thor: 'parodia-7', hulk: 'parodia-10', deadpool: 'parodia-6',
  thanos: 'leyenda-4', venom: 'leyenda-7', mike: 'leyenda-8', stitch: 'parodia-12',
  osito: 'vip-14', grogu: 'leyenda-8', baymax: 'estilo-7', olaf: 'vip-5',
  jack: 'leyenda-5', elsa: 'vip-5',
  feliz: 'estilo-4', cool: 'estilo-1', amor: 'estilo-2', risa: 'vip-12',
  guino: 'leyenda-3', dormido: 'leyenda-9',
  paleta: 'leyenda-9', hotdog: 'leyenda-10', helado: 'leyenda-9', galleta: 'leyenda-10',
  pizza: 'vip-7', palomitas: 'leyenda-10', dona: 'leyenda-9', hamburguesa: 'vip-7',
  taco: 'leyenda-10', sushi: 'vip-14',
  gato: 'estilo-13', panda: 'vip-14', zorro: 'estilo-15', leon: 'estilo-14',
  conejo: 'vip-2', koala: 'vip-14', pinguino: 'parodia-12', dinosaurio: 'leyenda-13',
  sol: 'estilo-8', hongo: 'leyenda-13', flor: 'estilo-5', nube: 'estilo-7',
  cactus: 'estilo-10', aguacate: 'leyenda-10',
  unicornio: 'vip-2', mono: 'vip-13', alien: 'leyenda-8', ninja: 'parodia-6',
  astronauta: 'estilo-7', pirata: 'estilo-11', fantasma: 'leyenda-5', estrella: 'vip-3',

  // ── Juego 3: los dibujados a mano ──
  'p-corto-negro': 'estilo-1', 'p-largo-castano': 'estilo-2', 'p-rizado': 'estilo-5',
  'p-mono': 'vip-6', 'p-trenzas': 'vip-5', 'p-gafas': 'parodia-13',
  'p-barba': 'vip-12', 'p-canas': 'leyenda-3', 'p-panuelo': 'estilo-10',
  'p-gorra': 'vip-10', 'p-sombrero': 'estilo-6', 'p-rubio': 'parodia-7',
  'p-rojizo': 'vip-4', 'p-calvo': 'parodia-13',
  'o-cobrador': 'estilo-3', 'o-tendero': 'estilo-4', 'o-campo': 'estilo-6',
  'o-taller': 'parodia-1', 'o-costura': 'leyenda-3', 'o-obra': 'parodia-11',
  'o-barberia': 'vip-8', 'o-panaderia': 'vip-7',
  'a-gato': 'estilo-13', 'a-perro': 'vip-15', 'a-oso': 'vip-14', 'a-zorro': 'estilo-15',
  'a-conejo': 'vip-2', 'a-panda': 'vip-14', 'a-leon': 'estilo-14', 'a-buho': 'estilo-16',
  'a-pinguino': 'parodia-12', 'a-rana': 'leyenda-8',
  'd-billete': 'estilo-1', 'd-moneda': 'parodia-4', 'd-alcancia': 'estilo-8',
  'd-caja': 'estilo-2', 'd-grafica': 'estilo-4', 'd-maletin': 'estilo-1',
  'd-recibo': 'estilo-5', 'd-cuaderno': 'estilo-6',
  'n-sol': 'estilo-8', 'n-luna': 'estilo-7', 'n-arbol': 'vip-12',
  'n-montana': 'vip-11', 'n-flor': 'estilo-5', 'n-cactus': 'estilo-10',
  'c-cafe': 'leyenda-9', 'c-pan': 'vip-7', 'c-fruta': 'leyenda-10',
  'c-helado': 'leyenda-9', 'c-arepa': 'estilo-6', 'c-pizza': 'vip-7',
  'f-anillos': 'leyenda-4', 'f-diagonal': 'leyenda-11', 'f-cuartos': 'parodia-16',
  'f-ondas': 'leyenda-12', 'f-rombo': 'estilo-9', 'f-rayas': 'parodia-8',
  'f-sol-abstracto': 'leyenda-16', 'f-cuadros': 'parodia-16',

  // ── Juego 4: familias DiceBear anteriores (todos los usuarios conservan avatar) ──
  ...mapFamilia('caras',      ['estilo-1', 'estilo-2', 'estilo-4', 'estilo-5', 'vip-1', 'vip-2', 'vip-6', 'vip-8', 'vip-9', 'vip-10', 'vip-11', 'vip-12']),
  ...mapFamilia('rostro',     ['estilo-4', 'estilo-5', 'estilo-6', 'estilo-10', 'vip-3', 'vip-4', 'vip-5', 'vip-7', 'leyenda-1', 'leyenda-3', 'parodia-13', 'parodia-14']),
  ...mapFamilia('trazo',      ['estilo-1', 'estilo-2', 'estilo-3', 'estilo-6', 'vip-8', 'vip-10', 'vip-11', 'vip-12', 'leyenda-11', 'leyenda-13', 'parodia-15', 'parodia-16']),
  ...mapFamilia('caritas',    ['leyenda-9', 'leyenda-10', 'leyenda-5', 'leyenda-6', 'leyenda-8', 'parodia-12', 'estilo-13', 'estilo-14', 'estilo-15', 'estilo-16', 'vip-13', 'vip-14']),
  ...mapFamilia('robots',     ['parodia-1', 'parodia-5', 'parodia-10', 'parodia-11', 'leyenda-4', 'leyenda-12', 'estilo-7', 'parodia-16', 'leyenda-14', 'leyenda-15', 'parodia-6', 'parodia-8']),
  ...mapFamilia('geek',       ['parodia-14', 'vip-1', 'leyenda-11', 'parodia-16', 'parodia-5', 'leyenda-4', 'estilo-7', 'parodia-9', 'parodia-2', 'parodia-3', 'leyenda-8', 'parodia-15']),
  ...mapFamilia('dinero',     ['estilo-1', 'estilo-2', 'parodia-4', 'estilo-8', 'estilo-9', 'estilo-6', 'estilo-4', 'estilo-5', 'leyenda-16', 'estilo-14', 'vip-15', 'vip-16']),
  ...mapFamilia('premios',    ['estilo-8', 'estilo-9', 'vip-3', 'leyenda-2', 'leyenda-15', 'vip-9', 'parodia-4', 'parodia-7', 'parodia-9', 'leyenda-14', 'estilo-14', 'vip-16']),
  ...mapFamilia('gestos',     ['estilo-4', 'estilo-5', 'vip-1', 'vip-2', 'leyenda-1', 'leyenda-3', 'vip-7', 'vip-10', 'vip-12', 'parodia-3', 'parodia-15', 'leyenda-11']),
  ...mapFamilia('sonrisas',   ['estilo-2', 'estilo-4', 'estilo-5', 'vip-1', 'vip-2', 'vip-6', 'vip-7', 'vip-9', 'vip-12', 'leyenda-3', 'leyenda-9', 'leyenda-10']),
  ...mapFamilia('garabatos',  ['parodia-16', 'leyenda-5', 'leyenda-6', 'leyenda-7', 'leyenda-8', 'leyenda-9', 'leyenda-10', 'leyenda-13', 'parodia-10', 'parodia-12', 'vip-13', 'vip-14']),
  ...mapFamilia('retratos',   ['estilo-1', 'estilo-2', 'estilo-3', 'estilo-6', 'estilo-10', 'estilo-11', 'estilo-12', 'vip-4', 'vip-5', 'vip-8', 'vip-11', 'parodia-13']),

  // ── Tandas aún más antiguas ──
  ...mapFamilia('avataaars',  ['estilo-1', 'estilo-2', 'estilo-4', 'estilo-5', 'vip-1', 'vip-2', 'vip-6', 'vip-8', 'vip-9', 'vip-10', 'vip-11', 'vip-12']),
  ...mapFamilia('aventura',   ['estilo-10', 'estilo-11', 'estilo-12', 'vip-11', 'vip-12', 'leyenda-12', 'leyenda-13', 'leyenda-14', 'leyenda-15', 'leyenda-16', 'parodia-7', 'parodia-11']),
  ...mapFamilia('bottts',     ['parodia-1', 'parodia-5', 'parodia-10', 'parodia-11', 'leyenda-4', 'leyenda-12', 'estilo-7', 'parodia-16', 'leyenda-14', 'leyenda-15', 'parodia-6', 'parodia-8']),
  ...mapFamilia('frikis',     ['parodia-14', 'vip-1', 'leyenda-11', 'parodia-16', 'parodia-5', 'leyenda-4', 'estilo-7', 'parodia-9', 'parodia-2', 'parodia-3', 'leyenda-8', 'parodia-15']),
  ...mapFamilia('glass',      ['estilo-8', 'estilo-9', 'vip-3', 'leyenda-2', 'leyenda-15', 'vip-9', 'parodia-4', 'parodia-7', 'parodia-9', 'leyenda-14', 'estilo-14', 'vip-16']),
  ...mapFamilia('lorelei',    ['estilo-2', 'estilo-5', 'vip-1', 'vip-2', 'vip-3', 'vip-4', 'vip-5', 'vip-6', 'estilo-9', 'leyenda-3', 'parodia-15', 'estilo-13']),
  ...mapFamilia('notion',     ['estilo-1', 'estilo-2', 'estilo-3', 'estilo-4', 'estilo-5', 'estilo-6', 'vip-8', 'vip-10', 'vip-11', 'vip-12', 'leyenda-11', 'parodia-13']),
  ...mapFamilia('peeps',      ['estilo-1', 'estilo-2', 'estilo-3', 'estilo-6', 'estilo-10', 'estilo-11', 'estilo-12', 'vip-4', 'vip-5', 'vip-8', 'vip-11', 'parodia-13']),
  ...mapFamilia('pixel',      ['parodia-16', 'parodia-1', 'parodia-2', 'parodia-3', 'parodia-5', 'parodia-6', 'parodia-8', 'parodia-9', 'parodia-10', 'parodia-11', 'parodia-12', 'leyenda-4']),
  ...mapFamilia('shapes',     ['leyenda-4', 'leyenda-11', 'leyenda-16', 'estilo-7', 'estilo-8', 'estilo-9', 'parodia-4', 'parodia-8', 'parodia-16', 'vip-3', 'vip-15', 'vip-16']),
  ...mapFamilia('thumbs',     ['leyenda-9', 'leyenda-10', 'leyenda-5', 'leyenda-6', 'leyenda-8', 'parodia-12', 'estilo-13', 'estilo-14', 'estilo-15', 'estilo-16', 'vip-13', 'vip-14']),
}

export function getAvatarById(id) {
  if (!id) return null
  const directo = AVATARS.find((a) => a.id === id)
  if (directo) return directo
  const heredado = HEREDADOS[id]
  return heredado ? AVATARS.find((a) => a.id === heredado) ?? null : null
}

/** Los ids que ya no existen pero se siguen resolviendo. Lo usa la prueba. */
export const IDS_HEREDADOS = HEREDADOS
