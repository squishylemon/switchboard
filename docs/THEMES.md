# Making a theme

A theme sets Switchboard's colours, fonts, corner rounding, spacing and widths. It can also add your own CSS. Each custom theme is a small JSON file, so it's easy to share, keep in a dotfiles repo or edit in any text editor.

You can change as little as one colour. Anything a theme leaves out comes from the built-in theme it is based on.

## Quick start

There are three ways to make one. Pick whichever suits you.

**1. Use the editor (easiest).** Open **Settings → Themes** and click **New theme**. You get a copy of the theme you're using, and the editor opens. Every change shows up across the whole app as you make it, and it saves as you go. Click **Done** when you're finished. To start from a different built-in theme, use the copy button on its card.

**2. Write a file.** Click **Open themes folder** and make a file ending in `.json`, for example `midnight.json`:

```json
{
  "name": "Midnight",
  "extends": "dark",
  "colors": {
    "background": "#0f1420",
    "sidebar": "#0b0f18",
    "accent": "#7aa2f7",
    "accentText": "#0b0f18"
  }
}
```

Save it and it appears in Settings → Themes straight away. Click its card to use it. After that, every time you save the file the app updates by itself, so you can keep the file open in your editor and see each change as you save.

**3. Import one.** Got a theme file from someone? Click **Import…** and pick it. Switchboard checks it and copies it into the themes folder. With **One theme** selected, it also switches to it. To share one of yours, click the download button on its card to export it.

## Where theme files live

Theme files are kept in the `themes` folder inside Switchboard's data folder:

| System | Folder |
| --- | --- |
| Windows | `%APPDATA%\Switchboard\themes` |
| macOS | `~/Library/Application Support/Switchboard/themes` |
| Linux | `~/.config/Switchboard/themes` |

If you set `SWITCHBOARD_DATA_DIR`, the folder is `themes` inside that one. **Open themes folder** always opens the right place.

The built-in themes are part of the app and have no file. To change one, make a copy (the copy button on its card), then edit the copy.

## Light, dark and following the system

At the top of the Themes page you can choose:

- **One theme**: the app always uses the theme you pick.
- **Match system light/dark**: pick one theme for light mode and one for dark mode, and Switchboard switches when your system does. While this is on, clicking a card fills the light slot if it's a light theme and the dark slot if it's a dark one.

A theme's `scheme` says whether it is light or dark. It also tells the system to draw scrollbars, date pickers and other built-in controls in light or dark.

## The file format

Everything is optional except that the file has to be one JSON object. A full file looks like this:

```json
{
  "name": "Midnight",
  "author": "Your name",
  "description": "Deep blue, soft text",
  "extends": "dark",
  "scheme": "dark",
  "colors": { "accent": "#7aa2f7" },
  "fonts": { "ui": "Inter, 'Segoe UI', sans-serif", "size": 14.5 },
  "shape": { "radius": 6, "radiusLarge": 10 },
  "layout": { "sidebarWidth": 300, "contentWidth": 900, "density": "compact" },
  "css": ".bubble { border: 1px solid var(--border); }"
}
```

| Key | What it does |
| --- | --- |
| `name` | The name shown in Settings. Defaults to the file name. |
| `author`, `description` | Optional notes for people you share the theme with. |
| `extends` | The built-in theme to start from: `dark` (default), `light`, `paper`, `slate` or `contrast`. |
| `scheme` | `"light"` or `"dark"`. Defaults to the base theme's. |
| `colors` | Any of the colours listed below. |
| `fonts` | Fonts and text sizes. |
| `shape` | Corner rounding. |
| `layout` | Sidebar width, conversation width and spacing. |
| `css` | Extra CSS added after the app's own styles. |

If a value can't be used, Switchboard ignores just that value and keeps the rest of the theme. The theme's card then says how many problems it found, and the editor lists each one in plain words.

## Colours

A colour can be anything CSS accepts: `#c96442`, `#c9644280` (with transparency), `rgb(201 100 66)`, `hsl(15 55% 52%)`, a name like `tomato`, or `color-mix(in srgb, #c96442 60%, white)`. See-through colours work well for `hover` and `selection`, because they look right on every surface.

Each colour also becomes a CSS variable. You can use the variables in your own CSS (see below).

### Surfaces

| Key | CSS variable | Used for |
| --- | --- | --- |
| `background` | `--bg` | Main area behind the conversation, and the top bar. Also colours the window's title bar buttons. |
| `sidebar` | `--sidebar` | Session list, command log and the settings menu. |
| `surface` | `--surface` | Cards: tool calls, account cards, the permission popup. |
| `raised` | `--raised` | Fill of buttons, text fields and selects. |
| `menu` | `--menu` | Dropdown menus and popups. |
| `hover` | `--hover` | Highlight under the pointer. |
| `border` | `--border` | Dividers and card outlines. |
| `borderStrong` | `--border-strong` | Outlines of buttons and inputs, menu dividers. |

### Text

| Key | CSS variable | Used for |
| --- | --- | --- |
| `text` | `--text` | Body text and headings. Also colours the window buttons' symbols. |
| `textMuted` | `--muted` | Secondary text such as descriptions. |
| `textFaint` | `--faint` | Hints, timestamps and placeholders. |

### Accent

| Key | CSS variable | Used for |
| --- | --- | --- |
| `accent` | `--accent` | Send button and primary buttons. |
| `accentText` | `--accent-text` | Icon and text colour on accent fills. Pick one that reads well on `accent`. |
| `control` | `--control` | Switches, checkboxes, selected items, links and the keyboard focus ring. |

### Status

| Key | CSS variable | Used for |
| --- | --- | --- |
| `success` | `--ok` | Finished tool calls, "Signed in". |
| `warning` | `--warn` | Permission requests and usage near its limit. |
| `danger` | `--danger` | Errors, Deny and usage at its limit. |

### Conversation

| Key | CSS variable | Used for |
| --- | --- | --- |
| `userBubble` | `--user-bubble` | Background of the messages you send. |
| `userBubbleText` | `--user-bubble-text` | Text in your messages. |
| `composer` | `--composer` | Background of the box you type in. |
| `composerBorder` | `--composer-border` | Outline of the message box. |

### Code

| Key | CSS variable | Used for |
| --- | --- | --- |
| `codeBackground` | `--code-bg` | Code blocks, commands and tool output. |
| `codeText` | `--code-text` | Text in code blocks and tool output. |
| `diffAddBackground` | `--diff-add-bg` | Background of added lines in diffs. |
| `diffAddText` | `--diff-add-text` | Text of added lines. |
| `diffRemoveBackground` | `--diff-del-bg` | Background of removed lines. |
| `diffRemoveText` | `--diff-del-text` | Text of removed lines. |

The colours inside code (keywords, strings, comments) are VS Code's Dark+ or Light+, whichever suits your `codeBackground`. Switchboard makes them lighter or darker where they'd be hard to read on it, or on the added and removed lines.

### Other

| Key | CSS variable | Used for |
| --- | --- | --- |
| `selection` | `--selection` | Highlight behind selected text. |
| `scrollbar` | `--scrollbar` | Scrollbar thumb. |
| `overlay` | `--overlay` | Dims the app behind Settings and other dialogs. |
| `shadow` | `--shadow` | Shadow under menus and popups. Use `transparent` for no shadows. |

Switchboard also works out a few softer shades from these, such as the tinted background behind a selected option. You don't set those. They follow `accent`, `control`, `success`, `warning` and `danger` automatically.

## Fonts

| Key | Allowed | Default | What it does |
| --- | --- | --- | --- |
| `fonts.ui` | CSS font list | Segoe UI Variable, then the system font | Font for everything except code. |
| `fonts.mono` | CSS font list | Cascadia Code, then Consolas | Font for code, commands and the command log. |
| `fonts.size` | 11 to 20 | 14 | Text size in pixels. |
| `fonts.codeSize` | 10 to 20 | 12.5 | Code size in pixels. |
| `fonts.lineHeight` | 1.2 to 2 | 1.55 | Space between lines, as a multiple of the text size. |

A font list works like CSS: Switchboard uses the first font that's installed on the computer, so put your favourite first and a generic family (`sans-serif`, `serif` or `monospace`) last. Fonts have to be installed on the computer. Themes can't download them.

```json
"fonts": { "ui": "Inter, 'Segoe UI', sans-serif", "mono": "'JetBrains Mono', Consolas, monospace" }
```

## Shape and layout

| Key | Allowed | Default | What it does |
| --- | --- | --- | --- |
| `shape.radius` | 0 to 16 | 8 | Corner rounding of buttons, inputs, menus and small cards, in pixels. |
| `shape.radiusLarge` | 0 to 28 | 12 | Corner rounding of the message box, your messages, dialogs and large cards. |
| `layout.sidebarWidth` | 200 to 420 | 272 | Width of the session list, in pixels. |
| `layout.contentWidth` | 560 to 1400 | 820 | Widest the conversation and message box get, in pixels. |
| `layout.density` | `compact`, `comfortable`, `spacious` | `comfortable` | Spacing between rows, messages and controls. |

Set both radius values to `0` for square corners everywhere.

## Custom CSS

For anything the settings don't cover, add CSS in the `css` key, or in the **Custom CSS** box in the editor. It's added after the app's own styles, so your rules win when they're equally specific.

Use the theme variables so your CSS keeps working when you change colours:

```css
/* A thin accent line on top of the message box */
.composer { border-top: 2px solid var(--accent); }

/* Square send button */
.send-btn { border-radius: 4px; }

/* Your messages in the accent colour */
.bubble { background: var(--accent); color: var(--accent-text); }
```

In a JSON file the CSS is a string, so line breaks become `\n` and double quotes need a backslash. The editor handles this for you, which makes it the easier place for longer CSS.

The `<html>` element carries `data-theme` (the theme's id) and `data-scheme` (`light` or `dark`). On Windows it also has the class `platform-win32`, on macOS `platform-darwin` and on Linux `platform-linux`.

### Class names you can target

| Class | What it is |
| --- | --- |
| `.sidebar` | The left column: new session, search, projects, sessions, usage, settings. |
| `.project-row`, `.project-row.active` | A project in the list, and the open one. |
| `.session-row`, `.session-row.active` | A session in the list, and the open one. |
| `.project-page` | A project's page. |
| `.usage-widget` | Usage bars at the bottom of the sidebar. |
| `.topbar` | The bar along the top: session title, status, view switch, command log button. |
| `.view-switch` | The buttons in it for conversation, room and office. |
| `.transcript` | The scrolling conversation. |
| `.msg.user .bubble` | Your messages. |
| `.msg.assistant` | Claude's replies. |
| `.md` | Formatted text in replies (headings, lists, tables, code). |
| `.tool-card` | A tool call such as Edit or Bash. Has `.done`, `.error` or `.running`. |
| `.turn-summary` | The folded summary of a finished turn, with the arrow. |
| `.agent-card` | An agent Claude started. Also a `.tool-card`. |
| `.usage-event`, `.usage-event.reset` | A special usage event, and free limit resets. |
| `.reset-ask` | The box that explains a free limit reset before Claude Code opens to use it. |
| `.reset-actions` | The buttons in it. |
| `.reset-note` | The line about how a reset went, or where to use one on macOS and Linux. |
| `.room` | The area around the pixel-art room. |
| `.office` | The office. Its wood and paper look the same in every theme, also in its panels, such as the job board and the network rack. |
| `.code-text .add`, `.code-text .del` | Added and removed lines in edits and diffs. |
| `.composer` | The message box. |
| `.composer-foot` | The row under it: folder, project, account, mode, model, fast mode. |
| `.send-btn`, `.stop-btn` | Send and Stop. |
| `.chip-btn` | The buttons under the message box. |
| `.menu`, `.menu-item` | Dropdown menus and their items. |
| `.switch` | On/off switches, such as fast mode. |
| `.perm-dock` | The popup asking you to allow a tool. |
| `.cmdlog` | The command log panel. |
| `.cmdlog-jump` | The button that appears when you scroll up in the command log. |
| `.turn-usage` | The token count under each reply. |
| `.topbar-tokens` | The session token total in the top bar. |
| `.modal` | The settings window, and the Marketing & support window. |
| `.modal.out` | The Marketing & support window. It isn't in Lite. |
| `.out-item`, `.out-item.on` | A draft in its outbox, and the open one. |
| `.out-card` | A comment in its inbox, and the preview of a draft. |
| `.out-report` | A report that waits for you or was decided. |
| `.out-note` | A notice in it. Has `.warn` or `.bad` when something went wrong. |
| `.dialog` | The window for adding or editing a project. |
| `.btn`, `.btn.primary`, `.btn.danger` | Buttons. |
| `.input`, `.select` | Text fields and dropdowns. |

Class names can change between versions. Rules built on the variables are the safest bet.

## Examples

### Warm dark

```json
{
  "name": "Ember",
  "extends": "dark",
  "colors": {
    "background": "#1c1917",
    "sidebar": "#171412",
    "surface": "#221e1b",
    "composer": "#2a2420",
    "composerBorder": "#3d342d",
    "userBubble": "#2a2420",
    "text": "#ede6df",
    "accent": "#e0703a"
  }
}
```

### Compact, square and blue

```json
{
  "name": "Dense",
  "extends": "slate",
  "shape": { "radius": 0, "radiusLarge": 0 },
  "layout": { "density": "compact", "sidebarWidth": 240 },
  "fonts": { "size": 13 }
}
```

### Big text for presenting

```json
{
  "name": "Presenter",
  "extends": "light",
  "fonts": { "size": 18, "codeSize": 16, "lineHeight": 1.6 },
  "layout": { "contentWidth": 1100, "density": "spacious" }
}
```

### Solarized-style light

```json
{
  "name": "Sol light",
  "extends": "light",
  "colors": {
    "background": "#fdf6e3",
    "sidebar": "#eee8d5",
    "surface": "#f5efdc",
    "raised": "#fdf6e3",
    "menu": "#fdf6e3",
    "border": "#e4dcc4",
    "borderStrong": "#d3cbb3",
    "text": "#586e75",
    "textMuted": "#657b83",
    "textFaint": "#93a1a1",
    "accent": "#cb4b16",
    "control": "#268bd2",
    "composer": "#fdf6e3",
    "userBubble": "#eee8d5",
    "userBubbleText": "#586e75",
    "codeBackground": "#eee8d5",
    "codeText": "#586e75"
  }
}
```

## Tips

- **Start from the closest built-in theme.** Change the background colours first (`background`, `sidebar`, `surface`, `composer`), then `text`, then `accent`. That covers most of the look.
- **Keep text readable.** Aim for strong contrast between `text` and `background`. `textMuted` and `textFaint` should still be easy to read, just quieter.
- **`accentText` must read on `accent`.** Use white on a dark accent and black on a light one.
- **Let `hover` see through.** Something like `rgba(255, 255, 255, 0.06)` on dark themes, or `rgba(0, 0, 0, 0.05)` on light ones.
- **Check every state.** The editor's preview shows your messages, a reply, a diff, buttons and status colours together. Also try a permission popup and the settings window.

## Troubleshooting

**My theme doesn't show up.** The file has to end in `.json` and be in the themes folder. Use **Open themes folder** to be sure you're in the right one.

**The card says it has problems.** Click the pencil to open the editor. It lists every problem, for example a colour it couldn't read or a number outside its allowed range. The rest of the theme still works.

**"isn't a theme Switchboard can read".** The file isn't valid JSON. Look for a missing comma between entries, a comma after the last entry, or single quotes where JSON needs double quotes. Fix it in a text editor and the theme loads as soon as you save.

**A font doesn't change.** The font isn't installed, or its name is spelt differently. Names with spaces need quotes inside the list: `"'JetBrains Mono', monospace"`.

**My custom CSS does nothing.** The app's own rule may be more specific than yours. Make yours more specific (`.composer textarea` rather than `textarea`) or add `!important`.

**I broke the whole look.** Switch to a built-in theme in Settings → Themes, then fix or delete your file. Deleting a theme moves its file to the Recycle Bin (Trash on macOS and Linux), so you can get it back.
