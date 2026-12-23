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

Para quitarlo: apaga *Responder desde Faro* y *Abrir al iniciar sesión* en Ajustes, y luego `faro stop` y `npm uninstall -g claude-faro`.

## Qué tiene

- **Te necesitan**: las preguntas y permisos de todas las sesiones, en un solo sitio.
- **En directo**: una tarjeta por sesión con su paso actual, su ritmo en la última media hora y sus subagentes en marcha.
- **Archivos editados**, agrupados por conversación. Al pulsar uno se abre en VS Code.
- **Límite del plan y consumo**: cuánto llevas gastado de las 5 horas y de la semana, y en qué proyecto.
- **Cronología** de cuándo trabajó, esperó y terminó cada sesión.
- **Responder desde Faro** *(apagado de serie)*: aprueba permisos y contesta preguntas con opciones sin cambiar de ventana.

Oculta las secciones que no te interesen; con clic derecho en el icono de Panel las recuperas. Faro recuerda cómo lo dejaste todo.

### En el móvil, por casa

![Tres móviles: lo que te necesita, el mapa de Status en vertical y la cronología con el límite del plan](docs/phone.es.png)

Deja el ordenador trabajando y échale un ojo desde el sofá. Faro puede servir una segunda página, solo para mirar, a los móviles de tu propia wifi. No hay que instalar ninguna app y nada pasa por internet.

![Tu ordenador, tu wifi y tu móvil, todo dentro de casa. Faro no envía nada a internet](docs/home.es.svg)

1. En el ordenador, abre Faro y enciende **Ajustes › Ver desde el móvil**.
2. Con el móvil en la **misma wifi**, escanea el código QR con la cámara.
3. Si quieres, añade la página a la pantalla de inicio y se abrirá como una app.

Tiene el Panel, Status y la cronología, con los mismos colores que en el ordenador. Cuando una sesión te necesita, **Responder en Claude** la abre en la app de Claude del móvil, siempre que esa sesión esté conectada a [Remote Control](https://code.claude.com/docs/en/remote-control).

- **Es de solo lectura.** Desde esa página no se puede aprobar, contestar ni cambiar nada.
- **Va sin cifrar**, así que nunca enseña comandos, rutas ni lo que has pedido. Sí se ven los títulos, las preguntas y qué hace cada sesión. Úsala en casa, no en redes compartidas. Si el ordenador cambia de red, se apaga sola.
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
