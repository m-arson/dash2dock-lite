# Regression tests

The automated checks require Node.js 18 or newer, GJS, Python 3.9 or newer, Make, GLib schema tools, zip, and unzip. Run from the project directory:

```sh
npm test
npm run check
glib-compile-schemas --strict --dry-run schemas
```

No npm dependency installation is required for these scripts. `npm test` discovers the `.mjs` suites in this directory, runs three explicit GJS suites (`test_timer_lifecycle.js`, `test_background_lifecycle.js`, and `test_drag_order.js`), and runs `test_desktop_setup.py`. It stops on the first failure. `npm run check` parses JavaScript files without executing the GNOME UI.

## Coverage

The tests exercise production code with small Shell UI fakes, plus real GLib timers and selected asynchronous Gio file operations.

| Area | Regression coverage |
| --- | --- |
| Animation and layout | Finite geometry, sub-110ms hover-graze suppression, zoom/bounce settling, stable layout reuse, idle subscription removal, indicator allocation/release, disabled notification badges, circular numbered badge rendering/placement and size ratios, single and per-window running markers at each dock edge, and half-width Small dashes. |
| Input and dragging | Magnified native hit bounds at every edge, tight unzoomed background hover bounds with zoomed inter-icon hysteresis, scaled parents/pivots, X11 tracking, drag transform restoration, missed exits after click grabs, pointer-watch cleanup, favorite insertion/races, and empty native Dash drops. |
| Pointer watching | Bundled helper loading without Shell's removed pointer-watcher resource, coalesced cursor notifications, movement-only delivery, idle-aware fallback, and final-watch signal/timer/pending-work cleanup. |
| Context menus | Inward opening at every dock edge, actual icon-button anchoring, refreshed geometry for reused menus after position changes including RTL, retained source zoom for native/custom menus, nonmodal input handling, departure and other-icon hover dismissal, outside-click event propagation, Escape handling, close-triggered hover settling, idle suspension, cache invalidation, and cleanup. |
| App activation | Single-window minimizing, recent-window selection, restoring one minimized window, Show Desktop/stale-focus recovery, monitor/workspace filtering, and native modifier/custom-launcher fallbacks. |
| Window previews | GNOME 42–51 orientation API variants, proportional compositor clones, hover/focus close button reveal and multi-window retention, transient deletion and close-confirmation activation, minimized-window preservation, unavailable-surface fallback, selecting one window, bounded scrolling, keyboard visibility, title/window changes, no modal manager, first-click delivery to outside targets, Escape/source dismissal, and releasing clones/input/window/workspace signals on close or destruction. |
| Preview hover | Retained source zoom over tall previews and narrow gaps at all edges, other-icon priority, dismissing without activation, hidden/fullscreen/drag overrides, movement-only wakeups, and settling without a continuous animation timer. |
| Scrolling | Direction, thresholds, cooldown, monitor/workspace selection, and restoring only the selected window. |
| Autohide | Window tracking and hidden-footprint containment; edge dwell delay, early-departure and active-window cancellation, scoped dock-span dwell bounds, pressure, open-menu, overview, and window-dodge behavior at four edges and on offset/scaled monitors. |
| Settings and startup | Settled-dock updates, late configuration, FPS restarts, cached launcher refresh, preference feedback, duplicate topology prevention, and stale async result rejection. |
| Resources and services | Timer failure/cancellation, teardown isolation, menu/canvas/integration disposal, notification signals, service deadlines, disabled watchers, coalesced folder scans, bounded Downloads metadata, and shader source/uniform reuse. |
| Blur My Shell | Discovery before allocation, signal-capable actors, stacking, modern blur geometry ownership, and legacy hooks. |
| Packaging and updates | Modern/legacy contents and metadata, themes and new source modules, archive validation, exact preference preservation, rollback after corrupted/partial installs, and unsafe backup destinations. |
| Full desktop setup | Exact extension versions and schema sources, pinned/offline archives, snapshot integrity and scope, dry runs, wallpaper/user-path adaptation, and rollback after install, settings, or enable failures. All writes are mocked or confined to temporary directories. |

Packaging tests build both bundles in guarded temporary directories. Upgrade tests simulate installation entirely in temporary directories and never call the real extension installer. Failure-path tests deliberately log injected timer/disposal errors and a preview-open error to exercise the native-menu fallback; a nonzero exit status or failed assertion determines failure, not those expected messages.

Run a focused suite while iterating:

```sh
node tests/test_window_activation.mjs
node tests/test_window_preview.mjs
node tests/test_pointer_watcher.mjs
gjs -m tests/test_drag_order.js
```

## Desktop verification

Complete [CHECKLIST.md](../CHECKLIST.md) in a disposable GNOME session before a release. Pay particular attention to magnified overhang clicks, inward right-click menu placement at every dock edge, immediate exits after clicking, Show Desktop recovery, minimized siblings, preview selection/dismissal, immediate return during autohide, and repeated enable/disable or lock/unlock.

Inspect the Shell journal for disposed-object errors and Clutter allocation assertions. Compare whole-Shell CPU and RAM under the same idle, stationary-hover, and repeated interaction conditions. These regression tests check behavior, operation counts, and resource lifetimes; they do not measure a live compositor's GPU/CPU use or process RSS, and cannot establish input focus, rendering, or Shell-version compatibility by themselves.

See [HACKING.md](../HACKING.md) for build commands and [ERRORS.md](../ERRORS.md) for a reproducible diagnostic report.

The dock is based on [icedman’s Dash2Dock Animated](https://github.com/icedman/dash2dock-lite). Its original authorship and [GPL 3.0 license](../LICENSE) remain credited. The [upstream issue tracker](https://github.com/icedman/dash2dock-lite/issues) belongs to the original project; report fork-specific regressions to this fork’s maintainer. You can support icedman through [Buy Me a Coffee](https://www.buymeacoffee.com/icedman).
