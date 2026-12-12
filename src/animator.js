/** Easing functions operating on a normalized time `t` in [0, 1]. */
export const linear = (t) => t;
export const easeInQuad = (t) => t * t;
export const easeOutQuad = (t) => 1 - (1 - t) ** 2;
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/**
 * Minimal tween runner plus a home for short-lived visual effects (debris, sparks…).
 * Tweens can be grouped by `owner` so that starting a new animation on an object
 * cleanly cancels the one it was already running.
 */
export class Animator {
  constructor() {
    this.tweens = [];
    this.effects = [];
  }

  tween({ owner = null, delay = 0, duration = 0, ease = easeOutCubic, onUpdate, onComplete, onCancel }) {
    const tween = { owner, delay, duration: Math.max(duration, 0), ease, onUpdate, onComplete, onCancel, elapsed: 0, finished: false };
    this.tweens.push(tween);
    return tween;
  }

  /** Runs `fn` after `seconds`. */
  later(seconds, fn, owner = null) {
    return this.tween({ owner, delay: seconds, duration: 0, onComplete: fn });
  }

  cancel(owner) {
    this.tweens = this.tweens.filter((tween) => {
      if (tween.owner !== owner) return true;
      tween.finished = true;
      tween.onCancel?.();
      return false;
    });
  }

  addEffect(effect) {
    this.effects.push(effect);
    return effect;
  }

  update(dt) {
    for (const tween of [...this.tweens]) {
      if (tween.finished) continue;
      if (tween.delay > 0) {
        tween.delay -= dt;
        if (tween.delay > 0) continue;
      }
      tween.elapsed += dt;
      const t = tween.duration > 0 ? Math.min(1, tween.elapsed / tween.duration) : 1;
      tween.onUpdate?.(tween.ease(t), t);
      if (t >= 1) {
        tween.finished = true;
        const i = this.tweens.indexOf(tween);
        if (i >= 0) this.tweens.splice(i, 1);
        tween.onComplete?.();
      }
    }
    for (const effect of this.effects) effect.update(dt);
    this.effects = this.effects.filter((effect) => !effect.done);
  }

  clear() {
    for (const tween of this.tweens) tween.finished = true;
    this.tweens = [];
    for (const effect of this.effects) effect.dispose();
    this.effects = [];
  }
}
