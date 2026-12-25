# Contributing to Faro

Thank you for being here. Issues and pull requests are welcome in English or Spanish.

## Get it running

You need Node.js 20 or later. There is nothing to install and nothing to build.

```bash
git clone https://github.com/AndresFerrerURL/claude-faro.git
cd claude-faro
npm run demo    # Faro with made-up sessions that keep moving
npm test
```

The demo lives in a temporary folder and never touches your sessions or settings. Restart it to see changes in the code; reload the page to be sure you have the new files.

| Demo option | What it does |
|---|---|
| `npm run demo -- --lang=es` | Starts in that language |
| `npm run demo -- --setup` | Shows the first-time setup |
| `npm run demo -- --phone` | Also serves the phone page, on this computer |
| `npm run demo -- --crew` | One chat that starts others, and the messages between them |
| `npm run demo -- --many` | The same with a lot going on, to check that nothing overlaps |
| `npm run demo -- --news` | Shows the notice that comes after an update |
| `npm run demo -- --port=5000` | Uses another port |

To run your copy with your real sessions, without touching the settings of an installed Faro:

```bash
FARO_DATA=/tmp/faro FARO_PORT=47725 node bin/faro.js serve
FARO_DATA=/tmp/faro FARO_PORT=47725 node bin/faro.js    # in another terminal, opens it
```

## How it is put together

A small program, the *central*, reads Claude's files every two seconds and serves the page. No framework, no dependencies: plain JavaScript modules on both sides.

| File | What it does |
|---|---|
| `src/reader.js`, `src/transcript.js` | Read Claude's internal files. **If a Claude update breaks something, start here** |
| `src/central.js` | State, actions and the full page |
| `src/phone.js` | The phone page, and what is sent to it |
| `src/requests.js`, `src/bridge.js` | Permissions and questions answered from Faro |
| `src/claude-settings.js` | Adds and removes the bridge in the Claude Code settings |
| `src/decisions.js`, `src/rules.js` | Read the “To decide” lists, and ask for them in your `CLAUDE.md` |
| `src/crew.js` | Which chat started which, who writes to whom, and who is waiting for the rest |
| `src/sounds.js` | Your own sounds, if you have any |
| `src/touched.js` | Works out which files a command changed |
| `src/plan.js` | Plan limits, asked to the `claude` command |
| `src/system.js` | Whatever depends on the operating system |
| `web/central.js`, `web/status.js` | The full page, and the map with the cables |
| `web/events.js`, `web/sound.js` | What has happened between one reading and the next, and what it sounds like |
| `web/sizes.js` | The lines of the Panel you can drag |
| `web/arrange.js` | Where each to-do list goes when you move it, for the page and for the central |
| `web/harbour.js` | What To do shows when no list is open |
| `src/machine.js`, `web/machine.js` | What each chat takes of the computer |
| `web/common.js`, `web/base.css` | What the full page and the phone page share |
| `web/i18n.js`, `web/es.js` | Languages |

## Add a language

1. Copy `web/es.js` to, say, `web/fr.js` and translate the right-hand side. Keep `{0}`, `{1}`… where they make sense.
2. In `web/i18n.js`, import it and add it to `LANGS` and `texts`.
3. Add `fr.js` next to `es.js` in the lists of files in `src/central.js` and `src/phone.js`.
4. Run `npm test`. It tells you if a text is missing or left over.

When you write a new text in the code, use `t("Text in English")` and add it to every language file. If you don't speak one of them, say so in the pull request and someone will help.

## How a change gets in

Nobody but the maintainer can write to this repository, so everything arrives as a pull request:

1. [Fork the repository](https://github.com/AndresFerrerURL/claude-faro/fork) and make your change in a branch of your copy.
2. Open a pull request against `main`. The tests run by themselves on Linux and macOS. If it is your first one, they wait until the maintainer allows them.
3. The maintainer reviews it, may ask for changes, and decides whether to merge it.

It is a project made in spare time: if a few days go by without an answer, a comment on the pull request is welcome.

## Before you open a pull request

- `npm test` passes.
- New behaviour in `src/` comes with a test. `test/helpers.js` builds a made-up Claude folder for you.
- For visual changes, add a screenshot in light and dark mode.
- One thing per pull request. For something big, open an issue first so we can talk it over.

A few things we would like to keep:

- **No dependencies.** It is a tool that reads your sessions: anyone should be able to check all of it.
- **Nothing leaves the computer.** No telemetry and no calls to other servers.
- **When in doubt, approve nothing.** Any failure in the bridge has to end in Claude's own prompt.
- **No sounds you cannot give away.** The ones in the repository are made by the code. Files from a sound library, even a paid one, stay in your own `sounds` folder.
- **Never put real sessions in an issue, a test or a screenshot.** Use the demo.

By contributing, you agree that your work is published under the [MIT license](LICENSE), and to follow the [code of conduct](CODE_OF_CONDUCT.md).
