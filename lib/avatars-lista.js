// lib/avatars-lista.js — Colección oficial de 64 avatares ilustrados (WebP).
//
// Cuatro paquetes de 16 personajes originales (256x256 WebP, ~10 KB c/u)
// servidos como archivos estáticos desde `public/avatars/` vía `<img src>`.
// Ningún dibujo viaja incrustado en el bundle JS.

export const AVATAR_CATEGORIES = [
  { id: 'parodia', nombre: 'Héroes parodia' },
  { id: 'leyenda', nombre: 'Locos y leyendas' },
  { id: 'vip', nombre: 'Heroínas, oficios y animales' },
  { id: 'estilo', nombre: 'Jefes, calle y mascotas' },
]

export const AVATARS = [
  // ── Héroes parodia (16) ──
  { id: 'parodia-1',  nombre: 'Balde de Hierro',    categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-2',  nombre: 'Chico Capucha',      categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-3',  nombre: 'Gato Nocturno',      categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-4',  nombre: 'Súper Moneda',       categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-5',  nombre: 'Piloto Galáctico',   categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-6',  nombre: 'Sombra Morada',      categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-7',  nombre: 'Vikingo de Cartón',  categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-8',  nombre: 'Ciclista Rayo',      categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-9',  nombre: 'Pelo Eléctrico',     categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-10', nombre: 'Chef Robot',         categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-11', nombre: 'Caballero Colador',  categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-12', nombre: 'Pijama Tiburón',     categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-13', nombre: 'Don Químico',        categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-14', nombre: 'Profe Loco',         categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-15', nombre: 'Chica Neón',         categoria: 'parodia', ext: 'webp' },
  { id: 'parodia-16', nombre: 'Cubito',             categoria: 'parodia', ext: 'webp' },

  // ── Locos y leyendas (16) ──
  { id: 'leyenda-1',  nombre: 'Boxeador',           categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-2',  nombre: 'Luchador Estrella',  categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-3',  nombre: 'Súper Abuela',       categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-4',  nombre: 'Cyborg Neón',        categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-5',  nombre: 'Fantasma Sábana',    categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-6',  nombre: 'Momia Papel',        categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-7',  nombre: 'Vampiro de Feria',   categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-8',  nombre: 'Alien Turista',      categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-9',  nombre: 'Cafecito Feliz',     categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-10', nombre: 'Taco Cool',          categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-11', nombre: 'DJ Neón',            categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-12', nombre: 'Buzo Antiguo',       categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-13', nombre: 'Cavernícola',        categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-14', nombre: 'Samurái Cartón',     categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-15', nombre: 'Gladiador Dorado',   categoria: 'leyenda', ext: 'webp' },
  { id: 'leyenda-16', nombre: 'Faraón Cool',        categoria: 'leyenda', ext: 'webp' },

  // ── Heroínas, oficios y animales (16) ──
  { id: 'vip-1',      nombre: 'Chica Gamer',        categoria: 'vip',     ext: 'webp' },
  { id: 'vip-2',      nombre: 'Chica Turquesa',     categoria: 'vip',     ext: 'webp' },
  { id: 'vip-3',      nombre: 'Heroína Estrella',   categoria: 'vip',     ext: 'webp' },
  { id: 'vip-4',      nombre: 'Espía Pelirroja',    categoria: 'vip',     ext: 'webp' },
  { id: 'vip-5',      nombre: 'Reina de Hielo',     categoria: 'vip',     ext: 'webp' },
  { id: 'vip-6',      nombre: 'Doctora Pro',        categoria: 'vip',     ext: 'webp' },
  { id: 'vip-7',      nombre: 'Chef Parrillero',    categoria: 'vip',     ext: 'webp' },
  { id: 'vip-8',      nombre: 'Barbero Estilo',     categoria: 'vip',     ext: 'webp' },
  { id: 'vip-9',      nombre: 'Jugador 10',         categoria: 'vip',     ext: 'webp' },
  { id: 'vip-10',     nombre: 'Skater Urbano',      categoria: 'vip',     ext: 'webp' },
  { id: 'vip-11',     nombre: 'Explorador Safari',  categoria: 'vip',     ext: 'webp' },
  { id: 'vip-12',     nombre: 'Leñador Feliz',      categoria: 'vip',     ext: 'webp' },
  { id: 'vip-13',     nombre: 'Gorila Cool',        categoria: 'vip',     ext: 'webp' },
  { id: 'vip-14',     nombre: 'Panda Zen',          categoria: 'vip',     ext: 'webp' },
  { id: 'vip-15',     nombre: 'Bulldog Jefe',       categoria: 'vip',     ext: 'webp' },
  { id: 'vip-16',     nombre: 'Águila Piloto',      categoria: 'vip',     ext: 'webp' },

  // ── Jefes, calle y mascotas (16) ──
  { id: 'estilo-1',   nombre: 'El Jefe',            categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-2',   nombre: 'La Jefa',            categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-3',   nombre: 'Motero Pro',         categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-4',   nombre: 'Emprendedor',        categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-5',   nombre: 'Emprendedora',       categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-6',   nombre: 'Cafetero',           categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-7',   nombre: 'Astronauta',         categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-8',   nombre: 'Rey Dorado',         categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-9',   nombre: 'Reina Dorada',       categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-10',  nombre: 'Vaquero',            categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-11',  nombre: 'Pirata',             categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-12',  nombre: 'Mago Sabio',         categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-13',  nombre: 'Gato Ejecutivo',     categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-14',  nombre: 'León Dorado',        categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-15',  nombre: 'Zorro Listo',        categoria: 'estilo',  ext: 'webp' },
  { id: 'estilo-16',  nombre: 'Búho Sabio',         categoria: 'estilo',  ext: 'webp' },
]
