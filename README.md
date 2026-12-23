<div align="center">

# Switchboard

**A desktop app for Claude Code that's signed in to several accounts at once.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Windows | macOS | Linux](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)
![Built with Electron](https://img.shields.io/badge/built%20with-Electron%20%2B%20React-47848f.svg)

![Switchboard showing a finished session with an edit, a passing test run and Claude's summary](docs/screenshots/session.png)

</div>

Like P4V over `p4`, Switchboard doesn't talk to Claude itself: every turn runs the real `claude` executable, and the **Command log** shows each command it starts and every message going in and out.

## Features

- **Several accounts at once.** Sign in to as many Claude accounts as you like and spread sessions across them. When one hits its plan limit, the session moves to another and carries on.
- **Real CLI underneath.** Each turn is a `claude` process. Nothing is reimplemented, and the Command log shows exactly what ran.
- **Shared sessions.** Every account sees the same session history as your regular Claude Code install, so you can resume any session from any account.
- **Tidy conversations.** A finished turn folds down to what was done and Claude's answer. Click the arrow to see every step. Very long sessions stay quick to open, scroll and type in.
- **Agents.** When Claude starts agents for a bigger job, each one gets its own card with what it's doing, its steps and tokens, and a Stop button. Permission popups say which agent is asking.
- **Screenshots and videos.** Pictures and recordings Claude makes along the way show up in the conversation.
- **Room view.** The gamepad button swaps the conversation for a pixel-art room where a little man acts out the work. Files he edits come out under the desk, and every agent sends in a helper.
- **Per-session controls.** Choose the model, effort level, fast mode and permission mode for each session from the controls under the message box, or pin it to one account.
- **Images and files.** Attach images, PDFs and text files with the + button, by pasting, or by dropping them on the window. Claude sees images and PDFs directly; other files are passed by path so Claude can open them with its own tools.
- **Voice.** On Windows the mic button starts Windows voice typing. Switchboard can also read Claude's replies aloud when they finish.
- **Themes.** Five built-in themes, light/dark that follows your system, and custom themes: change any colour, the fonts, rounding, spacing and widths, or add your own CSS, with a live preview. See the [theme guide](docs/THEMES.md).
- **Permission popups.** Claude Code's permission questions, `AskUserQuestion` and plan approval come to you in the app, with desktop notifications when it's in the background.
- **Usage meters.** 5-hour and weekly plan usage for each account, with reset times, plus token counts for the turns Switchboard runs. Special usage events, such as double limits, show while they're on, and so do free limit resets when Claude Code reports them.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/permission.png" alt="A session waiting for approval to run npm test, with Allow once, Always allow in this project and Deny buttons"></td>
    <td width="50%"><img src="docs/screenshots/command-log.png" alt="The command log pane listing the claude command Switchboard started and the messages exchanged with it"></td>
  </tr>
  <tr>
    <td align="center"><b>Approve tool use</b> without leaving the conversation</td>
    <td align="center"><b>See every command</b> and message in the Command log</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/accounts.png" alt="Settings, Accounts tab, listing three signed-in accounts with 5-hour and weekly usage bars; one is limited until its reset"></td>
    <td width="50%"><img src="docs/screenshots/usage.png" alt="Settings, Usage tab, with average plan usage, token totals for today, 7 and 30 days, and a per-account breakdown"></td>
  </tr>
  <tr>
    <td align="center"><b>Manage accounts</b> and see each one's plan limits</td>
    <td align="center"><b>Track usage</b> across every account</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/composer.png" alt="A new session with the model menu open above the message box, listing Opus 5.5, Sonnet 5.5, Fable 5.2 and Haiku 5.5 with number shortcuts, an Effort submenu and More models"></td>
    <td width="50%"><img src="docs/screenshots/themes.png" alt="Settings, Themes tab, with preview cards for the Dark, Light, Paper, Slate and High contrast themes and buttons for New theme, Import and Open themes folder"></td>
  </tr>
  <tr>
    <td align="center"><b>Pick the model and effort</b> right under the message box</td>
    <td align="center"><b>Choose or make a theme</b> with a live preview</td>
  </tr>
</table>

## Download

Installers for Windows, macOS and Linux are on the [Releases](https://github.com/squishylemon/switchboard/releases) page. They aren't signed with a paid certificate yet, so Windows SmartScreen and macOS Gatekeeper warn you the first time you open the app. Each release explains how to get past the warning.

### Updates

Switchboard checks for updates at startup and every 6 hours, downloads them in the background and installs them when you restart. Choose a channel under **Settings → General → Updates**:

- **Stable** follows full releases only.
- **Nightly** follows the newest build of `main`, which can break.

Switchboard keeps Claude Code up to date too, by running `claude update` at startup and every 6 hours when no session is working. New models, such as Opus 5.6, come with these updates. To turn it off, or to update right away, go to **Settings → General → Claude Code CLI**.

The Windows installer and the Linux AppImage update themselves. The macOS app and the `.deb` can't (macOS needs a paid Developer ID signature to replace itself), so they tell you a new version is out and open its release page.

To run from source instead, see below.

## Getting started

You need:

- Windows, macOS or Linux (Windows is the main target)
- Node.js 20 or later
- Claude Code. If it isn't installed, Switchboard can install it for you.

```powershell
git clone https://github.com/squishylemon/switchboard.git
cd switchboard
npm install
node node_modules/electron/install.js   # only if Electron's binary didn't download during install
npm start                               # builds, then opens the app
```

Then open **Settings → Accounts**, give an account a name and choose **Add and sign in**.

| Script                | What it does                                     |
| --------------------- | ------------------------------------------------ |
| `npm run dev`         | Runs the app with hot reload                     |
| `npm start`           | Builds, then opens the built app                 |
| `npm run build`       | Builds into `out/`                               |
| `npm run typecheck`   | Type-checks the whole project                    |
| `npm run dist`        | Builds an installer for your system into `dist/` |
| `npm run screenshots` | Regenerates the README screenshots (see below)   |

### Finding Claude Code

Switchboard looks for `claude` in `~/.local/bin`, a few other common install locations, then on your PATH. You can also set the path under Settings → General.

If it isn't found, Switchboard shows a setup screen with an **Install Claude Code** button. It runs Anthropic's official installer (`irm https://claude.ai/install.ps1 | iex` on Windows, `curl -fsSL https://claude.ai/install.sh | bash` elsewhere) and shows its output as it goes. The installer checks the download's checksum and installs for your user only, into `~/.local/bin`, with no admin rights. When it finishes, Switchboard picks up the new `claude` and takes you to Settings → Accounts. If you already have Claude Code somewhere else, use **Locate claude…** instead.

## How accounts work

- **Sign-in.** Each account gets its own config folder under Switchboard's data folder (`%APPDATA%\Switchboard\accounts\<id>`). *Add and sign in* runs `claude auth login` with `CLAUDE_CONFIG_DIR` pointing at that folder, so the login is stored there and the GUI never handles the token.
- **Shared sessions.** Each account folder links `projects`, `file-history`, `todos`, `plans`, `skills`, `agents`, `commands`, `plugins` and `output-styles` to the shared folder (normally `~/.claude`), using directory junctions on Windows and symlinks elsewhere. `settings.json` and `CLAUDE.md` are copied over whenever the shared copy is newer. Any account can resume any session, including sessions you started in the regular Claude Code app.
- **Turns.** A session runs `claude -p --input-format stream-json --output-format stream-json --resume <id>` under its account's folder. Permission prompts come back as `can_use_tool` control requests and appear as Allow / Always allow / Deny cards. `AskUserQuestion` and plan approval have their own cards.
- **Usage.** Plan limits (5-hour and weekly %) come from the CLI's `get_usage` control request. Switchboard reads them at startup, every few minutes, and after each turn. Token counts are recorded per account for the turns Switchboard runs. Costs shown are API-equivalent estimates, not what a subscription bills.
- **Balancing.** By default a new session goes to the signed-in account with the most headroom and stays there, which keeps the prompt cache warm. When that account hits a limit, the session moves to the next account with `--resume` and Claude is asked to continue. You can switch to per-message balancing or fill-in-order under Settings → General, or pin a session to an account from the composer.

## Permissions

Switchboard starts each session's CLI with `--permission-prompt-tool=stdio`, so Claude Code sends its permission questions to the app instead of denying them.

- **Popups:** a request for the session on screen appears above the message box with Allow once, an "always" option where Claude Code offers one, Deny, and a box to tell Claude what to do instead. Requests from other sessions pop up in the top-right corner, and the sidebar marks those sessions "Needs you". If Switchboard isn't in front, you also get a desktop notification.
- **Settings → Permissions:**
  - **Default mode:** sets the permission mode for new sessions.
  - **Allow without asking:** toggles by kind of action. Edits are allowed only inside the session's folder, and never in `.git`, `.claude` and similar folders. Questions, plans, Claude Code's safety checks, and anything a hook or an "ask" rule sends to you still come to you. Each automatic approval is listed in the Command log.
  - **Always allow / Always deny:** Claude Code rules, passed to every account as `--allowedTools` / `--disallowedTools`.

## Where data lives

Settings, accounts, session assignments and usage stats are kept in `state.json` in Switchboard's data folder:

- Windows: `%APPDATA%\Switchboard`
- macOS: `~/Library/Application Support/Switchboard`
- Linux: `~/.config/Switchboard`

Set `SWITCHBOARD_DATA_DIR` to use a different folder. Switchboard then keeps everything there, including Chromium's own profile, which is handy while developing so you don't touch your real accounts:

```powershell
$env:SWITCHBOARD_DATA_DIR = ".dev-data"; npm run dev
```

## Development

```
src/
  main/       Electron main process: CLI runner, accounts, sessions, installer, state store
  preload/    Bridge exposing invoke/onEvent to the renderer
  renderer/   React UI (sidebar, transcript, permission popups, settings, command log)
  shared/     Types shared by main and renderer
scripts/
  screenshots/  Demo data, a fake claude CLI and the capture script for the README images
```

### Releases

Every push to `main` builds Windows, macOS and Linux installers with [electron-builder](https://www.electron.build) (see `.github/workflows/release.yml`) and publishes them:

- **Stable:** if `v<version>` from `package.json` hasn't been released yet, the push publishes it as a full release. To ship a stable version, bump `version` and push to `main`.
- **Nightly:** any other push publishes a pre-release of the next patch version, such as `0.1.1-nightly.20261219.42` after `0.1.0`. Only the newest 10 are kept.

The release goes out as soon as the Windows build is done, and Linux and macOS add their files when they finish. If one of those fails or never gets a runner, choose **Re-run failed jobs** on the run and it joins the same release.

Each release also carries the `latest*.yml` files the app's updater reads.

### Screenshots

`npm run screenshots` builds the app, fills a throwaway `.demo/` folder with made-up accounts and sessions, and opens the app against a fake `claude` that answers with scripted replies. It then clicks through the UI over the Chrome DevTools Protocol and saves the PNGs in `docs/screenshots/`. Your real accounts, sessions and Claude Code install are never touched. On Windows it briefly maps `.demo/` to a spare drive letter with `subst`, so no local paths show up in the images.

## Notes

- Removing an account signs it out and deletes its folder. The delete never follows a junction, so shared sessions are untouched.
- Don't drive the same session from Switchboard and another Claude Code window at the same time; both would write to one transcript.
- Fast mode (the switch next to the model) gives quicker replies on models that support it. On Claude plans it's billed as extra usage, so it's off by default.
- Custom themes are JSON files in the `themes` folder inside the data folder. Edit one in any text editor and the app updates when you save.
- A work or Team seat may have its own rules about personal use. Check them before adding one, and make sure the way you use several accounts fits Anthropic's terms.

## License

[MIT](LICENSE)

Switchboard is an independent project. It isn't made, endorsed or supported by Anthropic. Claude and Claude Code are trademarks of Anthropic.
