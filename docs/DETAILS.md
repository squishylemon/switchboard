# How Switchboard works

The details behind the [README](../README.md): what Switchboard does on your computer, and why.

## Accounts

- **Sign-in.** Each account gets its own config folder under Switchboard's data folder (`%APPDATA%\Switchboard\accounts\<id>`). *Add and sign in* runs `claude auth login` with `CLAUDE_CONFIG_DIR` pointing at that folder, so the login is stored there and the GUI never handles the token.
- **Shared sessions.** Each account folder links `projects`, `file-history`, `todos`, `plans`, `skills`, `agents`, `commands`, `plugins` and `output-styles` to the shared folder (normally `~/.claude`), using directory junctions on Windows and symlinks elsewhere. `settings.json` and `CLAUDE.md` are copied over whenever the shared copy is newer. Any account can resume any session, including sessions you started in the regular Claude Code app.
- **Turns.** A session runs `claude -p --input-format stream-json --output-format stream-json --resume <id>` under its account's folder. Permission prompts come back as `can_use_tool` control requests and appear as Allow / Always allow / Deny cards. `AskUserQuestion` and plan approval have their own cards.
- **Usage.** Plan limits (5-hour and weekly %) come from the CLI's `get_usage` control request. Switchboard reads them at startup, every few minutes, and after each turn. Token counts are recorded per account for the turns Switchboard runs. Costs shown are API-equivalent estimates, not what a subscription bills.
- **Balancing.** By default a new session goes to the signed-in account with the most headroom and stays there, which keeps the prompt cache warm. When that account hits a limit, the session moves to the next account with `--resume` and Claude is asked to continue. You can switch to per-message balancing or fill-in-order under **Settings → General**, or pin a session to an account from the controls under its message box.
- **After a limit.** If no other account can take over, Switchboard waits until the 5-hour or weekly limit has reset. Then it sends Claude a message to continue, marked as automatic, also when only agents were cut off. A countdown above the message box has the buttons **Continue now** and **Don't continue**.
  - Your computer has to be awake and Switchboard open. If not, Claude continues once they are again, unless the limit reset more than a day ago.
  - After three tries in a row that get nowhere, Switchboard stops trying.
  - This uses your plan and is on by default. To turn it off, untick **Continue by itself after a limit** under **Settings → General → Balancing**.
- **Free limit resets.** On Windows, **Use reset…** under **Settings → Usage** or **Settings → Accounts** opens a window for that account. Press C there to start Claude Code. It asks whether to trust an empty folder: choose **Yes**. Then it asks once more before it uses the reset, and a used one can't be undone. If Switchboard doesn't know of a reset, **Check for a free reset…** under **Settings → Usage** lets Claude Code look for one. If Switchboard can't tell whether a reset was used, it doesn't allow another one for that Claude account until you click **Unlock…**.
  - A reset only counts for the account it belongs to.
  - Afterwards Switchboard checks whether it was used, which usually takes about a minute. Until it knows, you can't start another one for that account, not even after a restart.
  - If Switchboard can't tell, it stays locked. Look at your resets on claude.ai, then click **Unlock…** under **Settings → Usage**.
  - A session that waits for that account continues by itself once its limit is free.
  - Anthropic decides who gets a reset. If Claude Code doesn't know the command `/limit-reset`, use the reset on [claude.ai](https://claude.ai/settings/usage), signed in as the same account. On macOS and Linux, that's the only way.
  - Some resets can be used at any time, also before you reach a limit. Claude Code turns those down once a limit is at 100%, so use them on claude.ai then.
  - This hasn't been tried with a real reset yet.

## Projects

Click **+** next to **Projects** in the sidebar to add one. A project has:

- **Folders.** Sessions in these folders, and in folders inside them, show up under the project. New ones start in the first folder.
- **Instructions.** Up to 16,000 characters that every new session in the project starts with, passed to `claude` with `--append-system-prompt-file`. Changes reach new sessions, not ones already started.
- **A link to claude.ai.** Optional, for a project you made there.

To move a session to another project, or keep it out of all of them, use the project button under its message box.

These projects are Switchboard's own. Claude Code gives other apps no way to read the ones on claude.ai, so Switchboard can't list them, and a linked project's own conversation and cloud threads stay on claude.ai.

## Plugins and connectors

**Settings → Plugins & connectors** shows what Claude can use in a folder, on the account you pick. Looking at it uses none of your plan.

- **Connectors** (MCP servers) let Claude use other apps and services. You can see which ones are connected and what tools they have, sign in to them, and add one by its web address or the command that starts it. The ones from claude.ai come with the account, and you add those on claude.ai.
- **Plugins** add commands, skills, agents and connectors. Search the marketplaces Claude Code knows, or add another one, then install, update, switch off or remove plugins. A plugin can run programs on your computer, so install the ones you trust.
- **What a folder brings along** (hooks, connectors in `.mcp.json`, plugins, helpers and variables in `.claude`) only runs once you trust the folder. Switchboard asks before your first message there, and again when those programs, or scripts in the folder that they name, change. "Start without them" passes `--setting-sources user`, which also leaves out the folder's CLAUDE.md, agents and skills. Bypass permissions doesn't ask: they run, and the session says so. Work that starts by itself goes on without them. Your choice is kept in Switchboard; Claude Code's own files aren't changed.
- **Every account gets them.** So do connectors you added with `claude mcp add` in regular Claude Code. It keeps those in `~/.claude.json`, next to its login, so Switchboard passes them to each session with `--mcp-config` instead of linking the file. Each account signs in to a connector by itself.
- **Switches** count for that folder, on every account. The plug button under the message box has the same ones.

Type `/` in the message box to find the commands and skills you can use in that folder.

## Permissions

Switchboard starts each session's CLI with `--permission-prompt-tool=stdio`, so Claude Code sends its permission questions to the app instead of denying them.

- **Popups:** a request for the session on screen appears above the message box with Allow once, an "always" option where Claude Code offers one, Deny, and a box to tell Claude what to do instead. Requests from other sessions pop up in the top-right corner, and the sidebar marks those sessions "Needs you". You can approve a short command right in that popup. For anything else, open the session first, so you see all of it before you approve. When an agent asks, the popup says which one. If Switchboard isn't in front, you also get a desktop notification.
- **Settings → Permissions:**
  - **Default mode:** sets the permission mode for new sessions. **Bypass permissions** shows a warning before you turn it on. After that, commands, file changes, plans and connector tools go ahead without asking. Claude's own questions, and forms and sign-ins from connectors, still come to you. **Always deny** rules still count. What strangers wrote to the Support specialist stays closed to Claude, which gets a refusal instead of you getting a question. A session keeps its mode after a restart. Work on a [problem report](MARKETING.md#when-somebody-reports-a-problem) still asks about everything.
  - **Allow without asking:** toggles by kind of action. Edits are allowed only inside the session's folder, and never in `.git`, `.claude` and similar folders. Questions, plans, Claude Code's safety checks, and anything a hook or an "ask" rule sends to you still come to you. Each automatic approval is listed in the Command log.
  - **Always allow / Always deny:** Claude Code rules, passed to every account as `--allowedTools` / `--disallowedTools`.

## Updates

Switchboard checks for updates when it starts and every 6 hours, and downloads them. Choose which ones under **Settings → General → Updates**:

- **Stable** follows full releases only.
- **Nightly** follows the newest build of `main`, which can break.

On Windows, and with the Linux AppImage, Switchboard installs them itself:

- **Restart and update** closes it, installs the new version and opens it again, without taking the focus from the program you're in.
- **When you start it** and there's a newer version, it installs that before the window opens. **Open without updating** skips it.
- **Only when you say so:** turn off **Keep Switchboard up to date automatically**, and use **Check now** when you like.
- **Windows asks for permission at every update** if you installed Switchboard for everyone who uses the computer. To stop that, uninstall it and install it again with **Only for me**. Your accounts, sessions and settings stay.

The macOS app and the `.deb` can't replace themselves (macOS needs a paid Developer ID signature for that), so they tell you a new version is out and open its release page.

Switchboard keeps Claude Code up to date too, by running `claude update` when it starts and every 6 hours, while no session is working. New models, such as Opus 5.6, come with these updates. To turn it off, or to update right away, go to **Settings → General → Claude Code CLI**.

## Finding Claude Code

Switchboard looks for `claude` in `~/.local/bin`, a few other common install locations, then on your PATH. You can also set the path under **Settings → General**.

If it isn't found, Switchboard shows a setup screen with an **Install Claude Code** button. It runs Anthropic's official installer (`irm https://claude.ai/install.ps1 | iex` on Windows, `curl -fsSL https://claude.ai/install.sh | bash` elsewhere) and shows its output as it goes. The installer checks the download's checksum and installs for your user only, into `~/.local/bin`, with no admin rights. When it finishes, Switchboard picks up the new `claude` and takes you to **Settings → Accounts**. If you already have Claude Code somewhere else, use **Locate claude…** instead.

## Where data lives

Both editions keep everything in one data folder, which is why only one of them can be open:

- Windows: `%APPDATA%\Switchboard`
- macOS: `~/Library/Application Support/Switchboard`
- Linux: `~/.config/Switchboard`

Settings, accounts, projects, session assignments and usage stats are in `state.json`. `state-last.json` is the copy from the last good start, in case that file gets damaged. The `projects` folder next to it holds the instructions files Claude Code reads. The shared studio is in `office.json`, and what its workers thought is in the `office` folder. The other studios are in the `offices` folder. If you go back to an older version or bring a studio back, the one that isn't used stays next to them, in a file with `broken`, `kept` or `before` in its name. The conversations themselves stay where Claude Code keeps them, in `~/.claude`.

[Marketing and support](MARKETING.md) keeps its accounts, drafts and approvals in the `outreach` folder, in one encrypted file for each project. The Marketer's videos are in `videos`, and their pictures in `video-pictures`. The copies of your project where Claude works on problem reports are in `worktrees`.

Set `SWITCHBOARD_DATA_DIR` to use a different folder. Switchboard then keeps everything there, including Chromium's own profile.

## Good to know

- Removing an account signs it out and deletes its folder. The delete never follows a junction, so shared sessions are untouched.
- Don't drive the same session from Switchboard and another Claude Code window at the same time; both would write to one transcript.
- Fast mode (the switch next to the model) gives quicker replies on models that support it. On Claude plans it's billed as extra usage, so it's off by default.
- Custom themes are JSON files in the `themes` folder inside the data folder. Edit one in any text editor and the app updates when you save.
- A work or Team seat may have its own rules about personal use. Check them before adding one, and make sure the way you use several accounts fits Anthropic's terms.
