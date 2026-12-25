# Changelog

What changed in each version. Switchboard shows this after an update, and the notes on each release come from it.

## 0.4.0 (25 December 2026)

### After a usage limit

- Claude now continues by itself when your 5-hour or weekly limit has reset. Switchboard sends a message for you, marked as automatic, also when only agents were cut off.
- If another account can take over, that still comes first. Otherwise a countdown above the message box shows when Claude continues, with **Continue now** and **Don’t continue**.
- Your computer has to be awake and Switchboard open. If not, Claude continues once they are again, unless the limit reset more than a day ago.
- It’s on by default and uses your plan. After three tries in a row that get nowhere, it stops. To turn it off, go to **Settings → General → Balancing**.

### Code in the chat

- Code now has the colours of VS Code, in many languages, with a header, line numbers and a **Copy** button.
- An edit marks only the lines that really changed, in red and green, with the code in colour. You see the same when Claude asks to make one.
- Files that Claude reads, commands and git patches are in colour too. Light and dark themes each get colours that suit them.

### Working with the team (not in Lite)

- Somebody you hire can start while Claude is working. Up to four new people can join that way, and others start with your next message.
- Claude splits big requests into jobs of about 20 minutes and shares them between everybody who is free and has a fitting skill.
- Ask Claude to split work that’s already running, and part of it goes to others. After 20 minutes on one job, a worker is asked to hand some over if somebody suitable is free.
- Monitors no longer stay on something old. While a command runs, you see that it’s running and for how long.
- When you move a chair, sofa or desk, whoever sits there moves with it.

### If you already have a studio (not in Lite)

- Your team, furniture and the money in the safe stay. Wages owed, rent and bank loans are cleared.
- Prices are much lower than before, so your workers’ savings are divided by 50 to match.
- Switchboard keeps a copy of the old studio in its data folder, as `office-before-0.4.json`.
- Don’t go back to 0.3.0 after this update. It would add money to your studio at the old, much higher scale.
- Each project now gets its own studio, and so does each session without a project. Sessions your team has already worked in stay with the old one.
- Would you rather have one studio for everything, as before? Choose **One for everything** under **Settings → General → Offices**. Switching keeps every studio.

### Money and working hours (not in Lite)

- The studio now earns the tokens its sessions use. A van brings them on payday, which is every 5 minutes unless you choose another time.
- Everybody has a day rate. You agree on it when you hire them, and the first hire in each studio is free.
- People who earn too little for their work ask for a raise. Accept, make an offer or say no.
- Set the working days and hours. Work outside them is never held up, but it’s paid as overtime, at one and a half times the rate.
- After every working hour, whoever got the most done for their tokens is employee of the hour.
- When the safe is full of cash, press it into silver, then gold, then diamonds, to make room for more.

### Desks, cars and people (not in Lite)

- Get a desk and a car of your own, and choose Claude’s too. You see each one before you buy it.
- Workers save for their desk piece by piece, then for better cars. There are 16 to drive, from the Pebble to the Boogatti Chirp, with paintwork, spoilers and neon.
- Look at a desk up close to see how they work: they type, switch windows, take screenshots and drink from their mug.
- Now and then a legend applies, such as a pioneer of computing, with a story of their own.
- The shop has more furniture, wallpapers and floors. You can turn more of it, and try walls and floors before you buy.

### What’s going on in the office (not in Lite)

- Agents pass each other notes about the work. In the office, somebody takes the note to their colleague’s desk.
- When somebody works with a console, an emulator or a small computer board, it stands at their desk.
- With a 3D printer in the office, models that workers make are printed and end up on their desk.
- Desks are connected with network cables. Click a cable to see what its owner uses the network for, going by their tools and commands.
- **Chat** opens Hallway, the team’s chat, on your own monitor. Read what your team tells Claude, write to Claude and answer its questions.
- **Files** shows what your team changed, and who did it. Files that only you or a command changed have no author, and files that usually hold passwords or keys aren’t shown.
- Everybody has a portfolio with their best jobs, files, pictures, models and awards.
- **Books** now has a payroll, with everybody’s day rate and what they’re owed. Claude has the same numbers on the monitor, in Paybook.

### Permission requests

- You now see everything before you approve. A popup from another session offers **Allow once** only for a short command that it shows in full. For anything else, such as file edits and connector tools, open the session first.
- The request in the session lists details it used to leave out, such as “Runs outside the sandbox”. Characters you normally can’t see show as codes.
- A double click no longer approves the next request as well.
- If you chose **Allow all edits this session** and then switch back to **Ask before acting**, that now counts from your next message, even when the session is already running.

### Fixes

- If the settings file gets damaged, Switchboard uses its last good copy, so your accounts and settings aren’t lost.
- Switchboard no longer freezes for seconds when a command prints one very long line. A message it can’t show no longer blanks the whole window, and you can read it as plain text. The same goes for extremely nested lists, which used to freeze the window.
- If a bug does take down the whole window, you get a page with a **Reload** button instead of a blank window.
- When Anthropic’s servers are busy, Switchboard no longer takes that for your usage limit.
- Removing an account no longer fails when another program is using its folder.
- A session no longer stays on “Working” after an agent in the background asked for permission. When you reopen a session, Claude Code’s internal notes no longer look like messages from you.
- A bit safer on Windows: with older npm installs of Claude Code, a program that lies in a project folder is no longer started by accident instead of Node.js. A few older ways of installing aren’t covered yet.
- The summary of a finished turn counts only the lines that really changed.
- On Windows, the text in the window you see during an update no longer covers the logo. Switchboard Lite has its own window.

## 0.3.0 (24 December 2026)

### Two editions

- **Switchboard** has everything. **Switchboard Lite** is the same app without the games: no room and no office.
- Both use the same accounts, sessions and settings, so you can switch at any time. Only one of them can be open.

### Updates without an installer

- **Restart and update** installs the new version in the background and opens Switchboard again. No setup windows.
- When you open Switchboard and there’s a newer version, it installs that first. You can skip it and open right away.
- After an update, a window lists what’s new. You can open it again under **Settings → General → Updates**.

### Projects

- Keep sessions that belong together in one project, with instructions that every new session in it starts with.
- A project’s page shows which sessions are waiting for you, working or done, and can link to your project on claude.ai.

### Plugins and connectors

- See which connectors (MCP servers) work, sign in to them, add your own, and switch them on or off for a folder.
- Find, install and update plugins. What you add works on every account.
- Type `/` in the message box to find commands and skills.

### The office (not in Lite)

- Run your own pixel-art studio. Hire people who are each good at one thing, and Claude splits what you ask between them.
- Everybody designs their own desk. Their monitors show what they’re working on, and their thoughts pile up as paper on the desk.
- Click somebody to see how they’re doing. Applaud and they carry on that way, or criticise and tell them what to change.
- Workers earn the tokens they use. What your plan allows is the studio’s income, and you can spend it on furniture and bigger buildings.
- Walk around yourself, or let your character run the place.

### The room (not in Lite)

- A safe replaces the fireplace. Tokens go into it, and at 600 million it’s full and the rest piles up on the floor.

### Fixes

- The taskbar and notifications show Switchboard’s own icon and name on Windows.
- Opening Switchboard twice brings up the window you already have, instead of a second one that could overwrite its data.
- Claude Code installed with npm now starts when the path to it has a space.

## 0.2.1 (23 December 2026)

- Switchboard keeps Claude Code up to date, so new models such as Opus 5.6 show up by themselves.

## 0.2.0 (23 December 2026)

- Finished turns fold down to a summary. The arrow shows every step.
- Very long conversations stay quick to open, scroll and type in.
- Agents get their own cards, with what they’re doing, their tokens and a Stop button.
- Screenshots and recordings Claude makes show up in the conversation.
- Token counts tick up smoothly.
- Free limit resets and special usage events, such as double limits, show while they’re available.

### The room (not in Lite)

- Watch Claude’s work acted out in a pixel-art room, with a helper for every agent.

## 0.1.1 (19 December 2026)

- Switchboard updates itself, on a stable or a nightly channel.
- Messages you write while Claude is working wait in a queue.
- Token counts for messages and sessions. The command log stays where you put it, and long jobs aren’t stopped any more.

## 0.1.0 (17 December 2026)

- The first release: several Claude accounts in one app, with shared sessions, permission popups, usage meters and themes.
