(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const hud = document.getElementById("hud");
  const overlay = document.getElementById("overlay");
  const startButton = document.getElementById("startButton");
  const cashText = document.getElementById("cashText");
  const timerText = document.getElementById("timerText");
  const staminaBar = document.getElementById("staminaBar");
  const suspicionBar = document.getElementById("suspicionBar");
  const objectiveText = document.getElementById("objectiveText");
  const messageText = document.getElementById("messageText");
  const touchSprint = document.getElementById("touchSprint");
  const touchInteract = document.getElementById("touchInteract");

  const TILE = 32;
  const WORLD_W = 3200;
  const WORLD_H = 2400;
  const CASH_TOTAL = 200;
  const CASH_VALUE = 1000;
  const CASH_GOAL = CASH_TOTAL * CASH_VALUE;
  const INTRO_DURATION = 5.6;

  const state = {
    mode: "title",
    width: 960,
    height: 540,
    dpr: 1,
    last: 0,
    elapsed: 0,
    lightning: 0,
    nextLightning: 8,
    introTimer: 0,
    shake: 0,
    closeCalls: 0,
    closeCallReady: true,
    policeSpawnTimer: 7,
    messageTimer: 0,
    pausedAt: 0,
    audio: null
  };

  const keys = new Set();
  const touch = { up: false, down: false, left: false, right: false, sprint: false, interact: false };
  const camera = { x: 0, y: 0 };
  const player = {
    x: 560,
    y: 1880,
    r: 12,
    speed: 138,
    stamina: 100,
    suspicion: 0,
    frame: 0,
    facing: 1
  };
  const bag = { x: 500, y: 1904, r: 24 };

  let obstacles = [];
  let decor = [];
  let zones = [];
  let cash = [];
  let patrols = [];
  let searchlights = [];
  let particles = [];
  let floatingTexts = [];

  function randFactory(seed) {
    let n = seed >>> 0;
    return () => {
      n = (n * 1664525 + 1013904223) >>> 0;
      return n / 4294967296;
    };
  }

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function resize() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.floor(window.innerWidth);
    state.height = Math.floor(window.innerHeight);
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function initWorld() {
    const rand = randFactory(19711124);
    obstacles = [];
    decor = [];
    zones = [];
    cash = [];
    patrols = [];
    searchlights = [];
    particles = [];
    floatingTexts = [];

    zones.push(
      { type: "water", x: 1650, y: 300, w: 360, h: 210 },
      { type: "water", x: 2200, y: 1600, w: 430, h: 250 },
      { type: "mud", x: 930, y: 820, w: 460, h: 280 },
      { type: "mud", x: 2450, y: 760, w: 360, h: 320 },
      { type: "thorn", x: 1420, y: 1380, w: 380, h: 260 },
      { type: "thorn", x: 520, y: 470, w: 360, h: 230 }
    );

    const safeSpots = [
      { x: 560, y: 1880, r: 230 },
      { x: 500, y: 1904, r: 140 }
    ];

    for (let i = 0; i < 185; i++) {
      const x = 120 + rand() * (WORLD_W - 240);
      const y = 120 + rand() * (WORLD_H - 240);
      if (safeSpots.some((s) => Math.hypot(x - s.x, y - s.y) < s.r)) continue;
      if (Math.abs((x - 560) * 0.35 + (y - 1880) * 0.12) < 45 && x < 1500) continue;
      obstacles.push({ type: "tree", x, y, r: 22 + rand() * 14, canopy: 44 + rand() * 22 });
    }

    for (let i = 0; i < 38; i++) {
      obstacles.push({ type: "rock", x: 100 + rand() * (WORLD_W - 200), y: 100 + rand() * (WORLD_H - 200), r: 14 + rand() * 12 });
    }

    for (let i = 0; i < 28; i++) {
      obstacles.push({
        type: "log",
        x: 120 + rand() * (WORLD_W - 240),
        y: 120 + rand() * (WORLD_H - 240),
        w: 58 + rand() * 45,
        h: 18,
        rot: rand() > 0.5 ? 0 : Math.PI / 2
      });
    }

    for (let i = 0; i < 120; i++) {
      decor.push({ type: rand() > 0.5 ? "bush" : "puddle", x: rand() * WORLD_W, y: rand() * WORLD_H, s: 12 + rand() * 24 });
    }

    cash = makeScatteredCash(rand);

    patrols = [
      makePatrol([[1140, 1190], [1450, 1160], [1540, 1450], [1190, 1500]], 62),
      makePatrol([[2190, 760], [2630, 720], [2740, 1050], [2380, 1120]], 78),
      makePatrol([[1930, 1810], [2270, 1980], [1980, 2170], [1740, 2020]], 68)
    ];

    searchlights = [
      { x: 1320, y: 930, angle: 0.4, sweep: 1.25, base: -0.2, speed: 0.72, len: 360, width: 0.38 },
      { x: 2460, y: 1240, angle: 2.4, sweep: 1.4, base: 2.1, speed: 0.58, len: 430, width: 0.35 },
      { x: 660, y: 620, angle: 1.0, sweep: 1.2, base: 0.9, speed: 0.66, len: 330, width: 0.42 }
    ];
  }

  function makeScatteredCash(rand) {
    const anchors = [
      [850, 1740], [1040, 1450], [610, 1160], [300, 740], [820, 520],
      [1290, 650], [1490, 1060], [1740, 1260], [2030, 940], [2290, 550],
      [2730, 400], [2880, 820], [2610, 1210], [2920, 1510], [2480, 1900],
      [2050, 2060], [1670, 1840], [1280, 2080], [880, 2180], [410, 2140]
    ];
    const bundles = [];

    for (let i = 0; i < CASH_TOTAL; i++) {
      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 80; attempt++) {
        const anchor = anchors[i % anchors.length];
        const spread = 80 + rand() * 190;
        const angle = rand() * Math.PI * 2;
        x = clamp(anchor[0] + Math.cos(angle) * spread * rand(), 90, WORLD_W - 90);
        y = clamp(anchor[1] + Math.sin(angle) * spread * rand(), 90, WORLD_H - 90);
        const candidate = { x, y, r: 12 };
        const farEnough = Math.hypot(x - player.x, y - player.y) > 105 || i < 8;
        if (!blocked(candidate) && farEnough) break;
      }
      const burstAngle = rand() * Math.PI * 2;
      const burstRadius = 10 + rand() * 52;
      bundles.push({
        x,
        y,
        startX: player.x + Math.cos(burstAngle) * burstRadius,
        startY: player.y + Math.sin(burstAngle) * burstRadius,
        flyDelay: rand() * 1.35,
        spin: rand() * Math.PI * 2,
        r: 11,
        taken: false,
        index: i
      });
    }

    return bundles;
  }

  function makePatrol(points, speed) {
    return {
      points: points.map(([x, y]) => ({ x, y })),
      target: 1,
      x: points[0][0],
      y: points[0][1],
      speed,
      alert: 0,
      facing: 1,
      kind: "route",
      scanSeed: Math.random() * Math.PI * 2,
      scanSpeed: 0.48 + Math.random() * 0.18,
      scanWidth: 0.34,
      flashlightAngle: 0,
      flashlightLen: 118,
      flashlightWidth: 0.16
    };
  }

  function resetGame() {
    initWorld();
    player.x = 560;
    player.y = 1880;
    player.stamina = 100;
    player.suspicion = 0;
    player.frame = 0;
    player.facing = 1;
    state.mode = "intro";
    state.elapsed = 0;
    state.introTimer = 0;
    state.lightning = 0;
    state.nextLightning = 5 + Math.random() * 9;
    state.shake = 0;
    state.closeCalls = 0;
    state.closeCallReady = true;
    state.policeSpawnTimer = 6 + Math.random() * 5;
    state.messageTimer = 0;
    overlay.classList.add("hidden");
    hud.classList.remove("hidden");
    showMessage("The duffle bursts open");
    ensureAudio();
  }

  function ensureAudio() {
    if (state.audio) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ac = new AudioContext();
    const gain = ac.createGain();
    gain.gain.value = 0.025;
    gain.connect(ac.destination);
    state.audio = { ac, gain };
  }

  function tone(freq, duration, type = "square") {
    if (!state.audio || state.audio.ac.state !== "running") return;
    const osc = state.audio.ac.createOscillator();
    const g = state.audio.ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.001, state.audio.ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.45, state.audio.ac.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, state.audio.ac.currentTime + duration);
    osc.connect(g);
    g.connect(state.audio.gain);
    osc.start();
    osc.stop(state.audio.ac.currentTime + duration + 0.02);
  }

  function showMessage(text) {
    messageText.textContent = text;
    messageText.classList.add("show");
    state.messageTimer = 2.3;
  }

  function cashCollected() {
    return cash.filter((c) => c.taken).length;
  }

  function moneyHeld() {
    return cashCollected() * CASH_VALUE;
  }

  function update(dt) {
    if (state.mode === "intro") {
      updateIntro(dt);
      return;
    }
    if (state.mode !== "playing") return;
    state.elapsed += dt;
    updateLightning(dt);
    updatePlayer(dt);
    updatePatrols(dt);
    updateSearchlights(dt);
    updateDetection(dt);
    updateCash();
    updateEffects(dt);
    updateHud();
  }

  function updateIntro(dt) {
    state.elapsed += dt;
    state.introTimer += dt;
    updateLightning(dt);
    updateEffects(dt);
    updateHud();
    if (state.introTimer >= INTRO_DURATION) {
      state.mode = "playing";
      state.elapsed = 0;
      showMessage("Find the scattered cash bundles");
      tone(260, 0.08);
    }
  }

  function updateLightning(dt) {
    state.nextLightning -= dt;
    if (state.nextLightning <= 0) {
      state.lightning = 0.34;
      state.shake = 9;
      state.nextLightning = 9 + Math.random() * 13;
      tone(65, 0.15, "sawtooth");
    }
    state.lightning = Math.max(0, state.lightning - dt * 1.8);
    state.shake = Math.max(0, state.shake - dt * 18);
  }

  function updatePlayer(dt) {
    const inputX = (keys.has("arrowright") || keys.has("d") || touch.right ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") || touch.left ? 1 : 0);
    const inputY = (keys.has("arrowdown") || keys.has("s") || touch.down ? 1 : 0) - (keys.has("arrowup") || keys.has("w") || touch.up ? 1 : 0);
    const len = Math.hypot(inputX, inputY) || 1;
    const moving = inputX || inputY;
    const zone = zoneAt(player.x, player.y);
    let speed = player.speed;

    if (zone?.type === "mud") speed *= 0.58;
    if (zone?.type === "thorn") {
      speed *= 0.72;
      if (moving) player.stamina = Math.max(0, player.stamina - 9 * dt);
    }

    const sprinting = (keys.has("shift") || touch.sprint) && moving && player.stamina > 2;
    if (sprinting) {
      speed *= 1.62;
      player.stamina = Math.max(0, player.stamina - 27 * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + (moving ? 11 : 19) * dt);
    }

    const dx = (inputX / len) * speed * dt;
    const dy = (inputY / len) * speed * dt;
    if (moving) {
      player.facing = inputX < 0 ? -1 : inputX > 0 ? 1 : player.facing;
      player.frame += dt * (sprinting ? 12 : 8);
      movePlayer(dx, dy);
      if (Math.random() < dt * 4) particles.push({ type: "step", x: player.x, y: player.y + 10, life: 0.5, max: 0.5 });
    }

    if (consumeInteract()) interact();
  }

  function movePlayer(dx, dy) {
    const nextX = { x: player.x + dx, y: player.y, r: player.r };
    if (!blocked(nextX)) player.x = clamp(player.x + dx, 28, WORLD_W - 28);
    const nextY = { x: player.x, y: player.y + dy, r: player.r };
    if (!blocked(nextY)) player.y = clamp(player.y + dy, 28, WORLD_H - 28);
  }

  function blocked(entity) {
    for (const z of zones) {
      if (z.type === "water" && circleRect(entity, z)) return true;
    }
    for (const o of obstacles) {
      if (o.type === "tree" || o.type === "rock") {
        if (Math.hypot(entity.x - o.x, entity.y - o.y) < entity.r + o.r * 0.72) return true;
      } else if (o.type === "log") {
        const rect = logRect(o);
        if (circleRect(entity, rect)) return true;
      }
    }
    return false;
  }

  function logRect(o) {
    return o.rot ? { x: o.x - 10, y: o.y - o.w / 2, w: 20, h: o.w } : { x: o.x - o.w / 2, y: o.y - 10, w: o.w, h: 20 };
  }

  function circleRect(c, r) {
    const x = clamp(c.x, r.x, r.x + r.w);
    const y = clamp(c.y, r.y, r.y + r.h);
    return Math.hypot(c.x - x, c.y - y) < c.r;
  }

  function zoneAt(x, y) {
    return zones.find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
  }

  function consumeInteract() {
    if (keys.has("e-pressed") || keys.has(" -pressed") || touch.interact) {
      keys.delete("e-pressed");
      keys.delete(" -pressed");
      touch.interact = false;
      return true;
    }
    return false;
  }

  function interact() {
    const collected = cashCollected();
    if (distance(player, bag) < 48) {
      if (collected === CASH_TOTAL) return winGame();
      showMessage("You need all the cash first");
      tone(140, 0.08);
      return;
    }

    const nearby = cash.find((c) => !c.taken && distance(player, c) < 42);
    if (nearby) collectCash(nearby);
  }

  function updateCash() {
    for (const bundle of cash) {
      if (!bundle.taken && distance(player, bundle) < 24) collectCash(bundle);
    }
  }

  function collectCash(bundle) {
    bundle.taken = true;
    floatingTexts.push({ text: "+$1,000", x: bundle.x, y: bundle.y - 20, life: 1.1, max: 1.1 });
    for (let i = 0; i < 9; i++) particles.push({ type: "cash", x: bundle.x, y: bundle.y, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.8) * 60, life: 0.7, max: 0.7 });
    const count = cashCollected();
    showMessage(count === CASH_TOTAL ? "Return to the duffle bag" : "+$1,000 recovered");
    tone(520 + count * 8, 0.06);
  }

  function updatePatrols(dt) {
    state.policeSpawnTimer -= dt;
    if (state.policeSpawnTimer <= 0) {
      spawnPoliceNearPlayer();
      state.policeSpawnTimer = 10 + Math.random() * 8;
    }

    for (const p of patrols) {
      p.age = (p.age || 0) + dt;
      const target = p.kind === "spawned" ? player : p.points[p.target];
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const len = Math.hypot(dx, dy);
      const movementAngle = len > 0.001 ? Math.atan2(dy, dx) : p.flashlightAngle;
      if (p.kind !== "spawned" && len < 8) {
        p.target = (p.target + 1) % p.points.length;
      } else {
        const step = p.speed * dt;
        if (len > 36 && !blocked({ x: p.x + (dx / len) * step, y: p.y, r: 11 })) p.x += (dx / len) * step;
        if (len > 36 && !blocked({ x: p.x, y: p.y + (dy / len) * step, r: 11 })) p.y += (dy / len) * step;
        p.facing = dx < 0 ? -1 : dx > 0 ? 1 : p.facing;
      }
      p.flashlightAngle = movementAngle + Math.sin(state.elapsed * p.scanSpeed + p.scanSeed) * p.scanWidth;
      p.alert = Math.max(0, p.alert - dt * 2);
    }
    patrols = patrols.filter((p) => p.kind !== "spawned" || p.age < 22 || distance(p, player) < 520);
  }

  function spawnPoliceNearPlayer() {
    const activeSpawned = patrols.filter((p) => p.kind === "spawned").length;
    if (activeSpawned >= 3) return;

    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 230 + Math.random() * 170;
      const x = clamp(player.x + Math.cos(angle) * radius, 80, WORLD_W - 80);
      const y = clamp(player.y + Math.sin(angle) * radius, 80, WORLD_H - 80);
      const candidate = { x, y, r: 12 };
      if (blocked(candidate)) continue;
      if (hasLineOfSight(candidate, player) && distance(candidate, player) < 320) continue;

      patrols.push({
        kind: "spawned",
        x,
        y,
        speed: 86 + Math.random() * 20,
        alert: 1,
        facing: x < player.x ? 1 : -1,
        age: 0,
        scanSeed: Math.random() * Math.PI * 2,
        scanSpeed: 0.55 + Math.random() * 0.2,
        scanWidth: 0.42,
        flashlightAngle: Math.atan2(player.y - y, player.x - x),
        flashlightLen: 135,
        flashlightWidth: 0.17
      });
      showMessage("Police closing in");
      tone(180, 0.08, "square");
      return;
    }
  }

  function updateSearchlights(dt) {
    for (const light of searchlights) {
      light.angle = light.base + Math.sin(state.elapsed * light.speed) * light.sweep;
    }
  }

  function updateDetection(dt) {
    let exposed = false;
    let pressure = 0;

    for (const light of searchlights) {
      if (pointInCone(player, light)) {
        exposed = true;
        pressure += 25;
      }
    }

    for (const p of patrols) {
      const d = Math.hypot(player.x - p.x, player.y - p.y);
      if ((d < 34 || pointInPoliceFlashlight(player, p)) && hasLineOfSight(p, player)) {
        p.alert = 1;
        gameOver("You've been found.", "A police officer saw you through the trees.");
        return;
      }
    }

    const nearCover = obstacles.some((o) => o.type === "tree" && Math.hypot(player.x - o.x, player.y - o.y) < o.canopy + 18);
    if (exposed) {
      if (nearCover) pressure *= 0.55;
      player.suspicion = Math.min(100, player.suspicion + pressure * dt);
      if (player.suspicion > 70 && state.closeCallReady) {
        state.closeCalls += 1;
        state.closeCallReady = false;
        showMessage("Searchlight nearby");
      }
    } else {
      const drop = nearCover ? 22 : 13;
      player.suspicion = Math.max(0, player.suspicion - drop * dt);
      if (player.suspicion < 38) state.closeCallReady = true;
    }

    if (player.suspicion >= 100) gameOver();
  }

  function pointInCone(point, light) {
    const dx = point.x - light.x;
    const dy = point.y - light.y;
    const d = Math.hypot(dx, dy);
    if (d > light.len || d < 20) return false;
    const a = Math.atan2(dy, dx);
    let diff = Math.atan2(Math.sin(a - light.angle), Math.cos(a - light.angle));
    return Math.abs(diff) < light.width && hasLineOfSight(light, point);
  }

  function pointInPoliceFlashlight(point, patrol) {
    const dx = point.x - patrol.x;
    const dy = point.y - patrol.y;
    const d = Math.hypot(dx, dy);
    if (d > patrol.flashlightLen || d < 18) return false;
    const a = Math.atan2(dy, dx);
    const diff = Math.atan2(Math.sin(a - patrol.flashlightAngle), Math.cos(a - patrol.flashlightAngle));
    return Math.abs(diff) < patrol.flashlightWidth;
  }

  function hasLineOfSight(from, to) {
    for (const o of obstacles) {
      if (o.type !== "tree") continue;
      const d = distToSegment(o, from, to);
      if (d < o.r * 0.8) return false;
    }
    return true;
  }

  function distToSegment(p, a, b) {
    const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (!l2) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2, 0, 1);
    return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
  }

  function updateEffects(dt) {
    state.messageTimer -= dt;
    if (state.messageTimer <= 0) messageText.classList.remove("show");

    for (const p of particles) {
      p.life -= dt;
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
    }
    particles = particles.filter((p) => p.life > 0);

    for (const t of floatingTexts) {
      t.life -= dt;
      t.y -= 22 * dt;
    }
    floatingTexts = floatingTexts.filter((t) => t.life > 0);
  }

  function updateHud() {
    const count = cashCollected();
    cashText.textContent = `Cash: ${formatMoney(moneyHeld())} / ${formatMoney(CASH_GOAL)}`;
    timerText.textContent = formatTime(state.elapsed);
    staminaBar.value = Math.round(player.stamina);
    suspicionBar.value = Math.round(player.suspicion);
    if (state.mode === "intro") {
      objectiveText.textContent = "Parachuting into the forest...";
    } else {
      objectiveText.textContent = count === CASH_TOTAL ? "Return to the duffle bag and press E" : "Find the scattered cash bundles";
    }
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  function formatMoney(value) {
    return `$${value.toLocaleString("en-US")}`;
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    updateCamera();
    const sx = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const sy = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    ctx.save();
    ctx.translate(Math.round(-camera.x + sx), Math.round(-camera.y + sy));
    drawGround();
    drawZones();
    drawDecor();
    drawCash();
    drawBag();
    drawSearchlights();
    drawPatrols();
    drawParachuteIntro();
    drawPlayer();
    drawObstacles();
    drawEffects();
    ctx.restore();
    drawRain();
    drawObjectiveArrow();
    drawVignette();
    if (state.lightning > 0) {
      ctx.fillStyle = `rgba(205, 232, 255, ${state.lightning * 0.7})`;
      ctx.fillRect(0, 0, state.width, state.height);
    }
  }

  function updateCamera() {
    camera.x = clamp(player.x - state.width / 2, 0, WORLD_W - state.width);
    camera.y = clamp(player.y - state.height / 2, 0, WORLD_H - state.height);
  }

  function drawGround() {
    ctx.fillStyle = "#071817";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    const startX = Math.floor(camera.x / TILE) * TILE;
    const startY = Math.floor(camera.y / TILE) * TILE;
    for (let y = startY; y < camera.y + state.height + TILE; y += TILE) {
      for (let x = startX; x < camera.x + state.width + TILE; x += TILE) {
        const n = Math.abs(Math.sin(x * 0.016 + y * 0.013));
        ctx.fillStyle = n > 0.72 ? "#0b211d" : n > 0.45 ? "#09201a" : "#071916";
        ctx.fillRect(x, y, TILE, TILE);
        if ((x + y) % 128 === 0) {
          ctx.fillStyle = "rgba(76, 116, 86, 0.16)";
          ctx.fillRect(x + 6, y + 22, 10, 3);
          ctx.fillRect(x + 19, y + 9, 7, 3);
        }
      }
    }
    ctx.fillStyle = "rgba(82, 72, 48, 0.34)";
    drawPixelPath([[420, 1980], [860, 1720], [1120, 1320], [1420, 1100], [1830, 1220], [2240, 1040], [2700, 1260]], 70);
    drawPixelPath([[760, 2220], [1280, 2100], [1700, 1840], [2300, 1860], [2840, 1620]], 64);
  }

  function drawPixelPath(points, width) {
    ctx.save();
    ctx.lineWidth = width;
    ctx.lineCap = "square";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(89, 74, 50, 0.4)";
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.stroke();
    ctx.restore();
  }

  function drawZones() {
    for (const z of zones) {
      if (!visible(z.x, z.y, z.w, z.h)) continue;
      if (z.type === "water") {
        ctx.fillStyle = "#0b2630";
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = "rgba(101, 153, 157, 0.32)";
        for (let x = z.x + 16; x < z.x + z.w; x += 48) ctx.fillRect(x, z.y + 24 + ((x / 8) % 5) * 18, 24, 4);
      } else if (z.type === "mud") {
        ctx.fillStyle = "rgba(76, 54, 37, 0.74)";
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = "rgba(43, 31, 23, 0.55)";
        for (let i = 0; i < 24; i++) ctx.fillRect(z.x + (i * 47) % z.w, z.y + (i * 31) % z.h, 28, 8);
      } else {
        ctx.fillStyle = "rgba(35, 75, 47, 0.72)";
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = "rgba(134, 191, 96, 0.5)";
        for (let i = 0; i < 32; i++) drawPlus(z.x + (i * 43) % z.w, z.y + (i * 29) % z.h, 4);
      }
    }
  }

  function drawDecor() {
    for (const d of decor) {
      if (!visible(d.x - 30, d.y - 30, 60, 60)) continue;
      if (d.type === "bush") {
        ctx.fillStyle = "#113b2b";
        ctx.fillRect(d.x - d.s / 2, d.y - d.s / 3, d.s, d.s / 2);
        ctx.fillStyle = "#1b5a3c";
        ctx.fillRect(d.x - d.s / 3, d.y - d.s / 2, d.s * 0.7, d.s / 2);
      } else {
        ctx.fillStyle = "rgba(58, 105, 111, 0.45)";
        ctx.fillRect(d.x - d.s / 2, d.y - d.s / 4, d.s, d.s / 2);
      }
    }
  }

  function drawCash() {
    for (const c of cash) {
      const pos = currentCashPosition(c);
      if (c.taken || !visible(pos.x - 20, pos.y - 20, 40, 40)) continue;
      ctx.fillStyle = "rgba(82, 255, 111, 0.2)";
      ctx.fillRect(pos.x - 13, pos.y - 13, 26, 26);
      ctx.fillStyle = "#2ecc5c";
      ctx.fillRect(pos.x - 10, pos.y - 7, 20, 14);
      ctx.fillStyle = "#a9ff93";
      ctx.fillRect(pos.x - 7, pos.y - 4, 14, 2);
      ctx.fillStyle = "#196f36";
      ctx.fillRect(pos.x - 2, pos.y - 7, 4, 14);
    }
  }

  function currentCashPosition(c) {
    if (state.mode !== "intro") return c;
    const fallWindow = INTRO_DURATION - 1.2;
    const t = smoothstep(clamp((state.introTimer - c.flyDelay) / fallWindow, 0, 1));
    const altitude = introAltitude() * (1 - t);
    const arc = Math.sin(t * Math.PI) * (50 + (c.index % 5) * 10);
    return {
      x: lerp(c.startX, c.x, t),
      y: lerp(c.startY, c.y, t) - altitude - arc
    };
  }

  function drawBag() {
    if (state.mode === "intro" && introProgress() < 0.72) {
      const y = player.y - introAltitude() + 16;
      ctx.fillStyle = "#3b2b1e";
      ctx.fillRect(player.x + 10, y - 10, 34, 22);
      ctx.fillStyle = "#201610";
      ctx.fillRect(player.x + 18, y - 17, 18, 8);
      ctx.fillStyle = "#6d4c2f";
      ctx.fillRect(player.x + 15, y - 3, 24, 6);
      return;
    }
    ctx.fillStyle = "#3b2b1e";
    ctx.fillRect(bag.x - 20, bag.y - 12, 40, 26);
    ctx.fillStyle = "#201610";
    ctx.fillRect(bag.x - 12, bag.y - 20, 24, 10);
    ctx.fillStyle = "#6d4c2f";
    ctx.fillRect(bag.x - 14, bag.y - 6, 28, 7);
    ctx.fillStyle = "#d7b768";
    ctx.fillRect(bag.x - 4, bag.y - 2, 8, 5);
  }

  function drawSearchlights() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const light of searchlights) {
      const a1 = light.angle - light.width;
      const a2 = light.angle + light.width;
      const flicker = 0.05 + Math.sin(state.elapsed * 15 + light.x) * 0.015;
      ctx.fillStyle = `rgba(244, 236, 147, ${flicker})`;
      ctx.beginPath();
      ctx.moveTo(light.x, light.y);
      ctx.lineTo(light.x + Math.cos(a1) * light.len, light.y + Math.sin(a1) * light.len);
      ctx.lineTo(light.x + Math.cos(a2) * light.len, light.y + Math.sin(a2) * light.len);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#e7df91";
      ctx.fillRect(light.x - 8, light.y - 8, 16, 16);
    }
    ctx.restore();
  }

  function drawPatrols() {
    for (const p of patrols) {
      const spawned = p.kind === "spawned";
      drawPoliceFlashlight(p);
      ctx.fillStyle = p.alert ? "rgba(255, 89, 70, 0.2)" : "rgba(248, 219, 120, 0.1)";
      ctx.fillRect(p.x - 58, p.y - 58, 116, 116);
      if (spawned) {
        ctx.strokeStyle = "rgba(255, 93, 93, 0.55)";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x - 64, p.y - 64, 128, 128);
      }
      ctx.fillStyle = "#2a3840";
      ctx.fillRect(p.x - 9, p.y - 13, 18, 26);
      ctx.fillStyle = "#151b20";
      ctx.fillRect(p.x - 7, p.y - 20, 14, 8);
      ctx.fillStyle = spawned ? "#ff5d5d" : p.alert ? "#ff5d5d" : "#f1d987";
      ctx.fillRect(p.x + p.facing * 8, p.y - 8, 5 * p.facing, 4);
    }
  }

  function drawPoliceFlashlight(p) {
    const flicker = 0.9 + Math.sin(state.elapsed * 8 + p.scanSeed) * 0.04 + Math.random() * 0.02;
    const a = p.flashlightAngle;
    const len = p.flashlightLen;
    const outer = p.flashlightWidth;
    const core = p.flashlightWidth * 0.24;
    const endX = p.x + Math.cos(a) * len;
    const endY = p.y + Math.sin(a) * len;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    drawCone(p.x, p.y, a, len, outer, `rgba(246, 225, 129, ${0.07 * flicker})`);
    drawCone(p.x, p.y, a, len * 0.78, outer * 0.5, `rgba(255, 244, 178, ${0.09 * flicker})`);
    drawCone(p.x, p.y, a, len * 0.58, core, `rgba(255, 255, 220, ${0.16 * flicker})`);
    ctx.strokeStyle = `rgba(255, 255, 220, ${0.16 * flicker})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 4);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 244, 178, ${0.11 * flicker})`;
    ctx.fillRect(endX - 6, endY - 6, 12, 12);
    ctx.fillStyle = `rgba(255, 255, 232, ${0.16 * flicker})`;
    ctx.fillRect(endX - 3, endY - 3, 6, 6);
    ctx.restore();
  }

  function drawCone(x, y, angle, len, width, fill) {
    const a1 = angle - width;
    const a2 = angle + width;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a1) * len, y + Math.sin(a1) * len);
    ctx.lineTo(x + Math.cos(a2) * len, y + Math.sin(a2) * len);
    ctx.closePath();
    ctx.fill();
  }

  function introProgress() {
    return clamp(state.introTimer / INTRO_DURATION, 0, 1);
  }

  function introAltitude() {
    if (state.mode !== "intro") return 0;
    return (1 - smoothstep(introProgress())) * 260;
  }

  function drawParachuteIntro() {
    if (state.mode !== "intro") return;
    const p = introProgress();
    const altitude = introAltitude();
    const x = player.x;
    const y = player.y - altitude;
    const canopyY = y - 92 + Math.sin(state.introTimer * 4) * 4;
    const sway = Math.sin(state.introTimer * 2.2) * 10;

    ctx.fillStyle = `rgba(0, 0, 0, ${0.28 + p * 0.2})`;
    ctx.fillRect(player.x - 22, player.y + 18, 44, 10);

    ctx.strokeStyle = "rgba(188, 203, 188, 0.82)";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 12 + sway * 0.35, canopyY + 34);
      ctx.lineTo(x + i * 4, y - 14);
      ctx.stroke();
    }

    ctx.fillStyle = "#d6d1b1";
    ctx.fillRect(x - 74 + sway, canopyY, 148, 18);
    ctx.fillStyle = "#9d3f37";
    ctx.fillRect(x - 58 + sway, canopyY - 16, 116, 18);
    ctx.fillStyle = "#e7e0c0";
    ctx.fillRect(x - 38 + sway, canopyY - 30, 76, 18);
    ctx.fillStyle = "#6f2c2c";
    ctx.fillRect(x - 4 + sway, canopyY - 30, 8, 48);

    if (p < 0.8) {
      ctx.font = "14px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(217, 180, 94, 0.9)";
      ctx.fillText("Cash is scattering across the forest", x, y - 132);
    }
  }

  function drawPlayer() {
    const bob = Math.floor(Math.sin(player.frame) * 2);
    const altitude = introAltitude();
    ctx.save();
    ctx.translate(Math.round(player.x), Math.round(player.y + bob - altitude));
    ctx.scale(player.facing, 1);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(-12, 13, 24, 6);
    ctx.fillStyle = "#0f151b";
    ctx.fillRect(-8, -12, 16, 28);
    ctx.fillStyle = "#25303a";
    ctx.fillRect(-10, -9, 20, 18);
    ctx.fillStyle = "#151e24";
    ctx.fillRect(-7, -23, 14, 12);
    ctx.fillStyle = "#bb9b76";
    ctx.fillRect(-5, -18, 10, 8);
    ctx.fillStyle = "#8c765c";
    ctx.fillRect(-11, -4, 22, 4);
    ctx.fillStyle = "#59636a";
    ctx.fillRect(-2, -11, 4, 29);
    ctx.fillStyle = "#0b0f12";
    ctx.fillRect(-9, 15, 6, 9);
    ctx.fillRect(3, 15, 6, 9);
    ctx.restore();
  }

  function drawObstacles() {
    const sorted = obstacles.filter((o) => visible(o.x - 80, o.y - 90, 160, 180)).sort((a, b) => a.y - b.y);
    for (const o of sorted) {
      if (o.type === "tree") {
        ctx.fillStyle = "#3b2518";
        ctx.fillRect(o.x - 8, o.y - 16, 16, 42);
        ctx.fillStyle = "#082719";
        ctx.fillRect(o.x - o.canopy / 2, o.y - o.canopy, o.canopy, o.canopy * 0.74);
        ctx.fillStyle = "#0f462b";
        ctx.fillRect(o.x - o.canopy * 0.38, o.y - o.canopy * 1.12, o.canopy * 0.76, o.canopy * 0.62);
        ctx.fillStyle = "#1a5d39";
        ctx.fillRect(o.x - o.canopy * 0.2, o.y - o.canopy * 0.95, o.canopy * 0.34, 8);
      } else if (o.type === "rock") {
        ctx.fillStyle = "#394a4c";
        ctx.fillRect(o.x - o.r, o.y - o.r * 0.65, o.r * 2, o.r * 1.25);
        ctx.fillStyle = "#687a77";
        ctx.fillRect(o.x - o.r * 0.55, o.y - o.r * 0.45, o.r * 0.72, 5);
      } else {
        const r = logRect(o);
        ctx.fillStyle = "#56341f";
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = "#8b5b34";
        if (o.rot) ctx.fillRect(r.x + 5, r.y + 4, 5, r.h - 8);
        else ctx.fillRect(r.x + 4, r.y + 5, r.w - 8, 5);
      }
    }
  }

  function drawEffects() {
    for (const p of particles) {
      const alpha = p.life / p.max;
      if (p.type === "cash") {
        ctx.fillStyle = `rgba(151, 255, 119, ${alpha})`;
        ctx.fillRect(p.x, p.y, 4, 3);
      } else {
        ctx.fillStyle = `rgba(102, 85, 58, ${alpha * 0.45})`;
        ctx.fillRect(p.x - 3, p.y - 1, 6, 2);
      }
    }
    ctx.font = "14px 'Courier New', monospace";
    ctx.textAlign = "center";
    for (const t of floatingTexts) {
      ctx.fillStyle = `rgba(213, 255, 181, ${t.life / t.max})`;
      ctx.fillText(t.text, t.x, t.y);
    }
  }

  function drawRain() {
    ctx.strokeStyle = "rgba(126, 164, 173, 0.42)";
    ctx.lineWidth = 1;
    const t = state.elapsed * 520;
    for (let i = 0; i < 110; i++) {
      const x = (i * 83 + t * 0.35) % (state.width + 90) - 40;
      const y = (i * 47 + t) % (state.height + 70) - 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 18);
      ctx.stroke();
    }
  }

  function drawObjectiveArrow() {
    if (state.mode !== "playing" || cashCollected() !== CASH_TOTAL) return;
    const dx = bag.x - player.x;
    const dy = bag.y - player.y;
    if (Math.hypot(dx, dy) < 180) return;
    const a = Math.atan2(dy, dx);
    const x = state.width / 2 + Math.cos(a) * Math.min(210, state.width * 0.35);
    const y = state.height / 2 + Math.sin(a) * Math.min(150, state.height * 0.28);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = "#d9b45e";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(state.width / 2, state.height / 2, Math.min(state.width, state.height) * 0.22, state.width / 2, state.height / 2, Math.max(state.width, state.height) * 0.68);
    g.addColorStop(0, "rgba(0, 0, 0, 0)");
    g.addColorStop(0.68, "rgba(0, 9, 12, 0.42)");
    g.addColorStop(1, "rgba(0, 0, 0, 0.88)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.width, state.height);
  }

  function visible(x, y, w, h) {
    return x + w > camera.x - 80 && x < camera.x + state.width + 80 && y + h > camera.y - 80 && y < camera.y + state.height + 80;
  }

  function drawPlus(x, y, s) {
    ctx.fillRect(x - s, y, s * 2, 2);
    ctx.fillRect(x, y - s, 2, s * 2);
  }

  function winGame() {
    state.mode = "win";
    const best = Number(localStorage.getItem("danCooperBest") || "0");
    if (!best || state.elapsed < best) localStorage.setItem("danCooperBest", String(state.elapsed));
    hud.classList.add("hidden");
    overlay.classList.remove("hidden");
    overlay.innerHTML = endScreenHtml("You vanished into legend.", "Recovered every bundle and slipped into the timberline.", true);
    document.getElementById("againButton").addEventListener("click", resetGame);
    tone(620, 0.1);
    setTimeout(() => tone(820, 0.12), 110);
  }

  function gameOver(title = "You were spotted.", sub = "The searchlights pinned you between the firs.") {
    state.mode = "gameover";
    hud.classList.add("hidden");
    overlay.classList.remove("hidden");
    overlay.innerHTML = endScreenHtml(title, sub, false);
    document.getElementById("againButton").addEventListener("click", resetGame);
    tone(90, 0.28, "sawtooth");
  }

  function endScreenHtml(title, sub, won) {
    const best = Number(localStorage.getItem("danCooperBest") || "0");
    return `
      <div class="panel">
        <p class="eyebrow">${won ? "Case file closed" : "Case file exposed"}</p>
        <h1>${title}</h1>
        <p class="subtitle">${sub}</p>
        <div class="instructions">
          <p><strong>Cash recovered:</strong> ${formatMoney(moneyHeld())} / ${formatMoney(CASH_GOAL)}</p>
          <p><strong>Time survived:</strong> ${formatTime(state.elapsed)}</p>
          <p><strong>Close calls:</strong> ${state.closeCalls}</p>
          ${best ? `<p><strong>Best recovery:</strong> ${formatTime(best)}</p>` : ""}
        </div>
        <button id="againButton" class="pixel-button">${won ? "Play Again" : "Retry"}</button>
      </div>
    `;
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      hud.classList.add("hidden");
      overlay.classList.remove("hidden");
      overlay.innerHTML = `
        <div class="panel">
          <p class="eyebrow">Paused</p>
          <h1>I Am Dan Cooper</h1>
          <p class="subtitle">Rain, patrols, and searchlights wait in the dark.</p>
          <div class="instructions"><p>Press Escape to resume or restart the run.</p></div>
          <button id="resumeButton" class="pixel-button">Resume</button>
          <button id="restartButton" class="pixel-button">Restart</button>
        </div>
      `;
      document.getElementById("resumeButton").addEventListener("click", togglePause);
      document.getElementById("restartButton").addEventListener("click", resetGame);
    } else if (state.mode === "paused") {
      state.mode = "playing";
      overlay.classList.add("hidden");
      hud.classList.remove("hidden");
    }
  }

  function loop(now) {
    const dt = Math.min(0.033, (now - state.last) / 1000 || 0);
    state.last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift"].includes(key)) event.preventDefault();
    if (key === "escape") return togglePause();
    if ((key === "e" || key === " ") && !event.repeat) keys.add(`${key}-pressed`);
    keys.add(key);
    if (state.audio?.ac.state === "suspended") state.audio.ac.resume();
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

  startButton.addEventListener("click", resetGame);

  for (const button of document.querySelectorAll(".dpad button")) {
    const dir = button.dataset.dir;
    const set = (value) => {
      touch[dir] = value;
      if (state.audio?.ac.state === "suspended") state.audio.ac.resume();
    };
    button.addEventListener("pointerdown", (e) => { e.preventDefault(); set(true); });
    button.addEventListener("pointerup", () => set(false));
    button.addEventListener("pointercancel", () => set(false));
    button.addEventListener("pointerleave", () => set(false));
  }

  touchSprint.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.sprint = true; });
  touchSprint.addEventListener("pointerup", () => { touch.sprint = false; });
  touchSprint.addEventListener("pointercancel", () => { touch.sprint = false; });
  touchInteract.addEventListener("pointerdown", (e) => { e.preventDefault(); touch.interact = true; });

  resize();
  initWorld();
  requestAnimationFrame(loop);
})();
