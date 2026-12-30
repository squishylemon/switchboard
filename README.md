<div align="center">

<img src="build/icon.svg" width="88" height="88" alt="">

# Switchboard

**A desktop app for Claude Code that's signed in to several accounts at once.**

**If you end up loving my work any donations help!** https://buymeacoffee.com/squishylemon

[![Latest release](https://img.shields.io/github/v/release/squishylemon/switchboard?label=release&color=c8623c)](https://github.com/squishylemon/switchboard/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)
![Built with Electron](https://img.shields.io/badge/built%20with-Electron%20%2B%20React-47848f.svg)

[Download](#download) · [What it does](#what-it-does) · [The office](#run-a-studio) · [Marketing and support](#marketing-and-support) · [Details](docs/DETAILS.md) · [Changelog](CHANGELOG.md)

<img src="docs/screenshots/session.webp" alt="Switchboard with a finished session: the edit Claude made, with one line in red and three in green, a passing test run and Claude's answer. The code is in colour. The sidebar lists projects, sessions and how much of the plans is used.">

</div>

Switchboard is a window for Claude Code. Sign in to all your Claude accounts, and it uses the one with the most room left. When one reaches its limit, the next one takes over.

It doesn't talk to Claude itself: every turn runs the real `claude` program on your computer, and you can [see every command](#see-every-command). It's free and [open source](#open-source).

## Two editions

| What's in it | Switchboard | Switchboard Lite |
| --- | --- | --- |
| Several accounts, shared sessions and usage meters | Yes | Yes |
| Projects, agents, plugins, connectors and commands | Yes | Yes |
| Permission popups, themes, the command log and updates | Yes | Yes |
| [The office](#run-a-studio), a pixel-art studio your agents work in | Yes | No |
| [A board for each project](#keep-a-board-for-each-project), also on GitHub | Yes | No |
| [Marketing and support](#marketing-and-support), who post and answer for your project | Yes | No |
| **Download** | [**Switchboard 0.5.0**](https://github.com/squishylemon/switchboard/releases/tag/v0.5.0) | [**Switchboard Lite 0.5.0**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.5.0) |

Not sure? Take Switchboard: the office stays out of the way until you open it. Both editions use the same accounts, sessions and settings, and you can install them next to each other. Only one of them can be open at a time.

<table align="center">
  <tr>
    <td><img src="docs/screenshots/lite.webp" width="700" alt="Switchboard Lite with the Light theme, and code in colours that suit it. It looks the same, but the top bar has no button for the office."></td>
  </tr>
  <tr>
    <td align="center"><b>Switchboard Lite</b>, here with the Light theme</td>
  </tr>
</table>

## Download

1. Get [**Switchboard**](https://github.com/squishylemon/switchboard/releases/tag/v0.5.0) or [**Switchboard Lite**](https://github.com/squishylemon/switchboard/releases/tag/lite-v0.5.0) for Windows, macOS or Linux.
2. Open it. Your system warns you the first time, because the installers aren't signed with a paid certificate yet. Each release explains how to get past the warning.
3. Switchboard needs Claude Code. If it isn't on your computer, the app offers to install it.
4. Open **Settings → Accounts**, give an account a name and choose **Add and sign in**.

**What was tested:** version 0.5.0 was only tested on Windows. There are builds for macOS and Linux, but nobody has tried this version there yet. What was only tried against stand-ins, and not with the real service, says so below.

## What it does

### Use every account you have

A new session goes to the account with the most room left. Every account sees the same sessions as your regular Claude Code, so any of them can pick up any session.

<img src="docs/screenshots/accounts.webp" alt="Settings, Accounts tab, with three signed-in accounts. Each has bars for its 5-hour and weekly limits, and one has to wait until its limit resets.">

When an account hits its limit in the middle of a job, the next one takes over and finishes it. If there's no other account, Claude continues by itself once the limit has reset. Messages you send in the meantime wait above the message box and go out in order.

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

Special usage events and free limit resets show while they're there. On Windows, you can use a reset from Switchboard, but that hasn't been tried with a real one yet. [More about accounts and limits](docs/DETAILS.md#accounts)

### Read the result, not every step

A finished turn folds down to what was done and Claude's answer. Click the arrow to see every step. Commands and agents that run in the background have a list of their own, where you can read their output or stop them.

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

Claude Code's questions come to you in the app, and as a desktop notification when Switchboard is in the background. The sidebar marks every session that needs you. [More about permissions](docs/DETAILS.md#permissions)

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
    <td width="50%"><img src="docs/screenshots/permission-rules.webp" alt="Settings, Permissions tab, with five modes for new sessions, from Ask before acting to Bypass permissions, and checkboxes for what goes ahead without asking"></td>
  </tr>
  <tr>
    <td align="center"><b>Approve a plan</b> before anything changes</td>
    <td align="center"><b>Choose what goes ahead</b> without asking</td>
  </tr>
</table>

### Keep work together in projects

A project holds the sessions that belong together, with instructions they all start with. Its page shows which ones are waiting for you, working or idle, and it can link to your project on claude.ai. [More about projects](docs/DETAILS.md#projects)

<img src="docs/screenshots/project.webp" alt="The page of the project Spring launch, with its folders and instructions, and its board: two milestones, each with a progress bar, and issues with the face and name of whoever works on them">

### Keep a board for each project

*Not in Lite.* The board on a project's page has milestones, their progress and issues, with the name of whoever works on each. It's off until you click **Turn on…**. Then Claude keeps it: testers file what they find, somebody with the right skill gets the issue, and Claude closes it once it's fixed.

- **Only here** keeps everything on your computer.
- **Also on GitHub** has Claude keep the same milestones, issues and labels in the project's repository, without asking each time. In a public repository, everybody can read them.
- **Security problems stay on your computer.** So do issues with paths, e-mail addresses or keys in them. That check can miss something.

The GitHub part was only tried with a stand-in, not on GitHub itself.

### Give Claude the right tools

Pick the model, effort, permission mode and account for each session, and see which commands, connectors and plugins it has. What you add works on every account. [More about plugins and connectors](docs/DETAILS.md#plugins-and-connectors)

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

You can also attach images and files, type with your voice on Windows, and have Claude's replies read aloud.

### See every command

The Command log lists each `claude` command Switchboard starts, and every message that goes in and out.

<img src="docs/screenshots/command-log.webp" alt="A session where Claude asks to run a command, next to the Command log, which shows the full claude command that was started and the messages sent and received, each with its time">

### Make it yours

Switchboard comes with five themes and can follow your system's light or dark mode. You can also make your own, down to your own CSS. The [theme guide](docs/THEMES.md) explains it all.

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

- **Units, time and money:** 12 or 24 hours, the order of dates, and metric or imperial. It starts out the way your computer does it. Change it under **Settings → General**.
- **Spelling:** misspelled words are underlined as you type. Right-click one for suggestions. Checking happens on your computer.

### Update with one click

When a new version is ready, a button says **Restart and update**. Switchboard installs it and opens again, without taking the focus from the program you're in. Afterwards, a window lists what's new. On macOS, and with the `.deb` on Linux, you download new versions yourself. [More about updates](docs/DETAILS.md#updates)

### Run a studio

*Not in Lite.* The building button opens a pixel-art studio of your own. Hire people who are each good at one thing, and Claude splits what you ask between them. When there's a job for them, they drive in, sit down at their desks and get to work.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/office-arrive-still.png">
  <img src="docs/screenshots/office-arrive.png" alt="The office from above, in motion. Claude hands out the jobs, cars drive in and park, among them a green camper van and a blue one with racing stripes, and their drivers walk in and fetch their jobs from the board.">
</picture>

Each of them is a real Claude Code agent. Their monitors show the files, commands and pages they have open, and what they think goes on paper that stacks up on their desks. Every project can have a studio of its own, or you can share one between them all. [More about the office](docs/OFFICE.md)

<img src="docs/screenshots/office.webp" alt="The office at work. People sit at their desks. The list on the left has who’s working, and on what, who’s free, and the janitor. A bar at the top shows the tokens in the safe, the debt, the income and the next payday. Cars wait in the car park.">

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-worker.webp" alt="A panel about Mia, a programmer: a close-up of her desk with code and a terminal on three monitors, her job and her thought, and a box for feedback with the buttons Applaud and Criticise"></td>
    <td width="50%"><img src="docs/screenshots/office-hire.webp" alt="Hiring somebody: fourteen main skills to choose from and three applicants, each with their quirks and a day rate, and a button to hire one"></td>
  </tr>
  <tr>
    <td align="center"><b>Applaud or criticise</b>, and the agent takes it in</td>
    <td align="center"><b>Hire</b> for 14 skills, from programming to sound</td>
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
    <td width="50%"><img src="docs/screenshots/office-shop.webp" alt="The shop, with a search and a choice of style. It shows things for fun, among them an arcade machine and a pool table, each with a price in tokens."></td>
    <td width="50%"><img src="docs/screenshots/office-decorate.webp" alt="Auto decorate shows a new layout before anything moves, with a place to read and one to eat, each with its own rug, light and plants. Next to it are the kind of room, the price and a score for looks."></td>
  </tr>
  <tr>
    <td align="center"><b>Furnish it</b> with the tokens the studio earns</td>
    <td align="center"><b>Auto decorate</b>, and see it before anything moves</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/office-rack.webp" alt="The network rack with its firewall, router and UPS. The router is open: Everything, Only allowed sites or No internet, with a list of allowed sites and what was refused."></td>
    <td width="50%"><img src="docs/screenshots/office-season.webp" alt="The office at Christmas, in the snow: a tree, a sled with presents, garlands on the walls, Santa hats and antlers on the team, and a snowman by the wall"></td>
  </tr>
  <tr>
    <td align="center"><b>Say where the team may go</b> on the internet</td>
    <td align="center"><b>Celebrate</b> Christmas, Halloween and Easter</td>
  </tr>
</table>

**How it works with your plan**

- **Token use.** Choose how much the team may use, in six levels from **Bare minimum** to **No limit**. **Automatic** goes by how much of your limits is left, and never goes above the level you allow.
- **Ideas from designers.** When your request leaves something open, one of your designers suggests up to three changes before the work starts. You tick what should go in. You can switch this off.
- **The firewall** in the network rack shows which programs on your computer wait for connections, and who can reach them. It only looks and changes nothing, but it can stop a server that Claude started.
- **The router** sets where the team may go: **Everything**, **Only allowed sites** or **No internet**. Switchboard refuses web tools, connectors and commands it recognises. A command can still find a way around this. It's a rule for Claude, not a lock.

**The game around it**

- **Raises, hiring and letting go** can happen by themselves, by fixed rules and with the reason in the books. In a new studio, only fair raises do. Hiring is just suggested, and nobody is let go unless you allow it.
- **Money.** The tokens your studio uses are its income. They pay wages and rent, and they buy furniture, cars and bigger buildings. It's play money and never holds up a prompt.
- **Things to buy.** There are 1,842 in 25 styles on top of the classics, for the house, the garden and the car park. **Auto decorate** makes places out of them, to read, eat or play. There are pets, and ten new cars.
- **Life.** People spill coffee, celebrate birthdays and watch videos on their break. You can hire a janitor, who costs no real tokens. A job always comes first. Under **Studio → Life in the office** you can turn this down or off.
- **Seasons.** They follow the calendar, or you choose one yourself.

<img src="docs/screenshots/office-night.webp" alt="The office at night from further away, with the lights on, lamps along the road and in the garden, and a row of parked cars">

### Marketing and support

*Not in Lite.* Two people in the studio look after the world outside your project. The Marketer writes posts, release news and devlogs, and makes devlog videos. The Support specialist reads comments and issues, drafts answers, and writes a report when somebody finds a bug.

<img src="docs/screenshots/marketing.webp" alt="Marketing and support, Channels page, with the instructions for one platform open: numbered steps, and a drawing of the page with the place to click framed">

- **You decide what goes out.** At first, every draft waits for your approval. Automatic mode is there for the platforms that allow it, once you agree to it.
- **35 platforms.** You connect 12 of them directly, such as GitHub, Discord, YouTube and Mastodon. Eight more, such as X, LinkedIn, Instagram and TikTok, go through [Buffer](https://buffer.com) or [Zernio](https://zernio.com). For the other 15, such as Reddit and Steam, you get the text and post it by hand.
- **Instructions with drawings** show each platform's setup step by step. Every platform says whether it's free.
- **They start by themselves** once you've hired them and connected a channel, and their work uses your plan. You can turn that off for each of them.
- **Devlogs** cover the latest work, and what's coming in the next version if your changelog has a part that isn't released yet.
- **Updating from an older version?** If your posts were automatic, agree to it once more. Until then, drafts wait for you.

All of this was only tried against stand-ins, not with real accounts on the platforms, at Buffer or at Zernio. So start with posts you approve yourself. An AI can get things wrong, and a post that's out stays out until you delete it.

[Everything about marketing and support](docs/MARKETING.md): what waits for you in automatic mode, what it can't protect against, and each platform's rules.

## Before you start

- A work or Team seat may have its own rules about personal use. Check them before adding one, and make sure the way you use several accounts fits Anthropic's terms.
- Don't use the same session in Switchboard and another Claude Code window at the same time. Both would write to one transcript.
- Switchboard keeps its data in [one folder](docs/DETAILS.md#where-data-lives) on your computer.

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
  renderer/   React UI: sidebar, conversations, the office, settings, command log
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

- **Stable:** if the `version` in `package.json` hasn't been released yet, the push publishes it as a full release. To ship a stable version, bump `version`, put the new version in the four download links in this README, and in the line about what was tested, and push to `main`.
- **Nightly:** any other push publishes a pre-release of the next patch version, such as `0.1.1-nightly.20261219.42` after `0.1.0`. Only the newest 10 of each edition are kept.

[CHANGELOG.md](CHANGELOG.md) is where the release notes and the window after an update get their text, so add a section for the new version before you push it. End a heading with "(not in Lite)" to leave that part out of Lite's.

The releases go out as soon as the Windows build is done, and Linux and macOS add their files when they finish. If one of those fails or never gets a runner, choose **Re-run failed jobs** on the run and it joins the same releases. Each release also carries the `latest*.yml` files the app's updater reads.

### Pictures

`npm run screenshots` builds the app, fills a throwaway `.demo/` folder with made-up accounts and sessions, and opens the app against a fake `claude` that answers with scripted replies. It then clicks through the app over the Chrome DevTools Protocol, out of sight, and saves what it sees in `docs/screenshots/`. Name some pictures to take only those: `npm run screenshots -- usage office`. Your real accounts, sessions and Claude Code install are never touched. On Windows it briefly maps `.demo/` to a spare drive letter with `subst`, so no local paths show up in the pictures. The office pictures always show the same day in June, and `office-season` one in December.

## Open source

Switchboard is fully open source under the [MIT license](LICENSE). You can use it, change it and share it, also commercially.

Forks are welcome. If you publish one, please credit [Switchboard by squishylemon](https://github.com/squishylemon/switchboard) as the original project, with a link. The copyright and license notice in [LICENSE](LICENSE) has to stay in every copy anyway.

## License

[MIT](LICENSE)

Switchboard is an independent project. It isn't made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.
