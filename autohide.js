'use strict';

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';

import { DockPosition } from './dock.js';
import {
  get_distance_sqr,
  get_distance,
  isInRect,
  isOverlapRect,
} from './utils.js';

const DEBOUNCE_HIDE_TIMEOUT = 120;
const EDGE_REVEAL_DELAY = 220;
const PRESSURE_SENSE_DISTANCE = 40;
const PRESSURE_BARRIER_TIMEOUT = 1000;

// some codes lifted from dash-to-dock intellihide
const handledWindowTypes = [
  Meta.WindowType.NORMAL,
  // Meta.WindowType.DOCK,
  Meta.WindowType.DIALOG,
  Meta.WindowType.MODAL_DIALOG,
  // Meta.WindowType.TOOLBAR,
  // Meta.WindowType.MENU,
  Meta.WindowType.UTILITY,
  // Meta.WindowType.SPLASHSCREEN
];

export let AutoHide = class {
  enable() {
    if (this._enabled) return;
    // console.log('enable autohide');
    this._enabled = true;
    this._shown = true;
    this._dwell = 0;
    this.last_pointer = null;
    // windows may already cover the dock; nothing else checks until the
    // focus or stacking changes
    this._debounceCheckHide();
    console.log('autohide enabled');
  }

  disable() {
    if (!this._enabled) return;
    this._cancelEdgeReveal();
    this._destroyPressureBarrier();
    if (this.extension._hiTimer) {
      this.extension._hiTimer.cancel(this._animationSeq);
      this._animationSeq = null;
    }
    if (this.extension._loTimer && this._debounceCheckSeq) {
      this.extension._loTimer.cancel(this._debounceCheckSeq);
      this._debounceCheckSeq = null;
    }

    this._enabled = false;
    this.show();

    if (this._trackedWindows) {
      for (let w of this._trackedWindows) {
        try {
          w.disconnectObject(this);
        } catch (err) {}
      }
      this._trackedWindows.clear();
    }
    this.windows = null;
    this.last_pointer = null;

    console.log('autohide disabled');
  }

  _getScaleFactor() {
    //! use dock scale factor
    let scaleFactor = this.dock._monitor?.geometry_scale || 1;
    return scaleFactor;
  }

  _currentPointer() {
    let pointer = global.get_pointer?.();
    if (this.extension?.simulated_pointer) {
      pointer = [...this.extension.simulated_pointer];
    }
    return pointer;
  }

  _isPrimaryButtonPressed(event) {
    const mask = typeof Clutter !== 'undefined' && Clutter?.ModifierType?.BUTTON1_MASK
      ? Clutter.ModifierType.BUTTON1_MASK
      : (1 << 8);
    const eventState = event?.get_state?.();
    if (Number.isFinite(eventState) && (eventState & mask)) {
      return true;
    }
    const pointer = this._currentPointer();
    const mods = Array.isArray(pointer) ? pointer[2] : 0;
    return Number.isFinite(mods) && Boolean(mods & mask);
  }

  _focusWindowUserTime() {
    const win = global.display?.focus_window ?? global.display?.get_focus_window?.();
    const time = win?.get_user_time?.() ?? win?.user_time;
    return Number.isFinite(time) ? time : null;
  }

  _isPointerAtEdge(pointer = this._currentPointer()) {
    const monitor = this.dock?._monitor;
    if (!monitor || !Array.isArray(pointer)) return false;
    const [px, py] = pointer;
    const sw = monitor.width;
    const sh = monitor.height;
    if (px < monitor.x || px >= monitor.x + sw ||
        py < monitor.y || py >= monitor.y + sh) {
      return false;
    }
    const scale = this._getScaleFactor();
    const edgePad = 4 * scale;
    const dwell = this.dock.dwell;
    if (this.dock.isVertical()) {
      if (dwell && dwell.height > 0 && Number.isFinite(dwell.y)) {
        if (py < dwell.y || py >= dwell.y + dwell.height) return false;
      }
      return (this.dock._position == DockPosition.RIGHT && px > monitor.x + sw - edgePad) ||
        (this.dock._position == DockPosition.LEFT && px < monitor.x + edgePad);
    }
    if (dwell && dwell.width > 0 && Number.isFinite(dwell.x)) {
      if (px < dwell.x || px >= dwell.x + dwell.width) return false;
    }
    return (this.dock._position == DockPosition.BOTTOM && py + edgePad > monitor.y + sh) ||
      (this.dock._position == DockPosition.TOP && py < monitor.y + edgePad);
  }

  _cancelEdgeReveal() {
    if (this._revealSeq) {
      const timer = this.extension?._hiTimer ?? this.extension?._loTimer;
      timer?.cancel(this._revealSeq);
      this._revealSeq = null;
    }
    this._revealUserTime = null;
  }

  _canUseNativePressure() {
    return typeof Layout !== 'undefined' && !!Layout?.PressureBarrier &&
      !!Meta?.Barrier && !!Meta?.BarrierDirection &&
      typeof Shell !== 'undefined' && !!Shell?.ActionMode &&
      !!global?.backend;
  }

  _destroyPressureBarrier() {
    if (this._barrier) {
      try {
        this._pressureBarrier?.removeBarrier?.(this._barrier);
      } catch {}
      try {
        this._barrier.destroy();
      } catch {}
      this._barrier = null;
    }
    if (this._pressureBarrier) {
      try {
        this._pressureBarrier.destroy();
      } catch {}
      this._pressureBarrier = null;
    }
    this._barrierGeometry = null;
  }

  _syncPressureBarrier() {
    if (!this._enabled || this._shown || !this.dock?._hidden ||
        this.dock._destroyed || !this.dock._monitor ||
        this.dock._monitor.inFullscreen || !this.extension?.pressure_sense ||
        !this._canUseNativePressure()) {
      this._destroyPressureBarrier();
      return;
    }
    const monitor = this.dock._monitor;
    const dwell = this.dock.dwell;
    const sensitivity = Math.max(0, Math.min(1,
      Number(this.extension.pressure_sense_sensitivity ?? 0.4)));
    const threshold = Math.round(40 + (1 - sensitivity) * 140);
    let x1, x2, y1, y2, directions;
    if (this.dock.isVertical()) {
      const startY = dwell && dwell.height > 2
        ? Math.max(monitor.y + 1, Math.round(dwell.y))
        : monitor.y + 1;
      const endY = dwell && dwell.height > 2
        ? Math.min(monitor.y + monitor.height - 1, Math.round(dwell.y + dwell.height))
        : monitor.y + monitor.height - 1;
      if (endY <= startY) {
        this._destroyPressureBarrier();
        return;
      }
      y1 = startY;
      y2 = endY;
      if (this.dock._position == DockPosition.LEFT) {
        x1 = x2 = monitor.x;
        directions = Meta.BarrierDirection.POSITIVE_X;
      } else {
        x1 = x2 = monitor.x + monitor.width;
        directions = Meta.BarrierDirection.NEGATIVE_X;
      }
    } else {
      const startX = dwell && dwell.width > 2
        ? Math.max(monitor.x + 1, Math.round(dwell.x))
        : monitor.x + 1;
      const endX = dwell && dwell.width > 2
        ? Math.min(monitor.x + monitor.width - 1, Math.round(dwell.x + dwell.width))
        : monitor.x + monitor.width - 1;
      if (endX <= startX) {
        this._destroyPressureBarrier();
        return;
      }
      x1 = startX;
      x2 = endX;
      if (this.dock._position == DockPosition.TOP) {
        y1 = y2 = monitor.y;
        directions = Meta.BarrierDirection.POSITIVE_Y;
      } else {
        y1 = y2 = monitor.y + monitor.height;
        directions = Meta.BarrierDirection.NEGATIVE_Y;
      }
    }
    const geometry = `${x1},${y1},${x2},${y2},${directions},${threshold}`;
    if (this._barrier && this._pressureBarrier && this._barrierGeometry === geometry) {
      return;
    }
    this._destroyPressureBarrier();
    try {
      this._pressureBarrier = new Layout.PressureBarrier(
        threshold,
        PRESSURE_BARRIER_TIMEOUT,
        Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW
      );
      this._pressureBarrier.connect('trigger', () => {
        if (!this._enabled || this.dock._destroyed || !this.dock._monitor ||
            (this.dock._monitor.inFullscreen && !this.extension._inOverview) ||
            this._isPrimaryButtonPressed()) {
          return;
        }
        this.show();
      });
      this._barrier = new Meta.Barrier({
        backend: global.backend,
        x1, y1, x2, y2,
        directions,
      });
      this._pressureBarrier.addBarrier(this._barrier);
      this._barrierGeometry = geometry;
    } catch {
      this._destroyPressureBarrier();
    }
  }

  _onMotionEvent(_actor, event) {
    if (!this._enabled || !this.dock._monitor) return;
    if (this.extension.pressure_sense && !this._shown) {
      if (this._barrier) return;
      if (this._isPrimaryButtonPressed(event)) {
        this._dwell = 0;
        this.last_pointer = null;
        return;
      }
      let monitor = this.dock._monitor;
      let pointer = this._currentPointer();

      let sw = monitor.width;
      let sh = monitor.height;
      if (!Array.isArray(pointer) ||
          pointer[0] < monitor.x || pointer[0] >= monitor.x + sw ||
          pointer[1] < monitor.y || pointer[1] >= monitor.y + sh) {
        this._dwell = 0;
        this.last_pointer = null;
        return;
      }
      let scale = this._getScaleFactor();
      let area = scale * (PRESSURE_SENSE_DISTANCE * PRESSURE_SENSE_DISTANCE);
      let dx = 0;
      let dy = 0;

      if (this.last_pointer) {
        dx = pointer[0] - this.last_pointer[0];
        dx = dx * dx;
        dy = pointer[1] - this.last_pointer[1];
        dy = dy * dy;
      }

      let dwell_count =
        80 - 60 * (this.extension.pressure_sense_sensitivity || 0);

      const alongAxisUnderLimit = this.dock.isVertical() ? dy < area : dx < area;
      if (alongAxisUnderLimit && this._isPointerAtEdge(pointer)) {
        this._dwell++;
      } else {
        this._dwell = 0;
        this.last_pointer = pointer;
      }

      if (this._dwell > dwell_count) {
        this.show();
      }
    }
  }

  _onEnterEvent(_actor, event) {
    if (!this._enabled || this.extension.pressure_sense) return;
    if (this._shown && !this.dock._hidden) return;
    if (this._isPrimaryButtonPressed(event)) {
      this._cancelEdgeReveal();
      return;
    }
    const timer = this.extension?._hiTimer ?? this.extension?._loTimer;
    if (!timer?.runDebounced) {
      this.show();
      return;
    }
    if (this._revealSeq) return;
    this._revealUserTime = this._focusWindowUserTime();
    this._revealSeq = timer.runDebounced(
      () => {
        const expectedUserTime = this._revealUserTime;
        this._revealSeq = null;
        this._revealUserTime = null;
        if (!this._enabled || this.extension.pressure_sense ||
            this.dock._destroyed || !this.dock._monitor) {
          return;
        }
        if (this._isPrimaryButtonPressed()) {
          return;
        }
        const currentUserTime = this._focusWindowUserTime();
        if (expectedUserTime !== null && currentUserTime !== null &&
            currentUserTime !== expectedUserTime) {
          return;
        }
        if (!this._isPointerAtEdge()) return;
        this.show();
      },
      EDGE_REVEAL_DELAY,
      'debounceEdgeReveal'
    );
  }

  _onLeaveEvent() {
    this._cancelEdgeReveal();
    if (this._enabled && this._shown) {
      this._dwell = 0;
      this._debounceCheckHide();
    }
  }

  _onFocusWindow() {
    this._debounceCheckHide();
  }

  _onFullScreen() {
    this._debounceCheckHide();
  }

  show() {
    this._cancelEdgeReveal();
    this._destroyPressureBarrier();
    if (this.dock._destroyed || !this.dock._monitor ||
        (this._enabled && this.dock._monitor.inFullscreen && !this.extension._inOverview)) {
      return;
    }
    this._dwell = 0;
    this.frameDelay = 0;
    this._shown = true;
    this.dock.slideIn();
  }

  hide() {
    if (!this._enabled || this.dock._destroyed) return;
    this._cancelEdgeReveal();
    this._dwell = 0;
    this.frameDelay = 10;
    this._shown = false;
    this.dock.slideOut();
    this._syncPressureBarrier();
  }

  _track(window) {
    if (!this._trackedWindows) {
      this._trackedWindows = new Set();
    }
    if (!this._trackedWindows.has(window)) {
      window.connectObject(
        'position-changed',
        () => {
          this._debounceCheckHide();
        },
        'size-changed',
        () => {
          this._debounceCheckHide();
        },
        'unmanaged',
        () => {
          this._untrack(window);
        },
        this
      );
      this._trackedWindows.add(window);
    }
  }

  _untrack(window) {
    if (!this._trackedWindows?.delete(window)) return;
    try {
      window.disconnectObject(this);
    } catch (err) {
      // may have been destroyed already
    }
  }

  _checkOverlap() {
    if (!this.dock._monitor || this.dock._destroyed) return false;
    // console.log("checking overlap...");
    if (this.extension._inOverview) {
      return false;
    }
    if (!this.extension.autohide_dash) return false;
    // Fullscreen takes priority over pointer proximity: show() deliberately
    // refuses to reveal a dock over a fullscreen application.
    if (this.dock._monitor.inFullscreen) return true;
    // Popup menus live outside the dock's bounds. Keep their source visible
    // while the pointer moves into a window chooser or an app context menu.
    if (this.dock._hasOpenMenu?.()) return false;
    let pointer = global.get_pointer();
    if (this.extension.simulated_pointer) {
      pointer = [...this.extension.simulated_pointer];
    }

    // console.log(pointer);

    let pos = this.dock.struts.get_transformed_position();
    let rect = {
      x: pos[0],
      y: pos[1],
      w: this.dock.struts.width,
      h: this.dock.struts.height,
    };
    //! change to struts rect
    let arect = [rect.x, rect.y, rect.w, rect.h];

    // console.log(arect);

    // console.log("checking pointer location...");

    // The visible footprint keeps a shown dock open; it must not reveal a
    // hidden dock. Animation checks continue while sliding/zooming settles,
    // and the struts still describe the old on-screen area during that time.
    // Hidden pointer reveals belong to the narrow edge dwell/pressure actor.
    if (!this.dock._hidden &&
        (this.dock._isWithinDash(pointer) || isInRect(arect, pointer))) {
      return false;
    }

    if (!this.extension.autohide_dodge) {
      return true;
    }

    // console.log("checking windows...");

    let monitor = this.dock._monitor;
    let actors = global.get_window_actors();
    // Track all managed windows, including those currently minimized, on a
    // different workspace, or on another monitor: any can later cover the dock.
    const currentWindows = new Set();
    let workspace = global.workspace_manager.get_active_workspace_index();
    let isOverlapped = false;
    for (const actor of actors) {
      const w = actor.get_meta_window();
      if (!w) continue;
      currentWindows.add(w);
      this._track(w);
      // Once overlap is known, only synchronize window ownership. Avoid
      // repeated native geometry/workspace queries for the remaining windows.
      if (isOverlapped || !w.can_close() || w.get_monitor() !== monitor.index ||
          w.get_workspace()?.index() !== workspace || !w.showing_on_its_workspace() ||
          !handledWindowTypes.includes(w.get_window_type())) continue;

      let frame = w.get_frame_rect();
      let win = [frame.x, frame.y, frame.width, frame.height];

      if (isOverlapRect(arect, win)) {
        isOverlapped = true;
      }
    }
    for (const window of this._trackedWindows ?? []) {
      if (!currentWindows.has(window)) this._untrack(window);
    }

    // console.log(isOverlapped);
    return isOverlapped;
  }

  _debounceCheckHide() {
    if (!this._enabled || this.dock._destroyed) return;
    if (this.extension._loTimer) {
      if (!this._debounceCheckSeq) {
        this._debounceCheckSeq = this.extension._loTimer.runDebounced(
          () => {
            this._debounceCheckSeq = null;
            this._checkHide();
          },
          DEBOUNCE_HIDE_TIMEOUT,
          'debounceCheckHide'
        );
      }
    }
  }

  _checkHide() {
    if (this._enabled) {
      if (this._checkOverlap()) {
        this.hide();
      } else {
        this.show();
      }
    }
  }
};
