/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NEXT_BUILD_DIR ? { distDir: process.env.NEXT_BUILD_DIR } : {}),
  eslint: { ignoreDuringBuilds: true },
  /* ⚠ SIN EL CHEQUEO DE TIPOS EN EL BUILD (22 dic 2026). El proyecto es JS: ese
     paso solo revisa los tipos que Next genera para sus propias rutas, y es el
     que más memoria pide (más de 3 GB). En el VPS llenaba el swap y el OOM mató
     MariaDB dos veces (18 nov y 21 dic). Lo mismo que el lint de arriba. */
  typescript: { ignoreBuildErrors: true },
  /* Next.js 15: compilación en 1 solo proceso/worker con optimización de RAM
     para quedar bien por debajo del cgroup `MemoryMax=3G` del VPS (31 dic 2026). */
  experimental: {
    webpackMemoryOptimizations: true,
    webpackBuildWorker: false,
    cpus: 1,
  },
  compress: true,
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['pdfkit'],
  // optimizePackageImports (experimental) reescribia los imports de barril de
  // @/lib y @/components/ui y reordenaba modulos. Combinado con el scope
  // hoisting de webpack, eso producia "Cannot access 'aj' before
  // initialization" en produccion (un TDZ por import circular latente que el
  // reordenamiento destrababa). El build decia "compilado con exito" igual.
  // Se quito: era solo una optimizacion de tamaño/velocidad de build.
  webpack: (config, { isServer }) => {
    // En el VPS `deploy-sistema.sh` compila en una carpeta temporal nueva
    // (`NEXT_BUILD_DIR=.next-build`): la caché en memoria de webpack nunca se
    // reutiliza y consumía ~1 GB extra rozando el tope `MemoryMax=3G` (31 dic 2026).
    if (process.env.NEXT_BUILD_DIR) {
      config.cache = false
    }
    if (!isServer) {
      // Apagar la concatenacion de modulos (scope hoisting) en el cliente.
      // Es el mecanismo exacto del TDZ: al fusionar modulos en un mismo scope,
      // un import circular queda accediendo a una variable antes de
      // inicializarse. Sin fusion, cada modulo mantiene su closure y el ciclo
      // se resuelve de forma perezosa. Cuesta un poco de tamaño, nada mas.
      config.optimization = config.optimization || {}
      config.optimization.concatenateModules = false
    }
    return config
  },
  async rewrites() {
    return [
      // Servir fotos subidas via API route (Next.js no sirve archivos agregados a public/ despues del build)
      { source: '/uploads/:path*', destination: '/api/uploads/:path*' },
    ]
  },
  async redirects() {
    return [
      { source: '/register', destination: '/registro', permanent: true },
    ]
  },
  async headers() {
    return [
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          /* ⚠ WOMPI ESTABA FUERA DE LA LISTA, Y ESO ESCONDÍA UN BOTÓN ENTERO.
           *
           * El checkout de Wompi funcionaba —es un formulario que NAVEGA a su
           * dominio, y eso no lo limita `script-src`— pero el widget que guarda
           * el medio de pago es un `<script>` de `checkout.wompi.co` y un
           * `<iframe>` suyo. Sin estar en `script-src` y `frame-src`, el
           * navegador los bloquea EN SILENCIO: la tarjeta se pintaba y el botón
           * no aparecía nunca.
           *
           * Reportado así por el dueño: «no veo ningún botón, solamente un
           * aviso que dice lo de la suscripción». */
          /* ⚠ GOOGLE ADS (19 nov 2026). `app/layout.js` carga gtag desde el 30 jun y el
             registro manda la conversión (`send_to: 'AW-…'`), pero la política nunca
             incluyó a Google: el navegador bloqueaba el script y ninguna conversión
             llegaba. Son los dominios que Google pide para medir Ads. */
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.mercadopago.com https://http2.mlstatic.com https://connect.facebook.net https://checkout.wompi.co https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' http://localhost capacitor://localhost https://api.groq.com https://api.mercadopago.com https://events.mercadopago.com https://http2.mlstatic.com https://www.facebook.com https://checkout.wompi.co https://production.wompi.co https://www.googletagmanager.com https://www.google.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://pagead2.googlesyndication.com https://*.google-analytics.com https://*.doubleclick.net; frame-src https://td.doubleclick.net https://bid.g.doubleclick.net https://www.googletagmanager.com https://sdk.mercadopago.com https://www.mercadopago.com.co https://www.youtube.com https://checkout.wompi.co; object-src 'none'; base-uri 'self'" },
        ],
      },
    ]
  },
};

export default nextConfig;
