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
| **Download** | [**Switchboard**](https://github.com/squishylemon/switchboard/releases/latest) | [**Switchboard Lite**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.4.0) |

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

Special usage events, such as double limits, show while they're on. So do free limit resets, when Claude Code reports them.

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
  <img src="docs/screenshots/office-arrive.png" alt="The office from above, in motion. Claude hands out the jobs, six cars drive in and park, from an old camper to a pickup with flames, and their drivers fetch their jobs from the board and sit down to work.">
</picture>

Each of them is a real Claude Code agent. Their monitors show the files, commands and pages they have open, and what they think goes on paper that stacks up on their desks. Every project can have a studio of its own, or you can share one between them all.

<img src="docs/screenshots/office.webp" alt="The office at work. Five people sit at their desks, which are connected with network cables, and a list shows what each is doing. The board shows Mia, the employee of the hour. A bar at the top shows the tokens in the safe, the debt, the income and the next payday.">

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
    <td width="50%"><img src="docs/screenshots/office-hire.webp" alt="Hiring somebody: twelve main skills to choose from and three applicants, each with their quirks and a day rate, and a button to hire one for 115,000 tokens a day"></td>
    <td width="50%"><img src="docs/screenshots/office-shop.webp" alt="The shop with things for fun, among them an arcade machine, a pool table, an aquarium and a piano, each with a price in tokens"></td>
  </tr>
  <tr>
    <td align="center"><b>Hire</b> for twelve skills, from programming to sound</td>
    <td align="center"><b>Furnish it</b> with the tokens the studio earns</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-books.webp" alt="The books: the silver in the safe, what came in since the last payday, the debt, and a payroll with everybody's day rate and what they're owed"></td>
    <td width="50%"><img src="docs/screenshots/office-night.webp" alt="The office at night from further away, with the lights on, the lamps along the road and six parked cars"></td>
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
</table>

[More about the office](#the-office)

### Update with one click

When a new version is ready, a button says **Restart and update**. Switchboard installs it in the background, without an installer to click through, and opens again. If there's a new version when you start it, it installs that first. Afterwards, a window lists what's new.

<img src="docs/screenshots/whats-new.webp" alt="A window that says Switchboard 0.4.0 is installed, with a list of what changed since 0.3.0 and the button Got it">

## Download

Get [**Switchboard**](https://github.com/squishylemon/switchboard/releases/latest) or [**Switchboard Lite**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.4.0) for Windows, macOS or Linux. The installers aren't signed with a paid certificate yet, so Windows SmartScreen and macOS Gatekeeper warn you the first time you open the app. Each release explains how to get past the warning.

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
  - **Default mode:** sets the permission mode for new sessions.
  - **Allow without asking:** toggles by kind of action. Edits are allowed only inside the session's folder, and never in `.git`, `.claude` and similar folders. Questions, plans, Claude Code's safety checks, and anything a hook or an "ask" rule sends to you still come to you. Each automatic approval is listed in the Command log.
  - **Always allow / Always deny:** Claude Code rules, passed to every account as `--allowedTools` / `--disallowedTools`.

### The office

The building button at the top of a session opens its studio. The first time, you name it and hire your first team.

Each project has its own studio, and so does each session without a project. To use one for everything, choose **One for everything** under **Settings → General → Offices**. Switching keeps every studio.

**Everybody has one main skill:** programming, interfaces, 2D art, 3D art, game design, writing, sound, testing, research, builds, data or security. Each worker is a Claude Code agent with their own model and effort level if you like. Claude is the manager: it splits what you send from this view into jobs of about 20 minutes, gives them to people with a fitting skill, and checks the reports. When it tries to edit files or run commands itself, Switchboard tells it to hand that out instead.

A session you wrote to from the office stays with the studio when you look at it as a conversation or a room. The **Studio** button under the message box takes it away again.

**What you see is what they do.**

- Monitors show the files, commands and pages somebody has open.
- Thoughts are written on paper that stacks up on the desk. Click the stack to read them.
- Click a worker for their current job, their earlier ones, what they cost, and how hungry, thirsty or overworked they are.
- Without work they get a coffee, play, chat or wander about. Outside working hours they drive home, and they come back when there's a job. Zoom out to see the road and the parking spaces.
- They design their own desk, from the monitors to the mouse mat, and save up for it piece by piece. After that they save for a better car.
- **Files** shows what the team changed and who did it. Files that only you or a command changed have no author, and files that usually hold passwords or keys aren't shown.
- **Chat** opens Hallway, the team's chat, on your own monitor. Read what they tell Claude, and answer its questions there. Everybody has a portfolio, and a click on a network cable shows what its owner uses the network for.

**Feedback reaches the agent.** Applaud and it carries on that way. Criticise, say what should change, and it changes course. During a job your words arrive at the agent's next step. Afterwards they stay in the worker's file and come with every new job, and you can have a finished job fixed right away.

**Auto or Manual.** On Auto your character carries in the tokens, hands out the pay and enjoys the office. On Manual you do it: walk with WASD or a click, and press E to use things.

**The money** is a game played with real numbers. It never holds up a prompt.

- **Income** is the tokens the studio's sessions use, Claude and the team together. A van brings them on payday, which is every 5 minutes unless you choose another time.
- **Wages** are a day rate that you agree on when you hire somebody. People ask for a raise when they earn too little for their work. Claude's own pay and the rent are bills.
- **Working hours** are up to you. Work outside them is never held up, but it's paid at one and a half times the rate.
- **Debt** is what you owe your people, for bills and to the bank. When the safe can't cover a payday, the bank lends the rest.
- **Spend it** on furniture, walls and floors, a desk and a car for yourself, more people, or a bigger building: from a garage for 4 people to headquarters for 18.

Designing a desk costs a few thousand tokens of your plan. Turn that off under **Studio** in the office, and workers roll dice instead.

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

Settings, accounts, projects, session assignments and usage stats are in `state.json`. `state-last.json` is the copy from the last good start, in case that file gets damaged. The `projects` folder next to it holds the instructions files Claude Code reads. The shared studio is in `office.json`, and what its workers thought is in the `office` folder. The other studios are in the `offices` folder. The conversations themselves stay where Claude Code keeps them, in `~/.claude`.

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

`npm run screenshots` builds the app, fills a throwaway `.demo/` folder with made-up accounts and sessions, and opens the app against a fake `claude` that answers with scripted replies. It then clicks through the app over the Chrome DevTools Protocol, out of sight, and saves what it sees in `docs/screenshots/`. Name some pictures to take only those: `npm run screenshots -- usage office`. Your real accounts, sessions and Claude Code install are never touched. On Windows it briefly maps `.demo/` to a spare drive letter with `subst`, so no local paths show up in the pictures.

## Notes

- Removing an account signs it out and deletes its folder. The delete never follows a junction, so shared sessions are untouched.
- Don't drive the same session from Switchboard and another Claude Code window at the same time; both would write to one transcript.
- Fast mode (the switch next to the model) gives quicker replies on models that support it. On Claude plans it's billed as extra usage, so it's off by default.
- Custom themes are JSON files in the `themes` folder inside the data folder. Edit one in any text editor and the app updates when you save.
- A work or Team seat may have its own rules about personal use. Check them before adding one, and make sure the way you use several accounts fits Anthropic's terms.

## License

[MIT](LICENSE)

Switchboard is an independent project. It isn't made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.
