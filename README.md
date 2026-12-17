# Switchboard

A desktop GUI for the Claude Code CLI that can be signed in to several accounts at once. Like P4V over `p4`, it doesn't talk to Claude itself: every turn runs the real `claude` executable, and the **Command log** pane shows each command it starts and every message going in and out.

## Features

- **Several accounts at once.** Sign in to as many Claude accounts as you like and spread sessions across them. When one hits its plan limit, the session moves to another and carries on.
- **Real CLI underneath.** Each turn is a `claude` process. Nothing is reimplemented, and the Command log shows exactly what ran.
- **Shared sessions.** Every account sees the same session history as your regular Claude Code install, so you can resume any session from any account.
- **Per-session controls.** Choose the model, effort level and permission mode for each session, or pin it to one account.
- **Permission popups.** Claude Code's permission questions, `AskUserQuestion` and plan approval come to you in the app, with desktop notifications when it's in the background.
- **Usage meters.** 5-hour and weekly plan usage for each account, with reset times, plus token counts for the turns Switchboard runs.

## Requirements

- Windows, macOS or Linux (Windows is the main target)
- Node.js 20 or later
- Claude Code. If it isn't installed, Switchboard can install it for you.

## Run it

```powershell
npm install
node node_modules/electron/install.js   # only if Electron's binary didn't download during install
npm start                               # builds, then opens the app
```

| Script              | What it does                     |
| ------------------- | -------------------------------- |
| `npm run dev`       | Runs the app with hot reload     |
| `npm start`         | Builds, then opens the built app |
| `npm run build`     | Builds into `out/`               |
| `npm run typecheck` | Type-checks the whole project    |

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

Set `SWITCHBOARD_DATA_DIR` to use a different folder. That's handy while developing, so you don't touch your real accounts:

```powershell
$env:SWITCHBOARD_DATA_DIR = ".dev-data"; npm run dev
```

## Project layout

```
src/
  main/       Electron main process: CLI runner, accounts, sessions, installer, state store
  preload/    Bridge exposing invoke/onEvent to the renderer
  renderer/   React UI (sidebar, transcript, permission popups, settings, command log)
  shared/     Types shared by main and renderer
```

## Notes

- Removing an account signs it out and deletes its folder. The delete never follows a junction, so shared sessions are untouched.
- Don't drive the same session from Switchboard and another Claude Code window at the same time; both would write to one transcript.
- A work or Team seat may have its own rules about personal use. Check them before adding one.
