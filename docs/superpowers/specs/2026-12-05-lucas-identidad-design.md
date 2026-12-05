# Lucas: identidad, lugar en el sistema y el regalo de diciembre

**Fecha:** 5 dic 2026 · **Aprobado por:** Carlos («me gusta, escribe el diseño y sigue»)
**Lienzo:** https://claude.ai/artifact/4GdMnVU5VvXw4WutsWKvst — página «Ronda 4 · la voz en el sistema» (la aprobada) y «Ronda 3 · el símbolo», tabla «3 · La voz».
**Complementa:** `docs/superpowers/specs/2026-12-04-lucas-super-empleado-design.md` (lo que Lucas HACE). Este documento dice cómo SE VE y dónde vive. Manda sobre el §10 de aquel en lo visual.

## Por qué

Lucas ya hace trabajo de verdad: registra pagos, crea préstamos como presta cada negocio, pasa el cuaderno y pronto entrega informes. Pero en la app no se nota. Está repartido en 4 sitios sin peso propio y su pantalla parece un chat aparte. Carlos quiere que destaque, que se entienda como «un empleado» del usuario, que hable el mismo idioma visual del resto del sistema, y presentarlo como el regalo de diciembre.

## Lo que se decidió, en palabras de Carlos

- **Sin cara.** «No hay que darle una identidad literal… no hay que darle una cara como tal a Lucas, porque es una función de IA. Pero sí hay que darle un sentido, un diseño y una buena acomodación dentro del sistema». Se descartaron tres caras (ronda 1), un cobrador ilustrado (ronda 2) y tres símbolos (ronda 3).
- **El símbolo es «La voz».** Cuatro barras de esquinas redondas que forman una «L» y a la vez una onda de voz que baja: le hablas como a una persona y él pone orden. La última barra, dorada, es el resultado.
- **Por fuera: un flotante que respira y no tapa nada.** Más moderno que la ronda 1.
- **Por dentro: con el toque que ya tiene el sistema.** La banda negra con brillo dorado de las fichas, los círculos de acceso y las cifras que giran en rodillo como en el cobro.
- **El regalo:** «Diciembre con Lucas sin límite» hasta el 31. En enero cada plan vuelve a su cupo.

## La marca

- **Símbolo** (viewBox 64×64): barras de 9 de ancho, radio 4,5, apoyadas en y = 54: `(10,10,h44) (22,34,h20) (34,42,h12) (46,46,h8)`. Las tres primeras en el color del texto (`--cf-ink`, o `#F3F3F6` sobre negro). La cuarta en dorado (`--cf-gold`, o `#F5B824` sobre negro). Es el único dorado de la marca.
- **Logotipo:** símbolo + «Lucas» en Space Grotesk 700, con un tracking de −0,01em. El símbolo mide 1,3 veces la altura de la mayúscula.
- **Se lee en 20 px.** Por debajo de eso no se usa.
- **Estados, que son movimiento de las mismas barras, nunca otro dibujo:**
  - **quieto:** respira, las barras bajan hasta el 82 % en 3,2 s;
  - **trabajando o escuchando:** ecualizador, cada barra baja hasta el 40 % en 0,9 s con 0,12 s de desfase entre barras;
  - **listo:** se quedan quietas.
- **Movimiento reducido:** con `prefers-reduced-motion` las barras no se mueven en ningún estado.
- **Un solo componente:** `components/lucas/MarcaLucas.jsx` `{ tam, estado: 'quieto'|'trabaja'|'listo', sobreOscuro, conNombre }`. Todo sitio que muestre a Lucas lo usa; el destello (`Icono nombre="lucas"`) sale de todas partes.

## Por fuera

1. **El flotante (teléfono):**
   - **Lugar:** un círculo carbón de 58 px con el símbolo claro, en la columna derecha **justo encima del botón +**, alineado con él. No va sobre la barra de abajo, que no se toca.
   - **Espacio reservado:** toda pantalla donde aparece reserva el espacio, con un relleno inferior para que el último contenido termine por encima del flotante.
   - **Halo:** dorado suave (box-shadow) mientras respira.
   - **Se esconde:** en `/asistente`, en los formularios de `RUTAS_SIN_LUCAS` y en `PATRON_SIN_LUCAS`, con cualquier hoja o modal abierto, y mientras el menú + está abierto (como hoy).
2. **La cápsula:** cuando Lucas tiene algo para ti, el círculo se abre hacia la izquierda con dos líneas, por ejemplo «3 cosas para ti» y «Wilson lleva 19 días sin pagar». Se vuelve a cerrar a los 5 s.
   - **De dónde sale:** de `sugerencias()` (Task 10), solo con cifras reales mayores que 0.
   - **Cuántas veces:** como máximo una vez por sesión y por cambio de pantalla de primer nivel.
   - **Al tocarla:** abre Lucas.
3. **PC:** el mismo círculo con la marca reemplaza al botón «Lucas IA» de la esquina inferior derecha. La cápsula funciona igual. El panel lateral de Lucas en el Inicio de PC se queda, con la marca nueva.
4. **Los demás accesos se quedan con la marca nueva:** la barra «Pregúntale a Lucas» del menú +, la fila de Más y el `LucasSugiere` de las fichas. Se cambia el destello por `MarcaLucas` y no se mueve nada más.

## Por dentro (`/asistente` y la hoja del flotante)

De arriba abajo, en el teléfono:

1. **Banda negra** (lenguaje de `CabeceraDetalle`): resplandor dorado en la esquina superior derecha, botón Volver y, a la derecha, el chip de cupo.
   - **Chip de cupo:** en diciembre dice «Sin límite hasta el 31», con borde dorado. El resto del año dice «N de M hoy», como el contador actual.
   - **Debajo:** logotipo grande (símbolo de 44 px y «Lucas» de 34 px). El símbolo está «trabajando» mientras Lucas piensa y «quieto» el resto del tiempo.
   - **Dos cifras en rodillo**, como en el cobro:
     - **«Hoy te hizo N encargos»:** acciones confirmadas hoy, del `Evento lucas_accion` de la Task 8.
     - **«Esperan tu visto bueno N»:** gastos pendientes más préstamos en `pendiente_aprobacion`.
   - **Con cero se dice cero**, no se esconde: el cero es un dato.
2. **Hoja clara** que sube sobre la banda, con radio 20 arriba.
   - **Círculos de acceso** (`AccesosCirculos`): Cobro (dorado), Préstamo, Gasto, Cuaderno e Informe. Cada uno empieza en el chat la pregunta justa de ese encargo, no una pregunta genérica.
   - **«Te lo hago ya»:** las sugerencias reales de la Task 10, hasta 3 filas con su cifra (una en rojo si es mora fuerte). Al tocarla se le pide a Lucas.
   - **Con conversación:** los círculos y «Te lo hago ya» se pliegan y quedan las burbujas, con `PlanCard`, `AccionCard` y `ArchivoCard` dentro.
3. **Barra para pedirle:**
   - un campo «Escríbele…» con el clip dentro, para adjuntar foto, Excel o PDF (Task 9);
   - a la derecha, el **botón de hablarle, que es el símbolo**: círculo carbón de 64 px. Mientras se mantiene apretado, las barras hacen de ecualizador con la voz.
   - Se conserva TODO lo que hace hoy `VoiceInput`, porque un rediseño pierde funciones en silencio. Debajo va el rótulo «Mantén para hablarle».
4. **PC:** banda negra a todo el ancho y debajo dos columnas: la conversación a la izquierda, y los accesos con «Te lo hago ya» a la derecha. PC muestra tabla y el teléfono fichas.

## El regalo de diciembre

- **Qué recibe el usuario:** del despliegue al **31 dic 2026 a las 23:59 de Bogotá**, Lucas sin cupo diario para todos los negocios y planes.
  - **Se mantienen** el freno contra ráfagas (10 por minuto) y un tope de protección de **500 mensajes al día por negocio**, que nadie usa a mano y que, si se toca, se anota como abuso.
  - **El 1 de enero** vuelve `cupoLucas`: 20 en prueba, 5 en Inicial y Básico, 20, 60 y 200 en los demás.
  - **Dónde vive la fecha:** en `lib/lucas/cupo.js` (`REGALO_HASTA`), como única fuente.
  - **Cómo se implementa:** mientras dura el regalo, `cupoLucas({ plan, enPrueba, ahora })` devuelve 500, y `/api/asistente/uso` añade `regalo: { hasta }`. La pantalla muestra «Sin límite hasta el 31» en vez de «N de M».
- **La pantalla del regalo** (una vez por persona, al abrir la app en diciembre):
  - **Fondo y título:** fondo `#0E0F12` con resplandor dorado y «Tu regalo de diciembre» en dorado.
  - **Animación:** las cuatro barras se levantan una a una en 0,18 s, y la dorada suelta un destello. «Lucas» se cierra letra a letra y después aparece «Trabaja para ti sin límite hasta el 31 de diciembre».
  - **Texto de ejemplo:** «Dile "María me pagó 20 mil" o mándale una foto de tu cuaderno. Él lo deja listo; tú confirmas.»
  - **Botones:** «Háblale a Lucas» (dorado, abre Lucas) y «Después» (cierra).
  - **Se guarda:** en el teléfono y como `Evento lucas_regalo` con `{ accion: 'visto'|'acepto'|'despues' }`, para medirlo.
  - **No sale:** a quien no puede usar Lucas, ni después del 31.
- **En el teléfono:** la pantalla del regalo toma la pantalla entera. En PC es un diálogo centrado de 480 px con la misma animación.

## Restricciones

- No se toca la barra de abajo (la pill). Nada de emojis: SVG en línea. Se usan los tokens de `app/tokens-2026.css`, sin hex nuevos fuera de los ya usados en banda y pantalla oscura.
- **El dorado de `DESIGN.md`** queda en tres cosas: la cifra principal, la acción primaria y el foco. La marca suma un acento, la cuarta barra, igual que el signo dorado del botón + carbón. No hay más dorado.
- **Nunca tapar:** se comprueba con `elementFromPoint` a 360 y 412 px y en escritorio, en Inicio, Clientes, Rutas, Caja y en una ficha. Se mira además la última fila de cada pantalla.
- Se sube `CACHE_NAME` en el mismo despliegue.
- **El modo oscuro también:** la marca sobre `--cf-card` oscuro usa las tintas del tema.

## No es esto

- Ni personaje, ni cara, ni mascota. Capi no se toca.
- No cambia cómo habla Lucas: sus reglas de voz siguen siendo las de `REGLAS_DE_VOZ`.
- No es una campaña de WhatsApp ni de notificaciones. El regalo se anuncia dentro de la app.

## Enfoques considerados

1. **Una cara** (tres estilos, y después un cobrador joven ilustrado): descartado por Carlos, porque Lucas es una función de IA y no una persona.
2. **Un símbolo con sentido**, aplicado al flotante, a la banda y al regalo: **elegido**. Se probaron cuatro (la ruta, el encargo, la voz, el sello) y Carlos escogió **la voz**.
3. **Solo pulir lo que hay** (el destello, el chat, la tarjeta del Inicio): descartado en la ronda 1 porque no destaca ni sorprende.

## Lo que decide quien construya (decisiones mías, que Carlos puede corregir)

- El tope de protección de 500 al día en diciembre, para que «sin límite» no sea una puerta abierta a un abuso que cuesta plata.
- La cápsula: una vez por sesión y por cambio de pantalla de primer nivel, y se cierra a los 5 s.
- La pantalla del regalo se ve una vez por persona, no por negocio, porque el cobrador también usa Lucas.
- El círculo Cobro es dorado: es la acción primaria de la hoja.
