# Security

Faro can approve commands on your behalf, so problems here matter.

## Reporting a problem

Please **don't open a public issue**. Use [private vulnerability reporting](https://github.com/AndresFerrerURL/claude-faro/security/advisories/new) and explain how to reproduce it. Only the latest version gets fixes.

## What Faro does to protect you

**The full page**, from which commands are approved:

- Only listens on `127.0.0.1`.
- Every request carries a random key. It reaches your browser after the `#` of the address, which browsers don't send to servers, and is then kept in that browser.
- Checks `Host` and `Origin`, so another site cannot use your browser to get in, and has a strict content security policy.
- The answer Claude receives is built from what Claude asked for, never from what the browser says.
- Shows the whole command, with invisible characters made visible.
- A button that has just appeared takes a moment to work, so a click meant for something else approves nothing.
- Can only open files that are on its own list of edited files, and opens them to be read, not run.

**The bridge**, if you turn on *Answer from Faro*, is a `PermissionRequest` hook in `~/.claude/settings.json`. Settings shows it before adding it. If anything fails it says nothing, and Claude's own prompt decides.

**The rules**, if you turn on *List what is left to decide*, are a block of text in `~/.claude/CLAUDE.md`. Settings shows it before adding it, and turning it off leaves the file as it was. While it is on, an update of Faro can bring a new wording: it replaces its own block, between its two marks, and nothing else in the file. The lists your agents write are kept in Faro's own settings file, which only your user can read, and are not sent to the phone page.

**Your own sounds** are read from a single folder in Faro's data, by name and only if they are audio files. They need the key, like everything else.

**The phone page** is off by default. It goes over HTTP, **unencrypted**, so it only shows things: no commands, no paths, no file lists and none of what you asked for. It needs the key in the QR code and turns itself off on another network. Use it at home, not on shared networks.

## What it does not protect you from

Other programs running as your user can read the same files Faro reads, its key included. Faro trusts your user account, like Claude Code does.
