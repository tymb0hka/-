import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "ready" | "playing" | "paused" | "over";
type Gate = { x: number; center: number; gap: number; scored: boolean; seed: number };
type GameState = {
  phase: Phase;
  width: number;
  height: number;
  birdY: number;
  velocity: number;
  gates: Gate[];
  score: number;
  elapsed: number;
  lastSpawn: number;
  shake: number;
};

const BEST_KEY = "skyhop-best-v1";
const SOUND_KEY = "skyhop-sound-v1";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#fff5ed";
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.18, size * 0.72, size * 0.19, 0, 0, Math.PI * 2);
  ctx.ellipse(x - size * 0.28, y + size * 0.1, size * 0.29, size * 0.23, 0, 0, Math.PI * 2);
  ctx.ellipse(x + size * 0.03, y - size * 0.02, size * 0.35, size * 0.31, 0, 0, Math.PI * 2);
  ctx.ellipse(x + size * 0.35, y + size * 0.1, size * 0.28, size * 0.23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBird(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, angle: number, time: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Tail feathers
  ctx.fillStyle = "#f2a84b";
  ctx.beginPath();
  ctx.moveTo(-13, 2);
  ctx.lineTo(-25, -4);
  ctx.lineTo(-22, 5);
  ctx.lineTo(-27, 10);
  ctx.lineTo(-11, 11);
  ctx.closePath();
  ctx.fill();
  // Body
  ctx.shadowColor = "rgba(38, 38, 72, .22)";
  ctx.shadowBlur = 11;
  ctx.shadowOffsetY = 5;
  const body = ctx.createRadialGradient(-6, -8, 2, 0, 0, 23);
  body.addColorStop(0, "#fff4a5");
  body.addColorStop(0.48, "#ffd45d");
  body.addColorStop(1, "#f6a63e");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = "transparent";
  // Wing flaps gently while waiting / flying
  const wingLift = Math.sin(time * 13) * 3;
  ctx.fillStyle = "#f3ad42";
  ctx.beginPath();
  ctx.ellipse(-5, 5 + wingLift, 10, 6, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 244, 165, .55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, 4 + wingLift);
  ctx.quadraticCurveTo(-5, 1 + wingLift, 2, 5 + wingLift);
  ctx.stroke();
  // Beak
  ctx.fillStyle = "#ef7853";
  ctx.beginPath();
  ctx.moveTo(15, -1);
  ctx.lineTo(27, 3);
  ctx.lineTo(15, 7);
  ctx.closePath();
  ctx.fill();
  // Eye
  ctx.fillStyle = "#fffdf8";
  ctx.beginPath();
  ctx.ellipse(8, -7, 5.3, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2d304a";
  ctx.beginPath();
  ctx.arc(10, -6.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGate(ctx: CanvasRenderingContext2D, gate: Gate, height: number, scale: number) {
  const x = gate.x;
  const pipeW = 75 * scale;
  const lipH = 18 * scale;
  const topH = gate.center - gate.gap / 2;
  const bottomY = gate.center + gate.gap / 2;
  const groundY = height - 76 * scale;
  const drawPipe = (py: number, ph: number, capAtBottom: boolean) => {
    const gradient = ctx.createLinearGradient(x, 0, x + pipeW, 0);
    gradient.addColorStop(0, "#3b9f82");
    gradient.addColorStop(0.18, "#65c69b");
    gradient.addColorStop(0.55, "#49b58d");
    gradient.addColorStop(1, "#27816f");
    ctx.fillStyle = gradient;
    ctx.shadowColor = "rgba(30, 63, 76, .14)";
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetX = 4 * scale;
    roundedRect(ctx, x + 7 * scale, py, pipeW - 14 * scale, ph, 12 * scale);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowOffsetX = 0;
    // Sunlit edge and decorative bands
    ctx.fillStyle = "rgba(255, 242, 193, .26)";
    roundedRect(ctx, x + 14 * scale, py + 8 * scale, 5 * scale, Math.max(0, ph - 16 * scale), 3 * scale);
    ctx.fill();
    const capY = capAtBottom ? py + ph - lipH : py;
    const cap = ctx.createLinearGradient(x, 0, x + pipeW, 0);
    cap.addColorStop(0, "#338e78");
    cap.addColorStop(0.24, "#76d1a5");
    cap.addColorStop(0.72, "#55bd91");
    cap.addColorStop(1, "#2d8b76");
    ctx.fillStyle = cap;
    roundedRect(ctx, x, capY, pipeW, lipH, 7 * scale);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 247, 208, .36)";
    roundedRect(ctx, x + 8 * scale, capY + 3 * scale, 4 * scale, 5 * scale, 2 * scale);
    ctx.fill();
  };
  drawPipe(0, topH, true);
  drawPipe(bottomY, Math.max(0, groundY - bottomY), false);
  // tiny four-point sun glint, unique to each gate
  if (gate.seed % 3 === 0) {
    const glintY = gate.center - 20 * scale;
    ctx.strokeStyle = "rgba(255, 248, 209, .68)";
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(x + pipeW / 2, glintY - 5 * scale);
    ctx.lineTo(x + pipeW / 2, glintY + 5 * scale);
    ctx.moveTo(x + pipeW / 2 - 5 * scale, glintY);
    ctx.lineTo(x + pipeW / 2 + 5 * scale, glintY);
    ctx.stroke();
  }
}

function drawScene(ctx: CanvasRenderingContext2D, game: GameState, dpr: number) {
  const { width: w, height: h } = game;
  if (!w || !h) return;
  const scale = h / 844;
  const floor = h - 76 * scale;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (game.shake > 0) {
    const impact = game.shake * 16;
    ctx.translate(Math.sin(game.elapsed * 115) * impact, Math.cos(game.elapsed * 103) * impact);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#a8bafa");
  sky.addColorStop(0.38, "#f3b9b2");
  sky.addColorStop(0.74, "#ffe0a5");
  sky.addColorStop(1, "#ffcb83");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Soft sun halo
  const sunX = w * 0.73;
  const sunY = h * 0.27;
  const halo = ctx.createRadialGradient(sunX, sunY, 4 * scale, sunX, sunY, 150 * scale);
  halo.addColorStop(0, "rgba(255, 247, 207, .9)");
  halo.addColorStop(0.2, "rgba(255, 239, 198, .48)");
  halo.addColorStop(1, "rgba(255, 237, 194, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 155 * scale, sunY - 155 * scale, 310 * scale, 310 * scale);
  ctx.fillStyle = "rgba(255, 249, 218, .92)";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34 * scale, 0, Math.PI * 2);
  ctx.fill();
  // distant airy clouds
  const cloudDrift = (game.elapsed * (game.phase === "playing" ? 14 : 5)) % (w + 240 * scale);
  drawCloud(ctx, w * 0.21 - cloudDrift * 0.44, h * 0.22, 65 * scale, 0.6);
  drawCloud(ctx, w * 0.87 - cloudDrift * 0.3 + 100 * scale, h * 0.41, 48 * scale, 0.52);
  drawCloud(ctx, w * 0.48 - cloudDrift * 0.22 + 180 * scale, h * 0.13, 36 * scale, 0.48);
  // far mountains
  ctx.fillStyle = "#9c9bcc";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.69);
  ctx.lineTo(w * 0.12, h * 0.54);
  ctx.lineTo(w * 0.23, h * 0.66);
  ctx.lineTo(w * 0.42, h * 0.48);
  ctx.lineTo(w * 0.58, h * 0.67);
  ctx.lineTo(w * 0.76, h * 0.52);
  ctx.lineTo(w, h * 0.66);
  ctx.lineTo(w, floor);
  ctx.lineTo(0, floor);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#8490b7";
  ctx.beginPath();
  ctx.moveTo(0, h * 0.73);
  ctx.lineTo(w * 0.17, h * 0.63);
  ctx.lineTo(w * 0.3, h * 0.72);
  ctx.lineTo(w * 0.55, h * 0.57);
  ctx.lineTo(w * 0.73, h * 0.72);
  ctx.lineTo(w * 0.91, h * 0.61);
  ctx.lineTo(w, h * 0.69);
  ctx.lineTo(w, floor);
  ctx.lineTo(0, floor);
  ctx.closePath();
  ctx.fill();
  // distant rooftops and tree silhouettes, parallax
  const cityOffset = (game.elapsed * (game.phase === "playing" ? 38 : 12)) % (48 * scale);
  ctx.fillStyle = "rgba(82, 105, 123, .38)";
  for (let i = -1; i < Math.ceil(w / (40 * scale)) + 2; i++) {
    const bx = i * 40 * scale - cityOffset;
    const bh = (22 + ((i * 17 + 56) % 33)) * scale;
    ctx.fillRect(bx, floor - bh, 27 * scale, bh);
    ctx.fillStyle = "rgba(255, 232, 177, .36)";
    ctx.fillRect(bx + 7 * scale, floor - bh + 8 * scale, 3 * scale, 4 * scale);
    ctx.fillRect(bx + 17 * scale, floor - bh + 18 * scale, 3 * scale, 4 * scale);
    ctx.fillStyle = "rgba(82, 105, 123, .38)";
  }
  game.gates.forEach((gate) => drawGate(ctx, gate, h, scale));
  // foreground grass bank
  const ground = ctx.createLinearGradient(0, floor, 0, h);
  ground.addColorStop(0, "#74bf83");
  ground.addColorStop(0.13, "#4e9c76");
  ground.addColorStop(1, "#347b6e");
  ctx.fillStyle = ground;
  ctx.fillRect(0, floor, w, h - floor);
  ctx.fillStyle = "rgba(224, 239, 163, .72)";
  ctx.fillRect(0, floor, w, 3 * scale);
  const turfOffset = (game.elapsed * (game.phase === "playing" ? 180 : 24)) % (22 * scale);
  for (let x = -22 * scale; x < w + 22 * scale; x += 22 * scale) {
    const xx = x - turfOffset;
    ctx.strokeStyle = "rgba(233, 242, 177, .55)";
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(xx, floor + 7 * scale);
    ctx.lineTo(xx + 4 * scale, floor - 1 * scale);
    ctx.moveTo(xx + 8 * scale, floor + 9 * scale);
    ctx.lineTo(xx + 13 * scale, floor + 1 * scale);
    ctx.stroke();
  }
  // Bird
  const birdX = w * 0.31;
  const birdScale = scale * clamp(w / 390, 0.82, 1.13);
  const idleBob = game.phase === "ready" ? Math.sin(game.elapsed * 2.8) * 7 * scale : 0;
  const birdAngle = game.phase === "playing" ? clamp(game.velocity / (600 * scale), -0.42, 0.95) : game.phase === "over" ? 0.75 : -0.08;
  drawBird(ctx, birdX, game.birdY + idleBob, birdScale, birdAngle, game.elapsed);
  // Top and bottom vignettes
  const vignette = ctx.createLinearGradient(0, 0, 0, h);
  vignette.addColorStop(0, "rgba(60, 58, 105, .14)");
  vignette.addColorStop(0.2, "transparent");
  vignette.addColorStop(0.76, "transparent");
  vignette.addColorStop(1, "rgba(27, 83, 83, .2)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState>({ phase: "ready", width: 0, height: 0, birdY: 0, velocity: 0, gates: [], score: 0, elapsed: 0, lastSpawn: 0, shake: 0 });
  const audioRef = useRef<AudioContext | null>(null);
  const soundRef = useRef(true);
  const bestRef = useRef(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [newBest, setNewBest] = useState(false);
  const [ready, setReady] = useState(false);

  const setGamePhase = useCallback((next: Phase) => {
    gameRef.current.phase = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    try {
      const storedBest = Number(localStorage.getItem(BEST_KEY)) || 0;
      bestRef.current = storedBest;
      setBest(storedBest);
      const storedSound = localStorage.getItem(SOUND_KEY);
      const enabled = storedSound !== "off";
      soundRef.current = enabled;
      setSoundOn(enabled);
    } catch {
      // The game still works in browsers with storage disabled.
    }
  }, []);

  const playTone = useCallback((kind: "flap" | "score" | "hit") => {
    if (!soundRef.current) return;
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const audio = audioRef.current ?? new AudioContextClass();
      audioRef.current = audio;
      if (audio.state === "suspended") void audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.connect(gain);
      gain.connect(audio.destination);
      const now = audio.currentTime;
      const settings = kind === "flap" ? [440, 650, 0.09] : kind === "score" ? [700, 1020, 0.16] : [220, 90, 0.24];
      oscillator.type = kind === "hit" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(settings[0], now);
      oscillator.frequency.exponentialRampToValueAtTime(settings[1], now + settings[2]);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(kind === "hit" ? 0.11 : 0.07, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + settings[2]);
      oscillator.start(now);
      oscillator.stop(now + settings[2] + 0.015);
    } catch {
      // Audio is an enhancement; muted or restricted browsers can still play.
    }
  }, []);

  const flap = useCallback(() => {
    const game = gameRef.current;
    if (game.phase === "paused" || game.phase === "over") return;
    if (game.phase === "ready") {
      game.phase = "playing";
      game.gates = [];
      game.score = 0;
      game.elapsed = 0;
      game.lastSpawn = 0;
      game.velocity = 0;
      setGamePhase("playing");
      setScore(0);
      setNewBest(false);
    }
    game.velocity = -445 * (game.height / 844);
    playTone("flap");
    if ("vibrate" in navigator) navigator.vibrate?.(9);
  }, [playTone, setGamePhase]);

  const startOver = useCallback(() => {
    const game = gameRef.current;
    game.birdY = game.height * 0.45;
    game.velocity = 0;
    game.gates = [];
    game.score = 0;
    game.elapsed = 0;
    game.lastSpawn = 0;
    setScore(0);
    setNewBest(false);
    setGamePhase("ready");
  }, [setGamePhase]);

  const togglePause = useCallback(() => {
    const game = gameRef.current;
    if (game.phase === "playing") setGamePhase("paused");
    else if (game.phase === "paused") setGamePhase("playing");
  }, [setGamePhase]);

  const toggleSound = useCallback(() => {
    const enabled = !soundRef.current;
    soundRef.current = enabled;
    setSoundOn(enabled);
    try { localStorage.setItem(SOUND_KEY, enabled ? "on" : "off"); } catch { /* no-op */ }
    if (enabled) playTone("flap");
  }, [playTone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    let raf = 0;
    let previous = 0;
    let dpr = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const game = gameRef.current;
      game.width = rect.width;
      game.height = rect.height;
      if (!ready) {
        game.birdY = rect.height * 0.45;
        setReady(true);
      } else if (game.phase !== "playing" && game.phase !== "paused") {
        game.birdY = rect.height * 0.45;
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const frame = (now: number) => {
      const game = gameRef.current;
      const dt = previous ? Math.min((now - previous) / 1000, 0.032) : 0;
      previous = now;
      game.elapsed += dt;
      if (game.phase === "playing") {
        const s = game.height / 844;
        const birdX = game.width * 0.31;
        const birdR = 15 * s * clamp(game.width / 390, 0.82, 1.13);
        const ground = game.height - 76 * s;
        const speed = (174 + Math.min(game.score * 2, 48)) * s;
        const gapSize = Math.max(166 * s, Math.min(192 * s, game.height * 0.225));
        game.velocity += 1390 * s * dt;
        game.birdY += game.velocity * dt;
        game.gates.forEach((gate) => {
          gate.x -= speed * dt;
          if (!gate.scored && gate.x + 75 * s < birdX) {
            gate.scored = true;
            game.score += 1;
            setScore(game.score);
            playTone("score");
            if (game.score > bestRef.current) {
              bestRef.current = game.score;
              setBest(game.score);
              setNewBest(true);
              try { localStorage.setItem(BEST_KEY, String(game.score)); } catch { /* no-op */ }
            }
          }
        });
        game.gates = game.gates.filter((gate) => gate.x > -100 * s);
        if (game.elapsed - game.lastSpawn > 1.48) {
          const margin = gapSize / 2 + 65 * s;
          const minCenter = Math.max(margin, game.height * 0.28);
          const maxCenter = Math.min(ground - margin * 0.16, game.height * 0.73);
          const range = Math.max(1, maxCenter - minCenter);
          game.gates.push({ x: game.width + 15 * s, center: minCenter + Math.random() * range, gap: gapSize, scored: false, seed: Math.floor(Math.random() * 1000) });
          game.lastSpawn = game.elapsed;
        }
        let crashed = game.birdY - birdR < 0 || game.birdY + birdR > ground;
        for (const gate of game.gates) {
          const left = gate.x;
          const right = gate.x + 75 * s;
          if (birdX + birdR > left && birdX - birdR < right) {
            const openingTop = gate.center - gate.gap / 2;
            const openingBottom = gate.center + gate.gap / 2;
            if (game.birdY - birdR < openingTop || game.birdY + birdR > openingBottom) crashed = true;
          }
        }
        if (crashed) {
          game.shake = 0.22;
          setGamePhase("over");
          playTone("hit");
          if ("vibrate" in navigator) navigator.vibrate?.([25, 35, 45]);
        }
      }
      if (game.shake > 0) game.shake = Math.max(0, game.shake - dt);
      drawScene(ctx, game, dpr);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [playTone, ready, setGamePhase]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.code === "ArrowUp") {
        event.preventDefault();
        flap();
      } else if (event.code === "Escape" || event.code === "KeyP") {
        event.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flap, togglePause]);

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    if (phase === "over") startOver();
    else flap();
  };

  return (
    <main className="game-shell" aria-label="Небоход — аркадная игра">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        onPointerDown={onCanvasPointerDown}
        aria-label="Игровое поле. Нажмите, чтобы лететь выше"
      />
      <div className="atmosphere" aria-hidden="true" />
      <header className="topbar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); startOver(); }} aria-label="Небоход — на главную">
          <span className="brand-mark"><span>✦</span></span>
          <span className="brand-name">НЕБОХОД<span className="brand-dot">.</span></span>
        </a>
        <div className="top-actions">
          <div className="best-pill" aria-label={`Рекорд ${best}`}><span className="best-icon">✦</span><span className="best-label">РЕКОРД</span><b>{String(best).padStart(2, "0")}</b></div>
          <button className="icon-button sound-button" onClick={toggleSound} aria-label={soundOn ? "Выключить звук" : "Включить звук"} title={soundOn ? "Звук включен" : "Звук выключен"}>
            {soundOn ? <SoundIcon /> : <MutedIcon />}
          </button>
          {(phase === "playing" || phase === "paused") && <button className="icon-button pause-button" onClick={togglePause} aria-label={phase === "playing" ? "Пауза" : "Продолжить"}>{phase === "playing" ? <PauseIcon /> : <PlayIcon />}</button>}
        </div>
      </header>

      {phase === "playing" && (
        <div className="live-score" aria-live="polite"><span>ПОЛЁТ</span><strong>{String(score).padStart(2, "0")}</strong></div>
      )}

      {phase === "ready" && (
        <section className="intro-card" aria-label="Начать игру">
          <div className="eyebrow"><span className="eyebrow-line" /> АРКАДА НА ОДИН ПАЛЕЦ <span className="eyebrow-line" /></div>
          <h1>Поймай<br /><em>ветер.</em></h1>
          <p className="intro-copy">Одно касание — и ты в небе.<br />Проведи своего друга сквозь облака.</p>
          <button className="start-button" onClick={flap}><span>В ПОЛЁТ</span><span className="button-arrow">↗</span></button>
          <div className="control-hint"><span className="tap-glyph"><span /></span><span>Нажимай, чтобы взлететь</span></div>
        </section>
      )}

      {phase === "playing" && (
        <button className="tap-hint" onClick={flap} aria-label="Нажмите, чтобы взлететь"><span className="tap-ring">↑</span><span>КАСАНИЕ = ВЗМАХ</span></button>
      )}

      {phase === "paused" && (
        <section className="result-card pause-card" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="result-icon pause-emblem"><PlayIcon /></div>
          <p className="eyebrow">ПЕРЕДЫШКА</p>
          <h2 id="pause-title">Пауза</h2>
          <p className="result-copy">Небо подождёт. Готов продолжить?</p>
          <button className="start-button" onClick={togglePause}><span>ПРОДОЛЖИТЬ</span><span className="button-arrow">↗</span></button>
        </section>
      )}

      {phase === "over" && (
        <section className="result-card" role="dialog" aria-modal="true" aria-labelledby="result-title">
          <div className="result-icon"><span>✦</span></div>
          <p className="eyebrow">ПОЛЁТ ЗАВЕРШЁН</p>
          <h2 id="result-title">Ещё попытка?</h2>
          <div className="score-summary"><div><span>СЧЁТ</span><b>{String(score).padStart(2, "0")}</b></div><i /><div><span>РЕКОРД</span><b>{String(best).padStart(2, "0")}</b></div></div>
          <p className="result-copy">{newBest ? "Новый личный рекорд! Так держать." : "Каждый взмах — ближе к рекорду."}</p>
          <button className="start-button" onClick={startOver}><span>ПОПРОБОВАТЬ СНОВА</span><span className="button-arrow">↗</span></button>
        </section>
      )}

      <footer className={`bottom-bar ${phase === "playing" ? "bottom-playing" : ""}`}>
        <span>СОЗДАНО ДЛЯ СВОБОДНОГО ПОЛЁТА</span>
        <span className="footer-sparkle">✳</span>
        <span>ЛУЧШИЙ РЕЗУЛЬТАТ <b>{String(best).padStart(2, "0")}</b></span>
      </footer>
    </main>
  );
}

function SoundIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z" /><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11" /></svg>;
}
function MutedIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z" /><path d="m17 9 5 6m0-6-5 6" /></svg>;
}
function PauseIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6v12M16 6v12" /></svg>;
}
function PlayIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 10 6-10 6V6Z" /></svg>;
}
