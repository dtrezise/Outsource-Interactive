(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const stageReadout = document.getElementById("stageReadout");
  const statusReadout = document.getElementById("statusReadout");
  const introOverlay = document.getElementById("introOverlay");
  const introVideo = document.getElementById("introVideo");
  const playIntroButton = document.getElementById("playIntroButton");
  const skipIntroButton = document.getElementById("skipIntroButton");
  const restartButton = document.getElementById("restartButton");

  const COLS = 5;
  const ROWS = 7;
  const CELL = 96;
  const BOARD_W = COLS * CELL;
  const BOARD_H = ROWS * CELL;
  const MATCH_DELAY = 1150;
  const SLIDE_MS = 180;

  const stages = [
    {
      targets: [{ x: 2, y: 0 }],
      tiles: [{ x: 2, y: 5 }],
    },
    {
      targets: [{ x: 4, y: 6 }, { x: 1, y: 6 }],
      tiles: [{ x: 3, y: 1 }, { x: 0, y: 1 }],
    },
    {
      targets: [{ x: 3, y: 3 }],
      tiles: [{ x: 2, y: 2 }, { x: 0, y: 2 }, { x: 4, y: 6 }],
    },
    {
      targets: [{ x: 1, y: 2 }, { x: 3, y: 1 }, { x: 0, y: 5 }],
      tiles: [{ x: 4, y: 4 }, { x: 0, y: 4 }, { x: 4, y: 0 }, { x: 3, y: 5 }],
    },
  ];

  const assets = {
    puzzle: loadImage("assets/texture_puzzle.png"),
    screen: loadImage("assets/texture_screenbg.png"),
    switchOn: new Audio("assets/sound_switchon.wav"),
    switchOff: new Audio("assets/sound_switchoff.wav"),
    volume: new Audio("assets/sound_volume.wav"),
  };

  const state = {
    stageIndex: 0,
    stageNumber: 1,
    startedAt: performance.now(),
    tiles: [],
    targets: [],
    selectedTile: null,
    dragTile: null,
    pointerPositions: new Map(),
    swipeOrigin: null,
    previewPoint: null,
    winUntil: 0,
    particles: [],
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  class Tile {
    constructor(x, y) {
      this.gridX = x;
      this.gridY = y;
      this.renderX = cellCenterX(x);
      this.renderY = cellCenterY(y);
      this.fromX = this.renderX;
      this.fromY = this.renderY;
      this.toX = this.renderX;
      this.toY = this.renderY;
      this.slideStart = 0;
      this.slideEnd = 0;
      this.pair = null;
      this.hitPulse = Math.random() * Math.PI * 2;
      this.removing = false;
    }

    contains(x, y) {
      return (
        x >= this.renderX - CELL * 0.38 &&
        x <= this.renderX + CELL * 0.38 &&
        y >= this.renderY - CELL * 0.38 &&
        y <= this.renderY + CELL * 0.38
      );
    }

    setGrid(x, y, animated = false) {
      this.gridX = x;
      this.gridY = y;
      this.fromX = this.renderX;
      this.fromY = this.renderY;
      this.toX = cellCenterX(x);
      this.toY = cellCenterY(y);
      if (animated && !state.reducedMotion) {
        this.slideStart = performance.now();
        this.slideEnd = this.slideStart + SLIDE_MS;
      } else {
        this.renderX = this.toX;
        this.renderY = this.toY;
        this.slideStart = 0;
        this.slideEnd = 0;
      }
    }

    update(now) {
      if (this.slideEnd > now) {
        const t = ease((now - this.slideStart) / (this.slideEnd - this.slideStart));
        this.renderX = lerp(this.fromX, this.toX, t);
        this.renderY = lerp(this.fromY, this.toY, t);
      } else if (this.slideEnd) {
        this.renderX = this.toX;
        this.renderY = this.toY;
        this.slideStart = 0;
        this.slideEnd = 0;
      }
      this.hitPulse += 0.032;
    }
  }

  class Target {
    constructor(x, y) {
      this.gridX = x;
      this.gridY = y;
      this.matched = false;
      this.flash = 0;
    }
  }

  function loadImage(src) {
    const image = new Image();
    image.src = src;
    return image;
  }

  function playSound(audio) {
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  function cellCenterX(x) {
    return x * CELL + CELL / 2;
  }

  function cellCenterY(y) {
    return y * CELL + CELL / 2;
  }

  function ease(t) {
    const n = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - n, 3);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function loadStage(stageNumber) {
    const template = stages[Math.min(stageNumber - 1, stages.length - 1)];
    state.stageNumber = stageNumber;
    state.stageIndex = Math.min(stageNumber - 1, stages.length - 1);
    state.tiles = template.tiles.map((tile) => new Tile(tile.x, tile.y));
    state.targets = template.targets.map((target) => new Target(target.x, target.y));
    state.selectedTile = null;
    state.dragTile = null;
    state.previewPoint = null;
    state.winUntil = 0;
    stageReadout.textContent = `Stage ${stageNumber}`;
  }

  function restartStage() {
    playSound(assets.switchOff);
    loadStage(state.stageNumber);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function findTileAt(x, y) {
    for (let i = state.tiles.length - 1; i >= 0; i -= 1) {
      if (state.tiles[i].contains(x, y)) {
        return state.tiles[i];
      }
    }
    return null;
  }

  function tileAtGrid(x, y, except = null) {
    return state.tiles.find((tile) => tile !== except && tile.gridX === x && tile.gridY === y) || null;
  }

  function canMove(tile, x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    if (tile.gridX === x && tile.gridY === y) return true;

    if (tile.gridX === x) {
      const step = y > tile.gridY ? 1 : -1;
      for (let cy = tile.gridY + step; cy !== y + step; cy += step) {
        if (tileAtGrid(x, cy, tile)) return false;
      }
      return true;
    }

    if (tile.gridY === y) {
      const step = x > tile.gridX ? 1 : -1;
      for (let cx = tile.gridX + step; cx !== x + step; cx += step) {
        if (tileAtGrid(cx, y, tile)) return false;
      }
      return true;
    }

    return false;
  }

  function pairTiles(a, b) {
    if (!a || !b || a === b || a.pair || b.pair) return false;
    if (a.gridX !== b.gridX && a.gridY !== b.gridY) return false;
    a.pair = b;
    b.pair = a;
    state.selectedTile = null;
    state.previewPoint = null;
    playSound(assets.switchOn);
    return true;
  }

  function breakPair(tile) {
    if (!tile || !tile.pair) return;
    const other = tile.pair;
    tile.pair = null;
    other.pair = null;
    playSound(assets.switchOff);
  }

  function beginTileInteraction(tile, point) {
    if (!tile) {
      state.selectedTile = null;
      state.previewPoint = null;
      return;
    }

    if (tile.pair) {
      state.dragTile = tile;
      state.selectedTile = null;
      state.previewPoint = point;
      return;
    }

    if (state.selectedTile && pairTiles(state.selectedTile, tile)) {
      return;
    }

    state.selectedTile = tile;
    state.previewPoint = point;
    playSound(assets.volume);
  }

  function moveDragTile(point) {
    const tile = state.dragTile;
    if (!tile || !tile.pair) return;

    const pair = tile.pair;
    let x = tile.gridX;
    let y = tile.gridY;

    if (pair.gridX === tile.gridX) {
      y = Math.max(0, Math.min(ROWS - 1, Math.floor(point.y / CELL)));
    } else if (pair.gridY === tile.gridY) {
      x = Math.max(0, Math.min(COLS - 1, Math.floor(point.x / CELL)));
    }

    if (canMove(tile, x, y)) {
      tile.setGrid(x, y, false);
    }
  }

  function slideDirection(xDir, yDir) {
    if (state.winUntil) return;
    xDir = Math.sign(xDir);
    yDir = Math.sign(yDir);
    if (!xDir && !yDir) return;

    const ordered = [...state.tiles].sort((a, b) => {
      if (yDir < 0) return a.gridY - b.gridY;
      if (yDir > 0) return b.gridY - a.gridY;
      if (xDir < 0) return a.gridX - b.gridX;
      return b.gridX - a.gridX;
    });

    const moved = new Set();

    ordered.forEach((tile) => {
      if (moved.has(tile)) return;
      let x = tile.gridX;
      let y = tile.gridY;

      while (true) {
        const nextX = x + xDir;
        const nextY = y + yDir;
        if (!canMove(tile, nextX, nextY)) break;
        if (tile.pair && !moved.has(tile.pair)) {
          const pairNextX = tile.pair.gridX + xDir;
          const pairNextY = tile.pair.gridY + yDir;
          if (!canMove(tile.pair, pairNextX, pairNextY)) break;
          tile.pair.setGrid(pairNextX, pairNextY, true);
          moved.add(tile.pair);
        }
        x = nextX;
        y = nextY;
      }

      tile.setGrid(x, y, true);
      moved.add(tile);
    });

    state.selectedTile = null;
    state.previewPoint = null;
    playSound(assets.volume);
  }

  function checkMatches(now) {
    if (state.winUntil) {
      if (now > state.winUntil) {
        loadStage(state.stageNumber + 1);
      }
      return;
    }

    for (const target of state.targets) {
      if (target.matched) continue;
      const match = state.tiles.find((tile) => tile.gridX === target.gridX && tile.gridY === target.gridY && tile !== state.dragTile);
      if (match) {
        target.matched = true;
        target.flash = 1;
        breakPair(match);
        state.tiles = state.tiles.filter((tile) => tile !== match);
        spawnBurst(cellCenterX(target.gridX), cellCenterY(target.gridY));
        playSound(assets.switchOn);
      }
    }

    if (state.targets.length > 0 && state.targets.every((target) => target.matched)) {
      state.winUntil = now + MATCH_DELAY;
      state.selectedTile = null;
      state.previewPoint = null;
    }
  }

  function spawnBurst(x, y) {
    for (let i = 0; i < 16; i += 1) {
      const angle = (Math.PI * 2 * i) / 16;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * (0.8 + Math.random() * 1.8),
        vy: Math.sin(angle) * (0.8 + Math.random() * 1.8),
        life: 34 + Math.random() * 18,
        hue: i % 3,
      });
    }
  }

  function updateParticles() {
    state.particles = state.particles.filter((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vx *= 0.96;
      particle.vy *= 0.96;
      particle.life -= 1;
      return particle.life > 0;
    });
  }

  function drawBackground(now) {
    const t = now * 0.00012;
    ctx.fillStyle = "#050708";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (assets.screen.complete) {
      const image = assets.screen;
      const scale = 1.4;
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(Math.sin(t) * 0.025);
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.restore();
    }

    const gridAlpha = 0.1 + Math.sin(now * 0.002) * 0.025;
    ctx.strokeStyle = `rgba(115, 245, 170, ${gridAlpha})`;
    ctx.lineWidth = 1;
    for (let x = 0; x <= BOARD_W; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, BOARD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= BOARD_H; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(BOARD_W, y + 0.5);
      ctx.stroke();
    }
  }

  function drawTarget(target, now) {
    const x = cellCenterX(target.gridX);
    const y = cellCenterY(target.gridY);
    const pulse = 0.5 + Math.sin(now * 0.004 + target.gridX) * 0.5;
    const color = target.matched ? "85, 245, 156" : "122, 184, 255";

    if (target.flash > 0) {
      target.flash *= 0.92;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(${color}, ${0.54 + pulse * 0.22 + target.flash * 0.35})`;
    ctx.fillStyle = `rgba(${color}, ${0.08 + target.flash * 0.16})`;
    roundedRect(-CELL * 0.33, -CELL * 0.33, CELL * 0.66, CELL * 0.66, 5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = `rgba(241, 200, 106, ${target.matched ? 0.7 : 0.28})`;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(18, 0);
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 18);
    ctx.stroke();
    ctx.restore();
  }

  function drawLink(a, b, alpha = 0.66) {
    if (!a || !b) return;
    ctx.save();
    ctx.lineCap = "square";
    ctx.lineWidth = 18;
    ctx.strokeStyle = `rgba(85, 245, 156, ${alpha * 0.22})`;
    ctx.beginPath();
    ctx.moveTo(a.renderX, a.renderY);
    ctx.lineTo(b.renderX, b.renderY);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.strokeStyle = `rgba(85, 245, 156, ${alpha})`;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -performance.now() * 0.04;
    ctx.beginPath();
    ctx.moveTo(a.renderX, a.renderY);
    ctx.lineTo(b.renderX, b.renderY);
    ctx.stroke();
    ctx.restore();
  }

  function drawPreviewLink() {
    if (!state.selectedTile || !state.previewPoint) return;
    const a = state.selectedTile;
    const axisPoint = axisLockedPoint(a, state.previewPoint);
    drawLink(a, { renderX: axisPoint.x, renderY: axisPoint.y }, 0.4);
  }

  function axisLockedPoint(tile, point) {
    const dx = Math.abs(point.x - tile.renderX);
    const dy = Math.abs(point.y - tile.renderY);
    if (dy > dx) {
      return { x: tile.renderX, y: Math.max(0, Math.min(BOARD_H, point.y)) };
    }
    return { x: Math.max(0, Math.min(BOARD_W, point.x)), y: tile.renderY };
  }

  function drawTile(tile, now) {
    const selected = state.selectedTile === tile || state.dragTile === tile;
    const paired = Boolean(tile.pair);
    const size = CELL * (selected ? 0.78 : 0.72);
    const pulse = 0.5 + Math.sin(tile.hitPulse + now * 0.002) * 0.5;

    ctx.save();
    ctx.translate(tile.renderX, tile.renderY);
    ctx.shadowColor = paired ? "rgba(85, 245, 156, 0.38)" : "rgba(0, 0, 0, 0.48)";
    ctx.shadowBlur = paired ? 22 : 12;
    ctx.shadowOffsetY = 8;

    const gradient = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    gradient.addColorStop(0, paired ? "#61ffc1" : "#7bf5a6");
    gradient.addColorStop(0.52, "#1a9e65");
    gradient.addColorStop(1, selected ? "#f1c86a" : "#0a3f31");
    ctx.fillStyle = gradient;
    roundedRect(-size / 2, -size / 2, size, size, 4);
    ctx.fill();

    if (assets.puzzle.complete) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.58 + pulse * 0.18;
      ctx.drawImage(assets.puzzle, 0, 0, 128, 128, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeStyle = selected ? "rgba(241, 200, 106, 0.94)" : "rgba(238, 247, 242, 0.28)";
    roundedRect(-size / 2, -size / 2, size, size, 4);
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles() {
    state.particles.forEach((particle) => {
      const colors = ["85, 245, 156", "122, 184, 255", "241, 200, 106"];
      ctx.fillStyle = `rgba(${colors[particle.hue]}, ${Math.min(1, particle.life / 32)})`;
      ctx.fillRect(particle.x - 2, particle.y - 2, 4, 4);
    });
  }

  function roundedRect(x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  }

  function draw(now) {
    drawBackground(now);

    state.targets.forEach((target) => drawTarget(target, now));
    state.tiles.forEach((tile) => {
      if (tile.pair && state.tiles.indexOf(tile) < state.tiles.indexOf(tile.pair)) {
        drawLink(tile, tile.pair);
      }
    });
    drawPreviewLink();
    state.tiles.forEach((tile) => drawTile(tile, now));
    drawParticles();

    if (state.winUntil) {
      ctx.save();
      ctx.fillStyle = "rgba(239, 247, 242, 0.12)";
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);
      ctx.restore();
    }
  }

  function tick(now) {
    state.tiles.forEach((tile) => tile.update(now));
    checkMatches(now);
    updateParticles();
    draw(now);
    updateClock(now);
    requestAnimationFrame(tick);
  }

  function updateClock(now) {
    const elapsed = Math.floor((now - state.startedAt) / 1000);
    const minutes = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const seconds = String(elapsed % 60).padStart(2, "0");
    statusReadout.textContent = `${minutes}:${seconds}`;
  }

  function onPointerDown(event) {
    canvas.setPointerCapture(event.pointerId);
    const point = canvasPoint(event);
    state.pointerPositions.set(event.pointerId, point);

    if (state.pointerPositions.size === 2) {
      state.swipeOrigin = averagePointerPoint();
      return;
    }

    beginTileInteraction(findTileAt(point.x, point.y), point);
  }

  function onPointerMove(event) {
    const point = canvasPoint(event);
    if (!state.pointerPositions.has(event.pointerId)) return;
    state.pointerPositions.set(event.pointerId, point);

    if (state.pointerPositions.size >= 2 && state.swipeOrigin) {
      const average = averagePointerPoint();
      const dx = average.x - state.swipeOrigin.x;
      const dy = average.y - state.swipeOrigin.y;
      if (dx * dx + dy * dy > 2800) {
        if (Math.abs(dx) > Math.abs(dy)) {
          slideDirection(dx, 0);
        } else {
          slideDirection(0, dy);
        }
        state.swipeOrigin = average;
      }
      return;
    }

    state.previewPoint = point;
    moveDragTile(point);
  }

  function onPointerUp(event) {
    state.pointerPositions.delete(event.pointerId);
    if (state.pointerPositions.size < 2) {
      state.swipeOrigin = null;
    }
    state.dragTile = null;
  }

  function averagePointerPoint() {
    let x = 0;
    let y = 0;
    for (const point of state.pointerPositions.values()) {
      x += point.x;
      y += point.y;
    }
    const count = Math.max(1, state.pointerPositions.size);
    return { x: x / count, y: y / count };
  }

  function startGame() {
    introOverlay.classList.add("hidden");
    introVideo.pause();
    state.startedAt = performance.now();
    canvas.focus();
  }

  playIntroButton.addEventListener("click", () => {
    introVideo.play().catch(startGame);
  });
  skipIntroButton.addEventListener("click", startGame);
  introVideo.addEventListener("ended", startGame);

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  restartButton.addEventListener("click", restartStage);
  document.querySelectorAll("[data-slide]").forEach((button) => {
    button.addEventListener("click", () => {
      const direction = button.dataset.slide;
      const dirs = {
        up: [0, -1],
        down: [0, 1],
        left: [-1, 0],
        right: [1, 0],
      };
      slideDirection(...dirs[direction]);
    });
  });

  window.addEventListener("keydown", (event) => {
    const keyMap = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    if (keyMap[event.key]) {
      event.preventDefault();
      slideDirection(...keyMap[event.key]);
    } else if (event.key.toLowerCase() === "r") {
      restartStage();
    } else if (event.key === " " && !introOverlay.classList.contains("hidden")) {
      event.preventDefault();
      startGame();
    }
  });

  loadStage(1);
  requestAnimationFrame(tick);
})();
