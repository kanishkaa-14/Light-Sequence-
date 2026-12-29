window.PrismPhases[27] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 88, y: 175, nozzleOffset: 38 };
  const receiver = { x: 810, y: 405, label: "RX-27", hitRadius: 24 };

  // Trap walls that catch misdirected beams
  const trapWalls = [
    { x1: 430, y1: 235, x2: 430, y2: 345 }
  ];

  // 4 mirrors: M-02 & M-03 start in blocking/trap orientations!
  // Solution: M-01 (+45°) → M-02 (-45°) → M-03 (+45°) → M-04 (-45°) → RX-27
  const INITIAL_ANGLES = [25, 0, 0, -25];
  const mirrors = [
    { id: "M-01", x: 240, y: 175, halfLength: 36, angle: INITIAL_ANGLES[0], min: -65, max: 65 },
    { id: "M-02", x: 240, y: 405, halfLength: 36, angle: INITIAL_ANGLES[1], min: -65, max: 65 },
    { id: "M-03", x: 560, y: 405, halfLength: 36, angle: INITIAL_ANGLES[2], min: -65, max: 65 },
    { id: "M-04", x: 560, y: 175, halfLength: 36, angle: INITIAL_ANGLES[3], min: -65, max: 65 }
  ];

  let shell = null;
  let inputs = [];
  let outputs = [];
  let statusEl = null;
  let bounceEl = null;

  let traceResult = null;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let draggingIndex = -1;
  let hoverIndex = -1;

  function traceOpticalPath() {
    const segments = [];
    let curOrigin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    let curDir = { x: 1, y: 0 };
    let lastMirror = -1;
    let hitReceiver = false;
    let hitTrap = false;
    const hitMirrors = [];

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

      trapWalls.forEach((w) => {
        const h = L.raySegmentHit(curOrigin, curDir, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
        if (h && (!best || h.t < best.t)) {
          best = { type: "trap", t: h.t, point: h.point };
        }
      });

      const rh = L.rayCircleHit(curOrigin, curDir, receiver, receiver.hitRadius);
      if (rh && (!best || rh.t < best.t)) {
        best = { type: "receiver", t: rh.t, point: { x: receiver.x, y: receiver.y } };
      }

      if (!best) {
        const t = L.rayBoundsHit(curOrigin, curDir);
        segments.push({
          start: curOrigin,
          end: { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t },
          hit: false,
          stage: step
        });
        break;
      }

      segments.push({ start: curOrigin, end: best.point, hit: true, stage: step });
      if (best.type === "trap") {
        hitTrap = true;
        break;
      }
      if (best.type === "receiver") {
        hitReceiver = true;
        break;
      }

      lastMirror = best.index;
      hitMirrors.push(best.index);
      curOrigin = best.point;
      curDir = L.reflectDir(curDir, mirrors[best.index].angle);
    }

    return { segments, hitMirrors, hitReceiver, hitTrap };
  }

  function updateUI() {
    if (!statusEl) return;
    mirrors.forEach((m, i) => {
      outputs[i].textContent = L.formatAngle(m.angle);
    });
    bounceEl.textContent = `${traceResult.hitMirrors.length} / 4`;

    if (completed) {
      statusEl.textContent = "ESCAPED";
      statusEl.className = "ready";
    } else if (traceResult.hitTrap) {
      statusEl.textContent = "TRAPPED";
      statusEl.className = "blocked";
    } else if (traceResult.hitReceiver) {
      statusEl.textContent = "PATH CLEAR";
      statusEl.className = "ready";
    } else {
      statusEl.textContent = "ALIGNING";
      statusEl.className = "";
    }
  }

  function onAngleChange() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = Number(inputs[i].value);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    shell.hideSuccess();
    traceResult = traceOpticalPath();
    updateUI();
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    traceResult = traceOpticalPath();
    beamActive = true;
    beamProgress = 0;
    beamEvaluated = false;
    shell.hideHint();
    updateUI();
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = INITIAL_ANGLES[i];
      if (inputs[i]) inputs[i].value = String(INITIAL_ANGLES[i]);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    traceResult = traceOpticalPath();
    shell.hideSuccess();
    shell.setHint("Clear the mirror trap: route M-01 (+45°) → M-02 (-45°) → M-03 (+45°) → M-04 (-45°) → RX-27.");
    updateUI();
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateUI();

    if (traceResult.hitReceiver) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("Mirror trap cleared", "PHASE 27 CLEARED");
      }, 300);
    } else if (traceResult.hitTrap) {
      shell.setHint("Beam hit the central trap wall! Adjust mirror angles to bypass it.");
    } else {
      shell.setHint("Beam missed RX-27. Check M-02 (-45°), M-03 (+45°), and M-04 (-45°).");
    }
  }

  function findMirrorAt(point) {
    for (let i = 0; i < mirrors.length; i++) {
      if (Math.hypot(point.x - mirrors[i].x, point.y - mirrors[i].y) <= mirrors[i].halfLength + 12) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 27,
    level: 3,
    title: "Prism Lab — Level 3 Phase 27",
    eyebrow: "LEVEL 3 · PHASE 27 / MIRROR TRAP",
    heading: "Navigate the mirror trap",
    objective: "Incorrectly angled mirrors trap or block the beam. Align all four reflectors to thread around the central barrier into RX-27.",
    nextPhase: null,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="rev-strip" aria-label="Mirror trap status">
          <p>TRAP STATUS <b id="mtStatus">ALIGNING</b></p>
          <div class="split-meta">
            <span>MIRRORS HIT <b id="mtBounces">0 / 4</b></span>
            <span>TARGET <b>RX-27</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls quantum-controls";
      shell.controlsBar.innerHTML =
        mirrors
          .map(
            (m, idx) => `
          <div class="mini-angle compact-angle">
            <label for="mtIn${idx}">${m.id}</label>
            <input id="mtIn${idx}" type="range" min="-65" max="65" step="1" value="${INITIAL_ANGLES[idx]}" />
            <output id="mtOut${idx}">${L.formatAngle(INITIAL_ANGLES[idx])}</output>
          </div>`
          )
          .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      inputs = [0, 1, 2, 3].map((i) => document.getElementById(`mtIn${i}`));
      outputs = [0, 1, 2, 3].map((i) => document.getElementById(`mtOut${i}`));
      statusEl = document.getElementById("mtStatus");
      bounceEl = document.getElementById("mtBounces");

      inputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 0.95);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / MIRROR TRAP CHAMBER");
      L.drawBench(
        ctx,
        "DRAG MIRRORS OR USE SLIDERS · THREAD AROUND THE CENTRAL TRAP WALL",
        "LEVEL 3 · PHASE 27 OF 30"
      );

      // Trap wall
      trapWalls.forEach((w) => {
        ctx.save();
        ctx.fillStyle = "#323f3a";
        L.roundedRect(ctx, w.x1 - 9, w.y1, 18, w.y2 - w.y1, 3);
        ctx.fill();
        ctx.strokeStyle = "#18211f";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#7a867e";
        ctx.font = '500 7.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText("TRAP WALL", w.x1, w.y1 - 8);
        ctx.restore();
      });

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirrors[1].x, mirrors[1].y + 22, "#9ea99e");
      L.drawMountPost(ctx, mirrors[2].x, mirrors[2].y + 22, "#9ea99e");

      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        ctx.strokeStyle = traceResult.hitTrap ? "#ff9e62" : "#3ea9ba";
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 2;
        traceResult.segments.forEach((seg) => {
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      if (beamActive && traceResult) {
        const count = traceResult.segments.length;
        traceResult.segments.forEach((seg, idx) => {
          const segStart = idx / count;
          const segEnd = (idx + 1) / count;
          if (beamProgress <= segStart) return;
          const local = Math.min(1, (beamProgress - segStart) / (segEnd - segStart));
          L.drawLaserSegment(
            ctx,
            seg.start,
            seg.end,
            traceResult.hitTrap ? "#ff9e62" : "#b9e45b",
            local,
            pulse,
            idx * 0.3,
            seg.hit
          );
        });
      }

      L.drawEmitter(ctx, emitter, "BEAM / 532nm", "#edf6cf");

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, {
          active: traceResult && traceResult.hitMirrors.includes(i),
          hovered: hoverIndex === i || draggingIndex === i,
          moving: false
        });
        ctx.save();
        const ly = i === 0 || i === 3 ? m.y - 42 : m.y + 42;
        ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
        L.roundedRect(ctx, m.x - 38, ly - 9, 76, 16, 3);
        ctx.fill();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 2);
        ctx.restore();
      });

      // Receiver RX-27
      const locked = beamActive && beamProgress >= 1 && traceResult.hitReceiver;
      ctx.save();
      ctx.translate(receiver.x, receiver.y);
      ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
      ctx.strokeStyle = locked ? "#84a91f" : "#b5bfb3";
      ctx.lineWidth = locked ? 2.5 : 1.2;
      L.roundedRect(ctx, -28, -26, 56, 52, 5);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = locked ? "#84a91f" : "#6f7b74";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = locked ? "#b9e45b" : "#98a49c";
      ctx.beginPath();
      ctx.arc(0, 0, locked ? 8 + Math.sin(pulse * 2) * 1.2 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5c6861";
      ctx.font = '500 9px "DM Mono", monospace';
      ctx.textAlign = "left";
      ctx.fillText(receiver.label, 36, -2);
      ctx.fillStyle = locked ? "#84a91f" : "#8a968f";
      ctx.font = '500 8px "DM Mono", monospace';
      ctx.fillText(locked ? "LOCKED" : "OPEN", 36, 10);
      ctx.restore();
    },
    onPointerDown(point) {
      const idx = findMirrorAt(point);
      if (idx === -1) return false;
      draggingIndex = idx;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingIndex !== -1) {
        const m = mirrors[draggingIndex];
        let raw = Math.atan2(point.y - m.y, point.x - m.x) / L.DEG;
        while (raw > 90) raw -= 180;
        while (raw < -90) raw += 180;
        inputs[draggingIndex].value = String(L.clamp(Math.round(raw), m.min, m.max));
        onAngleChange();
        return;
      }
      hoverIndex = findMirrorAt(point);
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
