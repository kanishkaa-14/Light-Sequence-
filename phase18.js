window.PrismPhases[18] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 92, y: 230, nozzleOffset: 38 };
  const receiver = { x: 520, y: 268, label: "RX-18", hitRadius: 24 };

  // Solid barrier wall shielding RX-18 from straight-line shots
  const barrier = { x: 482, y1: 212, y2: 308 };

  // Player-adjustable ordinary mirrors: solution (+45°, +45°, +45°)
  const INITIAL_ANGLES = [15, -15, 0];
  const mirrors = [
    { id: "M-01", x: 270, y: 230, halfLength: 36, angle: INITIAL_ANGLES[0], min: -75, max: 75 },
    { id: "M-02", x: 270, y: 405, halfLength: 36, angle: INITIAL_ANGLES[1], min: -75, max: 75 },
    { id: "M-03", x: 440, y: 345, halfLength: 36, angle: INITIAL_ANGLES[2], min: -75, max: 75 }
  ];

  // Special corner-cube reverse mirrors (retroreflectors):
  // Incoming beam reverses 180° back along a parallel shifted lane.
  const reversers = [
    {
      id: "REV-1",
      orientation: "horizontal", // catches beam travelling RIGHT, reverses LEFT at y + offset
      x: 690,
      entryY: 405,
      exitY: 345,
      halfHeight: 42,
      width: 30
    },
    {
      id: "REV-2",
      orientation: "vertical", // catches beam travelling UP, reverses DOWN at x + offset
      entryX: 440,
      exitX: 520,
      y: 170,
      halfWidth: 52,
      height: 28
    }
  ];

  let shell = null;
  let inputs = [];
  let outputs = [];
  let revHitsEl = null;
  let bouncesEl = null;
  let statusEl = null;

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
    let lastEntity = "";
    let hitReceiver = false;
    let hitBarrier = false;
    const hitMirrors = [];
    const hitReversers = [];

    for (let step = 0; step < 9; step++) {
      let best = null;

      mirrors.forEach((m, idx) => {
        if (lastEntity === `m${idx}`) return;
        const { p1, p2 } = L.mirrorEndpoints(m);
        const hit = L.raySegmentHit(curOrigin, curDir, p1, p2);
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "mirror", index: idx, t: hit.t, point: hit.point };
        }
      });

      // REV-1: vertical entry mouth facing LEFT
      const rev1 = reversers[0];
      if (lastEntity !== "r0" && curDir.x > 0.25) {
        const hit = L.raySegmentHit(
          curOrigin,
          curDir,
          { x: rev1.x, y: rev1.entryY - 22 },
          { x: rev1.x, y: rev1.entryY + 22 }
        );
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "reverser", index: 0, t: hit.t, point: hit.point };
        }
      }

      // REV-2: horizontal entry mouth facing DOWN
      const rev2 = reversers[1];
      if (lastEntity !== "r1" && curDir.y < -0.25) {
        const hit = L.raySegmentHit(
          curOrigin,
          curDir,
          { x: rev2.entryX - 22, y: rev2.y },
          { x: rev2.entryX + 22, y: rev2.y }
        );
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "reverser", index: 1, t: hit.t, point: hit.point };
        }
      }

      const wallHit = L.raySegmentHit(
        curOrigin,
        curDir,
        { x: barrier.x, y: barrier.y1 },
        { x: barrier.x, y: barrier.y2 }
      );
      if (wallHit && (!best || wallHit.t < best.t)) {
        best = { type: "barrier", t: wallHit.t, point: wallHit.point };
      }

      const rxHit = L.rayCircleHit(curOrigin, curDir, receiver, receiver.hitRadius);
      if (rxHit && (!best || rxHit.t < best.t)) {
        best = { type: "receiver", t: rxHit.t, point: { x: receiver.x, y: receiver.y } };
      }

      if (!best) {
        const t = L.rayBoundsHit(curOrigin, curDir);
        segments.push({
          start: curOrigin,
          end: { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t },
          hit: false,
          color: hitReversers.length ? "#8b6fd9" : "#b9e45b",
          stage: step
        });
        break;
      }

      const segColor = hitReversers.length ? "#9f84eb" : "#b9e45b";
      segments.push({ start: curOrigin, end: best.point, hit: true, color: segColor, stage: step });

      if (best.type === "barrier") {
        hitBarrier = true;
        break;
      }
      if (best.type === "receiver") {
        hitReceiver = true;
        break;
      }

      if (best.type === "mirror") {
        lastEntity = `m${best.index}`;
        hitMirrors.push(best.index);
        curOrigin = best.point;
        curDir = L.reflectDir(curDir, mirrors[best.index].angle);
      } else if (best.type === "reverser") {
        lastEntity = `r${best.index}`;
        hitReversers.push(best.index);
        if (best.index === 0) {
          // Internal corner-cube flip across REV-1 (RIGHT → LEFT)
          const backX = rev1.x + rev1.width - 6;
          segments.push({ start: best.point, end: { x: backX, y: rev1.entryY }, hit: true, color: "#9f84eb", stage: step + 0.3 });
          segments.push({ start: { x: backX, y: rev1.entryY }, end: { x: backX, y: rev1.exitY }, hit: true, color: "#9f84eb", stage: step + 0.6 });
          segments.push({ start: { x: backX, y: rev1.exitY }, end: { x: rev1.x, y: rev1.exitY }, hit: true, color: "#9f84eb", stage: step + 0.8 });
          curOrigin = { x: rev1.x, y: rev1.exitY };
          curDir = { x: -1, y: 0 };
        } else {
          // Internal corner-cube flip across REV-2 (UP → DOWN)
          const topY = rev2.y - rev2.height + 6;
          segments.push({ start: best.point, end: { x: rev2.entryX, y: topY }, hit: true, color: "#55a6c7", stage: step + 0.3 });
          segments.push({ start: { x: rev2.entryX, y: topY }, end: { x: rev2.exitX, y: topY }, hit: true, color: "#55a6c7", stage: step + 0.6 });
          segments.push({ start: { x: rev2.exitX, y: topY }, end: { x: rev2.exitX, y: rev2.y }, hit: true, color: "#55a6c7", stage: step + 0.8 });
          curOrigin = { x: rev2.exitX, y: rev2.y };
          curDir = { x: 0, y: 1 };
        }
      }
    }

    return { segments, hitMirrors, hitReversers, hitReceiver, hitBarrier };
  }

  function updateUI() {
    if (!revHitsEl) return;
    mirrors.forEach((m, i) => {
      outputs[i].textContent = L.formatAngle(m.angle);
    });
    revHitsEl.textContent = `${traceResult.hitReversers.length} / 2`;
    bouncesEl.textContent = `${traceResult.hitMirrors.length} / 3`;

    if (completed) {
      statusEl.textContent = "LOCKED";
      statusEl.className = "ready";
    } else if (traceResult.hitReceiver) {
      statusEl.textContent = "ROUTE READY";
      statusEl.className = "ready";
    } else if (traceResult.hitReversers.length > 0) {
      statusEl.textContent = "REVERSED";
      statusEl.className = "reversed";
    } else if (traceResult.hitBarrier) {
      statusEl.textContent = "BLOCKED";
      statusEl.className = "blocked";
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
    shell.setHint("Use REV-1 & REV-2 (180° reverse mirrors) to loop behind the barrier into RX-18.");
    updateUI();
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateUI();

    if (traceResult.hitReceiver) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("Reverse-reflection loop locked", "NEXT: PHASE 19");
      }, 300);
    } else if (!traceResult.hitReversers.includes(0)) {
      shell.setHint("Route down via M-01 (+45°) and right via M-02 (+45°) into REV-1.");
    } else if (!traceResult.hitReversers.includes(1)) {
      shell.setHint("REV-1 flipped the beam left! Tilt M-03 (+45°) to send it UP into REV-2.");
    } else {
      shell.setHint("Almost there — fine-tune M-03 so the flipped beam drops into RX-18.");
    }
  }

  function drawReversers(ctx) {
    // REV-1 (Right → Left 180° corner-cube)
    const r1 = reversers[0];
    const r1Hit = traceResult && traceResult.hitReversers.includes(0);
    ctx.save();
    ctx.fillStyle = r1Hit ? "rgba(139, 111, 217, 0.16)" : "rgba(218, 222, 232, 0.55)";
    ctx.strokeStyle = r1Hit ? "#7d5fd1" : "#6c7685";
    ctx.lineWidth = r1Hit ? 2.4 : 1.8;
    L.roundedRect(ctx, r1.x, r1.exitY - 22, r1.width, r1.entryY - r1.exitY + 44, 5);
    ctx.fill();
    ctx.stroke();

    // Inner corner chevron
    ctx.strokeStyle = r1Hit ? "#8b6fd9" : "#7a8494";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r1.x + 6, r1.exitY - 12);
    ctx.lineTo(r1.x + r1.width - 6, r1.entryY - 30);
    ctx.lineTo(r1.x + 6, r1.entryY + 12);
    ctx.stroke();

    ctx.fillStyle = r1Hit ? "#674bb8" : "#606a78";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("REV-1", r1.x + r1.width / 2, r1.exitY - 30);
    ctx.fillStyle = "#838e9c";
    ctx.font = '500 7.5px "DM Mono", monospace';
    ctx.fillText("180° ↩", r1.x + r1.width / 2, r1.entryY + 34);
    ctx.restore();

    // REV-2 (Up → Down 180° corner-cube)
    const r2 = reversers[1];
    const r2Hit = traceResult && traceResult.hitReversers.includes(1);
    ctx.save();
    ctx.fillStyle = r2Hit ? "rgba(85, 166, 199, 0.16)" : "rgba(218, 226, 232, 0.55)";
    ctx.strokeStyle = r2Hit ? "#3e8fb0" : "#6c7685";
    ctx.lineWidth = r2Hit ? 2.4 : 1.8;
    L.roundedRect(ctx, r2.entryX - 24, r2.y - r2.height, r2.exitX - r2.entryX + 48, r2.height, 5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = r2Hit ? "#4899ba" : "#7a8494";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r2.entryX - 14, r2.y - 6);
    ctx.lineTo((r2.entryX + r2.exitX) / 2, r2.y - r2.height + 6);
    ctx.lineTo(r2.exitX + 14, r2.y - 6);
    ctx.stroke();

    ctx.fillStyle = r2Hit ? "#2d7896" : "#606a78";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("REV-2 · 180° ⤵", (r2.entryX + r2.exitX) / 2, r2.y - r2.height - 8);
    ctx.restore();
  }

  function drawReceiver(ctx, locked) {
    ctx.save();
    ctx.translate(receiver.x, receiver.y);

    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? "#84a91f" : "#c0c8bc";
    ctx.lineWidth = locked ? 2.5 : 1.1;
    L.roundedRect(ctx, -28, -28, 56, 56, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = "#b9e45b";
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? "#84a91f" : "#6f7b74";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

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
    ctx.fillText(locked ? "LOCKED" : "SHIELDED", 36, 10);
    ctx.restore();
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
    id: 18,
    title: "Prism Lab — Level 2 Phase 18",
    eyebrow: "PHASE 18 / REVERSE REFLECTION",
    heading: "Fold the beam with retroreflectors",
    objective: "Use special 180° reverse mirrors (REV-1 & REV-2) to bounce light backward around the barrier and unlock RX-18.",
    nextPhase: 19,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="rev-strip" aria-label="Reverse reflection status">
          <p>LOOP STATUS <b id="revStatus">ALIGNING</b></p>
          <div class="split-meta">
            <span>REVERSERS <b id="revHits">0 / 2</b></span>
            <span>MIRRORS <b id="revBounces">0 / 3</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls split-controls";
      shell.controlsBar.innerHTML = mirrors
        .map(
          (m, idx) => `
          <div class="mini-angle">
            <label for="revIn${idx}">${m.id}</label>
            <input id="revIn${idx}" type="range" min="-75" max="75" step="1" value="${INITIAL_ANGLES[idx]}" />
            <output id="revOut${idx}">${L.formatAngle(INITIAL_ANGLES[idx])}</output>
          </div>`
        )
        .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      inputs = [0, 1, 2].map((i) => document.getElementById(`revIn${i}`));
      outputs = [0, 1, 2].map((i) => document.getElementById(`revOut${i}`));
      revHitsEl = document.getElementById("revHits");
      bouncesEl = document.getElementById("revBounces");
      statusEl = document.getElementById("revStatus");

      inputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 0.92);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / DUAL CORNER-CUBE RETROREFLECTOR CHAMBER");
      L.drawBench(
        ctx,
        "REV-1 & REV-2 REVERSE INCOMING BEAMS 180° · DRAG OR SLIDE M-01..M-03",
        "UNEXPECTED RETURN PATH"
      );

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirrors[1].x, mirrors[1].y + 22, "#9ea99e");
      L.drawMountPost(ctx, reversers[0].x + 15, reversers[0].entryY + 22, "#8b6fd9");

      // Solid barrier wall
      ctx.save();
      ctx.fillStyle = "#36433e";
      L.roundedRect(ctx, barrier.x - 9, barrier.y1, 18, barrier.y2 - barrier.y1, 3);
      ctx.fill();
      ctx.strokeStyle = "#1c2421";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#7a867e";
      ctx.font = '500 7.5px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("WALL", barrier.x, barrier.y2 + 12);
      ctx.restore();

      // Preview ray
      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        traceResult.segments.forEach((seg) => {
          ctx.strokeStyle = seg.color;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Active animated reverse-reflection beam
      if (beamActive && traceResult) {
        const count = traceResult.segments.length;
        traceResult.segments.forEach((seg, idx) => {
          const segStart = idx / count;
          const segEnd = (idx + 1) / count;
          if (beamProgress <= segStart) return;
          const local = Math.min(1, (beamProgress - segStart) / (segEnd - segStart));
          L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, idx * 0.35, seg.hit);
        });
      }

      drawReversers(ctx);
      L.drawEmitter(ctx, emitter, "PULSE / 540nm", "#e3f5b5");

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, {
          active: traceResult && traceResult.hitMirrors.includes(i),
          hovered: hoverIndex === i || draggingIndex === i,
          moving: false
        });
        ctx.save();
        const ly = i === 0 ? m.y - 42 : m.y + 42;
        ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
        L.roundedRect(ctx, m.x - 38, ly - 10, 76, 17, 3);
        ctx.fill();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 1.5);
        ctx.restore();
      });

      drawReceiver(ctx, beamActive && beamProgress >= 1 && traceResult.hitReceiver);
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
