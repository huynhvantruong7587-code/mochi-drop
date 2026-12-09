"use strict";

const width = 9;
const height = 16;
const fallInterval = 865;
const lockDelay = 360;
const lineRow = 6;
const restTop = 11;
const sinkDuration = 220;
const riseDuration = 200;
const shapes = [
  { color: "vanilla", matrix: ["110", "100", "000"] },
  { color: "berry", matrix: ["100", "111", "000"] },
  { color: "peach", matrix: ["001", "111", "000"] },
  { color: "mint-tile", matrix: ["110", "011", "000"] },
  { color: "honey-tile", matrix: ["11", "11"] },
  { color: "rose", matrix: ["010", "111", "000"] },
  { color: "blue", matrix: ["0000", "1111", "0000", "0000"] },
].map(({ color, matrix }) => ({ color, matrix: matrix.map(row => Array.from(row, Number)) }));

const byId = id => document.getElementById(id);
const board = byId("board");
const preview = byId("next");
const overlay = byId("overlay");
const start = byId("start");
const again = byId("again");
const pause = byId("pause");
const soundToggle = byId("sound");
const bonus = byId("bonus");
const mascot = document.querySelector(".mascot");
const moveButtons = [...document.querySelectorAll("[data-move]")];

const sound = (() => {
  const musicNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46, 523.25, 659.25, 784, 1046.5, 880, 698.46, 659.25, 587.33];
  let ctx = null;
  let sfxGain = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = 0;
  let musicStep = 0;
  let musicOn = false;

  try { muted = localStorage.getItem("mochi-muted") === "1"; } catch {}

  function ensure() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.32;
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.055;
      musicGain.connect(master);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function beep(freq, duration, type, volume, when = 0, bend = 0) {
    if (muted || !ensure()) return;
    const startAt = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, startAt);
    if (bend) oscillator.frequency.linearRampToValueAtTime(Math.max(40, freq + bend), startAt + duration);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(volume, startAt + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope);
    envelope.connect(sfxGain);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.03);
  }

  function syncToggle() {
    soundToggle.setAttribute("aria-pressed", muted ? "true" : "false");
    soundToggle.setAttribute("aria-label", muted ? "开启声音" : "静音");
    soundToggle.title = muted ? "开启声音" : "静音";
    soundToggle.firstElementChild.textContent = muted ? "✕" : "♪";
  }

  function setMuted(value) {
    muted = value;
    try { localStorage.setItem("mochi-muted", muted ? "1" : "0"); } catch {}
    syncToggle();
    if (muted) stopMusic();
    else syncMusic();
  }

  function move() { beep(620, 0.05, "triangle", 0.18); }
  function rotate() { beep(760, 0.06, "triangle", 0.16); beep(980, 0.07, "sine", 0.12, 0.03); }
  function soft() { beep(420, 0.04, "square", 0.08); }
  function drop() { beep(280, 0.09, "triangle", 0.2, 0, -90); beep(180, 0.12, "sine", 0.14, 0.02, -40); }
  function lock() { beep(240, 0.05, "triangle", 0.1); }
  function clear(count = 1) {
    const base = [523.25, 659.25, 783.99, 1046.5];
    for (let index = 0; index < Math.min(count + 1, base.length); index++) {
      beep(base[index], 0.14, "sine", 0.2, index * 0.05);
    }
  }
  function sink() { beep(360, 0.22, "sine", 0.16, 0, -160); beep(220, 0.24, "triangle", 0.1, 0.04, -80); }
  function rise() { beep(440, 0.12, "sine", 0.12, 0, 120); beep(660, 0.14, "triangle", 0.1, 0.05); }
  function ui() { beep(700, 0.05, "sine", 0.12); }
  function startCue() { beep(523.25, 0.08, "sine", 0.14); beep(659.25, 0.1, "sine", 0.14, 0.07); beep(783.99, 0.14, "triangle", 0.16, 0.14); }

  function playMusicStep() {
    if (!musicOn || muted || !ensure()) return;
    const note = musicNotes[musicStep % musicNotes.length];
    const startAt = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = musicStep % 4 === 0 ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(note, startAt);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(0.9, startAt + 0.03);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.55);
    oscillator.connect(envelope);
    envelope.connect(musicGain);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.6);
    musicStep++;
  }

  function startMusic() {
    ensure();
    if (muted || !ctx || musicOn) return;
    musicOn = true;
    musicTimer = 0;
  }

  function stopMusic() {
    musicOn = false;
    musicTimer = 0;
  }

  function tickMusic(elapsed) {
    if (!musicOn || muted) return;
    musicTimer += elapsed;
    if (musicTimer >= 480) {
      musicTimer -= 480;
      playMusicStep();
    }
  }

  syncToggle();
  return {
    ensure, setMuted, isMuted: () => muted, syncToggle,
    move, rotate, soft, drop, lock, clear, sink, rise, ui, startCue,
    startMusic, stopMusic, tickMusic,
  };
})();

function createCells(container, count) {
  return Array.from({ length: count }, () => {
    const cell = document.createElement("div");
    cell.className = "cell";
    container.append(cell);
    return cell;
  });
}

function emptyRow() {
  return Array(width).fill(null);
}

function occupied(matrix) {
  return matrix.flatMap((row, y) => row.flatMap((filled, x) => filled ? [{ x, y }] : []));
}

function rotated(matrix) {
  return matrix[0].map((_, x) => matrix.map(row => row[x]).reverse());
}

const cells = createCells(board, width * height);
const nextCells = createCells(preview, 15);
const ceilingMark = document.createElement("div");
ceilingMark.className = "danger-line";
ceilingMark.setAttribute("aria-hidden", "true");
board.append(ceilingMark);
const held = new Map();
let grid = Array.from({ length: height }, emptyRow);
let submergedRows = [];
let mode = "ready";
let active = null;
let next = shapes[0];
let bag = [];
let score = 0;
let combo = 0;
let best = 0;
let falling = 0;
let grounded = 0;
let resets = 0;
let clearing = [];
let clearTime = 0;
let sinking = false;
let sinkDrop = 0;
let sinkTime = 0;
let riseTime = 0;
let recovering = false;
let lastFrame = performance.now();

try { best = Number(localStorage.getItem("mochi-best")) || 0; } catch {}

function drawNext() {
  const points = occupied(next.matrix);
  const minX = Math.min(...points.map(point => point.x));
  const maxX = Math.max(...points.map(point => point.x));
  const minY = Math.min(...points.map(point => point.y));
  const maxY = Math.max(...points.map(point => point.y));
  const left = Math.floor((4 - maxX + minX) / 2);
  const top = Math.floor((2 - maxY + minY) / 2);
  for (const cell of nextCells) cell.className = "cell";
  for (const { x, y } of points) {
    nextCells[(y - minY + top) * 5 + x - minX + left].className = `cell tile ${next.color}`;
  }
}

function highestOccupiedRow() {
  for (let y = 0; y < height; y++) {
    if (grid[y].some(Boolean)) return y;
  }
  return null;
}

function stackTooHigh() {
  const top = highestOccupiedRow();
  return top !== null && top <= lineRow;
}

function announce(text) {
  bonus.textContent = text;
  bonus.classList.remove("pop");
  mascot.classList.remove("celebrate");
  void bonus.offsetWidth;
  bonus.classList.add("pop");
  mascot.classList.add("celebrate");
}

function syncMusic() {
  if (mode === "playing" && !sound.isMuted()) sound.startMusic();
  else sound.stopMusic();
}

function draw() {
  grid.forEach((row, y) => row.forEach((color, x) => {
    const clearClass = clearing.includes(y) ? " clearing" : "";
    let effect = "";
    if (sinking && color) effect = " dip";
    else if (riseTime > 0 && color) effect = " rising";
    cells[y * width + x].className = color ? `cell tile ${color}${clearClass}${effect}` : "cell";
  }));
  if (!active) return;
  const points = occupied(active.matrix);
  if (!sinking) {
    const dropY = landingY();
    if (dropY !== active.y) {
      for (const { x, y } of points) {
        if (dropY + y >= 0) cells[(dropY + y) * width + active.x + x].className = "cell ghost";
      }
    }
  }
  for (const { x, y } of points) {
    if (active.y + y >= 0) cells[(active.y + y) * width + active.x + x].className = `cell tile ${active.color}`;
  }
}

function drawScore() {
  byId("score").textContent = score;
  if (score > best) {
    best = score;
    try { localStorage.setItem("mochi-best", String(best)); } catch {}
  }
}

function takeShape() {
  if (!bag.length) {
    bag = [...shapes];
    for (let index = bag.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [bag[index], bag[other]] = [bag[other], bag[index]];
    }
  }
  return bag.pop();
}

function fits(matrix, left, top) {
  return occupied(matrix).every(({ x, y }) => {
    const col = left + x;
    const row = top + y;
    return col >= 0 && col < width && row < height && (row < 0 || !grid[row][col]);
  });
}

function landingY() {
  let row = active.y;
  while (fits(active.matrix, active.x, row + 1)) row++;
  return row;
}

function spawn() {
  const piece = next;
  active = { ...piece, x: Math.floor((width - piece.matrix.length) / 2), y: 0 };
  next = takeShape();
  falling = grounded = resets = 0;
  drawNext();
  if (!fits(active.matrix, active.x, active.y)) {
    active = null;
    if (!recovering && highestOccupiedRow() !== null) {
      recovering = true;
      beginSink();
      recovering = false;
      return;
    }
  }
  draw();
}

function planSink() {
  const top = highestOccupiedRow();
  if (top === null) return null;
  let drop = Math.max(1, restTop - top);
  if (top + drop <= lineRow) drop = lineRow - top + 1;
  return drop;
}

function beginSink() {
  if (sinking) return;
  const drop = planSink();
  if (drop === null) {
    if (!active) spawn();
    return;
  }
  sinkDrop = drop;
  sinking = true;
  sinkTime = sinkDuration;
  board.style.setProperty("--sink-rows", String(drop));
  sound.sink();
  draw();
}

function finishSink() {
  // Store the rows deepest first, with the next row to return at the end.
  submergedRows.push(...grid.splice(height - sinkDrop).reverse());
  grid.unshift(...Array.from({ length: sinkDrop }, emptyRow));
  sinking = false;
  sinkDrop = 0;
  board.style.removeProperty("--sink-rows");
  announce("整堆下沉 · 底部暂存");
  if (active && !fits(active.matrix, active.x, active.y)) active = null;
  if (active) draw();
  else spawn();
}

function returnSubmergedRows(clearedCount) {
  const count = Math.min(clearedCount, submergedRows.length);
  if (count === 0) return false;
  // Line clears already added at least this many empty rows at the top.
  grid.splice(0, count);
  grid.push(...submergedRows.splice(-count).reverse());
  board.style.setProperty("--rise-rows", String(count));
  riseTime = riseDuration;
  sound.rise();
  draw();
  return true;
}

function clearHeld() {
  for (const [id, { button }] of held) {
    release(id);
    if (button?.hasPointerCapture(id)) button.releasePointerCapture(id);
  }
}

function setMode(value) {
  mode = value;
  const playing = value === "playing";
  overlay.hidden = playing;
  pause.disabled = !playing && value !== "paused";
  pause.setAttribute("aria-label", playing ? "暂停" : "继续");
  pause.title = playing ? "暂停" : "继续";
  pause.firstElementChild.textContent = value === "paused" ? "▶" : "Ⅱ";
  for (const button of moveButtons) button.disabled = !playing;
  clearHeld();
  syncMusic();
  if (playing) {
    lastFrame = performance.now();
    document.activeElement?.blur();
    return;
  }

  const messages = {
    ready: ["准备好了吗？", "堆到粉线会整堆下沉。之后每消一行，底下的麻薯就会上来一行。", "开始游戏"],
    paused: ["歇一小会儿", "回来继续排你的麻薯。", "继续游戏"],
    over: ["这局结束啦", `得分 ${score} · 最高 ${best}`, "再玩一局"],
  };
  const [heading, detail, label] = messages[value];
  byId("heading").textContent = heading;
  byId("detail").textContent = detail;
  start.textContent = label;
  again.hidden = value !== "paused";
  if (value !== "ready") start.focus({ preventScroll: true });
}

function newGame() {
  grid = Array.from({ length: height }, emptyRow);
  submergedRows = [];
  bag = [];
  next = takeShape();
  score = combo = 0;
  clearing = [];
  clearTime = 0;
  sinking = false;
  sinkDrop = 0;
  sinkTime = 0;
  riseTime = 0;
  board.style.removeProperty("--sink-rows");
  board.style.removeProperty("--rise-rows");
  bonus.classList.remove("pop");
  bonus.textContent = "";
  drawScore();
  sound.ensure();
  sound.startCue();
  setMode("playing");
  spawn();
}

function togglePause() {
  if (mode === "playing") setMode("paused");
  else if (mode === "paused") setMode("playing");
}

function adjust(matrix, left, top) {
  if (!fits(matrix, left, top)) return false;
  const wasGrounded = !fits(active.matrix, active.x, active.y + 1);
  Object.assign(active, { matrix, x: left, y: top });
  if (wasGrounded && resets < 8) {
    grounded = 0;
    resets++;
  }
  draw();
  return true;
}

function stepDown(manual = false) {
  if (!fits(active.matrix, active.x, active.y + 1)) return false;
  active.y++;
  grounded = 0;
  if (manual) {
    score++;
    falling = 0;
    drawScore();
  }
  draw();
  return true;
}

function continueAfterPlacement() {
  if (stackTooHigh()) beginSink();
  else spawn();
}

function lock() {
  const points = occupied(active.matrix);
  if (points.some(({ y }) => active.y + y < 0)) {
    active = null;
    if (stackTooHigh()) beginSink();
    else spawn();
    return;
  }
  for (const { x, y } of points) grid[active.y + y][active.x + x] = active.color;
  active = null;
  clearing = grid.flatMap((row, index) => row.every(Boolean) ? [index] : []);
  if (clearing.length) {
    clearTime = 145;
    sound.clear(clearing.length);
    draw();
    return;
  }
  combo = 0;
  sound.lock();
  continueAfterPlacement();
}

function finishClear() {
  const count = clearing.length;
  grid = grid.filter((_, index) => !clearing.includes(index));
  grid.unshift(...Array.from({ length: count }, emptyRow));
  clearing = [];
  combo++;
  score += 100 * count * count + (combo - 1) * 50;
  drawScore();
  const streak = combo > 1 ? ` · 连续第 ${combo} 次` : "";
  announce(`消除 ${count} 行${streak}`);
  if (!returnSubmergedRows(count)) continueAfterPlacement();
}

function act(action, { soft = false } = {}) {
  if (mode !== "playing" || !active) return;
  const { matrix, x, y } = active;
  if (action === "left" || action === "right") {
    if (adjust(matrix, x + (action === "left" ? -1 : 1), y) && !soft) sound.move();
  } else if (action === "rotate") {
    const turned = rotated(matrix);
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1], [0, -2]]) {
      if (adjust(turned, x + dx, y + dy)) {
        if (!soft) sound.rotate();
        break;
      }
    }
  } else if (action === "down") {
    if (stepDown(true) && !soft) sound.soft();
  } else if (action === "drop") {
    const row = landingY();
    score += (row - y) * 2;
    active.y = row;
    drawScore();
    if (!soft) sound.drop();
    lock();
  }
}

const repeatable = new Set(["left", "right", "down"]);
function press(id, action, button) {
  if (held.has(id) || mode !== "playing") return;
  if (button) button.classList.add("pressed");
  held.set(id, { action, button, nextAt: performance.now() + (action === "down" ? 75 : 155) });
  act(action);
}

function release(id) {
  const entry = held.get(id);
  if (!entry) return;
  held.delete(id);
  if (entry.button && ![...held.values()].some(other => other.button === entry.button)) {
    entry.button.classList.remove("pressed");
  }
}

for (const button of moveButtons) {
  const action = button.dataset.move;
  if (!repeatable.has(action)) {
    button.addEventListener("click", () => act(action));
    continue;
  }
  button.addEventListener("pointerdown", event => {
    if (event.button !== 0 || mode !== "playing") return;
    event.preventDefault();
    press(event.pointerId, action, button);
    try {
      button.setPointerCapture(event.pointerId);
    } catch (error) {
      // The touch may already be gone when the browser returns from the background.
      if (error.name !== "NotFoundError") throw error;
      release(event.pointerId);
    }
  });
  button.addEventListener("lostpointercapture", event => release(event.pointerId));
  button.addEventListener("click", event => { if (event.detail === 0) act(action); });
  button.addEventListener("contextmenu", event => event.preventDefault());
  // Repeating controls already use pointer events, so suppress the native touch menu.
  button.addEventListener("touchstart", event => event.preventDefault(), { passive: false });
}
for (const type of ["pointerup", "pointercancel"]) {
  window.addEventListener(type, event => release(event.pointerId));
}

const bindings = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down", ArrowUp: "rotate", Space: "drop" };
document.addEventListener("keydown", event => {
  if (event.code === "Escape" || event.code === "KeyP") {
    if (!event.repeat) {
      sound.ensure();
      sound.ui();
      togglePause();
    }
    return;
  }
  if (event.code === "KeyM" && !event.repeat) {
    sound.ensure();
    sound.setMuted(!sound.isMuted());
    if (!sound.isMuted()) sound.ui();
    return;
  }
  const action = bindings[event.code];
  if (mode !== "playing" || !action || (event.code === "Space" && event.target.closest("button"))) return;
  event.preventDefault();
  if (!event.repeat) press(event.code, action);
});
document.addEventListener("keyup", event => release(event.code));
window.addEventListener("blur", clearHeld);
window.addEventListener("pageshow", clearHeld);
window.addEventListener("pagehide", suspendInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspendInput();
  else clearHeld();
});

function suspendInput() {
  if (mode === "playing") setMode("paused");
  else clearHeld();
}
start.addEventListener("click", () => {
  sound.ensure();
  sound.ui();
  if (mode === "paused") togglePause();
  else newGame();
});
again.addEventListener("click", () => {
  sound.ensure();
  sound.ui();
  newGame();
});
pause.addEventListener("click", () => {
  sound.ensure();
  sound.ui();
  togglePause();
});
soundToggle.addEventListener("click", () => {
  sound.ensure();
  sound.setMuted(!sound.isMuted());
  if (!sound.isMuted()) sound.ui();
});

function tick(now) {
  const elapsed = Math.max(0, Math.min(now - lastFrame, 40));
  lastFrame = now;
  sound.tickMusic(elapsed);
  if (mode === "playing") {
    if (clearing.length) {
      clearTime -= elapsed;
      if (clearTime <= 0) finishClear();
    } else if (sinking) {
      sinkTime -= elapsed;
      if (sinkTime <= 0) finishSink();
    } else if (riseTime > 0) {
      riseTime -= elapsed;
      if (riseTime <= 0) {
        board.style.removeProperty("--rise-rows");
        continueAfterPlacement();
      }
    } else if (active) {
      const horizontal = [...held.values()].findLast(entry => entry.action === "left" || entry.action === "right");
      for (const entry of held.values()) {
        if (!active || clearing.length || sinking) break;
        if (!repeatable.has(entry.action) || (entry.action !== "down" && entry !== horizontal) || now < entry.nextAt) continue;
        act(entry.action, { soft: true });
        entry.nextAt = now + (entry.action === "down" ? 42 : 54);
      }
      if (active && !clearing.length && !sinking) {
        falling += elapsed;
        if (falling >= fallInterval) {
          falling = 0;
          stepDown();
        }
      }
      if (active && !clearing.length && !sinking) {
        if (!fits(active.matrix, active.x, active.y + 1)) {
          grounded += elapsed;
          if (grounded >= lockDelay) lock();
        } else {
          grounded = 0;
        }
      }
    }
  }
  requestAnimationFrame(tick);
}

const demo = ["p.......b", "ppg...b.b", "vgg.y.brb", "vv.buyrrp"];
const colors = { p: "peach", b: "berry", g: "mint-tile", v: "vanilla", y: "honey-tile", r: "rose", u: "blue" };
demo.forEach((row, index) => { grid[height - demo.length + index] = Array.from(row, value => colors[value] ?? null); });
next = shapes[1];
active = { ...shapes[5], x: 3, y: 3 };
drawNext();
draw();
requestAnimationFrame(tick);
