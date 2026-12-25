# Changelog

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
