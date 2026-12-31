export const launch = 0.199;
export const gravity = 9.81;
export const flight = 1.24;
export const onTarget = 0.85;
export function charge(t) {
  const phase = Math.round(t * 1000) % 2100;
  // Keep the original trajectory and green interval. Only the top of
  // the gauge changes, with 100% reserved for [1000, 1100) ms.
  if (phase >= 1000 && phase < 1100) return 1;
  const ramp = Math.min(phase, 2100 - phase);
  const greenStart = 950 * onTarget;
  if (ramp < greenStart) return ramp / 950;
  return onTarget + (0.99 - onTarget) * (ramp - greenStart) / (1000 - greenStart);
}
export function shotTime(power) {
  return flight / (0.45 + 0.55 * Math.min(1, power / onTarget));
}
// Fixed launch angle for the selected window. A slower ball drops farther.
export function height(y, t, duration) {
  const f = t / duration;
  return (
    launch +
    (y - launch + (gravity * flight * flight) / 2) * f -
    (gravity * t * t) / 2
  );
}
