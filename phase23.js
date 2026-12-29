window.PrismPhases[23] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 86, y: 290, nozzleOffset: 36 };
  const CONFLUENCE_ANGLE = Math.atan2(83, 193) / L.DEG; // ~23.27°

  // Five interconnected rotating prisms:
  // P-1 (0°) splits → P-2 & P-3
  // P-2 (+12°) splits → P-4 (0°) & RX-2 (+23.3°)
  // P-3 (-12°) splits → RX-2 (-23.3°) & P-5 (0°)
  // P-4 (-8°) → RX-1 (RED)
  // P-5 (+11°) → RX-3 (BLUE)
  const INITIAL_ANGLES = [-14, -10, 12, 18, -18];
  const prisms = [
    {
      id: "P-1",
      x: 215,
      y: 290,
      radius: 34,
      captureRadius: 18,
      halfSpread: 23.3,
      angle: INITIAL_ANGLES[0],
      outputs: [{ color: "#f08a4b" }, { color: "#4d86cf" }],
      powered: true
    },
    {
      id: "P-2",
      x: 402,
      y: 207,
      radius: 30,
      captureRadius: 18,
      halfSpread: CONFLUENCE_ANGLE / 2,
      angle: INITIAL_ANGLES[1],
      outputs: [{ color: "#e05a52" }, { color: "#7db33f" }],
      powered: false
    },
    {
      id: "P-3",
      x: 402,
      y: 373,
      radius: 30,
      captureRadius: 18,
      halfSpread: CONFLUENCE_ANGLE / 2,
      angle: INITIAL_ANGLES[2],
      outputs: [{ color: "#7db33f" }, { color: "#4d86cf" }],
      powered: false
    },
    {
      id: "P-4",
      x: 595,
      y: 207,
      radius: 28,
      captureRadius: 18,
      halfSpread: 0,
      angle: INITIAL_ANGLES[3],
      outputs: [{ color: "#e05a52" }],
      powered: false
    },
    {
      id: "P-5",
      x: 595,
      y: 373,
      radius: 28,
      captureRadius: 18,
      halfSpread: 0,
      angle: INITIAL_ANGLES[4],
      outputs: [{ color: "#4d86cf" }],
      powered: false
    }
  ];

  const receivers = [
    { id: "RX-1", name: "RED", color: "#e05a52", x: 810, y: 175, hitRadius: 20, need: 1 },
    { id: "RX-2", name: "CORE", color: "#7db33f", x: 595, y: 290, hitRadius: 22, need: 2 },
    { id: "RX-3", name: "BLUE", color: "#4d86cf", x: 810, y: 415, hitRadius: 20, need: 1 }
  ];

  let shell = null;
  let inputs = [];
  let outputs = [];
  let onlineEl = null;
  let rxChips = [];

  let traceResult = null;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let draggingIndex = -1;
  let hoverIndex = -1;

  function traceRay(origin, angleDeg, color, stage, allowedPrisms) {
    const rad = angleDeg * L.DEG;
    const dir = { x: Math.cos(rad), y: Math.sin(rad) };
    let best = null;

    allowedPrisms.forEach((pi) => {
      const p = prisms[pi];
      const h = L.rayCircleHit(origin, dir, p, p.captureRadius);
      if (h && (!best || h.t < best.t)) {
        best = { type: "prism", index: pi, t: h.t, point: { x: p.x, y: p.y } };
      }
    });

    receivers.forEach((rx, ri) => {
      const h = L.rayCircleHit(origin, dir, rx, rx.hitRadius);
      if (h && (!best || h.t < best.t)) {
        best = { type: "receiver", index: ri, t: h.t, point: { x: rx.x, y: rx.y } };
      }
    });

    if (best) return { start: origin, end: best.point, color, stage, hit: best };
    const t = L.rayBoundsHit(origin, dir);
    return {
      start: origin,
      end: { x: origin.x + dir.x * t, y: origin.y + dir.y * t },
      color,
      stage,
      hit: null
    };
  }

  function computeTrace() {
    prisms.forEach((p, i) => {
      p.powered = i === 0;
    });
    const segments = [];
    const rxHits = receivers.map(() => 0);

    // Stage 0: Emitter → P-1
    segments.push({
      start: { x: emitter.x + emitter.nozzleOffset, y: emitter.y },
      end: { x: prisms[0].x, y: prisms[0].y },
      color: "#f2f8d8",
      stage: 0,
      hit: { type: "prism", index: 0 }
    });

    // Stage 1: P-1 → P-2 & P-3
    const stage1 = new Set();
    [prisms[0].angle - prisms[0].halfSpread, prisms[0].angle + prisms[0].halfSpread].forEach((ang, oi) => {
      const seg = traceRay(prisms[0], ang, prisms[0].outputs[oi].color, 1, [1, 2]);
      segments.push(seg);
      if (seg.hit && seg.hit.type === "prism") {
        prisms[seg.hit.index].powered = true;
        stage1.add(seg.hit.index);
      } else if (seg.hit && seg.hit.type === "receiver") {
        rxHits[seg.hit.index] += 1;
      }
    });

    // Stage 2: P-2 & P-3 → P-4, P-5, and dual confluence RX-2
    const stage2 = new Set();
    [1, 2].forEach((pi) => {
      if (!stage1.has(pi)) return;
      const p = prisms[pi];
      [p.angle - p.halfSpread, p.angle + p.halfSpread].forEach((ang, oi) => {
        const seg = traceRay(p, ang, p.outputs[oi].color, 2, [3, 4]);
        segments.push(seg);
        if (seg.hit && seg.hit.type === "prism") {
          prisms[seg.hit.index].powered = true;
          stage2.add(seg.hit.index);
        } else if (seg.hit && seg.hit.type === "receiver") {
          rxHits[seg.hit.index] += 1;
        }
      });
    });

    // Stage 3: P-4 & P-5 → RX-1 & RX-3
    [3, 4].forEach((pi) => {
      if (!stage2.has(pi)) return;
      const p = prisms[pi];
      const seg = traceRay(p, p.angle, p.outputs[0].color, 3, []);
      segments.push(seg);
      if (seg.hit && seg.hit.type === "receiver") {
        rxHits[seg.hit.index] += 1;
      }
    });

    const locked = receivers.map((rx, i) => rxHits[i] >= rx.need);
    return {
      segments,
      rxHits,
      locked,
      onlineCount: prisms.filter((p) => p.powered).length
    };
  }

  function updateUI(showLocks) {
    if (!onlineEl) return;
    prisms.forEach((p, i) => {
      outputs[i].textContent = L.formatAngle(p.angle);
    });
    onlineEl.textContent = `${traceResult.onlineCount} / 5`;

    receivers.forEach((rx, i) => {
      rxChips[i].classList.toggle("locked", showLocks && traceResult.locked[i]);
    });
  }

  function onAngleChange() {
    shell.clearTimers();
    prisms.forEach((p, i) => {
      p.angle = Number(inputs[i].value);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    shell.hideSuccess();
    traceResult = computeTrace();
    updateUI(false);
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    traceResult = computeTrace();
    beamActive = true;
    beamProgress = 0;
    beamEvaluated = false;
    shell.hideHint();
    updateUI(false);
  }

  function reset() {
    shell.clearTimers();
    prisms.forEach((p, i) => {
      p.angle = INITIAL_ANGLES[i];
      if (inputs[i]) inputs[i].value = String(INITIAL_ANGLES[i]);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    traceResult = computeTrace();
    shell.hideSuccess();
    shell.setHint("Power all 5 prisms so P-2 & P-3 converge on RX-2 while P-4/P-5 feed RX-1 & RX-3.");
    updateUI(false);
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateUI(true);

    if (traceResult.locked.every(Boolean)) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("5-prism network energized", "PHASE 23 CLEARED");
      }, 320);
    } else if (traceResult.onlineCount < 3) {
      shell.setHint("Center P-1 near 0° to energize both P-2 and P-3.");
    } else if (traceResult.rxHits[1] < 2) {
      shell.setHint(`RX-2 needs BOTH beams (${traceResult.rxHits[1]}/2). Rotate P-2 (~+12°) and P-3 (~-12°).`);
    } else {
      shell.setHint("Network core locked! Align P-4 (~-8° → RX-1) and P-5 (~+11° → RX-3).");
    }
  }

  function drawPrism(ctx, p, idx) {
    const hovered = hoverIndex === idx || draggingIndex === idx;
    const r = p.radius;
    ctx.save();
    ctx.translate(p.x, p.y);

    ctx.strokeStyle = hovered ? "#2d8799" : p.powered ? "rgba(62, 169, 186, 0.35)" : "rgba(120, 132, 126, 0.2)";
    ctx.lineWidth = hovered ? 1.8 : 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.rotate(p.angle * L.DEG);
    ctx.fillStyle = p.powered ? "rgba(218, 240, 242, 0.72)" : "rgba(216, 222, 218, 0.48)";
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, 0);
    ctx.lineTo(r * 0.66, -r * 0.84);
    ctx.lineTo(r * 0.66, r * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hovered ? "#2d8799" : p.powered ? "#3a6973" : "#7e8a84";
    ctx.lineWidth = hovered ? 3 : 2.3;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.fillStyle = p.powered ? "#3ea9ba" : "#9aa49d";
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const above = idx === 1 || idx === 3;
    const ly = above ? -r - 16 : r + 20;
    ctx.fillStyle = "rgba(237, 240, 233, 0.88)";
    L.roundedRect(ctx, -36, ly - 9, 72, 16, 3);
    ctx.fill();
    ctx.fillStyle = p.powered ? "#243133" : "#7c8882";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${p.id} · ${L.formatAngle(p.angle)}`, 0, ly + 2);
    ctx.restore();
  }

  function drawReceiver(ctx, rx, idx) {
    const locked = beamActive && beamProgress >= 0.9 && traceResult.locked[idx];
    const hits = traceResult ? traceResult.rxHits[idx] : 0;

    ctx.save();
    ctx.translate(rx.x, rx.y);
    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? rx.color : "#b5bfb3";
    ctx.lineWidth = locked ? 2.5 : 1.2;
    L.roundedRect(ctx, -26, -24, 52, 48, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = rx.color;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? rx.color : "#6f7b74";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = rx.color;
    ctx.globalAlpha = locked ? 1 : hits > 0 ? 0.65 : 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, locked ? 7.5 + Math.sin(pulse * 2) * 1.1 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#5c6861";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.textAlign = idx === 1 ? "center" : "left";
    if (idx === 1) {
      ctx.fillText(`${rx.id} (${hits}/${rx.need})`, 0, -30);
    } else {
      ctx.fillText(`${rx.id} / ${rx.name}`, 34, 2);
    }
    ctx.restore();
  }

  function findPrismAt(point) {
    for (let i = 0; i < prisms.length; i++) {
      if (Math.hypot(point.x - prisms[i].x, point.y - prisms[i].y) <= prisms[i].radius + 12) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 23,
    level: 3,
    title: "Prism Lab — Level 3 Phase 23",
    eyebrow: "LEVEL 3 · PHASE 23 / ROTATING PRISM NETWORK",
    heading: "Energize the 5-prism network",
    objective: "Rotate all five prisms so the beam splits, re-converges on the central RX-2 node, and lights both outer receivers.",
    nextPhase: null,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="quantum-strip" style="width:276px" aria-label="Prism network status">
          <p>PRISMS ONLINE <b id="pnOnline">1 / 5</b></p>
          <div class="rgb-targets">
            <span class="split-chip" id="pnRx0" style="--chip-color:#e05a52"><i></i>RX-1</span>
            <span class="split-chip" id="pnRx1" style="--chip-color:#7db33f"><i></i>RX-2</span>
            <span class="split-chip" id="pnRx2" style="--chip-color:#4d86cf"><i></i>RX-3</span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls obstacle-controls";
      shell.controlsBar.innerHTML =
        prisms
          .map(
            (p, idx) => `
          <div class="mini-angle compact-angle">
            <label for="pnIn${idx}">${p.id}</label>
            <input id="pnIn${idx}" type="range" min="-35" max="35" step="1" value="${INITIAL_ANGLES[idx]}" />
            <output id="pnOut${idx}">${L.formatAngle(INITIAL_ANGLES[idx])}</output>
          </div>`
          )
          .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      inputs = prisms.map((_, i) => document.getElementById(`pnIn${i}`));
      outputs = prisms.map((_, i) => document.getElementById(`pnOut${i}`));
      onlineEl = document.getElementById("pnOnline");
      rxChips = [0, 1, 2].map((i) => document.getElementById(`pnRx${i}`));

      inputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 0.9);
        if (beamProgress >= 0.9) updateUI(true);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / 5-NODE ROTATING PRISM NETWORK");
      L.drawBench(
        ctx,
        "DRAG OR SLIDE P-1..P-5 · RX-2 REQUIRES DUAL CONVERGENCE FROM P-2 & P-3",
        "LEVEL 3 · PHASE 23 OF 30"
      );

      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        traceResult.segments.forEach((seg) => {
          ctx.strokeStyle = seg.stage === 0 ? "#8a9889" : seg.color;
          ctx.globalAlpha = 0.36;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      if (beamActive && traceResult) {
        const ranges = [[0, 0.22], [0.22, 0.48], [0.48, 0.76], [0.76, 1.0]];
        traceResult.segments.forEach((seg) => {
          const [startP, endP] = ranges[seg.stage];
          if (beamProgress <= startP) return;
          const local = Math.min(1, (beamProgress - startP) / (endP - startP));
          L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, seg.stage * 0.3, Boolean(seg.hit));
        });
      }

      L.drawEmitter(ctx, emitter, "WHITE / NET", "#f2f8d8");
      prisms.forEach((p, i) => drawPrism(ctx, p, i));
      receivers.forEach((rx, i) => drawReceiver(ctx, rx, i));
    },
    onPointerDown(point) {
      const idx = findPrismAt(point);
      if (idx === -1) return false;
      draggingIndex = idx;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingIndex !== -1) {
        const p = prisms[draggingIndex];
        const angle = Math.atan2(point.y - p.y, point.x - p.x) / L.DEG;
        inputs[draggingIndex].value = String(L.clamp(Math.round(angle), -35, 35));
        onAngleChange();
        return;
      }
      hoverIndex = findPrismAt(point);
      shell.canvas.classList.toggle("can-grab", hoverIndex !== -1);
    },
    onPointerUp() {
      draggingIndex = -1;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
