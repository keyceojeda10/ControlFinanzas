# Lucas: botones de opciones y Lucas en las fichas — diseño corto

Fecha: 5 dic 2026 · Aprobado por Carlos («dale a todo») sobre la propuesta del mismo día.
Plan: `docs/superpowers/plans/2026-12-04-lucas-super-empleado.md`, Tasks 18 y 19.

## Por qué

Carlos: «¿le puede dar como unas tarjetas o unos botones para que seleccione el modo de interés?… u otras opciones en cualquier otro proceso». Y: «Lucas está presente entre comillas en muchas tarjetas… pero son solamente recomendaciones con el sello de Lucas. Sería conveniente colocar un Lucas real en esas tarjetas».

Hoy Lucas pregunta en texto y la persona tiene que escribir la respuesta. Y el sello «Lucas te sugiere» de la ficha del cliente es una regla fija: no lleva a Lucas.

## 1 · Botones de opciones (Task 18)

- Herramienta `ofrecer_opciones { pregunta, tipo, opciones? }`. No escribe ni se confirma.
- Bajo la pregunta salen botones; tocar uno le contesta a Lucas con ese texto, como si se escribiera. Cuenta como un mensaje del cupo.
- Las opciones salen de los datos, no del modelo, cuando hay datos:
  - `modo`: primero «Como siempre» con la receta más usada del negocio (`comoPresta`), luego Clásico, De una vez, Globo, Sobre saldo y Manual, cada uno con una línea que dice qué es.
  - `cuenta`: Efectivo y las cuentas activas del negocio (`/api/metodos-pago`).
  - `libre`: las arma el modelo con lo que consultó (cuál de dos clientes con su cédula, cuál préstamo con cuota y saldo, frecuencia, «¿500 mil?»). De 2 a 6, texto corto, sin ids.
- Solo los botones del último mensaje se pueden tocar; los viejos quedan como registro.

## 2 · Lucas en las fichas (Task 19)

- La recomendación fija se queda como está (instantánea y gratis). **El sello se vuelve una puerta**: «Pregúntale a Lucas» abre Lucas en una hoja, sin salir de la pantalla, que ya sabe de qué cliente o préstamo se trata.
- La hoja trae accesos de ese caso (anotar un pago, prestarle de nuevo, cómo va pagando / cuánto para saldar) y el campo para preguntar lo que sea.
- Sitios: la tarjeta «Lucas te sugiere» de la ficha del cliente y la ficha del préstamo. *Mi decisión:* también el panel de Lucas del Inicio en PC pasa a una columna (hoy le caben dos dentro de 396 px).
- La ruta recibe `contexto { tipo: cliente|prestamo, id, nombre }`, lo valida (id con forma de id, nombre sin saltos de línea y corto) y se lo dice al modelo: «cuando diga él o ella, es este». Los permisos los siguen poniendo las rutas de la app con la cookie de quien pregunta.

## Lo que no se hace

- Lucas no escribe con IA la recomendación de cada ficha al abrirla: costaría un mensaje y 2–3 s por ficha abierta.
- No se toca la pill ni se añaden pantallas.

## Enfoques considerados

- Botones dibujados por el modelo en el texto (markdown): descartado, no se pueden validar ni tocar.
- Opciones siempre del modelo: descartado para modo y cuenta, porque esas tienen fuente de verdad en el negocio.
- Lucas embebido en la tarjeta con su propio campo: descartado, una ficha con un chat adentro se come la pantalla; la hoja se abre solo si se pide.
