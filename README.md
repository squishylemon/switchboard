<div align="center">

<img src="build/icon.svg" width="88" height="88" alt="">

# Switchboard

**A desktop app for Claude Code that's signed in to several accounts at once.**

[![Latest release](https://img.shields.io/github/v/release/squishylemon/switchboard?label=release&color=c8623c)](https://github.com/squishylemon/switchboard/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)
![Built with Electron](https://img.shields.io/badge/built%20with-Electron%20%2B%20React-47848f.svg)

[Download](#download) · [What it does](#what-it-does) · [The office](#run-a-studio) · [How it works](#how-it-works) · [Changelog](CHANGELOG.md)

<img src="docs/screenshots/session.webp" alt="Switchboard with a finished session: the edit Claude made, with one line in red and three in green, a passing test run and Claude's answer. The code is in colour. The sidebar lists projects, sessions and how much of the plans is used.">

</div>

Like P4V over `p4`, Switchboard doesn't talk to Claude itself: every turn runs the real `claude` executable, and the [Command log](#see-every-command) shows each command it starts and every message going in and out.

## Two editions

| What's in it | Switchboard | Switchboard Lite |
| --- | --- | --- |
| Several accounts, shared sessions and usage meters | Yes | Yes |
| Projects, agents, plugins, connectors and commands | Yes | Yes |
| Permission popups, themes, the command log and updates | Yes | Yes |
| [The room](#watch-the-work-in-a-room), where Claude's work is acted out in pixel art | Yes | No |
| [The office](#run-a-studio), a pixel-art studio your agents work in | Yes | No |
| [Marketing and support](#marketing-and-support), who post and answer for your project | Yes | No |
| **Download** | [**Switchboard**](https://github.com/squishylemon/switchboard/releases/latest) | [**Switchboard Lite**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.4.1) |

Not sure? Take Switchboard: the games stay out of the way until you open them. Both editions use the same accounts, sessions and settings, and you can install them next to each other, so it's easy to change your mind. Only one of them can be open at a time.

<table align="center">
  <tr>
    <td><img src="docs/screenshots/lite.webp" width="700" alt="Switchboard Lite with the Light theme, and code in colours that suit it. It looks the same, but the top bar has no buttons for the room and the office."></td>
  </tr>
  <tr>
    <td align="center"><b>Switchboard Lite</b>, here with the Light theme</td>
  </tr>
</table>

## What it does

### Use every account you have

Sign in to as many Claude accounts as you like. A new session goes to the one with the most room left, and every account sees the same sessions as your regular Claude Code, so any of them can pick up any session.

<img src="docs/screenshots/accounts.webp" alt="Settings, Accounts tab, with three signed-in accounts. Each has bars for its 5-hour and weekly limits, and one has to wait until its limit resets.">

When an account hits its limit in the middle of a job, the next one takes over and finishes it. If there's no other account, Claude continues by itself once the limit has reset.

Messages you send in the meantime wait above the message box. They go out in order after the reset, also if you restarted Switchboard. Until then you can edit, move or remove them.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/limit.webp" alt="A session in which the account Work hit its usage limit after four files. A notice says that it continues on Personal, which then finishes the upgrade guide."></td>
    <td width="50%"><img src="docs/screenshots/usage.webp" alt="Settings, Usage tab, with the average use of all plans, tokens for today, 7 and 30 days, and the same for each account"></td>
  </tr>
  <tr>
    <td align="center"><b>Carry on</b> when a limit is reached</td>
    <td align="center"><b>Track usage</b> across every account</td>
  </tr>
</table>

Special usage events, such as double limits, show while they're on. So do free limit resets. On Windows, you can use one from Switchboard. On macOS and Linux, a link takes you to claude.ai.

### Read the result, not every step

A finished turn folds down to what was done and Claude's answer. Click the arrow to see every step. Code has the colours of VS Code, and an edit marks only the lines that really changed. Very long sessions stay quick to open, scroll and type in.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/media.webp" alt="A finished session about a dark mode. Under the folded summary are three screenshots of a web page and a recording that can be played."></td>
    <td width="50%"><img src="docs/screenshots/agents.webp" alt="Claude working with three agents. Each has a card with its job, its steps and tokens. Two are still busy and have a Stop button."></td>
  </tr>
  <tr>
    <td align="center"><b>See the pictures and recordings</b> Claude makes</td>
    <td align="center"><b>Follow each agent</b>, and stop one if you need to</td>
  </tr>
</table>

### Decide what Claude may do

Claude Code's questions come to you in the app, and as a desktop notification when Switchboard is in the background. The sidebar marks every session that needs you.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/permission.webp" alt="Claude asks to run the billing tests, and shows the command in colour. The buttons are Allow once, Always allow in this project and Deny, next to a box to say what to do instead."></td>
    <td width="50%"><img src="docs/screenshots/question.webp" alt="Claude asks how customers should sign in, with three answers to choose from, a box for another answer, and the buttons Send answers and Skip"></td>
  </tr>
  <tr>
    <td align="center"><b>Allow it</b> once or always, or say what to do instead</td>
    <td align="center"><b>Answer a question</b> with a click or in your own words</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/plan.webp" alt="Claude shows a plan with four steps and the buttons Approve plan and Keep planning, with a box between them to say what to change"></td>
    <td width="50%"><img src="docs/screenshots/permission-rules.webp" alt="Settings, Permissions tab, with five modes for new sessions, from Ask before acting to Bypass permissions, and switches for what goes ahead without asking"></td>
  </tr>
  <tr>
    <td align="center"><b>Approve a plan</b> before anything changes</td>
    <td align="center"><b>Choose what goes ahead</b> without asking</td>
  </tr>
</table>

### See what runs in the background

As soon as Claude leaves a command or an agent running in the background, a button for it shows in the top bar. It opens a list of everything in the background, in all sessions. You can read their output, stop them, edit a command and run it again, or run commands of your own.

### Keep work together in projects

A project holds the sessions that belong together, with instructions they all start with. Its page shows which ones are waiting for you, working or idle, and it can link to your project on claude.ai. [More about projects](#projects)

<img src="docs/screenshots/project.webp" alt="The page of the project Spring launch: two folders, its instructions, one session waiting on you, one working and eight idle, and a button to open it on claude.ai">

### Give Claude the right tools

Pick the model, effort, permission mode and account for each session, and see which commands, connectors and plugins it has. What you add works on every account. [More about plugins and connectors](#plugins-and-connectors)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/commands.webp" alt="A menu over the message box, which says /re. It lists commands such as /review, /release-notes and /security-review, each with what it does."></td>
    <td width="50%"><img src="docs/screenshots/composer.webp" alt="The model menu next to the message box, with Opus 5.6, Sonnet 5.6, Fable 5.2 and Haiku 5.5, the effort level and more models"></td>
  </tr>
  <tr>
    <td align="center"><b>Type <code>/</code></b> to find commands and skills</td>
    <td align="center"><b>Pick a model</b> and how hard it should think</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/connectors.webp" alt="Settings, Plugins and connectors tab, with four connectors and two plugins. Each has a switch, and one connector has a button to sign in."></td>
    <td width="50%"><img src="docs/screenshots/plugins.webp" alt="A search for plugins with the word test. It found three, each with a description and an Install button."></td>
  </tr>
  <tr>
    <td align="center"><b>Connect other apps</b> and sign in to them</td>
    <td align="center"><b>Find and install plugins</b></td>
  </tr>
</table>

- **Images and files.** Attach them with the + button, by pasting, or by dropping them on the window. Claude sees images and PDFs directly, and opens other files with its own tools.
- **Voice.** On Windows, the microphone button starts voice typing. Switchboard can also read Claude's replies aloud when they finish.
- **New models.** Switchboard keeps Claude Code up to date, so new models show up by themselves.

### See every command

The Command log lists each `claude` command Switchboard starts, and every message that goes in and out.

<img src="docs/screenshots/command-log.webp" alt="A session where Claude asks to run a command, next to the Command log, which shows the full claude command that was started and the messages sent and received, each with its time">

### Make it yours

Switchboard comes with five themes and can follow your system's light or dark mode. In your own theme you can change any colour, the fonts, rounding, spacing and widths, or add your own CSS, and you see every change as you make it. The [theme guide](docs/THEMES.md) explains it all.

Misspelled words are underlined as you type. Right-click one for suggestions. Checking happens on your computer. Turn it off under **Settings → General → Spelling**.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/themes.webp" alt="Settings, Themes tab, with cards for the themes Dark, Light, Paper, Slate and High contrast, and for a custom one called Harbour"></td>
    <td width="50%"><img src="docs/screenshots/theme-editor.webp" alt="The theme editor with the blue theme Harbour: a preview of a conversation with an edit in it, and under it each colour with what it's used for"></td>
  </tr>
  <tr>
    <td align="center"><b>Pick a theme</b></td>
    <td align="center"><b>Or make one</b>, with a live preview</td>
  </tr>
</table>

### Watch the work in a room

*Not in Lite.* The gamepad button swaps the conversation for a pixel-art room where a little man acts out the work. He looks things up at the bookshelf, types at the computer and takes screenshots with the camera, and every agent sends in a helper. Files they edit come out under the desk. The tokens go into a safe. At 600 million it's full, and the rest piles up on the floor.

<img src="docs/screenshots/room.webp" alt="The room at sunset. One helper searches the bookshelf, the man edits a file at the computer and another helper takes a screenshot. Two cards show the edited files, and gold spills out of the safe.">

### Run a studio

*Not in Lite.* The building button opens a pixel-art studio of your own. Hire people who are each good at one thing, and Claude splits what you ask between them. When there's a job for them, they drive in, sit down at their desks and get to work.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/office-arrive-still.png">
  <img src="docs/screenshots/office-arrive.png" alt="The office from above, in motion. Claude hands out the jobs, five cars drive in and park, among them a green camper van and a blue one with racing stripes, and their drivers walk in and fetch their jobs from the board.">
</picture>

Each of them is a real Claude Code agent. Their monitors show the files, commands and pages they have open, and what they think goes on paper that stacks up on their desks. Every project can have a studio of its own, or you can share one between them all.

<img src="docs/screenshots/office.webp" alt="The office at work. Five people sit at their desks, which are connected with network cables, and a list shows what each is doing. The board shows Mia, the employee of the hour. A bar at the top shows the tokens in the safe, the debt, the income and the next payday. Outside, the lawn is mown in stripes.">

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-worker.webp" alt="A panel about Mia, a programmer: a close-up of her desk with code and a terminal on three monitors, her job and her thought, and a box for feedback with the buttons Applaud and Criticise"></td>
    <td width="50%"><img src="docs/screenshots/office-thoughts.webp" alt="Mia's thoughts on sheets of paper, newest first, each with the time and what she did next"></td>
  </tr>
  <tr>
    <td align="center"><b>Applaud or criticise</b>, and the agent takes it in</td>
    <td align="center"><b>Read their thoughts</b> from the pile on the desk</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-hire.webp" alt="Hiring somebody: fourteen main skills to choose from and three applicants, each with their quirks and a day rate, and a button to hire one for 115,000 tokens a day"></td>
    <td width="50%"><img src="docs/screenshots/office-shop.webp" alt="The shop with things for fun, among them an arcade machine, a pool table, an aquarium and a piano, each with a price in tokens"></td>
  </tr>
  <tr>
    <td align="center"><b>Hire</b> for 14 skills, from programming to sound</td>
    <td align="center"><b>Furnish it</b> with the tokens the studio earns</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-books.webp" alt="The books: the silver in the safe, what came in since the last payday, the debt, and a payroll with everybody's day rate and what they're owed"></td>
    <td width="50%"><img src="docs/screenshots/office-night.webp" alt="The office at night from further away, with the lights on, the lamps along the road, eight parked cars and somebody walking a dog"></td>
  </tr>
  <tr>
    <td align="center"><b>Keep the books</b>: wages, rent and what comes in</td>
    <td align="center"><b>Zoom out</b>, and stay until it gets dark</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-files.webp" alt="The Files page of the project acme-web: its folders and files, most with a portrait of who changed them last and when"></td>
    <td width="50%"><img src="docs/screenshots/office-chat.webp" alt="The team's chat on the monitor of your own desk. Claude asks how customers should sign in, with three answers to choose from. Next to it is a list of the team, and five of them have a new message."></td>
  </tr>
  <tr>
    <td align="center"><b>See who changed what</b> in your project</td>
    <td align="center"><b>Answer Claude</b> at your own desk</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-season.webp" alt="The office at Christmas, in the snow: a tree with presents, garlands on the walls, Santa hats and antlers on the team, and a snowman by the wall"></td>
    <td width="50%"><img src="docs/screenshots/office-decorate.webp" alt="Auto decorate shows a new layout in the office before anything moves: the old places are hatched, what moves is blue and the new plants are yellow. A button uses the layout for 80,000 tokens."></td>
  </tr>
  <tr>
    <td align="center"><b>Celebrate</b> Christmas, Halloween and Easter</td>
    <td align="center"><b>Auto decorate</b>, and see it before anything moves</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-rack.webp" alt="The network rack up close, with eight ports, coloured cables and a light that shows what each person is doing. Next to it is what the owner of the first port, Léo, is doing, with the last three connections."></td>
    <td width="50%"><img src="docs/screenshots/office-lock.webp" alt="A panel about Léo, a 2D artist, who is taking a break. The two monitors on his desk are locked and show a hamster and a parrot, with the words Please don't touch."></td>
  </tr>
  <tr>
    <td align="center"><b>Look into the network rack</b>, port by port</td>
    <td align="center"><b>Every monitor locks</b> with a picture that suits its owner</td>
  </tr>
</table>

Make the place your own, with 1,842 things in 25 styles on top of the classics. Put up a sign, choose a house front, furnish the garden and the car park, and adopt a pet or two.

There's life outside, too. People walk their dogs, it rains now and then, and the grass grows until somebody comes to mow it.

<img src="docs/screenshots/office-outside.webp" alt="The lawn next to the office, half of it mown in stripes. One person in a straw hat rides on a mower, another pushes a red one past the trees, and their green van waits in the car park.">

[More about the office](#the-office)

### Update with one click

When a new version is ready, a button says **Restart and update**. Switchboard installs it in the background, without an installer to click through, and opens again. If there's a new version when you start it, it installs that first. Afterwards, a window lists what's new.

<img src="docs/screenshots/whats-new.webp" alt="A window that says Switchboard 0.4.1 is installed, with a list of what changed since 0.4.0 and the button Got it">

## Download

Get [**Switchboard**](https://github.com/squishylemon/switchboard/releases/latest) or [**Switchboard Lite**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.4.1) for Windows, macOS or Linux. The installers aren't signed with a paid certificate yet, so Windows SmartScreen and macOS Gatekeeper warn you the first time you open the app. Each release explains how to get past the warning. Version 0.4.4 was only tested on Windows, not on macOS or Linux.

Switchboard needs Claude Code. If it isn't on your computer, the app offers to install it. Then open **Settings → Accounts**, give an account a name and choose **Add and sign in**.

## How it works

### Accounts

- **Sign-in.** Each account gets its own config folder under Switchboard's data folder (`%APPDATA%\Switchboard\accounts\<id>`). *Add and sign in* runs `claude auth login` with `CLAUDE_CONFIG_DIR` pointing at that folder, so the login is stored there and the GUI never handles the token.
- **Shared sessions.** Each account folder links `projects`, `file-history`, `todos`, `plans`, `skills`, `agents`, `commands`, `plugins` and `output-styles` to the shared folder (normally `~/.claude`), using directory junctions on Windows and symlinks elsewhere. `settings.json` and `CLAUDE.md` are copied over whenever the shared copy is newer. Any account can resume any session, including sessions you started in the regular Claude Code app.
- **Turns.** A session runs `claude -p --input-format stream-json --output-format stream-json --resume <id>` under its account's folder. Permission prompts come back as `can_use_tool` control requests and appear as Allow / Always allow / Deny cards. `AskUserQuestion` and plan approval have their own cards.
- **Usage.** Plan limits (5-hour and weekly %) come from the CLI's `get_usage` control request. Switchboard reads them at startup, every few minutes, and after each turn. Token counts are recorded per account for the turns Switchboard runs. Costs shown are API-equivalent estimates, not what a subscription bills.
- **Balancing.** By default a new session goes to the signed-in account with the most headroom and stays there, which keeps the prompt cache warm. When that account hits a limit, the session moves to the next account with `--resume` and Claude is asked to continue. You can switch to per-message balancing or fill-in-order under **Settings → General**, or pin a session to an account from the controls under its message box.
- **After a limit.** If no other account can take over, Switchboard waits until the 5-hour or weekly limit has reset. Then it sends Claude a message to continue, marked as automatic, also when only agents were cut off. A countdown above the message box has the buttons **Continue now** and **Don't continue**.
  - Your computer has to be awake and Switchboard open. If not, Claude continues once they are again, unless the limit reset more than a day ago.
  - After three tries in a row that get nowhere, Switchboard stops trying.
  - This uses your plan and is on by default. To turn it off, untick **Continue by itself after a limit** under **Settings → General → Balancing**.
- **Free limit resets.** On Windows, **Use reset…** under **Settings → Usage** or **Settings → Accounts** opens a window for that account. Press C there to start Claude Code. It asks whether to trust an empty folder: choose **Yes**. Then it asks once more before it uses the reset, and a used one can't be undone. If Switchboard doesn't know of a reset, **Check for a free reset…** under **Settings → Usage** lets Claude Code look for one. If Switchboard can't tell whether a reset was used, it doesn't allow another one for that Claude account until you click **Unlock…**. This hasn't been tried with a real reset yet. If it doesn't work, use the reset on claude.ai.
  - A reset only counts for the account it belongs to.
  - Afterwards Switchboard checks whether it was used, which usually takes about a minute. Until it knows, you can't start another one for that account, not even after a restart.
  - If Switchboard can't tell, it stays locked. Look at your resets on claude.ai, then click **Unlock…** under **Settings → Usage**.
  - A session that waits for that account continues by itself once its limit is free.
  - Anthropic decides who gets a reset. If Claude Code doesn't know the command `/limit-reset`, use the reset on [claude.ai](https://claude.ai/settings/usage), signed in as the same account. On macOS and Linux, that's the only way.
  - Some resets can be used at any time, also before you reach a limit. Claude Code turns those down once a limit is at 100%, so use them on claude.ai then.
  - This hasn't been tried with a real reset yet.

### Projects

Click **+** next to **Projects** in the sidebar to add one. A project has:

- **Folders.** Sessions in these folders, and in folders inside them, show up under the project. New ones start in the first folder.
- **Instructions.** Up to 16,000 characters that every new session in the project starts with, passed to `claude` with `--append-system-prompt-file`. Changes reach new sessions, not ones already started.
- **A link to claude.ai.** Optional, for a project you made there.

To move a session to another project, or keep it out of all of them, use the project button under its message box.

These projects are Switchboard's own. Claude Code gives other apps no way to read the ones on claude.ai, so Switchboard can't list them, and a linked project's own conversation and cloud threads stay on claude.ai.

### Plugins and connectors

**Settings → Plugins & connectors** shows what Claude can use in a folder, on the account you pick. Looking at it uses none of your plan.

- **Connectors** (MCP servers) let Claude use other apps and services. You can see which ones are connected and what tools they have, sign in to them, and add one by its web address or the command that starts it. The ones from claude.ai come with the account, and you add those on claude.ai.
- **Plugins** add commands, skills, agents and connectors. Search the marketplaces Claude Code knows, or add another one, then install, update, switch off or remove plugins. A plugin can run programs on your computer, so install the ones you trust.
- **Every account gets them.** So do connectors you added with `claude mcp add` in regular Claude Code. It keeps those in `~/.claude.json`, next to its login, so Switchboard passes them to each session with `--mcp-config` instead of linking the file. Each account signs in to a connector by itself.
- **Switches** count for that folder, on every account. The plug button under the message box has the same ones.

Type `/` in the message box to find the commands and skills you can use in that folder.

### Permissions

Switchboard starts each session's CLI with `--permission-prompt-tool=stdio`, so Claude Code sends its permission questions to the app instead of denying them.

- **Popups:** a request for the session on screen appears above the message box with Allow once, an "always" option where Claude Code offers one, Deny, and a box to tell Claude what to do instead. Requests from other sessions pop up in the top-right corner, and the sidebar marks those sessions "Needs you". You can approve a short command right in that popup. For anything else, open the session first, so you see all of it before you approve. When an agent asks, the popup says which one. If Switchboard isn't in front, you also get a desktop notification.
- **Settings → Permissions:**
  - **Default mode:** sets the permission mode for new sessions. **Bypass permissions** shows a warning before you turn it on. After that, commands, file changes, plans and connector tools go ahead without asking. Claude's own questions, and forms and sign-ins from connectors, still come to you. **Always deny** rules still count. What strangers wrote to the Support specialist stays closed to Claude, which gets a refusal instead of you getting a question. A session keeps its mode after a restart. Work on a [problem report](#when-somebody-reports-a-problem) still asks about everything.
  - **Allow without asking:** toggles by kind of action. Edits are allowed only inside the session's folder, and never in `.git`, `.claude` and similar folders. Questions, plans, Claude Code's safety checks, and anything a hook or an "ask" rule sends to you still come to you. Each automatic approval is listed in the Command log.
  - **Always allow / Always deny:** Claude Code rules, passed to every account as `--allowedTools` / `--disallowedTools`.

### The office

The building button at the top of a session opens its studio. The first time, you name it and hire your first team.

Each project has its own studio, and so does each session without a project. To use one for everything, choose **One for everything** under **Settings → General → Offices**. Switching keeps every studio.

**Everybody has one main skill:** programming, interfaces, 2D art, 3D art, game design, writing, sound, testing, research, builds, data, security, marketing or support. Each worker is a Claude Code agent with their own model and effort level if you like. Claude is the manager: it looks for a useful job for everybody whose skill fits what you send from this view, and checks the reports. The jobs are small and each has its own files, which keeps the tokens per person low. A small request stays with one person, and whoever has no fitting job stays free. When it tries to edit files or run commands itself, Switchboard tells it to hand that out instead.

A session you wrote to from the office stays with the studio when you look at it as a conversation or a room. The **Studio** button under the message box takes it away again.

**What you see is what they do.**

- Monitors show the files, commands and pages somebody has open. When nobody uses them, they show a lock screen that suits their owner.
- Thoughts are written on paper that stacks up on the desk. Click the stack to read them.
- Click a worker for their current job, their earlier ones, what they cost, and how hungry, thirsty or overworked they are.
- The job board has a card for each job that's going on, up to 15. Somebody puts the finished ones in the drawer under it, and turns the board over when there's a new award on its back. Click the board or the drawer for more.
- Without work they get a coffee, play, chat or wander about. Outside working hours they drive home, and they come back when there's a job. Zoom out to see the road and the parking spaces.
- They design their own desk, from the monitors to the mouse mat, and save up for it piece by piece. After that they save for a better car.
- **Files** shows what the team changed and who did it. Files changed by a command count for whoever ran it, when that's certain. Other files have no author, and files that usually hold passwords or keys aren't shown.
- **Chat** opens Hallway, the team's chat, on your own computer. **Files**, **Requests**, **Studio** and **Jobs** are there too. Read what they tell Claude, and answer its questions there. Everybody has a portfolio.
- Click a network cable to see what its owner uses the network for, or the rack to see every port. The rack grows with your team. Its lights follow the tools and commands the agents use, not all the traffic on your network.

**Feedback reaches the agent.** Applaud and it carries on that way. Criticise, say what should change, and it changes course. During a job your words arrive at the agent's next step. Afterwards they stay in the worker's file and come with every new job, and you can have a finished job fixed right away.

**Auto or Manual.** On Auto your character carries in the tokens, hands out the pay and enjoys the office. On Manual you do it: walk with WASD or a click, and press E to use things.

**The money** is a game played with real numbers. It never holds up a prompt.

- **Income** is the tokens the studio's sessions use, Claude and the team together. A van brings them on payday, which is every 5 minutes unless you choose another time.
- **Wages** are a salary that you agree on when you hire somebody. It's for 24 hours, and each payday pays for the time since the last one: with a payday every 5 minutes, that's 5 minutes' worth. It's the same day and night, with work or without. Pay and rent run while Switchboard does, also when it's minimized or in the background. While it's closed or the computer sleeps, nothing is added. People ask for a raise when they earn too little for their work. Claude's own pay and the rent are bills, and count by the same rule. To set Claude's salary, click Claude, then **Pay**. Claude saves part of it and buys things for the desk alone, and once in a while a car.
- **Working hours** are up to you. They decide when people come in and go home. Work outside them is never held up, and they don't change anybody's pay.
- **Debt** is what you owe your people, for bills and to the bank. When the safe can't cover a payday, the bank lends the rest.
- **Spend it** on furniture, on walls and floors, a desk and a car for yourself, pets, more people, or a bigger building: from a garage for 4 people to headquarters for 18.

**The shop** is under **Build**. Besides the classics, from a coffee machine to a dinosaur skeleton, it has 1,842 things in 25 styles. Search it for something like "gothic chair", choose one style for everything, or show only what you can afford, what fits, what you own or your favourites.

- **Restyle** new furniture where it stands. A dearer style costs the difference, and a cheaper one brings back 70% of it. Eight different things in one style earn a plaque for the wall.
- **Outside**, benches, hot tubs and fire pits go in the garden, and carports and charging points in the car park. A bay sign keeps a parking space for somebody.
- **Building** has the wallpaper and floors, the sign, eight house fronts and three upgrades for the car park. **Photo** takes a picture of the studio.
- **Pets** has cats, dogs, rabbits, tortoises, ducks and robot pups. You can also name the cat that already lives there. Pat them, and they grow fond of you. They need nothing.

**Auto decorate** finds a new layout for the whole office. Click **Auto decorate…** under **Build** and choose how much new décor may cost, and its style if you like. You see the layout in the office first, and nothing moves until you agree. Then the movers, Heave & Niece, come with their van. **Undo auto decorate…** brings back the old layout and the price of the new décor, until you auto decorate again or move to a bigger building.

**The seasons** follow your computer's date and cost nothing.

- **Christmas**, 1 December to 6 January: it snows, and you can buy presents for your team and for Claude. Click one under the tree to hand it over, or to open one of yours.
- **Halloween**, 15 October to 1 November: children come to the door, mostly in the evening. Click them to give them sweets.
- **Easter**, from two weeks before until Easter Monday: eggs and branches.

**Outside**, the grass and the trees grow in real time, even while Switchboard is closed. Firms come to mow the lawn and trim the trees, and at Christmas a plough clears the snow. That costs nothing either.

To turn off the decorations or the life outside, go to **Studio** in the office. Both count for all studios on this computer. Without the decorations there's no snow. Without the life outside, the work still gets done, but you don't see anybody.

Designing a desk costs a few thousand tokens of your plan. Turn that off under **Studio** in the office, and workers roll dice instead.

### Marketing and support

*Not in Lite.* Two people in the studio look after the world outside your project. You connect the accounts, and you decide what goes out.

The connections to the platforms were only tested against local test servers, not with real accounts. So start with **Hand picked**, and look at your first posts on the platform.

- **The Marketer** publishes posts, releases and videos, with a title and a text for each. A draft shows its pictures and videos just as they go out.
- **The Support specialist** reads what people write under them, and issues on GitHub, and drafts the answers. When somebody reports a bug, asks something or has an idea, the Support specialist writes a [report](#when-somebody-reports-a-problem). On Discord, the Support specialist can also write posts for your server.

Each project has its own accounts. Click **Marketing & support** on the project's page, then **Channels**, to connect one. Every channel says what it needs and where to get it. Connecting one doesn't publish anything.

Both start by themselves while Switchboard is running. That's on by default once you've hired them and connected a channel, and their work uses tokens of your plan. It was only tried with stand-ins so far, not with real accounts on the platforms.

Support starts when somebody writes something new, and the Marketer when there was work on the project or a new version. A new version is a version tag in the project or at its remote, such as GitHub, where Switchboard looks once an hour. Without either, nothing starts and no tokens are used. On the page **By themselves** you see what ran last and what's next, turn each of them off, and choose how often there's a devlog.

To start one yourself, choose **Write a devlog about the latest work**, **Make a devlog video** or **Write about the latest release** in the **Outbox**, or **Draft replies to new comments** in the **Inbox**. That opens a new conversation in the project. If nobody has the skill yet, there's a button to hire somebody.

A post about a new version goes to all your connected platforms at once, and a devlog to all that suit devlogs. It’s one card in the **Outbox** with one button. Every platform gets the same text, or a shorter version where the limit is short. You can leave a platform out or change the text for only one, and if one fails, the others still go out. Where you post yourself, the text is ready to copy once you approve it. GitHub gets a new version as a release, which needs its tag. To write one yourself, click **Post to all platforms**.

In automatic mode, the whole post waits for you if one of its platforms needs your approval. The limits still apply, so a platform may follow later.

#### You choose what needs your approval

You choose for the Marketer and for the Support specialist separately, on the page **Approval**.

- **Hand picked** is how it starts. Every draft waits in the **Outbox**. Change it, reject it or approve it. What goes out is exactly what you approved, and if you change it afterwards, it needs a new approval. An approval that isn't used ends after 24 hours.
- **Automatic** publishes without asking you, on the channels you tick. First you read what you agree to: which accounts, what kind of posts and how many. For the Support specialist, you also agree that problem reports start by themselves. Everywhere else, drafts still wait for you. Your agreement also covers work that starts by itself. If you agreed before version 0.4.4, agree once more. For automatic videos on YouTube and Mastodon you also choose who can see them, and until then they wait.

#### What stays protected in automatic mode

- **Only where you agreed.** If the account or what it can do changes, your agreement ends, and drafts wait for you again.
- **Only where the platform allows it.** Some never can be automatic, as [the table](#connect-a-platform) shows.
- **Limits per hour and per day.** On GitHub, for example, that's 5 answers an hour and 20 a day. What's over it waits for its turn.
- **Anything unusual waits for you.** A stranger's comment can talk an AI into writing something it shouldn't. So a text waits for you first when it has one of these in it, and the draft says why:
  - A link that leads outside the project's own pages, or an address like that without `https://` in front. Its own pages are the pages of your connected accounts, the website your GitHub repository names, and the posts that are already out.
    - You can add up to 20 pages of your own, like your site or your game's page on itch.io. Links to everything below them are fine too. If automatic is on, Switchboard asks you to agree to each new page first.
  - A link to files, commits or raw files on GitHub, also in your own repository, because strangers can put things there. Links to its issues, pull requests, discussions and releases are fine.
  - A pointer to another project, such as `name/project#12`.
  - A mention of somebody other than the person it answers.
  - An e-mail address, or a phone number that starts with +.
  - A Bitcoin or Ethereum address, because money sent there can't be got back.
  - A path of this computer, or the name of a private repository.
  - HTML, except for simple formatting where the platform takes HTML.
  - Nearly the same words as a recent one.

  Titles, descriptions of pictures, and the texts and captions of a video are checked in the same way.
- **Pictures that can show something private wait for you.** That's every picture of a program's window, and of a page from a server on your computer (localhost), also when it's in a video.
- **Nothing old goes out.** What couldn't go out within 24 hours waits for you.
- **No second time.** Exactly the same post never goes out twice on a channel, and a comment gets one automatic answer.
- **No secrets.** A draft with something that looks like a key or a password is thrown away. One with a path or an address that only your computer knows waits for you.
- **It says it's by an AI.** Switchboard adds the notice itself when a draft is handed in, so nobody in the studio can forget it. It's the last line: "This text was written by an AI." For a video on YouTube, Switchboard turns on YouTube's own setting for AI instead. Under **Channels**, you can turn the notice off for each channel that can be automatic, except for Mastodon, which requires it. With hand picked, only drafts for Mastodon and DEV get it. What you write yourself never does.
- **It stops when something goes wrong.** After a failed post, or if it isn't clear whether one went out, automatic pauses on that channel until you click **Turn automatic on again**. Drafts you approve yourself still go out.
- **Stop everything** holds back all posts and answers, in every project, until you click **Allow sending again**. It also interrupts Claude's work on problem reports. Switchboard still reads what comes in. Then the drafts that are still approved go out.
- **The Log** has what went out, when, and whether you approved it or agreed to it beforehand.

None of this can take back a post. What's out stays out until you delete it on the platform. An AI can also get things wrong, so start with hand picked and read what it writes.

Switchboard encrypts the keys it keeps on this computer. It never shows them again and doesn't give them to anybody in the studio. If your system has no safe place for them, Switchboard doesn't connect any accounts. What strangers write is shown as plain text, and a link opens only after you've seen the whole address.

#### Devlog videos

The Marketer can make a video about the latest work, without you filming anything. They choose pictures from your project, plan the scenes and put the finished video into a draft, with its thumbnail, captions, title and description.

- **What it looks like.** Up to 3 minutes, or up to 1 minute for a Short. Pictures, comparisons, lists and code, with text on the screen and music. There's no voice. Choose from five styles: clean, adventure, pixel, paper and loud.
- **Your computer makes it.** How long that takes depends on how fast it is. Nothing is uploaded until you approve the draft, or automatic mode allows it.
- **Change it, or make your own**, on the page **Videos**. Start from scratch or open one the Marketer made. Add and move scenes, and change the texts, pictures, style, music and thumbnail. A preview shows at once how each scene looks.
- **A changed video needs a new approval.** After a change, click **Make it again**. The draft gets the new video and waits for you, even if you had approved it before.
- **Captions on YouTube.** The captions of the scenes are uploaded with the video. They're marked as English unless you change **Language of the captions** in the draft, for example to `pt-BR`. If YouTube doesn't take them, the video is still out, and Switchboard tells you.
- **Limits.** The Marketer makes at most 10 a day for each project. Each one also uses your plan, because Claude plans it and looks at the result.
- **Tidying up.** Videos that no draft or post uses are deleted after 30 days, or earlier if a project has more than 3 GB of them. The ones in drafts and posts stay.

Watch a video before you approve it. Look for names, addresses or unfinished work in its pictures.

#### When somebody reports a problem

Compare the report with the original on the page **Reports**. Then click **Let Claude work on it** or **Dismiss the report**. Claude works on a report you let through in a conversation of its own:

- **In a copy.** Git makes a separate copy of your project, and Claude works there. Your own files stay as they are.
- **It asks about everything it does.** What strangers write can try to give Claude orders. So Claude asks you before every command, change, connector and look at the web, whatever your settings say. These requests are marked **From a stranger's report**, and you can only allow them once. Read what you allow. When Claude waits for you, the report says **Needs you**. Click **Open the conversation** to answer.
- **You decide what gets in.** When the report says **Ready to look at**, click **Look at the changes** to see them file by file. Files with a warning are listed at the top, under **Look at this first**. Very large changes, such as more than 300 files, can't be shown or copied.
  - **Merge the changes** puts them into your current branch as one commit. Nothing is pushed. If they can't be merged, the window says why. Merging was only tested on Windows with git 2.55.
  - **Copy the changes** copies them as a patch, and you put them in yourself with `git apply`. Files that aren't text aren't in it.
  - **Drop the changes…** deletes the copy. Git keeps the changes as a commit for 30 days.
- **A few at a time.** At most 3 start in 24 hours for each project, and only one at a time. The others wait for their turn. They use your plan. **Pause reports** keeps new ones from starting, until you click **Go on with reports**. If one couldn't start, the page says why, and you can click **Try again**.
- **By themselves, if you agreed.** If the Support specialist is automatic and you agreed to it, reports start without waiting for you. Everything else stays the same: Claude asks, and nothing gets into your project by itself.

You need git 2.41 or newer, and your project has to be a git repository with at least one commit. The copy only has what's committed. Installed packages, files that git ignores, such as `.env`, and changes you haven't committed aren't in it, so some projects may not build there.

#### What it can't protect against

Switchboard keeps your accounts, drafts and approvals in its own [data folder](#where-data-lives). There are limits to how well it can guard them:

- **Other programs on your computer.** A program or a shell command that runs as the same Windows user can reach Switchboard's files. The encryption keeps out other users, not everything you run yourself.
- **A disguised command.** In a session where the studio works, Switchboard asks you when a command names its folder. That's a second barrier and not a wall: a command that hides the name gets through. Sessions without the studio don't have this check. So look at what a command does before you allow it, and be careful with modes that allow everything.
- **Older copies of its files.** If you put back a backup, Switchboard doesn't know what went out since then, and can send a post again. Compare with your pages on the platforms afterwards.

If you ever doubt that a key is safe, revoke it on the platform. It stops working there, whoever has it.

#### Connect a platform

Click **Marketing & support** on the project's page, then **Channels**, and open the platform there. For platforms that aren't in this table, see [Where you post yourself](#where-you-post-yourself).

| Platform | What you need | What goes out | Automatic | Comments |
| --- | --- | --- | --- | --- |
| **Discord** | A webhook of your server | Posts | Yes | Can't be read or answered |
| **GitHub** | A fine-grained access token | Releases and answers | Yes | Issues and comments are read and answered |
| **YouTube** | A Google Cloud project with an OAuth client | Videos and answers | Yes | Read and answered |
| **Mastodon** | Your account | Posts, videos and answers | Yes | Posts that answer or mention you are read and answered |
| **WordPress** | An application password. On WordPress.com, that takes a paid plan with hosting features | Blog posts and answers | Yes | Read and answered |
| **Ghost** | A custom integration. The smallest plan on Ghost's own hosting has none | Blog posts | Yes | Can't be read or answered |
| **Telegram** | A channel, and a bot for each project | Posts, videos and answers | Yes | Read and answered, if the channel has a discussion group |
| **DeviantArt** | An application of your own there, of the type "Public" | Pictures and answers | No, you approve each one | Read and answered, on your 120 newest works |
| **Lemmy** | An account on a server with Lemmy 0.19, and its real password | Posts and answers | No, you approve each one | Answers to your posts and comments are read and answered |
| **DEV** | An API key | Articles | No, you approve each one | Read on your 30 newest articles. You answer there yourself |
| **Hashnode** | A blog with the paid Pro plan, and an access token | Blog posts | No, you approve each one | Read. You answer there yourself |
| **Vimeo** | An app of your own there and its access token. A free account has to ask for upload access first | Videos and answers | No, you approve each one | Read and answered, on your 100 newest videos |

"Yes" under "Automatic" means you can choose it. It stays off until you agree to it.

Bluesky is in the list of channels too, but Switchboard can't connect it yet.

After you connect, Switchboard looks back 14 days for comments, then checks about every 10 minutes while it's open.

Pictures and videos can have hidden data in them, such as the place a phone wrote into them. Switchboard takes that out of pictures, and out of videos for Mastodon, Telegram and Discord. A route that an action camera recorded can still stay in a video. GIFs, and videos for YouTube and Vimeo, go out exactly as they are.

**Discord**

1. On your server, open the settings of the channel the posts should go to.
2. Choose **Integrations → Webhooks → New Webhook → Copy Webhook URL**.
3. Paste the address in Switchboard and click **Connect**. The Marketer and the Support specialist each need one, so they can write in different channels.

A post can have up to ten pictures, or nine and a video of up to 20 MB. Forum channels don't work. Whoever has the address can post in that channel, so keep it like a password.

**GitHub**

1. Make a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) for only this repository.
2. Give it **Issues: read and write**, to read and answer issues.
3. For releases, also give it **Contents: read and write**. That can change your code as well, so leave it out if you don't need releases.
4. Enter the repository as `owner/name`, paste the token and click **Connect**.

Without a token, Switchboard can only read a public repository. It doesn't read code reviews or discussions. A release needs a tag that's already on GitHub, and can't have files attached.

**YouTube**

1. Open [Google Cloud](https://console.cloud.google.com/auth/overview/personal) with your channel's Google account.
2. Make a client of the type **Desktop app**.
3. Turn on the **YouTube Data API v3** in that project.
4. Paste the client ID and client secret in Switchboard. Click **Sign in with your browser** and allow it there.

To only read comments, make a project in Google Cloud, turn on the YouTube Data API v3 and make an API key instead. Enter it with your channel's @handle.

You can also use a project that's "External" and in "Testing". Add your own Google account as a test user first. Google then ends the sign-in after 7 days, and you sign in again.

You choose who can see each video. Its captions go up with it, see [Devlog videos](#devlog-videos). Your video goes to YouTube exactly as the file is, also with hidden data in it, such as the place a phone wrote into it. You write community posts yourself, because YouTube doesn't let apps do that yet.

**Mastodon**

1. Read the rules of your server. Some don't want advertising or bots.
2. Enter the server, like `mastodon.social`, and click **Sign in with your browser**.
3. Allow Switchboard on the page that opens, and copy the code it shows.
4. Paste the code in Switchboard within ten minutes.

A post can have up to four pictures, or one video as MP4 or MOV. Private messages aren't read. Every text by the studio says that an AI wrote it, and you can't turn that off.

**WordPress**

1. On your site, open **Users → Profile** and scroll down to **Application Passwords**.
2. Type a name, like "Switchboard", and click **Add Application Password**.
3. Copy the password. You only see it once.
4. Paste it in Switchboard with the address of the site and your user name, and click **Connect**.

If **Application Passwords** isn't there, the site has no https or has them turned off. To publish posts, your user must be allowed to publish. Comments that still wait to be allowed aren't read. A post can only use tags your site already has.

**Ghost**

1. In Ghost's admin, open **Settings** and search for "integrations".
2. Add a custom integration and give it a name, like "Switchboard".
3. Copy its **Admin API key** and **API URL**.
4. Paste both in Switchboard and click **Connect**.

Posts only appear on the site. They're never sent out as a newsletter.

**Telegram**

1. Open the chat with [@BotFather](https://t.me/BotFather) and send it `/newbot`. It gives you a token.
2. Add the bot to your channel as an administrator who may post messages.
3. To read and answer comments, give the channel a discussion group. Make the bot an administrator there too.
4. Enter the channel, like `@yourchannel`, paste the token and click **Connect**.

Make a new bot for each project, and don't use it in any other program. If you add the discussion group later, connect again. Telegram keeps comments for 24 hours, so Switchboard misses some if it's closed for longer. Next to a picture or video, a text can only have 1,024 characters. A video has to be an MP4 of up to 50 MB.

**DeviantArt**

1. Sign in to DeviantArt and [register a new application](https://www.deviantart.com/developers/register). Give it a name, like "Switchboard".
2. For the type of client, choose **Public**. It has no secret.
3. In the list of allowed redirect addresses, add exactly this: `http://127.0.0.1:47813/deviantart`
4. Save it, copy the client ID and paste it in Switchboard.
5. Click **Sign in with your browser** and allow it there.

You approve every post and every answer. DeviantArt's rules say nothing about automatic posts, and they forbid artificial comments. A post is one picture with a title and a description. Before you can approve it, it has to say whether the picture was made with AI and whether it's mature content.

The picture goes to your Sta.sh first. If DeviantArt then refuses it, it stays there until you delete it. DeviantArt asks you to sign in again every three months.

**Lemmy**

1. Make a separate account for this on your server, with a password you use nowhere else. Lemmy has no app passwords, so Switchboard needs the real one.
2. Read the rules of your server and of the communities you want to post in. Some servers limit promotion, or want accounts like this marked as a bot. Switchboard doesn't set that mark. If your server wants it, turn it on in the account's settings there.
3. Enter the server, like `lemmy.world`, the user name and the password. If the account uses two-factor sign-in, add the code your app shows right now.
4. Click **Connect**.

Switchboard sends the password to your server once, to sign in, and doesn't keep it. It keeps the sign-in instead, encrypted on this computer. The server needs version 0.19 of Lemmy. The number is at the bottom of its pages.

You approve every post and every answer. A post goes to one community, with a text and a link if you like, but no pictures. Private messages aren't read.

**DEV**

1. Sign in to DEV and open [**Settings → Extensions**](https://dev.to/settings/extensions).
2. Under **DEV Community API Keys**, type a name, like "Switchboard", and click **Generate API Key**.
3. Open the new key in the list, copy it, paste it in Switchboard and click **Connect**.

You approve every article. Read it properly first, because DEV wants a person to check every text by an AI. DEV also doesn't allow articles an AI helped with to promote a business, a program or a course, not even your own. So write about how you built something and what others can learn from it, not about why they should get it.

Readers see DEV's own AI label on each article. For what the Marketer writes, **Fully Autonomous** is already selected, which means that an AI wrote most or all of it. Only you can change that, for example to **AI-assisted** if you really rewrote the text. The text itself also says that an AI wrote it.

Switchboard can't answer comments on DEV. DEV doesn't want any by an AI, and gives apps no way to write them. Pictures can't be uploaded, but you can give the address of a cover picture that's online already.

**Hashnode**

Hashnode has blogs for developers. Your blog needs the paid Pro plan, because Hashnode gives programs no free access. You have to be the blog's owner or an editor.

1. Sign in to Hashnode and open the [**Developer** page](https://hashnode.com/settings/developer) in the settings of your account.
2. Make a new token and copy it. It can change and delete everything on your blog, so give it to nobody else.
3. Enter the address of your blog, like `yourname.hashnode.dev`, paste the token in Switchboard and click **Connect**.

You approve every post. Hashnode allows texts by an AI only if a person has reviewed them and takes responsibility. It counts posts as spam if they come automatically or in bulk, or are mainly there to promote something. So write something other developers can learn from, not an advert.

Hashnode has no AI label of its own. If the Marketer is set to automatic, Switchboard adds its notice to the text here too. With hand picked, it doesn't, so add a line yourself if readers should know.

A post can have up to 15 tags. Write them with letters, digits and hyphens, like `cpp` for C++. Pictures can't be uploaded, but you can give the address of a cover picture that's online already. If the post is on your own site too, give its address there as the original. Switchboard doesn't send posts out as a newsletter.

Switchboard can read the comments, but Hashnode gives programs no way to write any.

**Vimeo**

1. Sign in to [developer.vimeo.com/apps](https://developer.vimeo.com/apps) with the account the videos go to, and click **Create an app**.
2. If your account is free, open the app, find **Upload Access** under **Permissions** and ask for it. Vimeo can take five working days to answer. Paid plans have it already.
3. In the app, go to **Generate Access Token** and choose **Authenticated (you)**.
4. Tick **Private**, **Upload** and **Edit**. To answer comments, also tick **Interact**. Leave the others off.
5. Click **Generate** and copy the token. You only see it once.
6. Paste it in Switchboard and click **Connect**.

You approve every video and every answer, because Vimeo counts uploads and comments by bots as spam. You choose who can see each video. **Everybody with the link** needs a paid plan.

Vimeo wants a label on videos that look real but were altered or made with AI. You can only set it on Vimeo itself, so such a video can only go up for **Only you** first. Set the label there, then open the video to others. Captions have to be added on Vimeo too.

Your video goes to Vimeo exactly as the file is, also with hidden data in it, such as the place a phone wrote into it.

#### Where you post yourself

These are ArtStation, Behance, Facebook, Game Jolt, Indie Hackers, IndieDB, Instagram, itch.io, LinkedIn, ModDB, Newgrounds, Odysee, Pinterest, Product Hunt, Reddit, Steam, Threads, TikTok, Tumblr and Twitch. There's nothing to connect. Approve the draft, then click **Open the page** and **Copy the text**, and paste it there. Click **I posted it** when you're done. Every platform has rules of its own about advertising and AI, and you're responsible for what goes out in your name.

**Threads** is one of them. It only lets apps sign in that have a server of their own, and Switchboard has none. **Open the page** takes you to its page for a new post. Comments there aren't read.

Three more, and why you post there yourself:

- **Pinterest** only shows an app's Pins to everybody after two reviews. A Pin needs a picture or a video. If AI made or changed it, turn on **Mark as AI-Modified**.
- **Facebook:** Meta's own pages contradict each other on whether everybody can see what an app posts before Meta has reviewed it.
- **Instagram** only takes pictures from an app if they're on a public web server first. A post needs a picture or a video.

On Facebook and Instagram, Meta requires you to say when a realistic picture, video or sound was made or changed a lot with AI. Their checklists remind you.

For **Hacker News**, there's only a checklist, because it doesn't want texts by an AI.

### Updates

Switchboard checks for updates when it starts and every 6 hours, and downloads them in the background. Choose a channel under **Settings → General → Updates**:

- **Stable** follows full releases only.
- **Nightly** follows the newest build of `main`, which can break.

On Windows, and with the Linux AppImage, Switchboard installs them itself:

- **Restart and update** closes it, installs the new version and opens it again.
- **When you start it** and there's a newer version, it installs that before the window opens. **Open without updating** skips it.
- **Only when you say so:** turn off **Keep Switchboard up to date automatically**, and use **Check now** when you like.
- **Windows asks for permission at every update** if you installed Switchboard for everyone who uses the computer. To stop that, uninstall it and install it again with **Only for me**. Your accounts, sessions and settings stay.

The macOS app and the `.deb` can't replace themselves (macOS needs a paid Developer ID signature for that), so they tell you a new version is out and open its release page.

Switchboard keeps Claude Code up to date too, by running `claude update` when it starts and every 6 hours, while no session is working. New models, such as Opus 5.6, come with these updates. To turn it off, or to update right away, go to **Settings → General → Claude Code CLI**.

### Finding Claude Code

Switchboard looks for `claude` in `~/.local/bin`, a few other common install locations, then on your PATH. You can also set the path under **Settings → General**.

If it isn't found, Switchboard shows a setup screen with an **Install Claude Code** button. It runs Anthropic's official installer (`irm https://claude.ai/install.ps1 | iex` on Windows, `curl -fsSL https://claude.ai/install.sh | bash` elsewhere) and shows its output as it goes. The installer checks the download's checksum and installs for your user only, into `~/.local/bin`, with no admin rights. When it finishes, Switchboard picks up the new `claude` and takes you to **Settings → Accounts**. If you already have Claude Code somewhere else, use **Locate claude…** instead.

### Where data lives

Both editions keep everything in one data folder, which is why only one of them can be open:

- Windows: `%APPDATA%\Switchboard`
- macOS: `~/Library/Application Support/Switchboard`
- Linux: `~/.config/Switchboard`

Settings, accounts, projects, session assignments and usage stats are in `state.json`. `state-last.json` is the copy from the last good start, in case that file gets damaged. The `projects` folder next to it holds the instructions files Claude Code reads. The shared studio is in `office.json`, and what its workers thought is in the `office` folder. The other studios are in the `offices` folder. If you go back to an older version or bring a studio back, the one that isn't used stays next to them, in a file with `broken`, `kept` or `before` in its name. The conversations themselves stay where Claude Code keeps them, in `~/.claude`.

[Marketing and support](#marketing-and-support) keeps its accounts, drafts and approvals in the `outreach` folder, in one encrypted file for each project. The Marketer's videos are in `videos`, and their pictures in `video-pictures`. The copies of your project where Claude works on problem reports are in `worktrees`.

Set `SWITCHBOARD_DATA_DIR` to use a different folder. Switchboard then keeps everything there, including Chromium's own profile.

## Run it from source

You need Windows, macOS or Linux (Windows is the main target), and Node.js 22.12 or later. The releases are built with Node.js 24.

```powershell
git clone https://github.com/squishylemon/switchboard.git
cd switchboard
npm install
node node_modules/electron/install.js   # only if Electron's binary didn't download during install
npm start                               # builds, then opens the app
```

If you also have Switchboard installed, give this one a data folder of its own. It can then run next to the installed app and doesn't touch your real accounts:

```powershell
$env:SWITCHBOARD_DATA_DIR = ".dev-data"; npm run dev
```

| Script                | What it does                                               |
| --------------------- | ---------------------------------------------------------- |
| `npm run dev`         | Runs the app with hot reload                               |
| `npm start`           | Builds, then opens the built app                           |
| `npm run build`       | Builds Switchboard into `out/`                             |
| `npm run build:lite`  | Builds Switchboard Lite into `out/`                        |
| `npm run typecheck`   | Type-checks the whole project                              |
| `npm run dist`        | Builds Switchboard's installer for your system in `dist/`  |
| `npm run dist:lite`   | The same for Switchboard Lite, in `dist/lite/`             |
| `npm run screenshots` | Takes the pictures in this README (see below)              |

## Development

```
src/
  main/       Electron main process: CLI runner, accounts, sessions, projects, the office, updates
  preload/    Bridge exposing invoke/onEvent to the renderer
  renderer/   React UI: sidebar, conversations, the room, the office, settings, command log
  shared/     Types and rules that main and renderer share, and which edition this is
build/        The icon, and what the Windows installer does its own way
scripts/
  release-notes.mjs   Writes the notes on each release
  update-card.mjs     Draws the card that Windows users see while an update installs
  screenshots/        Demo data, a fake claude CLI and the script that takes the pictures
```

What only the full edition has sits behind `LITE` from `src/shared/edition.ts`, so the Lite build leaves its code out.

### Releases

Every push to `main` builds both editions for Windows, macOS and Linux with [electron-builder](https://www.electron.build) and publishes a release for each: Switchboard as `v<version>` and Switchboard Lite as `lite-v<version>` (see `.github/workflows/release.yml`).

- **Stable:** if the `version` in `package.json` hasn't been released yet, the push publishes it as a full release. To ship a stable version, bump `version`, put the new version in the two links to Switchboard Lite in this README, and push to `main`.
- **Nightly:** any other push publishes a pre-release of the next patch version, such as `0.1.1-nightly.20261219.42` after `0.1.0`. Only the newest 10 of each edition are kept.

[CHANGELOG.md](CHANGELOG.md) is where the release notes and the window after an update get their text, so add a section for the new version before you push it. End a heading with "(not in Lite)" to leave that part out of Lite's.

The releases go out as soon as the Windows build is done, and Linux and macOS add their files when they finish. If one of those fails or never gets a runner, choose **Re-run failed jobs** on the run and it joins the same releases. Each release also carries the `latest*.yml` files the app's updater reads.

### Pictures

`npm run screenshots` builds the app, fills a throwaway `.demo/` folder with made-up accounts and sessions, and opens the app against a fake `claude` that answers with scripted replies. It then clicks through the app over the Chrome DevTools Protocol, out of sight, and saves what it sees in `docs/screenshots/`. Name some pictures to take only those: `npm run screenshots -- usage office`. Your real accounts, sessions and Claude Code install are never touched. On Windows it briefly maps `.demo/` to a spare drive letter with `subst`, so no local paths show up in the pictures. The office pictures always show the same day in June, and `office-season` one in December.

## Notes

- Removing an account signs it out and deletes its folder. The delete never follows a junction, so shared sessions are untouched.
- Don't drive the same session from Switchboard and another Claude Code window at the same time; both would write to one transcript.
- Fast mode (the switch next to the model) gives quicker replies on models that support it. On Claude plans it's billed as extra usage, so it's off by default.
- Custom themes are JSON files in the `themes` folder inside the data folder. Edit one in any text editor and the app updates when you save.
- A work or Team seat may have its own rules about personal use. Check them before adding one, and make sure the way you use several accounts fits Anthropic's terms.

## License

[MIT](LICENSE)

Switchboard is an independent project. It isn't made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.
