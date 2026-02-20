const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const startBtn = document.getElementById("start-btn");
const scoreLabel = document.getElementById("score-label");
const highScoreLabel = document.getElementById("high-score-label");
const speedLabel = document.getElementById("speed-label");
const touchButtons = document.querySelectorAll(".touch-btn");

const GRID_SIZE = 24;
const TILE_SIZE = canvas.width / GRID_SIZE;
const BASE_STEP_SECONDS = 0.14;
const MIN_STEP_SECONDS = 0.06;
const SPEEDUP_PER_PREY = 0.005;
const STORAGE_KEY = "snake-high-score";

const state = {
  mode: "menu",
  score: 0,
  highScore: Number(localStorage.getItem(STORAGE_KEY) || 0),
  snake: [],
  dir: { x: 1, y: 0 },
  nextDir: { x: 1, y: 0 },
  food: { x: 10, y: 12 },
  accumulator: 0,
  stepSeconds: BASE_STEP_SECONDS,
  preyEaten: 0,
  flashTimer: 0,
  lastTimestamp: performance.now(),
};

function createAudio() {
  let audioCtx = null;
  let isStarted = false;
  let osc = null;
  let gain = null;

  return {
    start() {
      if (isStarted) return;
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      osc = audioCtx.createOscillator();
      gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 220;
      gain.gain.value = 0.014;
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      isStarted = true;
    },
    tick(note = 0) {
      if (!audioCtx || !osc || !gain) return;
      const t = audioCtx.currentTime;
      osc.frequency.cancelScheduledValues(t);
      osc.frequency.linearRampToValueAtTime(200 + note * 18, t + 0.06);
      gain.gain.cancelScheduledValues(t);
      gain.gain.linearRampToValueAtTime(0.022, t + 0.02);
      gain.gain.linearRampToValueAtTime(0.012, t + 0.08);
    },
    fail() {
      if (!audioCtx || !osc) return;
      const t = audioCtx.currentTime;
      osc.frequency.cancelScheduledValues(t);
      osc.frequency.linearRampToValueAtTime(90, t + 0.08);
    },
  };
}

const audio = createAudio();

function pointEquals(a, b) {
  return a.x === b.x && a.y === b.y;
}

function randomFreeTile() {
  const occupied = new Set(state.snake.map((segment) => `${segment.x},${segment.y}`));
  const candidates = [];

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const key = `${x},${y}`;
      if (!occupied.has(key)) candidates.push({ x, y });
    }
  }

  return candidates[Math.floor(Math.random() * candidates.length)] || { x: 0, y: 0 };
}

function resetGame() {
  state.mode = "playing";
  state.score = 0;
  state.preyEaten = 0;
  state.stepSeconds = BASE_STEP_SECONDS;
  state.accumulator = 0;
  state.flashTimer = 0;
  state.snake = [
    { x: 8, y: 12 },
    { x: 7, y: 12 },
    { x: 6, y: 12 },
  ];
  state.dir = { x: 1, y: 0 };
  state.nextDir = { x: 1, y: 0 };
  state.food = { x: 10, y: 12 };
  audio.start();
  syncHud();
}

function setHighScore(score) {
  state.highScore = Math.max(state.highScore, score);
  localStorage.setItem(STORAGE_KEY, String(state.highScore));
}

function loseGame() {
  state.mode = "game-over";
  setHighScore(state.score);
  audio.fail();
}

function syncHud() {
  const speedMultiplier = BASE_STEP_SECONDS / state.stepSeconds;
  speedLabel.textContent = `${speedMultiplier.toFixed(2)}x`;
  scoreLabel.textContent = String(state.score);
  highScoreLabel.textContent = String(state.highScore);

  if (state.mode === "menu") startBtn.textContent = "Start Game";
  if (state.mode === "playing") startBtn.textContent = "Restart";
  if (state.mode === "game-over") startBtn.textContent = "Play Again";
}

function changeDirection(nextX, nextY) {
  if (state.mode !== "playing") return;
  if (state.dir.x === -nextX && state.dir.y === -nextY) return;
  state.nextDir = { x: nextX, y: nextY };
}

function handleTouchDirection(dir) {
  if (dir === "up") changeDirection(0, -1);
  if (dir === "down") changeDirection(0, 1);
  if (dir === "left") changeDirection(-1, 0);
  if (dir === "right") changeDirection(1, 0);
}

function handleFoodEaten() {
  state.score += 10;
  state.preyEaten += 1;
  setHighScore(state.score);
  state.food = randomFreeTile();
  state.flashTimer = 0.2;
  state.stepSeconds = Math.max(MIN_STEP_SECONDS, state.stepSeconds - SPEEDUP_PER_PREY);
  audio.tick(state.preyEaten % 7);
}

function updateSnakeStep() {
  state.dir = state.nextDir;
  const head = state.snake[0];
  const nextHead = {
    x: head.x + state.dir.x,
    y: head.y + state.dir.y,
  };

  const hitBounds =
    nextHead.x < 0 ||
    nextHead.y < 0 ||
    nextHead.x >= GRID_SIZE ||
    nextHead.y >= GRID_SIZE;

  if (hitBounds || state.snake.some((segment) => pointEquals(segment, nextHead))) {
    loseGame();
    return;
  }

  state.snake.unshift(nextHead);

  if (pointEquals(nextHead, state.food)) {
    handleFoodEaten();
  } else {
    state.snake.pop();
  }
}

function update(dt) {
  state.flashTimer = Math.max(0, state.flashTimer - dt);
  if (state.mode !== "playing") return;

  state.accumulator += dt;
  while (state.accumulator >= state.stepSeconds && state.mode === "playing") {
    state.accumulator -= state.stepSeconds;
    updateSnakeStep();
  }
}

function drawBackground() {
  const glow = state.flashTimer > 0 ? 20 : 0;
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, `rgb(${25 + glow}, ${40 + glow}, ${70 + glow})`);
  grad.addColorStop(1, `rgb(${7 + glow}, ${18 + glow}, ${35 + glow})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(132, 163, 204, 0.15)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= GRID_SIZE; i++) {
    const p = i * TILE_SIZE;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(canvas.width, p);
    ctx.stroke();
  }
}

function drawTile({ x, y }, color, radius = 6) {
  const px = x * TILE_SIZE;
  const py = y * TILE_SIZE;
  const size = TILE_SIZE;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(px + 3, py + 3, size - 6, size - 6, radius);
  ctx.fill();
}

function drawOverlay(title, subtitle) {
  ctx.fillStyle = "rgba(5, 10, 20, 0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f8fbff";
  ctx.font = '700 44px "Space Grotesk", sans-serif';
  ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 12);
  ctx.font = '500 20px "Space Grotesk", sans-serif';
  ctx.fillStyle = "#d8e8ff";
  ctx.fillText(subtitle, canvas.width / 2, canvas.height / 2 + 24);
  ctx.textAlign = "start";
}

function draw() {
  drawBackground();

  drawTile(state.food, "#ff7c7c", 8);
  state.snake.forEach((segment, index) => {
    drawTile(segment, index === 0 ? "#8ef6b5" : "#48c4b7", 8);
  });

  ctx.fillStyle = "#f8fbff";
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  ctx.fillText("Endless Mode", 18, 30);

  if (state.mode === "menu") {
    drawOverlay("Press Start", "Eat prey to score and speed up");
  } else if (state.mode === "game-over") {
    drawOverlay("Game Over", "Press Restart to try again");
  }

  syncHud();
}

function gameLoop(now) {
  const dt = Math.min(0.1, (now - state.lastTimestamp) / 1000);
  state.lastTimestamp = now;
  update(dt);
  draw();
  requestAnimationFrame(gameLoop);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "arrowup" || key === "w") changeDirection(0, -1);
  if (key === "arrowdown" || key === "s") changeDirection(0, 1);
  if (key === "arrowleft" || key === "a") changeDirection(-1, 0);
  if (key === "arrowright" || key === "d") changeDirection(1, 0);
  if (key === "f") toggleFullscreen();
  if (key === "escape" && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
});

startBtn.addEventListener("click", () => {
  resetGame();
});

for (const button of touchButtons) {
  const onPress = (event) => {
    event.preventDefault();
    handleTouchDirection(button.dataset.dir);
  };
  button.addEventListener("pointerdown", onPress);
  button.addEventListener("touchstart", onPress, { passive: false });
}

window.render_game_to_text = () => {
  const textState = {
    coordinateSystem: "origin at top-left, +x right, +y down, grid 24x24",
    mode: state.mode,
    score: state.score,
    highScore: state.highScore,
    preyEaten: state.preyEaten,
    stepSeconds: Number(state.stepSeconds.toFixed(3)),
    speedMultiplier: Number((BASE_STEP_SECONDS / state.stepSeconds).toFixed(3)),
    direction: { ...state.dir },
    snake: state.snake.map((segment) => ({ ...segment })),
    snakeLength: state.snake.length,
    food: { ...state.food },
    flashTimer: Number(state.flashTimer.toFixed(3)),
  };
  return JSON.stringify(textState);
};

window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  const dt = ms / 1000 / steps;
  for (let i = 0; i < steps; i++) {
    update(dt);
  }
  draw();
};

syncHud();
draw();
requestAnimationFrame(gameLoop);
