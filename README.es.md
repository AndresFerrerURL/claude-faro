<div align="center">

<img src="web/icon.svg" width="96" alt="">

# Faro, un panel de control para Claude Code

**Un solo panel, en tu ordenador, para seguir todas tus sesiones y subagentes de Claude Code.**

Ve de un vistazo qué hace cada una, cuáles han terminado y cuáles te están esperando.

[![Tests](https://github.com/AndresFerrerURL/claude-faro/actions/workflows/test.yml/badge.svg)](https://github.com/AndresFerrerURL/claude-faro/actions/workflows/test.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-ff5c1f)](LICENSE)

[English](README.md) · Español

</div>

![La vista Status: un faro en el centro con cables a cada sesión, y de cada sesión a sus subagentes](docs/status.gif)

El faro eres tú: cada sesión cuelga de ti por un cable, y sus subagentes cuelgan de ella. Cada impulso que corre por un cable es algo que un agente acaba de hacer, y el haz señala a quien te está esperando.

## Pruébalo en diez segundos

No hace falta tener ninguna sesión en marcha, ni siquiera Claude instalado. Esto arranca Faro con datos inventados:

```bash
git clone https://github.com/AndresFerrerURL/claude-faro.git
cd claude-faro
npm run demo -- --lang=es
```

## Instalarlo

Necesitas [Node.js](https://nodejs.org) 20 o posterior.

```bash
npm install -g github:AndresFerrerURL/claude-faro
faro
```

`faro` lo pone en marcha si hace falta y lo abre en tu navegador. La primera vez te pregunta el idioma y te deja encender cada cosa por separado. Todo es opcional.

| Comando | Qué hace |
|---|---|
| `faro` | Abre Faro en el navegador |
| `faro stop` | Lo para |
| `faro serve` | Lo deja en marcha en esta ventana, para ver los errores |

Para actualizarlo, repite esas dos líneas después de `faro stop`. La primera vez que abras una versión nueva, Faro te cuenta qué trae; nada nuevo se enciende solo.

Para quitarlo: apaga *Responder desde Faro*, *Reunir lo que queda por decidir* y *Abrir al iniciar sesión* en Ajustes, y luego `faro stop` y `npm uninstall -g claude-faro`.

## Qué tiene

- **Te necesitan**: las preguntas y permisos de todas las sesiones, en un solo sitio.
- **Por decidir**: todo lo que tus agentes han dejado para que lo decidas tú, por chat y con lo que bloquea algo arriba. **Responder** abre una página para contestarlo con calma y te da un texto para pegar en el chat que se entiende solo, aunque pasen días: lleva cada pregunta, lo que recomendaba Claude, cuándo surgió y tu respuesta. Enciende *Reunir lo que queda por decidir* en Ajustes y te lo irán apuntando *(apagado de serie)*. Añade un bloque de texto a tu `~/.claude/CLAUDE.md`, que lee cada chat nuevo. Lo ves antes de añadirlo, y al apagarlo se quita.
- **En directo**: una tarjeta por sesión con su paso actual, su ritmo en la última media hora y sus subagentes en marcha.
- **Archivos editados**, agrupados por conversación. Al pulsar uno se abre en VS Code.
- **Límite del plan y consumo**: cuánto llevas gastado de las 5 horas y de la semana, y en qué proyecto.
- **Estadísticas**: un cuadrado por cada día del año, el faro de tu día con un rayo por hora, y tus proyectos cara a cara: tiempo, mensajes, líneas, lenguajes, cuánto avanza Claude por su cuenta con cada cosa que le pides. Pulsa un día o un proyecto y toda la página pasa a ser solo de él. Claude borra los chats antiguos al cabo de un tiempo; Faro guarda las cifras. Arriba, **tu ordenador, ahora**: si tus agentes están pesando, la CPU y la memoria que se lleva cada chat con todo lo que ha lanzado (un navegador, un servidor, unos tests) y cómo han ido las últimas 24 horas. En macOS y Linux.
- **To Do**: tus listas, con el nombre que quieras y sin relación con ningún chat. Comparten la página como los paneles de una terminal: arrastra una lista por su cabecera a cualquier lado de otra, o al centro para intercambiarlas, y las demás le van haciendo sitio. En la barra de abajo están todas. Cerrar una solo la minimiza ahí, salvo que esté vacía; con clic derecho en la barra la borras. Lo hecho se guarda plegado al final de cada lista. Pulsa `N` en cualquier página para apuntar algo, o ábrelas en su propia ventana; en Chrome y Edge se queda por encima de Claude. También hay una versión pequeña para el Panel *(apagada de serie)*: clic derecho en el icono de Panel.
- **Responder desde Faro** *(apagado de serie)*: aprueba permisos y contesta preguntas con opciones sin cambiar de ventana.

Arrastra las líneas entre secciones para cambiarles el tamaño, y lo de dentro se adapta al sitio que tiene. Oculta las que no te interesen; con clic derecho en el icono de Panel las recuperas. Faro recuerda cómo lo dejaste todo.

### Un chat que dirige a otros

Cuando un chat lanza otros, Status lo pone en el centro y a sus chats alrededor, cada uno con sus subagentes. Sale como trabajando hasta que termina el último, y los mensajes entre ellos viajan por los cables.

Si solo hablas con ese chat, díselo a Faro: con clic derecho sobre él, o al abrirlo, elige *Solo hablo con este chat* *(apagado de serie, y distinto para cada uno)*. Lo que los demás pregunten o terminen va entonces a él y no te reclama a ti: mientras esperan su respuesta llevan un reloj de arena y un cable de puntos hasta él. Si pasa un rato y no ha recogido una pregunta, Faro te la trae desde el chat que dirige, para que no se pierda nada. Los permisos, y las preguntas que dejan parado a un chat, te siguen llegando directamente, porque solo puedes contestarlos tú.

Faro no cambia lo que hacen tus chats, solo cómo los ves. Dile al que dirige que solo quieres hablar con él. Con *Reunir lo que queda por decidir* encendido, además sabe que le toca reunir las decisiones de los demás.

### También se oye

En Status cada cosa tiene su sonido: escribir, ejecutar un comando, leer, un mensaje que sale y que llega, un chat que termina o que te necesita. Cada chat tiene su tono y suena desde el lado del mapa en el que está. En las demás páginas solo oyes cuando uno termina o te necesita. Cada sonido va con su movimiento: el impulso por el cable, la carta, el anillo alrededor de la caja. En Ajustes puedes escuchar cada uno, cambiarle el volumen o apagarlo.

Para poner los tuyos, deja archivos en `~/Library/Application Support/Faro/sounds` con estos nombres, en `.mp3`, `.m4a`, `.wav` u `.ogg`, y recarga la página: `write`, `run`, `look`, `start`, `launch`, `agentDone`, `send`, `arrive`, `done`, `need`, `error`.

### En el móvil, por casa

![Tres móviles: lo que te necesita, el mapa de Status en vertical y tus últimas semanas en Estadísticas](docs/phone.es.png)

Deja el ordenador trabajando y échale un ojo desde el sofá. Faro puede servir una segunda página, solo para mirar, a los móviles de tu propia wifi. No hay que instalar ninguna app y nada pasa por internet.

![Tu ordenador, tu wifi y tu móvil, todo dentro de casa. Faro no envía nada a internet](docs/home.es.svg)

1. En el ordenador, abre Faro y enciende **Ajustes › Ver desde el móvil**.
2. Con el móvil en la **misma wifi**, escanea el código QR con la cámara.
3. Si quieres, añade la página a la pantalla de inicio y se abrirá como una app.

Tiene el Panel, con lo que te queda por decidir, Status, con los chats que lanzan a otros y los mensajes entre ellos, y los totales de Estadísticas, todo con los mismos colores que en el ordenador. Toca el altavoz para oír tus sesiones también ahí, con los volúmenes que hayas elegido en el ordenador. Cuando una sesión te necesita, **Responder en Claude** la abre en la app de Claude del móvil, siempre que esa sesión esté conectada a [Remote Control](https://code.claude.com/docs/en/remote-control).

- **Es de solo lectura.** Desde esa página no se puede aprobar, contestar ni cambiar nada. Tus listas de To Do tampoco salen ahí.
- **Va sin cifrar**, así que nunca enseña comandos, rutas ni lo que has pedido. Sí se ven los títulos, las preguntas, lo que queda por decidir, qué hace cada sesión y cuánto tiempo se ha llevado cada proyecto. Úsala en casa, no en redes compartidas. Si el ordenador cambia de red, se apaga sola.
- **Si no se abre**, elige *No abre: usar la dirección IP* debajo del código. Las redes de invitados suelen impedir que los aparatos se vean, y el cortafuegos puede pedirte que dejes a Node recibir conexiones.
- De momento el ordenador tiene que ser un Mac. El móvil puede ser cualquiera.

Un color por estado: 🔵 trabajando, 🟣 pensando, 🟠 te espera, 🟢 listo, ⚪ un subagente que lleva un rato sin moverse.

## Privado por diseño

Faro funciona en tu ordenador y no sale de él: sin servidor, sin cuenta, sin telemetría y sin dependencias. Solo lee los archivos que Claude Code ya guarda en tu disco, nunca tus credenciales. La web completa solo escucha en `127.0.0.1` y exige una clave que solo tiene tu navegador. Los detalles están en [SECURITY.md](SECURITY.md) (en inglés).

## Preguntas

**¿Cómo veo todas mis sesiones de Claude Code en un solo sitio?** Instala Faro y escribe `faro`. Encuentra tus sesiones solo, sean del proyecto que sean, y no hay nada que configurar.

**¿Puedo ver qué hacen los subagentes?** Sí. Cada uno cuelga de la sesión que lo lanzó, con su encargo, su modelo y cuánto lleva.

**¿Gasta tokens o límite de mi plan?** No. Lee archivos que ya están en tu disco, y preguntar por el límite del plan no gasta tokens.

**¿Funciona con la app de escritorio de Claude?** Sí, está pensado para ella. Las sesiones de terminal también salen.

## Ten en cuenta

- **Depende de archivos internos de Claude Code**, que no son una API pública. Una actualización puede romper algo; si pasa, [abre una incidencia](https://github.com/AndresFerrerURL/claude-faro/issues/new/choose).
- **Se usa a diario en macOS.** Los tests pasan también en Linux. Abrir al iniciar sesión y la página del móvil solo funcionan en macOS de momento. En Windows no está probado.
- **Está pensado para la app de escritorio de Claude.** Las sesiones de terminal también salen, pero *Ir al chat* y *Responder desde Faro* solo funcionan con las de la app.
- **El límite del plan** necesita el comando `claude` con tu sesión iniciada: `claude auth login`.

## Contribuir

Toda ayuda es bienvenida, y no hace falta Claude para trabajar en Faro: la demo lo tiene todo. Empieza por [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés; las incidencias puedes escribirlas en español).

## Licencia

[MIT](LICENSE). Faro es un proyecto independiente, sin relación con Anthropic ni respaldado por ella. Claude es una marca de Anthropic.
