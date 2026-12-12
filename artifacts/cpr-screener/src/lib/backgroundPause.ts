/**
 * Screener background-refresh pause switch.
 *
 * The Screener stays mounted (just display:none) on every other page so scan
 * state and the Signals journal auto-save keep working. Its live-price /
 * breakout polling and 1-second countdown, however, re-render and recompute a
 * very large tree. While the user is on the Backtest page that work only makes
 * clicks and typing lag, so App flips this switch there and the polling hooks
 * skip their ticks. Nothing is torn down: polling resumes on its own timers,
 * and App asks for an immediate live-price refresh when the switch turns off.
 */
let paused = false;

export function setBackgroundRefreshPaused(value: boolean): void {
  paused = value;
}

export function isBackgroundRefreshPaused(): boolean {
  return paused;
}
