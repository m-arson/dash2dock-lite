# Dash2Dock Animated

**Based on cool project [Dash2Dock Animated by icedman](https://github.com/icedman/dash2dock-lite).** The original project, design, and foundation are icedman's work.

This personal fork is updated around my preferred dock configuration, saved in [my-custom.dconf](my-custom.dconf). Its changes have only been tested on my own machine, described [below](#tested-setup).

![Dash2Dock Animated on a GNOME desktop, with a left-edge dock and magnified icons](screenshots/desktop-left-dock-framed.svg)

[Install](#installation) · [Update](#updating) · [Restore my settings](#restore-my-custom-settings) · [Full desktop setup](desktop-setup/README.md) · [Customize](#customization) · [Troubleshoot](#troubleshooting-and-bug-reports)

## Overview

An animated GNOME desktop dock with magnification, autohide, window previews, and all four screen-edge positions. Current extension version: **119**. See the [changelog](CHANGELOG.md) for release details.

Version 110 fixes startup on GNOME 51, which removed the Shell pointer-watcher module used by earlier versions. Pointer watching is now bundled with the extension.

Version 116 restores window thumbnails on GNOME 51 after removal of St widgets' old `vertical` property. The preview stays nonmodal: its source icon remains zoomed while browsing, and moving to another icon dismisses it without selecting a window. Earlier versions could hit the removed property and fall back to the native modal title-only menu.

Version 117 also keeps the source icon zoomed while its right-click app-actions menu is open. Closing the menu returns to normal pointer hover; stationary menus let the animation timer settle.

Version 118 brings nonmodal behavior to right-click app menus, matching the window thumbnail chooser: hovering another dock icon or moving away dismisses the menu, outside clicks are delivered without being swallowed, and icons stay zoomed while browsing without forcing a menu choice.

Version 119 adds a hover/focus close (`×`) button on window preview thumbnails (keeping the chooser open when sibling windows remain and activating the window if a close-confirmation dialog opens) and reduces accidental dock triggers by scoping edge reveal to the dock's span with a 220ms dwell delay (plus native Mutter pressure barriers when Pressure Sense is enabled), tightening resting hover bounds to the dock background, and adding a 110ms hover dwell before icons magnify and rise.

The saved personal settings use one thin running dash per window, up to four: left of the icon on a left dock, below it on a bottom dock, and correspondingly on the top or right edge for those positions. Choose **Running Indicator Style > Dashes** and **Running Indicator Size > Small** for window counts with half the normal dash thickness; the singular **Dash** style always shows one marker regardless of window count. A separate red circular notification badge sits at the icon's top-right, with centered white numbers for the app's notifications in GNOME's notification list. **Notification Badge Size > Small** is 2.25 times its version 114 diameter (three-quarters of Large), making the count easier to read. The badge stays circular for multiple digits; counts above 99 show **99+**, and zero notifications hide it. Choose **Notification Badge Style > Count** to enable it, or **None** to hide it.

* Animated icons, running indicators, notification badges, and favorite reordering
* Multi-monitor support, autohide/intellihide, and panel mode
* Window thumbnails, single-window toggling, and scrollwheel window selection
* Optional clock, calendar, Trash, mounted-device icons, and a Downloads fan
* Themes, custom icons/CSS, top-panel styling, and Blur My Shell integration

| Package | Declared GNOME Shell targets | Build command |
| --- | --- | --- |
| Modern | 46, 47, 48, 49, 50, 51 | `make publish` |
| Legacy | 42, 43, 44 | `make publish-g44` |

Declared targets still require verification in the corresponding desktop session. Other Shell versions are not covered. The Show Apps button's front-position option works on horizontal docks only.

### Tested setup

Desktop testing is limited to the maintainer's machine. It was upgraded from GNOME 48.7 to **GNOME 51.0 on October 24, 2026**. The maintainer has confirmed that the window chooser now retains icon zoom. Version 118's nonmodal right-click menu behavior has regression coverage and still needs desktop verification after loading it in a fresh session.

The screenshot and saved full desktop profile were captured earlier, on **October 22 with GNOME 48.7**. They remain a record of that setup, rather than a GNOME 51 configuration.

| Component | Version or hardware |
| --- | --- |
| Linux distribution | Debian GNU/Linux 13.7 (trixie) |
| Kernel | `7.1.13+deb13-amd64` |
| Current desktop | GNOME Shell 51.0 |
| Saved profile and screenshot | GNOME Shell 48.7, October 22, 2026 |
| Session | Wayland |
| Architecture | `x86_64` |
| CPU | Intel Core Ultra 5 125U |

### Saved companion extensions and settings

These versions and their settings were saved with the **October 22 GNOME 48.7 setup** in the optional [full desktop profile](desktop-setup/README.md), alongside the wallpaper, selected appearance settings, and pinned-app order. This table is the saved profile's inventory, not the current GNOME 51 installation.

| Extension | Saved version |
| --- | --- |
| [AppIndicator and KStatusNotifierItem Support](https://extensions.gnome.org/extension/615/appindicator-support/) | 66 |
| [Blur my Shell](https://extensions.gnome.org/extension/3193/blur-my-shell/) | 76 |
| [Compiz alike magic lamp effect](https://extensions.gnome.org/extension/3740/compiz-alike-magic-lamp-effect/) | 25 |
| [Compiz windows effect](https://extensions.gnome.org/extension/3210/compiz-windows-effect/) | 29 |
| [Coverflow Alt-Tab](https://extensions.gnome.org/extension/97/coverflow-alt-tab/) | 82 |
| Dash2Dock Animated, this fork | 109 |
| [User Themes](https://extensions.gnome.org/extension/19/user-themes/) | 64 |
| [Vitals](https://extensions.gnome.org/extension/1460/vitals/) | 86 |

This complete profile targets **GNOME 48 only**, with **277 extension preferences and 20 desktop settings**. Its guide includes installation, an offline bundle, and settings restoration. Use the updated dock archive for GNOME 51; do not restore this older eight-extension bundle there. Matching the screenshot also requires the listed applications and browser web apps. The setup is optional and does not change your current desktop automatically.

## Dock behavior

| Action | Result |
| --- | --- |
| Click an app with one window | Focus or restore it. Click again while focused to minimize; clicking from the overview returns to the window. |
| Click an inactive app with several windows | Focus its most recent eligible unminimized window, or restore one window if all are minimized. |
| Click the active app with several windows | Open its thumbnail chooser. Select a preview to activate only that window, or click its hover/focus `×` button to close it while keeping remaining previews open. |
| Browse previews | The source icon stays zoomed. Move to another icon or away, click outside, press Escape, or click the source again to dismiss without selecting. Another icon responds to the first click. |
| Scroll over an app | Cycle through its windows, restoring only the selected window. Hold Ctrl to stay on the current workspace. |
| Ctrl-click or middle-click | Use GNOME's native new-window action. |
| Right-click | Open native app actions toward the desktop without modal grabs, keeping the source icon zoomed until dismissed: moving to another icon or away dismisses the menu, outside clicks propagate, and Escape closes it. |

Click and scroll selection use the configured monitor filter; previews and the native app menu show the app-wide window list. Opening previews preserves keyboard focus and leaves minimized siblings minimized. Unavailable window surfaces show the app icon, and closing previews releases their resources.

This fork also restores windows after Show Desktop, keeps magnified icons clickable beyond the dock frame, and prevents the old dock footprint from revealing an autohidden dock before the pointer reaches the edge. These window actions are this fork's GNOME dock policy.

## Installation

Requirements: Git, Make, zip, GLib schema tools, and GNOME's `gnome-extensions` CLI. Run installation commands in your normal desktop session.

Clone this fork:

```sh
git clone --branch main https://github.com/m-arson/dash2dock-lite.git
cd dash2dock-lite
```

### GNOME Shell 46-51

Build the modern archive:

```sh
make publish
```

### GNOME Shell 42-44

Legacy conversion also requires Python 3. Build the legacy archive:

```sh
make publish-g44
```

Both targets write `dash2dock-lite@icedman.github.com.zip`. They build a local archive without installing or uploading it.

### Install and enable

For a **fresh installation**, install the archive you just built:

```sh
gnome-extensions install dash2dock-lite@icedman.github.com.zip
```

Log out and back in so GNOME Shell discovers the extension. Enable it in the Extensions app or run:

```sh
gnome-extensions enable dash2dock-lite@icedman.github.com
```

To reuse the saved personal setup, follow [Restore My Custom Settings](#restore-my-custom-settings). For an existing installation, use the update steps below.

The [GNOME Extensions listing](https://extensions.gnome.org/extension/4994/dash2dock-lite/) and [Arch AUR package](https://aur.archlinux.org/packages/gnome-shell-extension-dash2dock-lite) distribute upstream versions and may not include this fork's changes.

## Updating

Build the appropriate archive from the updated source, then run the update helper. It requires Python 3.9 or newer, `dconf`, and `gnome-extensions`:

```sh
python3 tools/apply_update.py dash2dock-lite@icedman.github.com.zip \
  --backup-root "$HOME/.local/share/dash2dock-lite-backups"
```

The helper backs up installed files, extension preferences, custom configuration, and relevant Shell settings. It validates the archive and verifies files and preserved preferences after installation, restoring the previous installation and preferences if the update fails. It prints the backup location and records the result in `manifest.json` there.

An existing extension directory must not be a symlink, and its settings schema must match the archive. Schema changes require a reviewed migration. Log out and back in after a successful update to load the new code.

If previews, context-menu zoom, dashes, or notification badges still have their old behavior, check the running version with `gnome-extensions info dash2dock-lite@icedman.github.com`. The current session can retain an older version even after installing version 118; disabling and re-enabling does not reliably reload changed modules. Log out and back in to load the updated code.

## Restore My Custom Settings

[my-custom.dconf](my-custom.dconf) saves this fork maintainer's dock configuration: **94 preferences**, including their current default values. It covers appearance, dock position, autohide, animations, window behavior, and optional icons. Runtime messages and the detected monitor count are excluded.

After a fresh installation, copy `my-custom.dconf` to the new computer and run this command from the folder containing it:

```sh
dconf load /org/gnome/shell/extensions/dash2dock-lite/ < my-custom.dconf
```

Then log out and back in. The file is included in both extension archives and is applied only when you run the command. It retains `/home/arson/Downloads` as `downloads-path`; adjust that value if restoring under a different username.

This full snapshot is separate from the appearance-only JSON theme export below.

For the saved GNOME 48 setup's other seven extensions and desktop appearance, follow the [full desktop setup guide](desktop-setup/README.md). That profile is not a GNOME 51 migration.

## Customization

### Themes

Use **Style > Themes > Export** in preferences to export appearance settings. The window reports the output path, `/tmp/<username>-theme.json`.

Edit the JSON, save it under `~/.config/d2da/themes/` with a `.json` extension, and reopen preferences to load it. Bundled presets live under `<extension_path>/themes/`.

### Custom icons

Put SVG files in `~/.config/d2da/icons/` and create `~/.config/d2da/icons.json`:

```json
{
  "icons": {
    "view-app-grid-symbolic": "icons/show-apps-icon.svg",
    "user-trash": "icons/my-own-trash.svg",
    "user-trash-full": "trash-full"
  },
  "apps": {
    "spotify_spotify": "icons/spotify.svg"
  }
}
```

Paths are relative to `~/.config/d2da/`. Values can also name icons from your installed icon theme, such as `trash-full`. Application keys use the desktop-file ID with the `.desktop` suffix removed. Disable and re-enable the extension after changing custom icons.

### Configuration

Create `~/.config/d2da/config.json`:

```json
{
  "file-explorer": "nemo",
  "icon-size": 24
}
```

* `file-explorer` sets a preferred folder-opening command. Without an override, the extension tries `nautilus`, `xdg-open`, then `gio open`.
* `icon-size` overrides the preference with a positive numeric value.

Disable and re-enable the extension to reload this file.

### Custom CSS

Create `~/.config/d2da/style.css`, then disable and re-enable the extension. Use GNOME Shell's Looking Glass inspector to find actor names and style classes.

### Background blur and integrations

For dock background blur, install and enable **Blur My Shell**, enable its Dash to Dock integration, and enable this dock's blurred-background preference. Both older geometry hooks and newer signal-driven dock surfaces are supported. ImageMagick is not required.

Compiz Magic Lamp Animation is also supported when installed.

## Development

Work on `main`. Plain `make` or `make build` compiles schemas without installing anything. `make install` builds and installs the modern archive through the official CLI; `make g44` does the same for the legacy archive. Use the update helper when you need its backups and preference verification.

Automated checks require Node.js 18 or newer, GJS, Python 3.9 or newer, Make, GLib schema tools, zip, and unzip:

```sh
npm test
npm run check
glib-compile-schemas --strict --dry-run schemas
```

| Guide | Contents |
| --- | --- |
| [HACKING.md](HACKING.md) | Build commands, repository layout, and development workflow |
| [DESIGN.md](DESIGN.md) | Modules, ownership, and lifecycle contracts |
| [tests/README.md](tests/README.md) | Regression coverage and focused test commands |
| [CHECKLIST.md](CHECKLIST.md) | Desktop release verification |

Automated checks cover activation, input, lifecycle cleanup, settings, packaging, and upgrade rollback. Live input, rendering, Shell compatibility, CPU use, and RAM use require a GNOME desktop session.

## Troubleshooting and bug reports

See [ERRORS.md](ERRORS.md) for diagnostics. Report fork-specific problems in [this fork's issue tracker](https://github.com/m-arson/dash2dock-lite/issues), including:

* Distribution, GNOME Shell version, and Wayland/X11 session type
* Extension version, dock position, display scaling, and relevant settings
* Steps to reproduce and screenshots when useful
* Other enabled extensions, especially integrations

Watch the Shell journal while reproducing the problem:

```sh
journalctl /usr/bin/gnome-shell -f -o cat
```

For extension conflicts, repeat the steps with other extensions disabled. For performance reports, compare idle, stationary hover, and repeated interaction under the same conditions. Monitor the Shell process with `top -d 0.5` and record CPU and memory use.

## Contributors

**icedman** is the original author. **[m-arson](https://github.com/m-arson)** maintains this personal fork and supplies its configuration and desktop testing. **OpenAI Codex**, an AI coding assistant, assisted with implementation, review, tests, and documentation.

See [CONTRIBUTORS.md](CONTRIBUTORS.md) for the attribution details. The original author credit remains unchanged in the project metadata.

## License and Attribution

Originally authored by **icedman**. This fork retains the original project's attribution, license notices, and third-party adaptation credits. Historical upstream screenshots remain in `screenshots/`; the main image above shows this fork on a user's desktop.

Distributed under the **GPL 3.0 License**; see [LICENSE](LICENSE). Visit [icedman's original project](https://github.com/icedman/dash2dock-lite) and **[support him on Buy Me a Coffee](https://www.buymeacoffee.com/icedman)**.
