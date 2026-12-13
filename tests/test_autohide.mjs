import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

let actors = [];
let pointer = [500, 500];
const context = vm.createContext({
  console: {log() {}}, Meta: {WindowType: {NORMAL: 0}},
  DockPosition: {LEFT: 'left', RIGHT: 'right', TOP: 'top', BOTTOM: 'bottom'},
  global: {get_pointer: () => pointer, get_window_actors: () => actors,
    workspace_manager: {get_active_workspace_index: () => 0}},
  isInRect: () => false, isOverlapRect: () => true,
});
vm.runInContext(readFileSync(new URL('../autohide.js', import.meta.url), 'utf8')
  .replace(/^import\s[\s\S]*?;\n/gm, '').replace(/export /g, '') +
  '\nglobalThis.AutoHide = AutoHide;', context);
let pending = new Set();
let schedules = 0;
let restarts = 0;
const timer = {
  runDebounced(callback) {
    if (typeof callback === 'object') restarts++;
    else schedules++;
    const job = typeof callback === 'object' ? callback : {callback};
    pending.add(job); return job;
  }, cancel(job) { pending.delete(job); },
};
let broadcasts = 0;
const extension = {_loTimer: timer, _hiTimer: timer,
  autohide_dash: true, autohide_dodge: true, checkHide() { broadcasts++; }};
function makeAutoHide() {
  const autohide = new context.AutoHide();
  autohide.extension = extension;
  autohide.dock = {
    _monitor: {index: 0, inFullscreen: false},
    struts: {width: 100, height: 30, get_transformed_position: () => [0, 0]},
    slideIn() { this.shown = true; }, slideOut() { this.shown = false; },
    _isWithinDash: () => false, extension,
  };
  autohide.enable();
  return autohide;
}
const owners = new Set();
const listeners = new Map();
let workspace = null;
const window = {
  connectObject(...args) {
    const owner = args.at(-1);
    owners.add(owner);
    listeners.set(owner, Object.fromEntries(args.slice(0, -1)
      .reduce((pairs, value, index, values) => {
        if (index % 2 === 0) pairs.push([value, values[index + 1]]);
        return pairs;
      }, [])));
  },
  disconnectObject(owner) { owners.delete(owner); listeners.delete(owner); },
  can_close: () => true, get_monitor: () => 0,
  get_workspace: () => workspace, showing_on_its_workspace: () => true,
  get_window_type: () => 0,
  get_frame_rect: () => ({x: 0, y: 0, width: 100, height: 100}),
};
actors = [{get_meta_window: () => window}];
const first = makeAutoHide();
assert.equal(first._checkOverlap(), false, 'unmanaged window may lack a workspace');
workspace = {index: () => 0};
assert.equal(first._checkOverlap(), true);
const second = makeAutoHide();
second._checkOverlap();
assert.equal(owners.size, 2, 'each dock tracks windows independently');
first.disable();
assert.equal(owners.size, 1);
actors = [];
second._checkOverlap();
assert.equal(owners.size, 0, 'stale window references are released');
second.dock._monitor.inFullscreen = true;
second.dock._isWithinDash = () => true;
assert.equal(second._checkOverlap(), true, 'fullscreen takes priority over a pointer inside the dock');
extension._inOverview = true;
assert.equal(second._checkOverlap(), false, 'overview can reveal a fullscreen dock');
extension._inOverview = false;
second.dock.shown = false;
second.disable();
assert.equal(second.dock.shown, true, 'disabling autohide restores a hidden fullscreen dock');
assert.equal(pending.size, 0);
second._debounceCheckHide();
assert.equal(pending.size, 0, 'disabled autohide cannot schedule callbacks');
const third = makeAutoHide();
extension.pressure_sense = true;
third._shown = false;
third.dock._monitor = {x: 0, y: 0, width: 100, height: 100};
third.dock.isVertical = () => true;
third.dock._position = 'right';
for (let i = 0; i < 100; i++) third._onMotionEvent();
assert.equal(third._shown, false, 'pressure on an adjacent monitor cannot reveal this dock');
pointer = [99, 50];
for (let i = 0; i < 100; i++) third._onMotionEvent();
assert.equal(third._shown, true, 'pressure on the actual monitor edge reveals the dock');
third.disable();

// Each dock already owns its window listeners. A native motion signal must
// schedule one local check, instead of broadcasting once per dock to all docks.
actors = [{get_meta_window: () => window}];
const fourth = makeAutoHide();
const fifth = makeAutoHide();
function flushChecks() {
  const jobs = [...pending];
  pending.clear();
  for (const job of jobs) job.callback();
}
flushChecks();
assert.equal(listeners.size, 2);
const scheduledBefore = schedules;
for (let event = 0; event < 100; event++) {
  for (const callbacks of listeners.values()) {
    callbacks['position-changed']();
    callbacks['size-changed']();
  }
}
assert.equal(broadcasts, 0, 'window motion must never multiply across docks');
assert.equal(schedules - scheduledBefore, 2, 'a motion burst queues one check per dock');
assert.equal(restarts, 0, 'continued motion cannot postpone checks indefinitely');
assert.equal(pending.size, 2);
flushChecks();
for (const callbacks of listeners.values()) callbacks['position-changed']();
assert.equal(schedules - scheduledBefore, 4, 'checks remain responsive throughout a long window drag');

let laterTracks = 0;
const laterWindow = {
  connectObject() { laterTracks++; }, disconnectObject() {},
  can_close() { throw new Error('geometry/state queries should stop after overlap is known'); },
};
actors.push({get_meta_window: () => laterWindow});
assert.equal(fourth._checkOverlap(), true);
assert.equal(laterTracks, 1, 'later windows are still tracked even after finding overlap');
fourth.disable();
fifth.disable();
assert.equal(pending.size, 0, 'all outstanding local overlap checks are cancelled on shutdown');
assert.equal(listeners.size, 0, 'all window listeners are released on shutdown');

// Native app choosers and custom menus extend beyond the dock's input bounds.
// Their open/close signals use the existing local debounce; no extra polling
// should be needed to preserve the menu and resume hiding after it closes.
actors = [{get_meta_window: () => window}];
extension.pressure_sense = false;
const menuDock = makeAutoHide();
let menuOpen = true;
menuDock.dock._hasOpenMenu = () => menuOpen;
flushChecks();
assert.equal(menuDock.dock.shown, true, 'an open menu keeps its dock source shown despite overlapping windows');
menuDock._onLeaveEvent();
assert.equal(pending.size, 1, 'moving from the dock into its popup queues the usual overlap check');
flushChecks();
assert.equal(menuDock.dock.shown, true, 'leaving the dock into an open popup must not hide or close its source');
assert.equal(pending.size, 0, 'keeping a menu open never schedules ongoing polling');

menuDock.dock._monitor.inFullscreen = true;
menuDock._debounceCheckHide();
flushChecks();
assert.equal(menuDock.dock.shown, false, 'fullscreen still hides the dock even when a menu is open');
menuDock.dock._monitor.inFullscreen = false;
menuDock._debounceCheckHide();
flushChecks();
assert.equal(menuDock.dock.shown, true, 'leaving fullscreen can reveal a dock whose menu is still open');

menuOpen = false;
menuDock._debounceCheckHide();
flushChecks();
assert.equal(menuDock.dock.shown, false, 'closing the menu resumes normal overlap-based autohide');

extension.autohide_dodge = false;
menuOpen = true;
menuDock._debounceCheckHide();
flushChecks();
assert.equal(menuDock.dock.shown, true, 'an open popup also holds the dock in simple autohide mode');
menuOpen = false;
menuDock._debounceCheckHide();
flushChecks();
assert.equal(menuDock.dock.shown, false, 'simple autohide resumes when the popup closes outside the dock');
menuOpen = true;
menuDock._debounceCheckHide();
assert.equal(pending.size, 1);
menuDock.disable();
assert.equal(pending.size, 0, 'disabling cancels a pending menu-state overlap check');
menuDock._debounceCheckHide();
assert.equal(pending.size, 0, 'a late menu close signal cannot restart checks after shutdown');
extension.autohide_dodge = true;

// Scoped dwell span and focused-window activity prevent accidental edge reveals.
{
  actors = [];
  let focusUserTime = 100;
  context.global.display = {focus_window: {get_user_time: () => focusUserTime}};
  const scoped = makeAutoHide();
  flushChecks();
  scoped.dock._monitor = {index: 0, x: 0, y: 0, width: 1920, height: 1080};
  scoped.dock.isVertical = () => false;
  scoped.dock._position = 'bottom';
  scoped.dock._hidden = true;
  scoped.dock.shown = false;
  scoped.dock.dwell = {x: 600, y: 1078, width: 720, height: 2};
  scoped._shown = false;

  // Outside centered dock dwell span (e.g. bottom-right scrollbar at x=1800)
  pointer = [1800, 1079];
  scoped._onEnterEvent();
  flushChecks();
  assert.equal(scoped.dock.shown, false, 'bottom edge outside dock dwell span never reveals');

  // Inside dwell span, but user clicks/types in active window before dwell fires
  pointer = [960, 1079];
  scoped._onEnterEvent();
  focusUserTime = 250;
  flushChecks();
  assert.equal(scoped.dock.shown, false, 'active window interaction cancels pending edge reveal');

  // Deliberate edge dwell inside dock span without window interaction reveals
  scoped._onEnterEvent();
  flushChecks();
  assert.equal(scoped.dock.shown, true, 'deliberate edge dwell inside dock span reveals');
  scoped.disable();
  delete context.global.display;
}

// Holding left mouse button (e.g. drag-selecting text to the screen edge) must
// not trigger edge dwell, software pressure, or native pressure barrier reveals.
{
  const BUTTON1_MASK = 1 << 8;
  actors = [];
  let triggerCallback = null;
  context.Clutter = {ModifierType: {BUTTON1_MASK}};
  context.Layout = {
    PressureBarrier: class {
      connect(signal, cb) { if (signal === 'trigger') triggerCallback = cb; }
      addBarrier() {}
      removeBarrier() {}
      destroy() {}
    },
  };
  context.Meta.Barrier = class { destroy() {} };
  context.Meta.BarrierDirection = {POSITIVE_X: 1, NEGATIVE_X: 2, POSITIVE_Y: 4, NEGATIVE_Y: 8};
  context.Shell = {ActionMode: {NORMAL: 1, OVERVIEW: 2}};
  context.global.backend = {};

  const dragging = makeAutoHide();
  flushChecks();
  dragging.dock._monitor = {index: 0, x: 0, y: 0, width: 1920, height: 1080, inFullscreen: false};
  dragging.dock.isVertical = () => false;
  dragging.dock._position = 'bottom';
  dragging.dock._hidden = true;
  dragging.dock.shown = false;
  dragging.dock.dwell = {x: 600, y: 1078, width: 720, height: 2};
  dragging._shown = false;
  extension.pressure_sense = false;

  // Enter edge while already holding left click (via pointer modifiers)
  pointer = [960, 1079, BUTTON1_MASK];
  dragging._onEnterEvent();
  flushChecks();
  assert.equal(dragging.dock.shown, false, 'entering edge while holding left click does not reveal');

  // Enter edge while holding left click (via event state even if pointer omits mods)
  pointer = [960, 1079, 0];
  dragging._onEnterEvent(null, {get_state: () => BUTTON1_MASK});
  flushChecks();
  assert.equal(dragging.dock.shown, false, 'event BUTTON1_MASK blocks edge reveal');

  // Enter edge cleanly, then press left click before dwell delay completes
  pointer = [960, 1079, 0];
  dragging._onEnterEvent();
  pointer = [960, 1079, BUTTON1_MASK];
  flushChecks();
  assert.equal(dragging.dock.shown, false, 'pressing left click during edge dwell cancels reveal');

  // Native pressure barrier trigger while holding left click is ignored
  extension.pressure_sense = true;
  dragging._syncPressureBarrier();
  assert.equal(typeof triggerCallback, 'function', 'native pressure barrier registers trigger');
  pointer = [960, 1079, BUTTON1_MASK];
  triggerCallback();
  assert.equal(dragging.dock.shown, false, 'pressure barrier trigger while holding left click does not reveal');

  // Releasing left click allows native pressure barrier to reveal
  pointer = [960, 1079, 0];
  triggerCallback();
  assert.equal(dragging.dock.shown, true, 'pressure barrier trigger without left click reveals');

  // Software pressure fallback ignores motion while holding left click
  dragging._shown = false;
  dragging.dock.shown = false;
  dragging._destroyPressureBarrier();
  pointer = [960, 1079, BUTTON1_MASK];
  for (let i = 0; i < 100; i++) dragging._onMotionEvent(null, {get_state: () => BUTTON1_MASK});
  assert.equal(dragging.dock.shown, false, 'software pressure motion while holding left click does not reveal');

  pointer = [960, 1079, 0];
  for (let i = 0; i < 100; i++) dragging._onMotionEvent();
  assert.equal(dragging.dock.shown, true, 'software pressure motion without left click reveals');

  dragging.disable();
  extension.pressure_sense = false;
  delete context.Clutter;
  delete context.Layout;
  delete context.Meta.Barrier;
  delete context.Meta.BarrierDirection;
  delete context.Shell;
  delete context.global.backend;
}

console.log('Autohide regression tests passed');
