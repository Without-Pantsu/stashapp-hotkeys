# StashApp Hotkeys by Pantsu — v1.0.1

A Stash UI plugin that adds configurable keyboard shortcuts for scene navigation and video playback.

## Install manually

1. Extract the ZIP archive.
2. Copy the `stashapp-hotkeys` folder into Stash's `plugins` directory (on Windows, usually `%USERPROFILE%\.stash\plugins`).
3. In Stash, open **Settings → Plugins** and click **Reload Plugins**.
4. Refresh Stash with `Ctrl + F5`.
5. Open **Settings → Plugins → StashApp Hotkeys** and click **Открыть редактор хоткеев**.

Do not open `/plugin/stashapp-hotkeys` by typing it into the address bar. This is an in-app React Router page; use the button in the plugin settings so Stash navigates without a full page reload.

## Included default shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + →` and `F4` | Next scene |
| `Ctrl + ↑` | Toggle fullscreen |
| `Ctrl + ←` and `F1` | Previous scene |
| `F2` | Seek backward 10 seconds |
| `1` and `5` | Random scene |
| `0` | Play / pause |
| `F3` | Seek forward 10 seconds |
| `Shift + ←` | Seek backward 60 seconds |
| `Shift + →` | Seek forward 60 seconds |
| `F5` | Seek to start (disabled by default) |

## Configure

In the editor, select an action, click the shortcut button and press the desired key combination. Press `Esc` to cancel. You can add, remove, enable or disable shortcuts. Click **Save** to store the settings in Stash.

The plugin ignores shortcuts while typing in text inputs, textareas, selects and content-editable fields. Ctrl, Shift, Alt and Meta modifiers are supported.

## Notes

- Uses Stash's UI Plugin API and React Router. UI Plugin API is experimental and may change between Stash versions.
- No separate navigation item is added; the editor is opened from this plugin's own settings card.
