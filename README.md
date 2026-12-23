<div align="center">

<img src="web/icon.svg" width="96" alt="">

# Faro, a control panel for Claude Code

**One local dashboard to monitor all your Claude Code sessions and subagents.**

See at a glance what each one is doing, which ones are done, and which ones are waiting for you.

[![Tests](https://github.com/AndresFerrerURL/claude-faro/actions/workflows/test.yml/badge.svg)](https://github.com/AndresFerrerURL/claude-faro/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff5c1f)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-20%2B-178a45)
![No dependencies](https://img.shields.io/badge/dependencies-0-1f6fdb)

English · [Español](README.es.md)

</div>

![The Status view: a lighthouse in the centre with cables to every session, and from each session to its subagents](docs/status.gif)

*Faro* is Spanish for lighthouse. You are the lighthouse: every session hangs from you by a cable, and its subagents hang from it. Each pulse running along a cable is something an agent has just done, and the beam points at whoever is waiting for you.

## Try it in ten seconds

You don't need any session running, or even Claude installed. This starts Faro with made-up data:

```bash
git clone https://github.com/AndresFerrerURL/claude-faro.git
cd claude-faro
npm run demo
```

## Install

You need [Node.js](https://nodejs.org) 20 or later.

```bash
npm install -g github:AndresFerrerURL/claude-faro
faro
```

`faro` starts it if needed and opens it in your browser. The first time, it asks for your language and lets you turn things on one by one. Everything is optional.

| Command | What it does |
|---|---|
| `faro` | Opens Faro in your browser |
| `faro stop` | Stops it |
| `faro serve` | Keeps it running in this window, to see errors |

To remove it: turn off *Answer from Faro* and *Start at login* in Settings, then `faro stop` and `npm uninstall -g claude-faro`.

## What you get

### The Panel

![The Panel: what needs you, plan limits and usage on the left, live sessions in the centre, edited files on the right](docs/panel-light.png)

- **Needs attention**: questions and permissions from every session, in one place.
- **Live**: one card per session, with its current step, its rhythm over the last half hour and its running subagents.
- **Edited files**, grouped by conversation. Click one to open it in VS Code.
- **Plan limits and usage**: how much of your 5-hour and weekly limits is gone, and which project spent it.

Hide the sections you don't care about. Right-click the Panel icon to bring them back. Faro remembers how you left everything.

### One colour per state

| | State |
|---|---|
| 🔵 Blue | Working |
| 🟣 Purple | Thinking |
| 🟠 Orange | Waiting for you |
| 🟢 Green | Done |
| ⚪ Grey | A subagent that has gone quiet |

The icon also moves differently depending on what the agent is doing: writing, running a command, reading, or waiting for its subagents.

### Every session, in detail

![A session opened next to the map, with its steps, edited files, subagents and details](docs/session.png)

### A timeline of your day

![The timeline, with a bar per session showing when it worked, waited and finished](docs/timeline.png)

### On your phone, at home

![Three phones: what needs you, the Status map stood on end, and the timeline with your plan limits](docs/phone.png)

Leave the computer working and keep an eye on it from the sofa. Faro can serve a second page, just for looking, to the phones on your own Wi-Fi. There is no app to install and nothing goes through the internet.

![Your computer, your Wi-Fi and your phone, all inside your home. Faro sends nothing to the internet](docs/home.svg)

1. On your computer, open Faro and turn on **Settings › View on your phone**.
2. With the phone on the **same Wi-Fi**, scan the QR code with its camera.
3. Optional: add the page to your home screen, and it opens like an app.

It has the Panel, Status and the timeline, with the same colours as on your computer. When a session needs you, **Answer in Claude** opens it in the Claude app on your phone, as long as that session is connected to [Remote Control](https://code.claude.com/docs/en/remote-control).

- **It is read-only.** Nothing can be approved, answered or changed from that page.
- **It is not encrypted**, so it never shows commands, paths or what you asked. It does show titles, questions and what each session is doing. Use it at home, not on shared networks. If your computer joins another network, it turns itself off.
- **If it doesn't open**, choose *It won't open: use the IP address* under the QR code. Guest networks often keep devices from seeing each other, and your firewall may ask you to let Node accept connections.
- The computer needs to be a Mac for now. The phone can be any.

### And also

- **Answer from Faro** *(off by default)*: approve permissions and answer multiple-choice questions without switching windows.
- **Notifications**, light and dark mode, keyboard search with <kbd>⌘K</kbd>, and quiet click sounds you can turn off.
- **English and Spanish.** [Adding yours](CONTRIBUTING.md#add-a-language) is translating one file.

## Private by design

Faro runs on your computer and stays there.

- It has **no server, no account, no telemetry and no dependencies**.
- It only reads the files Claude Code already keeps on your disk.
- The full page only listens on `127.0.0.1`, needs a key that only your browser has, and rejects requests from other sites.
- It never reads your Claude credentials. For the plan limits it asks the official `claude` command, which spends no tokens.
- If anything fails while you are approving something from Faro, nothing gets approved: Claude's own prompt decides, as always.

The details, and how to report a problem, are in [SECURITY.md](SECURITY.md).

## Questions

**How do I see all my Claude Code sessions in one place?** Install Faro and run `faro`. It finds your sessions by itself, whatever the project, and there is nothing to configure.

**Can I see what the subagents are doing?** Yes. Each one hangs from the session that launched it, with its task, its model and how long it has been running.

**Does it spend tokens or use my Claude limits?** No. It reads files that are already on your disk, and asking for your plan limits spends no tokens.

**Does it work with the Claude desktop app?** Yes, that is what it is built around. Sessions from the terminal show up too.

**Can I use it from my phone?** Yes, [on your own Wi-Fi](#on-your-phone-at-home), to look but not to touch.

## Good to know

- **It depends on Claude Code's internal files**, which are not a public API. An update can break something; if it does, please [open an issue](https://github.com/AndresFerrerURL/claude-faro/issues/new/choose).
- **macOS is where it is used every day.** The tests also run on Linux. Start at login and the phone page only work on macOS for now. Windows is untested.
- **Built around the Claude desktop app.** Terminal sessions show up too, but *Go to chat* and *Answer from Faro* only work with sessions in the app.
- **Plan limits** need the `claude` command signed in with your account: `claude auth login`.
- Token counts leave out what is re-read from the cache and what subagents use.

## Contributing

Contributions are very welcome, and you don't need Claude to work on Faro: the demo has everything. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Good first ones: [a new language](CONTRIBUTING.md#add-a-language), trying it on Linux or Windows, or reporting whatever looks odd.

## License

[MIT](LICENSE). Faro is an independent project. It is not affiliated with or endorsed by Anthropic; Claude is a trademark of Anthropic.
