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

To update, run the same two lines again after `faro stop`. The first time you open a new version, Faro tells you what is new; nothing new turns itself on.

To remove it: turn off *Answer from Faro*, *List what is left to decide* and *Start at login* in Settings, then `faro stop` and `npm uninstall -g claude-faro`.

## What you get

### The Panel

![The Panel: what needs you, plan limits and usage on the left, live sessions in the centre, edited files on the right](docs/panel-light.png)

- **Needs attention**: questions and permissions from every session, in one place.
- **To decide**: everything your agents have left for you to decide, by chat, with what holds something up first. **Answer** opens a page to go through them calmly, and gives you a text to paste in the chat that makes sense on its own, even days later: it carries each question, what Claude recommended, when it came up and your answer. Turn on *List what is left to decide* in Settings and they will write it down for you *(off by default)*. It adds a block of text to your `~/.claude/CLAUDE.md`, which every new chat reads. You see it before it is added, and turning it off takes it away.
- **Live**: one card per session, with its current step, its rhythm over the last half hour and its running subagents.
- **Edited files**, grouped by conversation. Click one to open it in VS Code.
- **Plan limits and usage**: how much of your 5-hour and weekly limits is gone, and which project spent it.

Drag the lines between sections to resize them, and what is inside adapts to the room it has. Hide the sections you don't care about. Right-click the Panel icon to bring them back. Faro remembers how you left everything.

### One colour per state

| | State |
|---|---|
| 🔵 Blue | Working |
| 🟣 Purple | Thinking |
| 🟠 Orange | Waiting for you |
| 🟢 Green | Done |
| ⚪ Grey | A subagent that has gone quiet |

The icon also moves differently depending on what the agent is doing: writing, running a command, reading, or waiting for its subagents.

### One chat in charge of others

When a chat starts others, Status puts it in the middle and its chats around it, each with its subagents. It shows as working until the last one finishes, and the messages between them travel along the cables.

If that chat is the only one you talk to, say so: right-click it, or open it, and choose *I only talk to this chat* *(off by default, and separate for each one)*. What the others ask or finish then goes to it instead of claiming you: while they wait for its answer they show an hourglass, and a dotted cable to it. If it hasn't picked a question up after a while, Faro brings it to you from the chat in charge, so nothing is lost. Permissions, and questions that hold a chat up, still reach you directly, because only you can answer those.

Faro can't change what your chats do, only how you see them. Tell the chat in charge that you only want to talk to it. With *List what is left to decide* turned on, it also knows it has to gather the decisions of the others.

### You can hear it

In Status everything has its own sound: writing, running a command, reading, a message leaving and arriving, a chat finishing or needing you. Each chat has its own pitch, and sounds from the side of the map it is on. On the other pages you only hear when one finishes or needs you. Each sound comes with its movement: the pulse along the cable, the letter, the ring around the box. In Settings you can listen to each one, change its volume or turn it off.

To use your own, leave files in `~/Library/Application Support/Faro/sounds` with these names, as `.mp3`, `.m4a`, `.wav` or `.ogg`, and reload the page: `write`, `run`, `look`, `start`, `launch`, `agentDone`, `send`, `arrive`, `done`, `need`, `error`.

### Every session, in detail

![A session opened next to the map, with its steps, edited files, subagents and details](docs/session.png)

### Your year with Claude

![Stats: how much of the computer each chat takes, a square for each day of the year, the lighthouse with a ray for each hour, and the time spent on each project](docs/stats.png)

One square per day, a lighthouse with one ray per hour, and your projects side by side: time, messages, lines, languages, and how long Claude goes on by itself for each thing you ask. Click a day or a project and the whole page is about that one. Claude deletes old chats after a while; Faro keeps the figures, so the longer it runs, the more it knows.

At the top, **your computer, now**: whether your agents are weighing on it, with the processor and the memory each chat takes together with everything it has started (a browser, a server, some tests), and how the last 24 hours went. On macOS and Linux.

It is all counted on your computer. *Time at work* adds up every chat, so two chats for one minute are two minutes, and it stops when nothing happens for ten.

### To do

![Four to-do lists sharing the page, two of them one below the other, and a bar at the bottom with one more, minimized](docs/todo.png)

Your own lists, with the names you like and nothing to do with any chat. They share the page like the panes of a terminal: drag a list by its header to any side of another one, or to the middle to change places, and the rest make room as you go. The lines between them can be dragged too. The bar at the bottom has them all. Closing a list only minimizes it there, unless it is empty; right-click it in the bar to delete it. What is done is kept at the end of each list, folded away. Press `N` on any page to write something down, or open them in their own window; in Chrome and Edge it stays on top of Claude. There is a small version for the Panel too *(off by default)*: right-click the Panel icon.

### On your phone, at home

![Three phones: what needs you, the Status map stood on end, and your last weeks in Stats](docs/phone.png)

Leave the computer working and keep an eye on it from the sofa. Faro can serve a second page, just for looking, to the phones on your own Wi-Fi. There is no app to install and nothing goes through the internet.

![Your computer, your Wi-Fi and your phone, all inside your home. Faro sends nothing to the internet](docs/home.svg)

1. On your computer, open Faro and turn on **Settings › View on your phone**.
2. With the phone on the **same Wi-Fi**, scan the QR code with its camera.
3. Optional: add the page to your home screen, and it opens like an app.

It has the Panel, with what is left for you to decide, Status, with the chats that start other chats and the messages between them, and the totals of Stats, all with the same colours as on your computer. Touch the speaker to hear your sessions there too, with the volumes you chose on the computer. When a session needs you, **Answer in Claude** opens it in the Claude app on your phone, as long as that session is connected to [Remote Control](https://code.claude.com/docs/en/remote-control).

- **It is read-only.** Nothing can be approved, answered or changed from that page. Your to-do lists are not on it either.
- **It is not encrypted**, so it never shows commands, paths or what you asked. It does show titles, questions, what is left to decide, what each session is doing and how much time each project has taken. Use it at home, not on shared networks. If your computer joins another network, it turns itself off.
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
