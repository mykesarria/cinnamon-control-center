// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /*
     * Short, optional motion. Only opacity and translation change: never size, position in the
     * layout or parent, and nothing is driven by allocation or adjustment signals. Nothing runs
     * when Cinnamon's animations are off or the actor is not on screen.
     */
    const PAGE_SHIFT = 16, PAGE_TIME = 180, FADE_TIME = 150, PULSE_TIME = 1400;
    /** Slow work (creating a process, building long lists) waits this long so it never lands inside the motion. */
    export const AFTER_FADE = 150, AFTER_PAGE = PAGE_TIME + 60;
    /** Pages still sliding in: rows built with them arrive with the page, not one by one. */
    const entering = new WeakSet<object>();

    export function motionAllowed(actor: Native): boolean {
        return Boolean(actor?.mapped) && !actor.is_finalized?.() && St.Settings.get().animations_enabled !== false;
    }
    /** Ends any motion and leaves the actor fully visible in its place. */
    export function settleMotion(actor: Native): void {
        if (!actor || actor.is_finalized?.()) return;
        actor.remove_all_transitions();
        entering.delete(actor);
        if (actor._ccMotionId) { actor.disconnect(actor._ccMotionId); actor._ccMotionId = 0; }
        actor.opacity = 255; actor.translation_x = 0;
    }
    function run(actor: Native, params: Record<string, number>, done?: () => void): void {
        // A closed popup can stop the frame clock mid-way; never keep a page half-transparent.
        actor._ccMotionId = actor.connect('notify::mapped', () => { if (!actor.mapped) settleMotion(actor); });
        actor.ease({ ...params, mode: Clutter.AnimationMode.EASE_OUT_QUAD, onComplete: () => {
            if (actor._ccMotionId) { actor.disconnect(actor._ccMotionId); actor._ccMotionId = 0; }
            done?.();
        } });
    }
    /** direction > 0: forward, the page comes from the trailing side; < 0: back. */
    export function enterPage(actor: Native, direction: number): void {
        settleMotion(actor);
        if (!motionAllowed(actor)) return;
        const rtl = actor.get_direction?.() === St.TextDirection.RTL;
        entering.add(actor);
        actor.opacity = 0;
        actor.translation_x = (direction < 0 ? -1 : 1) * (rtl ? -1 : 1) * PAGE_SHIFT * (global.ui_scale || 1);
        run(actor, { opacity: 255, translation_x: 0, duration: PAGE_TIME }, () => entering.delete(actor));
    }
    /** Fades an actor in. `gate` decides whether motion is allowed (an actor just added may not be mapped yet). */
    export function fadeIn(actor: Native, gate: Native = actor): void {
        settleMotion(actor);
        if (!motionAllowed(gate) || withinEnteringPage(gate)) return;
        actor.opacity = 0;
        run(actor, { opacity: 255, duration: FADE_TIME });
    }
    function withinEnteringPage(actor: Native): boolean {
        for (let current = actor; current; current = current.get_parent?.()) if (entering.has(current)) return true;
        return false;
    }
    /** Gently dims and restores an icon while something is in progress (e.g. connecting). */
    export class Pulse {
        timeline: Native = null;
        private active = false;
        private ids: [Native, number][] = [];
        private settings = St.Settings.get();
        constructor(private actor: Native) {}
        set(active: boolean): void {
            if (active === this.active) return;
            this.active = active;
            if (active && !this.timeline) {
                this.timeline = new Clutter.Timeline({ duration: PULSE_TIME, repeat_count: -1 });
                this.ids = [[this.timeline, this.timeline.connect('new-frame', () => {
                    const phase = this.timeline.get_elapsed_time() / PULSE_TIME;
                    this.actor.opacity = Math.round(255 * (0.7 + 0.3 * Math.cos(2 * Math.PI * phase)));
                })], [this.actor, this.actor.connect('notify::mapped', () => this.sync())],
                [this.settings, this.settings.connect('notify::animations-enabled', () => this.sync())],
                [this.actor, this.actor.connect('destroy', () => this.destroy())]];
            }
            this.sync();
        }
        private sync(): void {
            if (!this.timeline) return;
            if (this.active && motionAllowed(this.actor)) {
                if (!this.timeline.is_playing()) { this.actor.remove_all_transitions(); this.timeline.start(); }
            } else {
                this.timeline.stop();
                if (!this.actor.is_finalized?.()) this.actor.opacity = 255;
            }
        }
        destroy(): void {
            this.timeline?.stop();
            for (const [object, id] of this.ids) object.disconnect(id);
            this.ids = []; this.timeline = null; this.active = false;
        }
    }
}
