window.PrismPhases[20] = (() => {
  const L = window.PrismLab;

  // Finale parameters: combines Moving Mirror + Colour Filters + Energy Restrictions + Timed Receivers
  const MAX_ENERGY = 125;
  const ROTATE_COST = 5;
  const LAUNCH_COST = 5;
  const BOUNCE_COST = 5;
  const STEP_DEG = 15;
  const LATCH_DURATION = 16.0;
  const OMEGA = 0.85;

  const emitter = { x: 86, y: 290, nozzleOffset: 38 };
  const barrier = { x: 392, y1: 240, y2: 342 };

  // Two colour filters transforming WHITE light into required receiver wavelengths
  const filters = [
    { id: "FLT-R", reqColor: "red", hex: "#e05a52", x: 392, y1: 138, y2: 202 },
    { id: "FLT-B", reqColor: "blue", hex: "#4d86cf", x: 392, y1: 382, y2: 448 }
  ];

  // Timed, colour-sensitive receivers (both must stay latched together)
  const receivers = [
    { id: "RX-1", colorKey: "red", name: "RED", hex: "#e05a52", x: 565, y: 290, hitRadius: 24, locked: false },
    { id: "RX-2", colorKey: "blue", name: "BLUE", hex: "#4d86cf", x: 735, y: 290, hitRadius: 24, locked: false }
  ];

  // Optimal route (either order) = 105 E total (20 E spare inside 125 E capacitor):
  // Upper RED: M-01 (-45°) → M-02 (moving, -45°) → FLT-R → M-03 (+45°) → RX-1
  // Lower BLUE: M-01 (+45°) → M-04 (+45°) → FLT-B → M-05 (-45°) → RX-2
  const INITIAL_ANGLES = [0, -30, 30, 30, -30];
  const mirrors = [
    { id: "M-01", x: 220, y: 290, halfLength: 36, angle: INITIAL_ANGLES[0], min: -45, max: 45, moving: false },
    { id: "M-02", x: 220, y: 170, baseY: 170, amp: 46, halfLength: 38, angle: INITIAL_ANGLES[1], min: -45, max: 45, moving: true },
    { id: "M-03", x: 565, y: 170, halfLength: 38, angle: INITIAL_ANGLES[2], min: -45, max: 45, moving: false },
    { id: "M-04", x: 220, y: 415, halfLength: 36, angle: INITIAL_ANGLES[3], min: -45, max: 45, moving: false },
    { id: "M-05", x: 735, y: 415, halfLength: 38, angle: INITIAL_ANGLES[4], min: -45, max: 45, moving: false }
  ];

  let shell = null;
  let energyValEl = null;
  let energyFillEl = null;
  let estCostEl = null;
  let latchEl = null;
  let rxChips = [];
  let mirrorOutputs = [];
  let rotateButtons = [];

  let simTime = 0.9;
  let pulse = 0;
  let energyLeft = MAX_ENERGY;
  let latchTimer = 0;
  let latchActive = false;
  let completed = false;
  let activeShot = null; // { trace, progress, evaluated }
  let hoverIndex = -1;

  function colorHex(key) {
    if (key === "red") return "#e05a52";
    if (key === "blue") return "#4d86cf";
    return "#f2f8d8";
  }

  function updateMovingMirror() {
    const wave = Math.sin(simTime * OMEGA);
    mirrors[1].y = mirrors[1].baseY + mirrors[1].amp * wave;
    return wave;
  }

  function traceOpticalPath() {
    const segments = [];
    let curOrigin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    let curDir = { x: 1, y: 0 };
    let curColor = "white";
    let lastMirror = -1;
    let hitRx = null;
    let hitBarrier = false;
    const hitMirrors = [];
    const hitFilters = [];

    for (let step = 0; step < 6; step++) {
      let best = null;

      mirrors.forEach((m, idx) => {
        if (idx === lastMirror) return;
        const { p1, p2 } = L.mirrorEndpoints(m);
        const h = L.raySegmentHit(curOrigin, curDir, p1, p2);
        if (h && (!best || h.t < best.t)) {
          best = { type: "mirror", index: idx, t: h.t, point: h.point };
        }
      });

      const wh = L.raySegmentHit(
        curOrigin,
        curDir,
        { x: barrier.x, y: barrier.y1 },
        { x: barrier.x, y: barrier.y2 }
      );
      if (wh && (!best || wh.t < best.t)) {
        best = { type: "barrier", t: wh.t, point: wh.point };
      }

      receivers.forEach((rx, idx) => {
        const rh = L.rayCircleHit(curOrigin, curDir, rx, rx.hitRadius);
        if (rh && (!best || rh.t < best.t)) {
          best = { type: "receiver", index: idx, t: rh.t, point: { x: rx.x, y: rx.y } };
        }
      });

      const endPt = best
        ? best.point
        : (() => {
            const t = L.rayBoundsHit(curOrigin, curDir);
            return { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t };
          })();
      const maxT = best ? best.t : Infinity;

      // Check if the ray passes through any colour filter before reaching endPt
      let filterHit = null;
      filters.forEach((f, idx) => {
        const fh = L.raySegmentHit(curOrigin, curDir, { x: f.x, y: f.y1 }, { x: f.x, y: f.y2 });
        if (fh && fh.t < maxT && (!filterHit || fh.t < filterHit.t)) {
          filterHit = { f, idx, t: fh.t, point: fh.point };
        }
      });

      if (filterHit) {
        segments.push({ start: curOrigin, end: filterHit.point, color: colorHex(curColor), hit: true, stage: step });
        curColor = filterHit.f.reqColor;
        hitFilters.push(filterHit.idx);
        segments.push({ start: filterHit.point, end: endPt, color: colorHex(curColor), hit: Boolean(best), stage: step + 0.5 });
      } else {
        segments.push({ start: curOrigin, end: endPt, color: colorHex(curColor), hit: Boolean(best), stage: step });
      }

      if (!best) break;
      if (best.type === "barrier") {
        hitBarrier = true;
        break;
      }
      if (best.type === "receiver") {
        const rx = receivers[best.index];
        hitRx = { index: best.index, matched: curColor === rx.colorKey, color: curColor };
        break;
      }

      lastMirror = best.index;
      hitMirrors.push(best.index);
      curOrigin = best.point;
      curDir = L.reflectDir(curDir, mirrors[best.index].angle);
    }

    const fireCost = LAUNCH_COST + hitMirrors.length * BOUNCE_COST;
    return { segments, hitMirrors, hitFilters, hitRx, hitBarrier, fireCost };
  }

  function updateUI(trace) {
    if (!energyValEl) return;
    energyValEl.textContent = `${energyLeft} / ${MAX_ENERGY} E`;
    energyFillEl.style.width = `${L.clamp((energyLeft / MAX_ENERGY) * 100, 0, 100)}%`;
    energyFillEl.classList.toggle("low", energyLeft <= 35);
    energyFillEl.classList.toggle("critical", energyLeft < trace.fireCost && !completed);

    estCostEl.textContent = `${trace.fireCost} E`;
    estCostEl.classList.toggle("over", trace.fireCost > energyLeft);

    latchEl.textContent = completed
      ? "GATE OPEN"
      : latchActive
        ? `${latchTimer.toFixed(1)}s`
        : `${LATCH_DURATION.toFixed(0)}s READY`;
    latchEl.className = completed ? "ready" : latchActive && latchTimer <= 4.5 ? "blocked" : latchActive ? "running" : "";

    receivers.forEach((rx, idx) => {
      rxChips[idx].classList.toggle("locked", rx.locked);
    });

    mirrors.forEach((m, i) => {
      mirrorOutputs[i].textContent = L.formatAngle(m.angle);
    });

    rotateButtons.forEach((btn) => {
      const idx = Number(btn.dataset.mirror);
      const dir = Number(btn.dataset.dir);
      const m = mirrors[idx];
      const next = m.angle + dir * STEP_DEG;
      btn.disabled = completed || energyLeft < ROTATE_COST || next < m.min || next > m.max;
    });
  }

  function rotateMirror(index, dir) {
    if (completed) return;
    const m = mirrors[index];
    const next = m.angle + dir * STEP_DEG;
    if (next < m.min || next > m.max) return;
    if (energyLeft < ROTATE_COST) {
      shell.setHint("Capacitor too low to rotate. Press RESET to recharge to 125 E.");
      return;
    }

    m.angle = next;
    energyLeft -= ROTATE_COST;
    const trace = traceOpticalPath();
    updateUI(trace);
  }

  function fire() {
    if (completed) return;
    updateMovingMirror();
    const trace = traceOpticalPath();

    if (trace.fireCost > energyLeft) {
      shell.setHint(`Insufficient energy: shot needs ${trace.fireCost} E, ${energyLeft} E left. Press RESET.`);
      updateUI(trace);
      return;
    }

    shell.clearTimers();
    energyLeft -= trace.fireCost;
    activeShot = { trace, progress: 0, evaluated: false };
    shell.hideHint();
    updateUI(trace);
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = INITIAL_ANGLES[i];
    });
    receivers.forEach((rx) => {
      rx.locked = false;
    });
    energyLeft = MAX_ENERGY;
    latchTimer = 0;
    latchActive = false;
    completed = false;
    activeShot = null;
    simTime = 0.9;
    shell.hideSuccess();
    shell.setHint("Lock RED (RX-1 via moving M-02 & FLT-R) and BLUE (RX-2 via FLT-B) within 125 E & 16s latch.");
    updateMovingMirror();
    updateUI(traceOpticalPath());
  }

  function evaluateShot() {
    if (!activeShot || activeShot.evaluated) return;
    activeShot.evaluated = true;
    const t = activeShot.trace;

    if (t.hitRx && t.hitRx.matched) {
      const rx = receivers[t.hitRx.index];
      rx.locked = true;
      if (receivers.every((r) => r.locked)) {
        completed = true;
        latchActive = false;
        shell.scheduleTimer(() => {
          shell.showSuccess(`Level 3 Unlocked! (${energyLeft} E left)`, "LEVEL 3 UNLOCKED");
        }, 320);
      } else {
        if (!latchActive) {
          latchActive = true;
          latchTimer = LATCH_DURATION;
        }
        const other = receivers.find((r) => !r.locked);
        shell.setHint(`${rx.id} (${rx.name}) latched! Route ${other.name} into ${other.id} before ${latchTimer.toFixed(1)}s expires.`);
      }
    } else if (t.hitRx && !t.hitRx.matched) {
      shell.setHint(`Wrong colour! ${receivers[t.hitRx.index].id} needs ${receivers[t.hitRx.index].name} filtered light.`);
    } else if (t.hitBarrier) {
      shell.setHint("Blocked by center maze wall. Redirect M-01 upward (-45°) or downward (+45°).");
    } else if (t.hitMirrors.includes(1) && !t.hitMirrors.includes(2)) {
      shell.setHint("Missed M-03 — fire as moving mirror M-02 crosses its center alignment tick.");
    } else {
      shell.setHint(`Shot missed (${energyLeft} E left). Check mirror angles or press RESET.`);
    }
    updateUI(t);
  }

  function drawMazeElements(ctx) {
    // Vertical rail behind moving mirror M-02
    const m2 = mirrors[1];
    ctx.save();
    ctx.strokeStyle = "#bcc5b9";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(m2.x, m2.baseY - m2.amp - 10);
    ctx.lineTo(m2.x, m2.baseY + m2.amp + 10);
    ctx.stroke();

    const aligned = Math.abs(m2.y - m2.baseY) <= 22;
    ctx.strokeStyle = aligned ? "#84a91f" : "rgba(132, 169, 31, 0.45)";
    ctx.lineWidth = aligned ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(m2.x - 18, m2.baseY);
    ctx.lineTo(m2.x - 7, m2.baseY);
    ctx.moveTo(m2.x + 7, m2.baseY);
    ctx.lineTo(m2.x + 18, m2.baseY);
    ctx.stroke();
    ctx.restore();

    // Central maze barrier
    ctx.save();
    ctx.fillStyle = "#323f3a";
    L.roundedRect(ctx, barrier.x - 9, barrier.y1, 18, barrier.y2 - barrier.y1, 3);
    ctx.fill();
    ctx.strokeStyle = "#18211f";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#7a867e";
    ctx.font = '500 7.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("WALL", barrier.x, barrier.y1 - 6);
    ctx.restore();

    // Colour filter panes (Red & Blue)
    filters.forEach((f) => {
      ctx.save();
      ctx.fillStyle = f.hex;
      ctx.globalAlpha = 0.28;
      L.roundedRect(ctx, f.x - 7, f.y1, 14, f.y2 - f.y1, 3);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = f.hex;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = f.hex;
      ctx.font = '500 8px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(f.id, f.x, f.y1 - 7);
      ctx.restore();
    });
  }

  function drawReceiver(ctx, rx) {
    ctx.save();
    ctx.translate(rx.x, rx.y);

    ctx.fillStyle = rx.locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = rx.locked ? rx.hex : "#b5bfb3";
    ctx.lineWidth = rx.locked ? 2.5 : 1.2;
    L.roundedRect(ctx, -30, -26, 60, 52, 5);
    ctx.fill();
    ctx.stroke();

    if (rx.locked) {
      ctx.shadowColor = rx.hex;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = rx.locked ? rx.hex : "#6f7b74";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = rx.hex;
    ctx.globalAlpha = rx.locked ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, rx.locked ? 8 + Math.sin(pulse * 2) * 1.2 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Small latch progress arc when this receiver is waiting on the other
    if (rx.locked && latchActive && !completed) {
      ctx.strokeStyle = latchTimer <= 4.5 ? "#d96d68" : rx.hex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (latchTimer / LATCH_DURATION));
      ctx.stroke();
    }

    ctx.fillStyle = "#5c6861";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${rx.id} / ${rx.name}`, 0, -34);
    ctx.fillStyle = rx.locked ? rx.hex : "#8a968f";
    ctx.font = '500 7.5px "DM Mono", monospace';
    ctx.fillText(rx.locked ? "LATCHED" : "OPEN", 0, 38);
    ctx.restore();
  }

  function findMirrorAt(point) {
    for (let i = 0; i < mirrors.length; i++) {
      if (Math.hypot(point.x - mirrors[i].x, point.y - mirrors[i].y) <= mirrors[i].halfLength + 10) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 20,
    title: "Prism Lab — Level 2 Finale (Phase 20)",
    eyebrow: "PHASE 20 / REFLECTIVE MAZE ESCAPE",
    heading: "Unlock Level 3",
    objective: "Combine the moving mirror (M-02), colour filters (FLT-R / FLT-B), energy budget (125 E), and timed receiver latches to escape Level 2.",
    nextPhase: null,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="escape-strip" aria-label="Maze escape telemetry">
          <p>CAPACITOR <b id="e20Val">125 / 125 E</b></p>
          <div class="energy-bar">
            <div class="energy-fill" id="e20Fill" style="width:100%"></div>
          </div>
          <div class="escape-rx">
            <span class="split-chip" id="e20Rx0" style="--chip-color:#e05a52"><i></i>RX-1 RED</span>
            <span class="split-chip" id="e20Rx1" style="--chip-color:#4d86cf"><i></i>RX-2 BLUE</span>
          </div>
          <div class="split-meta">
            <span>SHOT EST <b id="e20Est">5 E</b></span>
            <span>LATCH <b id="e20Latch">16s READY</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls escape-controls";
      shell.controlsBar.innerHTML =
        mirrors
          .map(
            (m, idx) => `
          <div class="step-control compact-step">
            <span class="step-id${m.moving ? " moving-tag" : ""}">${m.id}</span>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="-1" type="button" title="Rotate -15° (-5E)">↺</button>
            <output id="e20m${idx}">${L.formatAngle(m.angle)}</output>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="1" type="button" title="Rotate +15° (-5E)">↻</button>
          </div>`
          )
          .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      energyValEl = document.getElementById("e20Val");
      energyFillEl = document.getElementById("e20Fill");
      estCostEl = document.getElementById("e20Est");
      latchEl = document.getElementById("e20Latch");
      rxChips = [document.getElementById("e20Rx0"), document.getElementById("e20Rx1")];
      mirrorOutputs = mirrors.map((_, i) => document.getElementById(`e20m${i}`));
      rotateButtons = [...shell.controlsBar.querySelectorAll(".mirror-step-btn")];

      rotateButtons.forEach((btn) => {
        btn.addEventListener("click", () => rotateMirror(Number(btn.dataset.mirror), Number(btn.dataset.dir)));
      });
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!completed) {
        simTime += dt;
      }
      updateMovingMirror();

      if (latchActive && !completed) {
        latchTimer = Math.max(0, latchTimer - dt);
        if (latchTimer <= 0) {
          latchActive = false;
          receivers.forEach((rx) => {
            rx.locked = false;
          });
          shell.setHint("Latch expired! Re-route and lock both receivers within 16s.");
        }
      }

      if (activeShot && activeShot.progress < 1) {
        activeShot.progress = Math.min(1, activeShot.progress + dt * 1.9);
        if (activeShot.progress >= 1) evaluateShot();
      }

      updateUI(traceOpticalPath());
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / LEVEL 2 FINALE — INTERCONNECTED MAZE ESCAPE");
      L.drawBench(
        ctx,
        "ROTATE ±15° (-5E) · FIRE (-5E + 5E/BOUNCE) · M-02 MOVES ON RAIL",
        "CLEAR BOTH FILTERED RECEIVERS TO UNLOCK LEVEL 3"
      );

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirrors[3].x, mirrors[3].y + 22, "#9ea99e");
      L.drawMountPost(ctx, mirrors[4].x, mirrors[4].y + 22, "#9ea99e");

      drawMazeElements(ctx);

      const liveTrace = traceOpticalPath();
      // Live preview ray
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      liveTrace.segments.forEach((seg) => {
        ctx.strokeStyle = seg.color === "#f2f8d8" ? "#8d9c8b" : seg.color;
        ctx.globalAlpha = 0.44;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(seg.start.x, seg.start.y);
        ctx.lineTo(seg.end.x, seg.end.y);
        ctx.stroke();
      });
      ctx.restore();

      // Active fired shot
      if (activeShot) {
        const count = activeShot.trace.segments.length;
        activeShot.trace.segments.forEach((seg, idx) => {
          const segStart = idx / count;
          const segEnd = (idx + 1) / count;
          if (activeShot.progress <= segStart) return;
          const local = Math.min(1, (activeShot.progress - segStart) / (segEnd - segStart));
          L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, idx * 0.3, seg.hit);
        });
      }

      L.drawEmitter(ctx, emitter, "WHITE / 125E", "#f2f8d8");

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, {
          active: liveTrace.hitMirrors.includes(i),
          hovered: hoverIndex === i,
          moving: m.moving
        });
        ctx.save();
        const ly = i === 1 || i === 2 ? m.y - 42 : m.y + 42;
        ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
        L.roundedRect(ctx, m.x - 36, ly - 9, 72, 16, 3);
        ctx.fill();
        ctx.fillStyle = m.moving ? "#b85c26" : "#27322f";
        ctx.font = '500 8px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 2);
        ctx.restore();
      });

      receivers.forEach((rx) => drawReceiver(ctx, rx));
    },
    onPointerDown(point) {
      const idx = findMirrorAt(point);
      if (idx === -1) return false;
      rotateMirror(idx, point.x < mirrors[idx].x ? -1 : 1);
      return true;
    },
    onPointerMove(point) {
      hoverIndex = findMirrorAt(point);
      shell.canvas.classList.toggle("can-grab", hoverIndex !== -1);
    },
    onPointerUp() {},
    fire,
    reset
  };
})();
