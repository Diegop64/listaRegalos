# Listas de regalos

Cada persona crea su lista (texto, fotos o ambas), pasa el enlace y los demás van tachando lo que compran. Se ve qué está tachado, nunca quién lo ha hecho.

- **Terminar la lista:** "Terminar" da dos enlaces, uno para quienes regalan y otro solo para quien la ha creado, con el que puede añadir o quitar regalos cuando quiera.
- **Al entrar por primera vez** se pregunta "¿Son para ti?". A quien dice que sí no se le enseña lo tachado en ese dispositivo.
- **Tachar:** se toca la ficha del regalo y queda tachada para todos al momento. Quien la ha tachado la vuelve a tocar para deshacerlo.
- **Lista o cuadrícula:** cada persona elige cómo verla con el icono de arriba a la derecha. Solo sale si hay fotos.
- **Foto con varios regalos** (un collage, una carta a mano): al subirla, marca "Hay varios regalos en la foto". Quien compra ve la foto entera y toca encima lo que sea; también puede pasar el dedo de lado a lado. Tocando otra vez se deshace. El color de las aspas sale de la propia foto, para que combine.
  - Es opcional tocar algún objeto al subirla para ponerle nombre o enlace. De los que señales, la app no deja que dos personas tachen el mismo; en el resto de la foto no puede saberlo.
- **Nadie ve las listas de los demás:** a cada una se llega solo por su enlace, y el inicio no muestra ninguna. Quien crea una lista debe guardar su enlace para gestionarla.
- **Área privada:** con usuario y contraseña, para quien administra la app. Ve todas las listas con lo tachado, puede corregirlas y copiar sus enlaces si alguien los pierde, y guarda ahí sus ideas de regalo.
- **Enlaces (opcionales):** con el icono del eslabón puedes añadir el de una tienda a cada regalo, a cada objeto numerado y a cada idea privada.

## Probarla en tu ordenador

Necesitas [Node.js](https://nodejs.org) (o Bun). No hay que instalar nada más.

- **Windows:** doble clic en `iniciar.bat`. Se abre sola en http://localhost:5173.
- **Con terminal:** `npm start`.
- **Desde otro móvil u ordenador de tu wifi:** pulsa "Terminar" y luego "Compartir lista", y abre allí el enlace. La primera vez Windows preguntará: permite el acceso en redes privadas.
- **Desde fuera de casa:** hace falta conectar Firestore (abajo). El modo local solo llega a tu wifi.

Quien esté en tu wifi puede abrir la app mientras esté en marcha. Si no lo quieres, arráncala con `npm run solo-aqui`.

Los datos se guardan en `bbdd.json`, que se crea solo la primera vez. Bórralo para empezar de cero. Contiene las fotos, las ideas del área privada y las llaves de edición sin cifrar, así que está excluido de Git; no lo compartas.

**Para hacer de varias personas:** abre el enlace compartido en ventanas de incógnito o en otros navegadores.

El usuario y la contraseña del área privada son los primeros que escribas, y la primera vez solo se puede desde este ordenador. Si los olvidas, borra `usuario`, `clave` y `sal` dentro de `privado` en `bbdd.json`.

## Conectar Firestore

Todo cabe en el plan gratuito (Spark): no usa Storage ni Cloud Functions.

1. En la [consola de Firebase](https://console.firebase.google.com), crea un proyecto.
2. **Databases & Storage** > **Firestore** > Crear base de datos, en modo producción y en una región europea.
3. **Security** > **Authentication** > Método de acceso > activa **Correo electrónico/contraseña**.
4. **Authentication** > Usuarios > Añadir usuario:
   - Correo: `admin@listaregalos.example` (tal cual, no tiene que existir)
   - Contraseña: larga y que no uses en otro sitio, porque con ella se ve y se cambia todo.
   - En la app entrarás con el usuario `admin` y esa contraseña. Si prefieres tu correo, úsalo aquí, cámbialo en `firestore.rules` y entra con él.
5. **Authentication** > Configuración > Acciones del usuario: desactiva que se puedan crear cuentas. Solo hace falta la tuya.
6. **Configuración del proyecto** > Tus apps > Web: copia los datos en `docs/js/config.js`, y el `projectId` también en `.firebaserc`.
7. Publica las reglas: copia todo `firestore.rules`, pégalo en **Firestore** > **Reglas** y pulsa Publicar (o `npm run reglas`). Repítelo si cambia ese archivo.

Haz el paso 4 antes que el 7: así nadie puede crear esa cuenta antes que tú. Lo que tengas en `bbdd.json` no se copia: en Firestore empiezas de cero.

## Publicar la web en GitHub Pages

1. Doble clic en `publicar.bat`: sube los cambios a GitHub.
2. Solo la primera vez: en el repositorio, **Settings** > **Pages** > **Deploy from a branch**, rama `main`, carpeta `/docs`, y **Save**.

La app está en https://diegop64.github.io/listaRegalos/ y tarda unos minutos en mostrar cada cambio. El repositorio es público; `bbdd.json` no se sube.

### Comprobación después de conectar

1. En el inicio desaparece "Modo local, solo en tu wifi".
2. Crea una lista, abre el enlace en otro móvil y tacha algo: debe verse al momento en los dos.
3. En lo que has tachado pone "Tú" en tu móvil y nada en el otro, desde el que no se debe poder quitar.
4. Entra en el área privada con una contraseña mala (debe rechazarla) y luego con la buena: deben salir todas las listas.

Si al crear una lista sale "Firestore ha rechazado la lista", faltan las reglas: copia de nuevo `firestore.rules` en la consola.

## Privacidad

- **Quien tacha no inicia sesión.** Se guarda "tachado" y un candado aleatorio distinto cada vez, sin nombre, dispositivo ni hora. En las fotos se guarda además dónde está la raya, siempre recta, para que el trazo no delate a nadie.
- **Deshacer un tachado** solo funciona en el dispositivo que tachó, porque es el único que tiene el secreto del candado. Si se borran los datos del navegador, se pierde; si la lista es para otra persona, quien la creó puede quitar el tachado.
- **Quien recibe los regalos** no ve lo tachado en el dispositivo donde hizo la lista, ni en los demás si contesta la verdad al entrar. Es para no estropear la sorpresa, no un candado: si miente en la pregunta, lo ve.
- **Si la lista es para otra persona** (un hijo, por ejemplo), quien la crea sí ve lo tachado y puede tachar.
- **El enlace es la llave.** Quien lo tenga puede ver la lista y tachar. El enlace para gestionarla, además, permite cambiarla.
- **Lo que no se puede evitar:** Firestore anota por su cuenta cuándo cambió cada dato por última vez. Con conocimientos técnicos se puede consultar esa hora, pero no quién fue.
- **Tú, como administrador,** puedes leer todas las listas desde la consola de Firebase, aunque ahí tampoco sale quién ha tachado.
- Las ideas del área privada y el conjunto de todas las listas solo se ven con tu cuenta.

## Dónde está cada cosa

| Archivo | Qué es |
| --- | --- |
| `docs/js/config.js` | El hueco de Firestore: lo único que hay que rellenar |
| `firestore.rules` | Quién puede leer y escribir qué |
| `docs/js/datos/firestore.js` | Lectura y escritura en Firestore |
| `docs/js/datos/json.js` | Lo mismo para el modo local |
| `servidor.mjs` y `bbdd.mjs` | Servidor local y base de datos en `bbdd.json` |
| `docs/js/vistas/` | Las pantallas: inicio, lista, editar y privado |
| `docs/js/dispositivo.js` | Lo que recuerda cada dispositivo (tus listas y tus tachados) |

Cualquiera que conozca la dirección de la web puede crear listas. Si algún día recibes abusos, activa App Check en Firebase.
