// W3C standard layout, labelled for DualShock 4.
// https://www.w3.org/TR/gamepad/#remapping
export const CROSS = 0,
  CIRCLE = 1,
  SQUARE = 2,
  TRIANGLE = 3,
  R2 = 7,
  OPTIONS = 9;
const DEAD_ZONE = 0.17;

export class Controller {
  index = -1;
  id = "";
  held = 0;
  pressed = 0;
  repeat = 0;
  blocked = false;
  x = 0;
  y = 0;
  stepX = 0;
  stepY = 0;

  down(button) {
    return Boolean(this.held & (1 << button));
  }
  tapped(button) {
    return Boolean(this.pressed & (1 << button));
  }
  reset() {
    this.index = -1;
    this.held = this.pressed = this.repeat = 0;
    this.blocked = true;
  }
  read(dt) {
    let pads;
    try {
      pads = navigator.getGamepads?.();
    } catch {
      // Some embedded pages deny access via Permissions Policy.
      return false;
    }
    const pad =
      this.index === -1
        ? pads?.find((p) => p?.connected && p.mapping === "standard")
        : pads?.[this.index];
    if (
      !pad?.connected ||
      pad.mapping !== "standard" ||
      (this.index !== -1 && pad.id !== this.id)
    )
      return false;
    this.index = pad.index;
    this.id = pad.id;
    let buttons = 0;
    for (let i = 0; i < 16; i++) {
      const button = pad.buttons[i];
      if (!button) continue;
      // Separate press and release thresholds prevent a noisy trigger firing twice.
      if (
        button.pressed ||
        (i === R2 && button.value > (this.down(R2) ? 0.12 : 0.4))
      )
        buttons |= 1 << i;
    }
    if (this.blocked && !buttons) this.blocked = false;
    this.pressed = this.blocked ? 0 : buttons & ~this.held;
    this.held = buttons;
    const x = pad.axes[0] || 0,
      y = pad.axes[1] || 0;
    const length = Math.hypot(x, y);
    const strength = (Math.min(length, 1) - DEAD_ZONE) / (1 - DEAD_ZONE);
    const scale =
      length > DEAD_ZONE && !this.blocked ? strength ** 1.6 / length : 0;
    this.x = x * scale;
    this.y = y * scale;

    this.stepX = this.stepY = 0;
    if (!this.blocked && buttons & 0xf000) {
      this.repeat -= dt;
      const first = this.pressed & 0xf000;
      if (first || this.repeat <= 0) {
        this.stepX = Number(this.down(15)) - Number(this.down(14));
        this.stepY = Number(this.down(13)) - Number(this.down(12));
        this.repeat = first ? 0.38 : 0.16;
      }
    }
    return true;
  }
}
