import * as T from "three";
import grassTile from "./grass.webp";
import roofTile from "./roof.webp";
import {
  Controller,
  CROSS,
  CIRCLE,
  SQUARE,
  TRIANGLE,
  R2,
  OPTIONS,
} from "./gamepad.js";
import {
  makeWorld,
  paneCenter,
  hitIndex,
  distance,
  layout,
  columns,
  rows,
  bottom,
  top,
  row,
} from "./world.js";
import {
  flight,
  charge,
  shotTime,
  height,
  launch,
  onTarget,
} from "./physics.js";
import {
  BALLS_PER_ROUND,
  STREAK_STEP,
  PANE_POINTS,
  GOLD_PANES,
  readRecord,
  finishRound,
  resultMessage,
} from "./record.js";

const $ = (s) => document.querySelector(s);
const view = $("#view"),
  dialog = $("dialog"),
  target = $("#reticle"),
  tip = $("#tip"),
  feedback = $("#feedback"),
  gauge = $(".meter");
const touch = matchMedia("(pointer:coarse)").matches;
const clamp = T.MathUtils.clamp;
let audio,
  muted = false;
function sound(type) {
  if (muted || !audio || audio.state === "suspended") return;
  const rate = audio.sampleRate,
    len = type === 1 ? 0.71 : 0.21;
  const buffer = audio.createBuffer(1, Math.floor(rate * len), rate),
    arr = buffer.getChannelData(0);
  for (let i = 0; i < arr.length; i++) {
    const t = i / rate,
      n = Math.random() * 2 - 1;
    if (type === 1) arr[i] = n * 0.59 * Math.exp(-t * 18);
    else if (type === 0)
      arr[i] =
        (0.6 * Math.sin(5700 * t) + 0.47 * n) * Math.exp(-t * 48) +
        0.09 * n * Math.sin(t * 15) * Math.exp(-t * 14);
    else arr[i] = (0.4 * Math.sin(650 * t) + 0.2 * n) * Math.exp(-t * 26);
  }
  if (type === 1)
    for (let k = 0; k < 23; k++) {
      const start = Math.floor(Math.random() ** 2 * 0.42 * rate),
        f = 9000 + Math.random() * 35000;
      for (let i = start; i < arr.length; i++) {
        const t = (i - start) / rate;
        arr[i] += 0.087 * Math.sin(f * t) * Math.exp(-t * 25);
      }
    }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}
function unlock() {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
}
function toggle() {
  muted = !muted;
  $("#audio use").setAttribute("href", muted ? "#mute" : "#sound");
  $("#audio").ariaLabel = muted ? "Activer le son" : "Couper le son";
  unlock();
}
function start([grass, concrete]) {
  const {
    scene,
    camera,
    renderer,
    ball,
    club,
    clubShadow,
    ballShadow,
    resize,
    updatePanes,
    roof,
  } = makeWorld(view, PANE_POINTS, grass, concrete);
  const aim = new T.Vector2(),
    origin = new T.Vector3(0, 1.35, 3.3),
    point = new T.Vector3();
  // These small groups move every frame. Avoid stale culling bounds and
  // upload one contiguous set of transforms per effect.
  function effect(geometry, material, count) {
    const batch = new T.InstancedMesh(geometry, material, count);
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(batch);
    return batch;
  }
  const matrix = new T.Matrix4();
  const sphere = new T.SphereGeometry(1, 12, 8);
  const dots = effect(sphere, new T.MeshBasicMaterial(), 32);
  const trailGeo = sphere.clone();
  const fade = new T.InstancedBufferAttribute(new Float32Array(32 * 4), 4);
  for (let i = 0; i < fade.count; i++)
    fade.setXYZW(i, 1, 1, 1, 0.36 * (1 - i / fade.count));
  trailGeo.setAttribute("color", fade);
  const trail = effect(trailGeo, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false,
  }), fade.count);
  const shards = [];
  const tri = new T.BufferGeometry();
  tri.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [-0.5, -0.4, 0, 0.5, -0.5, 0, 0.18, 0.67, 0],
      3,
    ),
  );
  const colors = [0xfff9d4, 0x68d4db, 0xdafbff, 0x9ec9da, 0xffbd36].map(
    (color) => new T.Color(color),
  );
  const glassBits = effect(tri, new T.MeshBasicMaterial({ side: T.DoubleSide }), 96);
  for (let i = 0; i < glassBits.count; i++) {
    shards.push({ m: new T.Object3D(), v: new T.Vector3(), spin: Math.random() * 17 - 8 });
  }
  function updateShards(dt) {
    if (!glassBits.visible) return;
    shards.forEach(({ m, v, spin }, i) => {
      v.y -= 13 * dt;
      m.position.addScaledVector(v, dt);
      m.rotation.x += dt * spin;
      m.rotation.y += dt * 5;
      m.updateMatrix();
      glassBits.setMatrixAt(i, m.matrix);
    });
    glassBits.instanceMatrix.needsUpdate = true;
  }
  const READY = 0,
    CHARGE = 1,
    SWING = 2,
    AIR = 3,
    HIT = 4;
  let state,
    score,
    balls,
    broken,
    stars,
    streak,
    time,
    power,
    duration,
    pointer,
    record = readRecord(),
    shots,
    dirty = true;
  const pad = new Controller();
  let usingPad = false;
  function showControls(usePad) {
    usingPad = usePad;
    $("#hint use").setAttribute("href", usePad ? "#controller" : "#mouse");
    if (state === CHARGE) {
      tip.textContent = usePad
        ? "Relâche dans le vert · ○ Annuler"
        : "Relâche dans le vert · Or ×2";
    } else {
      tip.textContent = usePad
        ? "Stick pour viser · R2 ou ✕ pour tirer"
        : touch
          ? "Glisse pour viser une vitre"
          : "Vise une vitre · Maintiens le clic";
    }
    if (dialog.open) $("#padMenu").hidden = !usePad;
  }
  function stateTo(next) {
    state = next;
    time = 0;
    const aiming = state <= CHARGE;
    trail.visible = state === AIR;
    target.hidden = gauge.hidden = !aiming;
    dots.visible = aiming;
    $("#hint").style.visibility = aiming ? "visible" : "hidden";
    showControls(usingPad);
    view.style.cursor = aiming ? "none" : "default";
  }
  function meter(v) {
    power = v;
    const bonus = v === 1;
    gauge.classList.toggle("perfect", bonus);
    $("#percent").textContent = Math.floor(100 * v) + " %";
    // The last segment is a dedicated gold target, reached only at 100%.
    const pos = bonus ? 97 : v * 94;
    $("#fill").style.width = pos + "%";
    $("#needle").style.left = "calc(" + pos + "% - 2px)";
  }
  function hud() {
    $("#score").textContent = String(score).padStart(5, "0");
    $("#balls").textContent = String(balls).padStart(2, "0");
    const ghost = $("#ghost");
    if (!record.shots || !shots.length) {
      ghost.textContent = record.best ? `Record · ${record.best} pts` : "";
      return;
    }
    const delta = score - record.shots[shots.length - 1];
    ghost.textContent = delta === 0
      ? "À égalité avec ton record"
      : `${Math.abs(delta)} pts ${delta > 0 ? "d’avance" : "de retard"} sur ton record`;
  }
  function home() {
    camera.position.copy(origin);
    camera.rotation.set(-0.034, 0, 0);
    camera.updateMatrixWorld();
  }
  function ready() {
    pointer = null;
    home();
    ball.visible = ballShadow.visible = roof.visible = true;
    ball.position.set(0, launch, 0);
    ball.rotation.x = 0;
    club.position.set(0.34, 0.14, 0.044);
    club.rotation.set(0, 0, 0);
    clubShadow.visible = true;
    glassBits.visible = false;
    feedback.textContent = "";
    meter(0);
    stateTo(READY);
    preview();
  }
  function reset() {
    balls = BALLS_PER_ROUND;
    $("#ballTotal").textContent = " / " + BALLS_PER_ROUND;
    score = streak = 0;
    shots = [];
    broken = new Set();
    stars = new Set(GOLD_PANES);
    aim.set(...paneCenter(24));
    updatePanes(broken, stars);
    hud();
    ready();
  }
  function preview() {
    dirty = true;
    const pane = hitIndex(aim.x, aim.y);
    target.classList.toggle("on-glass", pane !== -1 && !broken.has(pane));
    point.set(aim.x, aim.y, -distance).project(camera);
    const targetX = ((point.x + 1) * innerWidth) / 2;
    const targetY = ((1 - point.y) * innerHeight) / 2;
    target.style.left = targetX + "px";
    target.style.top = targetY + "px";
    const dt = state === READY ? flight : shotTime(power);
    // Space the guide dots in screen space, even very close to the camera.
    const count = clamp(
      Math.round(((0.635 + point.y) * innerHeight) / 36),
      8,
      32,
    );
    dots.count = 0;
    for (let i = 0; i < count; i++) {
      const k = 0.09 + (0.91 * i) / count,
        f = (k * origin.z) / (origin.z + distance * (1 - k));
      const x = aim.x * f, y = height(aim.y, f * dt, dt), z = -distance * f;
      point.set(x, y, z).project(camera);
      const dx = ((point.x + 1) * innerWidth) / 2 - targetX;
      const dy = ((1 - point.y) * innerHeight) / 2 - targetY;
      if (dx * dx + dy * dy <= 570) continue;
      const r = (0.0037 - 0.0019 * k) * (origin.z + distance * f);
      dots.setMatrixAt(dots.count++, matrix.makeScale(r, r, r).setPosition(x, y, z));
    }
    dots.instanceMatrix.needsUpdate = true;
  }
  function aimAt(e) {
    if (usingPad) showControls(false);
    const y = e.clientY - (e.pointerType === "touch" ? 55 : 0);
    point
      .set((e.clientX / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.4)
      .unproject(camera)
      .sub(origin);
    point.multiplyScalar((-distance - origin.z) / point.z).add(origin);
    aim.set(
      clamp(
        point.x,
        -layout.halfWidth - layout.step * 0.6,
        layout.halfWidth + layout.step * 0.6,
      ),
      clamp(point.y, bottom - 1, top + 2),
    );
    preview();
  }
  function begin(id) {
    unlock();
    pointer = id;
    stateTo(CHARGE);
    meter(0);
  }
  function release() {
    pointer = null;
    duration = shotTime(power);
    stateTo(SWING);
  }
  view.onpointerdown = (e) => {
    if (e.button !== 0 || state !== READY || dialog.open) return;
    view.setPointerCapture(e.pointerId);
    aimAt(e);
    begin(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (dialog.open) return;
    if (
      (state === READY && e.pointerType !== "touch") ||
      (state === CHARGE && pointer === e.pointerId)
    )
      aimAt(e);
  };
  view.onpointerup = (e) => {
    if (state === CHARGE && e.pointerId === pointer) release();
  };
  function cancel() {
    if (state === CHARGE) {
      pointer = null;
      ready();
    }
  }
  view.onpointercancel = cancel;
  function disconnect() {
    pad.reset();
    if (pointer === "pad") cancel();
    if (usingPad) showControls(false);
  }
  window.addEventListener("gamepaddisconnected", (e) => {
    if (pad.index === e.gamepad.index) disconnect();
  });
  window.addEventListener("blur", () => {
    cancel();
    disconnect();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancel();
      disconnect();
    }
  });
  function pollController(dt) {
    if (document.hidden || !document.hasFocus()) return;
    const connecting = pad.index === -1;
    if (!pad.read(dt)) {
      if (!connecting) disconnect();
      return;
    }
    // A held shot belongs to the device that started it.
    if (state === CHARGE && pointer !== "pad") return;
    const moving = pad.stepX || pad.stepY || pad.x || pad.y;
    if (!usingPad && (connecting || moving || pad.pressed)) showControls(true);
    if (dialog.open) {
      if (pad.stepY) dialog.scrollTop += pad.stepY * 90;
      if (pad.tapped(CROSS)) $("#action").click();
      else if (!$("#close").hidden) {
        if (pad.tapped(TRIANGLE)) {
          dialog.close();
          reset();
        } else if (pad.tapped(CIRCLE) || pad.tapped(OPTIONS)) dialog.close();
      }
      return;
    }
    if (pad.tapped(OPTIONS)) {
      popup(false);
      return;
    }
    if (pad.tapped(SQUARE)) toggle();
    if (state > CHARGE) return;
    if (pad.tapped(CIRCLE)) {
      cancel();
      return;
    }
    if (moving) {
      if (pad.stepX || pad.stepY) {
        const col = clamp(
          Math.floor(aim.x / layout.step + columns / 2) + pad.stepX,
          0,
          columns - 1,
        );
        const line = clamp(
          Math.floor((top - aim.y) / row) + pad.stepY,
          0,
          rows - 1,
        );
        aim.set(...paneCenter(line * columns + col));
      } else {
        const speed = state === CHARGE ? 2.4 : 4.5;
        aim.x = clamp(
          aim.x + pad.x * speed * layout.step * dt,
          -layout.halfWidth,
          layout.halfWidth,
        );
        aim.y = clamp(aim.y - pad.y * speed * row * dt, bottom, top);
      }
      if (state === READY) preview();
    }
    if (state === READY && (pad.tapped(CROSS) || pad.tapped(R2))) begin("pad");
    else if (state === CHARGE && !pad.down(CROSS) && !pad.down(R2)) release();
  }
  function help() {
    const keyboard = `<p><b>Clavier</b> · Flèches pour viser, espace pour charger et tirer. R recommence, M règle le son et F bascule en plein écran.</p>`;
    const controller = `<p><b>Manette PS4</b> · Vise avec le stick gauche ou change de vitre avec la croix. Maintiens R2 ou ✕ pour charger. ○ annule, □ règle le son et OPTIONS ouvre l’aide.</p>`;
    const aimTip = usingPad ? "Vise avec le stick gauche." : touch
      ? "Glisse le doigt pour viser." : "Vise une vitre numérotée.";
    const holdTip = usingPad ? "Maintiens R2 ou ✕." : touch
      ? "Maintiens pour charger." : "Maintiens le clic ou la touche Espace.";
    return `<p class="goal">${BALLS_PER_ROUND} balles · ${columns * rows} vitres</p>
      <ol class="steps">
        <li>${aimTip}</li>
        <li>${holdTip}</li>
        <li><span>Relâche <b>dans le vert</b>.</span></li>
      </ol>
      <div class="points">
        <p>Vitre · ${PANE_POINTS.regular} points <span>★ ${PANE_POINTS.gold} points</span></p>
        <p>Chaque vitre brisée à la suite ajoute ${STREAK_STEP} points de plus.</p>
        <p><span>Or ×2</span> · À 100 %, double tes points, série comprise.</p>
      </div>
      <details ${usingPad ? "open" : ""}>
        <summary>Clavier et manette</summary>
        ${usingPad ? controller + keyboard : keyboard + controller}
      </details>`;
  }
  function popup(end) {
    cancel();
    const previousBest = record.best;
    if (end) record = finishRound(record, shots);
    $("h1").textContent = end ? score + " points" : "Comment jouer";
    $("section").innerHTML = end
      ? `<p>${broken.size} vitre${broken.size !== 1 ? "s" : ""} brisée${broken.size !== 1 ? "s" : ""} sur ${BALLS_PER_ROUND} tirs</p>
         <p id="result">${resultMessage(score, previousBest)}</p>
         ${record.best ? `<progress value="${score}" max="${record.best}" aria-label="Score par rapport au record"></progress>
         <small>Record · ${record.best} pts</small>` : ""}`
      : help();
    $("#padMenu").textContent = end
      ? "✕ Rejouer"
      : "✕ Reprendre · △ Recommencer";
    $("#padMenu").hidden = !usingPad;
    const started = shots.length > 0 || state > CHARGE;
    $("#action").textContent = end ? "Rejouer" : started ? "Reprendre" : "Jouer";
    $("#close").hidden = end;
    $("#close").style.display = end ? "none" : "grid";
    dialog.oncancel = (e) => {
      if (end) e.preventDefault();
    };
    $("#action").onclick = () => {
      dialog.close();
      if (end) reset();
    };
    dialog.showModal();
    $("#action").focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }
  $("#close").onclick = () => dialog.close();
  $("#reset").onclick = () => {
    reset();
    $("#reset").blur();
  };
  $("#info").onclick = () => {
    unlock();
    popup(false);
  };
  $("#audio").onclick = () => {
    toggle();
    $("#audio").blur();
  };
  const fullscreen = $("#fullscreen");
  let changingScreen = false,
    noticeTimeout;
  function syncFullscreen() {
    const active = Boolean(document.fullscreenElement);
    const label = active ? "Quitter le plein écran" : "Plein écran";
    fullscreen.hidden = !document.fullscreenEnabled && !active;
    fullscreen.title = label + " (F)";
    fullscreen.setAttribute("aria-label", label);
    fullscreen
      .querySelector("use")
      .setAttribute("href", active ? "#shrink" : "#expand");
  }
  async function toggleFullscreen() {
    if (changingScreen) return;
    changingScreen = true;
    const notice = $("#screenNotice");
    clearTimeout(noticeTimeout);
    notice.textContent = "";
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice.textContent = "Plein écran indisponible dans ce navigateur.";
      noticeTimeout = setTimeout(() => {
        notice.textContent = "";
      }, 3000);
    } finally {
      changingScreen = false;
    }
  }
  fullscreen.onclick = toggleFullscreen;
  document.addEventListener("fullscreenchange", syncFullscreen);
  syncFullscreen();
  window.onkeydown = (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      if (!e.repeat) toggleFullscreen();
      return;
    }
    if (dialog.open) return;
    if (state === CHARGE && pointer === "pad") return;
    if (usingPad && (e.code === "Space" || e.key.startsWith("Arrow")))
      showControls(false);
    if (e.code === "KeyR") reset();
    if (e.code === "KeyM" && !e.repeat) toggle();
    if (state > CHARGE) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat && state === READY) begin("key");
    }
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      aim.x = clamp(
        aim.x +
          layout.step *
            0.1 *
            ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
        -layout.halfWidth,
        layout.halfWidth,
      );
      aim.y = clamp(
        aim.y + row * 0.1 * ((e.key === "ArrowUp") - (e.key === "ArrowDown")),
        bottom,
        top,
      );
      preview();
    }
  };
  window.onkeyup = (e) => {
    if (e.code === "Space" && state === CHARGE && pointer === "key") release();
  };
  window.onresize = () => {
    const col = aim.x / layout.step;
    resize();
    updatePanes(broken, stars);
    aim.x = col * layout.step;
    if (state <= CHARGE) {
      home();
      preview();
    }
  };
  function impact() {
    stateTo(HIT);
    ball.visible = false;
    const i = hitIndex(ball.position.x, ball.position.y);
    const success = i !== -1 && !broken.has(i),
      special = stars.has(i);
    if (success) {
      broken.add(i);
      updatePanes(broken, stars);
      const base = special ? PANE_POINTS.gold : PANE_POINTS.regular;
      const bonus = power === 1;
      const points = (base + STREAK_STEP * streak) * (bonus ? 2 : 1);
      streak++;
      score += points;
      feedback.textContent =
        (bonus ? "PARFAIT ×2\n" : "") +
        (special ? "★ " : "") +
        "+" +
        points +
        (streak > 1 ? "  ·  SÉRIE " + streak : "");
      const [x, y] = paneCenter(i);
      shards.forEach(({ m, v }, j) => {
        glassBits.setColorAt(j, special && j % 2 ? colors[4] : colors[j % 4]);
        m.position.set(
          x + (Math.random() - 0.5) * layout.step * 0.85,
          y + row * 0.76 * (Math.random() - 0.5),
          -distance + 0.15,
        );
        m.scale.set(
          0.12 + Math.random() * 0.38,
          0.18 + Math.random() * 0.61,
          1,
        );
        v.set(
          2 * (m.position.x - ball.position.x),
          Math.random() * 8 - 2,
          Math.random() * 8,
        );
      });
      glassBits.instanceColor.needsUpdate = true;
      glassBits.visible = true;
      updateShards(0);
      sound(1);
    } else {
      streak = 0;
      feedback.textContent = i !== -1
        ? "DÉJÀ BRISÉE\nVISE UN NOMBRE"
        : power < onTarget && hitIndex(aim.x, aim.y) !== -1
          ? "TROP COURT !\nRELÂCHE DANS LE VERT"
          : "VISE LE CENTRE\nDE LA VITRE";
      sound(2);
    }
    shots.push(score);
    feedback.classList.toggle("perfect", success && power === 1);
    feedback.animate(
      [
        { opacity: 0, scale: 0.7 },
        { opacity: 1, scale: 1.08, offset: 0.21 },
        { scale: 1, opacity: 1, offset: 0.8 },
        { opacity: 0 },
      ],
      { duration: 1380, fill: "forwards" },
    );
    hud();
  }
  function follow(f) {
    const k = f * f * (3 - 2 * f);
    camera.position.set(
      aim.x * k * 0.8,
      1.35 +
        (Math.max(-11, height(aim.y, duration, duration)) - 1.35) * k * 0.86,
      3.3 - 34 * k,
    );
    camera.rotation.x = -0.034 * (1 - k);
  }
  function animate(dt) {
    time += dt;
    if (state === CHARGE) {
      meter(charge(time));
      preview();
      club.position.set(
        0.34 + power * 0.3,
        0.14 + power * 0.32,
        0.044 + power * 0.44,
      );
      club.rotation.z = power * 0.18;
    } else if (state === SWING) {
      const f = Math.min(1, time / 0.145);
      club.position.lerpVectors(
        point.set(
          0.34 + power * 0.3,
          0.14 + power * 0.32,
          0.044 + power * 0.44,
        ),
        originSwing,
        f * f,
      );
      club.rotation.z = power * 0.18 * (1 - f);
      if (f === 1) {
        stateTo(AIR);
        balls--;
        hud();
        sound(0);
        ballShadow.visible = clubShadow.visible = false;
      }
    } else if (state === AIR) {
      const t = Math.min(duration, time * 1.11),
        f = t / duration;
      ball.position.set(aim.x * f, height(aim.y, t, duration), -distance * f);
      ball.rotation.x -= dt * 16;
      for (let i = 0; i < trail.count; i++) {
        const u = Math.max(0, f - 0.005 * (i + 1));
        const r = 0.078 * (1 - i / 35);
        matrix.makeScale(r, r, r).setPosition(
          aim.x * u, height(aim.y, u * duration, duration), -distance * u,
        );
        trail.setMatrixAt(i, matrix);
      }
      trail.instanceMatrix.needsUpdate = true;
      club.position.set(-time * 5, 0.15 + time * 3, 0.22 - time * 8);
      follow(f);
      roof.visible = f < 0.16;
      if (f >= 1) impact();
    } else if (state === HIT) {
      updateShards(dt);
      if (time > 1.03 && balls) {
        const f = clamp(1 - (time - 1.03) / 0.49, 0, 1);
        follow(f);
        roof.visible = f < 0.4;
        if (!f) ready();
      } else if (time > 1.43 && !balls) {
        popup(true);
      }
    }
  }
  const originSwing = new T.Vector3(0, 0.15, 0.224);
  reset();
  let prev = performance.now(), firstFrame = true;
  function loop(now) {
    const elapsed = Math.max(0, (now - prev) / 1000);
    const dt = Math.min(elapsed, 0.06);
    if (!firstFrame) pollController(dt);
    if (!dialog.open && (state !== READY || dirty)) {
      dirty = false;
      // Dropped frames must not stretch the 100 ms bonus window.
      if (state !== READY) animate(state === CHARGE ? elapsed : dt);
      renderer.render(scene, camera);
      if (firstFrame) {
        document.body.classList.remove("loading");
        firstFrame = false;
      }
    }
    prev = now;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
async function decodeTile(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
Promise.all([
  decodeTile(grassTile),
  decodeTile(roofTile),
  document.fonts.load("325px Script"),
  document.fonts.load("152px Digit"),
]).then(start).catch((error) => {
  console.error(error);
  const notice = $("#screenNotice");
  notice.style.visibility = "visible";
  notice.textContent = "Impossible de charger le jeu. Vérifie que WebGL 2 est activé puis recharge la page.";
});
