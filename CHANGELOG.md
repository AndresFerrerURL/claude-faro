# Changelog

## 1.9.1

- *I only talk to this chat* now counts for every chat it has started, also the ones Claude does not wake it up for. Before, those still claimed you.
- A chat with a question for the one in charge has its own look: an hourglass, who it is waiting for and a dotted cable, instead of the green of the finished ones.
- Fixed: with several levels, a chat in the middle could claim you even if you only talk to the one at the top.
- To do: the boats float without the foam around the hull.

## 1.9.0

- Stats: your computer, now. Whether your agents are weighing on it, the processor and the memory each chat takes with everything it has started, and the last 24 hours. Click a chat to go to it. On macOS and Linux.

## 1.8.1

- To do with no list open: the sea moves, and the boats float on it. The light of the lighthouse goes round on its own instead of following your pointer, and what you write is above the water.

## 1.8.0

- Stats: a new page with everything you have done with Claude, day by day. A square for each day of the year, a lighthouse with a ray for each hour, time by project, your projects side by side, what each one is made of, languages, models and records. Click a day or a project to see only that one. Faro keeps the figures even when Claude deletes the chats.
- To do: your own lists, with the names you like. They share the page like the panes of a terminal, and you can drag the lines, the things to do and whole lists; the page shows you how it will stay before you let go. Closing one minimizes it to a bar at the bottom, where each list is a small copy of itself. With none open, each one is a boat at sea. `N` opens them on any page, and in Chrome and Edge they can stay on top of Claude. A small version can be turned on in the Panel.
- On the phone, the totals of Stats.
- Faro asks with its own dialogs instead of the browser's.
- The Timeline and Parked pages are gone. Old sessions are still in the search (⌘K).

## 1.7.0

- To decide: go to the chat, or answer from Faro, on a page with the questions one after another. What you copy makes sense on its own even if you paste it days later: each question, what Claude recommended, what it held up, when it came up, what you had asked for then and your answer.
- To decide goes by chat instead of by project.

## 1.6.0

- The sections of the Panel adapt to the height you give them: plan limits, usage, questions and what is left to decide are drawn tighter as they shrink, instead of being cut off.
- On the phone: what is left to decide, chats that start other chats drawn as a team, the messages between them, and sounds, which are off until you turn them on there. It uses the volumes you have chosen on the computer.

## 1.5.0

- Chats that start other chats: in Status, the one in charge goes in the middle with its chats around it. While any of them is still going it says how many are left, and it doesn't count as finished. In the Panel they go together.
- Messages between chats are letters that travel along the cable. Between two chats started by the same one, a cable shows up just for the message.
- *I only talk to this chat*, for a chat in charge of others: what its chats ask or finish goes to it and does not claim you. Off by default, for each chat separately. Permissions still reach you.
- Status with a lot going on: no box ends up on top of another, not even when you move them, and the boxes get smaller when they do not fit.
- You can hear your sessions: writing, commands, reading, subagents, messages, finishing, needing you. Each chat has its own pitch and sounds from where it is on the map. Each sound comes with its movement. In Settings each one has its own volume and can be turned off, and Status has a mute button.
- Your own sounds: leave files such as `done.mp3` in the `sounds` folder of Faro's data.
- The sections and columns of the Panel can be resized by dragging the line between them. Double-click to put them back.
- After an update, a notice tells you once what is new.
- Fixed: with many sessions, the cards of the Panel overlapped.
- `npm run demo -- --crew` shows one chat in charge of others.

## 1.4.0

- To decide: a new section of the Panel with everything your agents have left for you to decide, by project, with what holds something up first. Each one stays until the agent takes it off its list or you mark it as decided.
- *List what is left to decide*, in Settings, asks your agents for those lists by adding a block to your `CLAUDE.md`. Off by default.

## 1.3.0

- Faro opens the way you left it: the page, the open chat, hidden sections, the folded sidebar, the timeline range, expanded file lists, sounds and the boxes you moved in Status. It is kept on your computer, so it is the same in any browser.
- Fixed: hidden sections could come back after reloading.

## 1.2.0

- The phone page has been redesigned to match the big one: colours by state, live icons, running subagents, plan limits and its own Status map.
- `npm run demo -- --phone` to try it with made-up data.

## 1.1.0

- The sidebar can be folded.
- Click the lighthouse to see the version you have and where to find the project.

## 1.0.0

First public version.

- The Panel: what needs you, live sessions, edited files, plan limits and usage.
- Status: a map of your sessions and their subagents.
- Timeline, search, notifications and separate windows.
- Answering permissions and questions from Faro, and a read-only page for your phone. Both are off by default.
- English and Spanish.
