window.PrismPhases[12] = (() => {
  const L = window.PrismLab;
  const emitter = { x: 102, y: 290, nozzleOffset: 40 };
  const INITIAL_ANGLES = [-10, 22, -20];
  const MIN_ANGLE = -35;
  const MAX_ANGLE = 35;

  const prisms = [
    {
      id: "P-01",
      role: "PRIMARY",
      x: 285,
      y: 290,
      radius: 42,
      captureRadius: 15,
      halfSpread: 21,
      angle: INITIAL_ANGLES[0],
      powered: true,
      outputs: [
        { key: "warm", color: "#f08a4b", label: "WARM" },
        { key: "cool", color: "#58a4cf", label: "COOL" }
      ]
    },
    {
      id: "P-02",
      role: "UPPER",
      x: 510,
      y: 226,
      radius: 36,
      captureRadius: 15,
      halfSpread: 15,
      angle: INITIAL_ANGLES[1],
      powered: false,
      outputs: [
        { key: "red", color: "#d96d68", label: "650nm" },
        { key: "amber", color: "#e59a3a", label: "590nm" }
      ]
    },
    {
      id: "P-03",
      role: "LOWER",
      x: 510,
      y: 400,
      radius: 36,
      captureRadius: 15,
      halfSpread: 15,
      angle: INITIAL_ANGLES[2],
      powered: false,
      outputs: [
        { key: "green", color: "#7db33f", label: "530nm" },
        { key: "blue", color: "#4f86b8", label: "460nm" }
      ]
    }
  ];

  const receivers = [
    { x: 840, y: 180, label: "R-01", name: "RED", key: "red", wavelength: "650nm", color: "#d96d68", hitRadius: 18 },
    { x: 840, y: 270, label: "R-02", name: "GREEN", key: "green", wavelength: "530nm", color: "#7db33f", hitRadius: 18 },
    { x: 840, y: 360, label: "R-03", name: "AMBER", key: "amber", wavelength: "590nm", color: "#e59a3a", hitRadius: 18 },
    { x: 840, y: 450, label: "R-04", name: "BLUE", key: "blue", wavelength: "460nm", color: "#4f86b8", hitRadius: 18 }
  ];

  let shell = null;
  let prismInputs = [];
  let prismOutputs = [];
  let prismDots = [];
  let receiverChips = [];
  let prismsOnlineEl = null;
  let lockedCountEl = null;

  let traceResult = null;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let draggingPrismIndex = -1;
  let hoverPrismIndex = -1;

  function traceRay(origin, angleDeg, color, key, stage, allowedTargets) {
    const rad = angleDeg * L.DEG;
    const dir = { x: Math.cos(rad), y: Math.sin(rad) };
    let best = null;

    if (allowedTargets.prisms) {
      allowedTargets.prisms.forEach((index) => {
        const target = prisms[index];
        const hit = L.rayCircleHit(origin, dir, target, target.captureRadius);
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "prism", index, t: hit.t, point: { x: target.x, y: target.y } };
        }
      });
    }

    if (allowedTargets.receivers) {
      receivers.forEach((target, index) => {
        const hit = L.rayCircleHit(origin, dir, target, target.hitRadius);
        if (hit && (!best || hit.t < best.t)) {
          best = {
            type: "receiver",
            index,
            t: hit.t,
            point: { x: target.x - 10, y: target.y },
            matched: target.key === key
          };
        }
      });
    }

    if (best) {
      return { start: origin, end: best.point, color, key, stage, hit: best, hitWall: false };
    }

    const t = L.rayBoundsHit(origin, dir);
    const end = { x: origin.x + dir.x * t, y: origin.y + dir.y * t };
    return {
      start: origin,
      end,
      color,
      key,
      stage,
      hit: null,
      hitWall: end.y >= L.BENCH_Y - 1 || end.x >= L.LOGICAL_WIDTH - 15 || end.y <= 15
    };
  }

  function computeTrace() {
    prisms.forEach((prism, index) => {
      prism.powered = index === 0;
    });

    const segments = [];
    const lockedReceivers = new Set();
    const mismatchedReceivers = new Set();
    const sourceOrigin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    const primary = prisms[0];

    segments.push({
      start: sourceOrigin,
      end: { x: primary.x, y: primary.y },
      color: "#f2f8d8",
      key: "white",
      stage: 0,
      hit: { type: "prism", index: 0 },
      hitWall: false
    });

    const p1Angles = [primary.angle - primary.halfSpread, primary.angle + primary.halfSpread];
    const energizedSecondary = new Set();

    p1Angles.forEach((angle, outIdx) => {
      const output = primary.outputs[outIdx];
      const seg = traceRay(
        { x: primary.x, y: primary.y },
        angle,
        output.color,
        output.key,
        1,
        { prisms: [1, 2], receivers: true }
      );
      segments.push(seg);

      if (seg.hit && seg.hit.type === "prism") {
        prisms[seg.hit.index].powered = true;
        energizedSecondary.add(seg.hit.index);
      } else if (seg.hit && seg.hit.type === "receiver") {
        mismatchedReceivers.add(seg.hit.index);
      }
    });

    [1, 2].forEach((prismIndex) => {
      if (!energizedSecondary.has(prismIndex)) return;
      const prism = prisms[prismIndex];
      const splitAngles = [prism.angle - prism.halfSpread, prism.angle + prism.halfSpread];

      splitAngles.forEach((angle, outIdx) => {
        const output = prism.outputs[outIdx];
        const seg = traceRay(
          { x: prism.x, y: prism.y },
          angle,
          output.color,
          output.key,
          2,
          { receivers: true }
        );
        segments.push(seg);

        if (seg.hit && seg.hit.type === "receiver") {
          if (seg.hit.matched) lockedReceivers.add(seg.hit.index);
          else mismatchedReceivers.add(seg.hit.index);
        }
      });
    });

    return {
      segments,
      lockedReceivers,
      mismatchedReceivers,
      poweredCount: prisms.filter((p) => p.powered).length
    };
  }

  function updateStatusUI(showBeamLocks) {
    if (!prismOutputs.length) return;
    prisms.forEach((prism, index) => {
      prismOutputs[index].textContent = L.formatAngle(prism.angle);
      prismDots[index].classList.toggle("active", prism.powered);
    });

    prismsOnlineEl.textContent = `${traceResult.poweredCount} / 3`;
    const locked = showBeamLocks ? traceResult.lockedReceivers : new Set();
    const mismatched = showBeamLocks ? traceResult.mismatchedReceivers : new Set();
    lockedCountEl.textContent = `${locked.size} / 4`;

    receiverChips.forEach((chip, index) => {
      chip.classList.toggle("locked", locked.has(index));
      chip.classList.toggle("mismatch", !locked.has(index) && mismatched.has(index));
    });
  }

  function updateDiagnosticHint() {
    const p2Online = prisms[1].powered;
    const p3Online = prisms[2].powered;
    const locked = traceResult.lockedReceivers;
    const mismatched = traceResult.mismatchedReceivers;

    if (!p2Online && !p3Online) {
      shell.setHint("P-01 misses both secondary prisms. Rotate P-01 to split into P-02 & P-03.");
    } else if (!p2Online || !p3Online) {
      const missing = !p2Online ? "P-02" : "P-03";
      shell.setHint(`Primary split hits one prism. Adjust P-01 to also energize ${missing}.`);
    } else if (mismatched.size > 0) {
      shell.setHint("Wavelength mismatch detected. Cross the split beams so each color matches its receiver.");
    } else {
      const p2Done = locked.has(0) && locked.has(2);
      const p3Done = locked.has(1) && locked.has(3);
      if (!p2Done && !p3Done) {
        shell.setHint(`${locked.size} / 4 locked. Rotate P-02 (R-01 & R-03) and P-03 (R-02 & R-04).`);
      } else if (!p2Done) {
        shell.setHint(`${locked.size} / 4 locked. Adjust P-02 to align R-01 (RED) and R-03 (AMBER).`);
      } else if (!p3Done) {
        shell.setHint(`${locked.size} / 4 locked. Adjust P-03 to align R-02 (GREEN) and R-04 (BLUE).`);
      }
    }
  }

  function onAngleChange() {
    shell.clearTimers();
    prisms.forEach((prism, index) => {
      prism.angle = Number(prismInputs[index].value);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    shell.hideSuccess();
    traceResult = computeTrace();
    updateStatusUI(false);

    if (traceResult.poweredCount < 3) {
      shell.setHint("Align P-01 so its split beams energize both P-02 and P-03.");
    } else {
      shell.setHint("All 3 prisms online. Align P-02 & P-03, then press FIRE BEAM.");
    }
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    traceResult = computeTrace();
    beamActive = true;
    beamProgress = 0;
    beamEvaluated = false;
    shell.hideSuccess();
    shell.hideHint();
    updateStatusUI(false);
  }

  function reset() {
    shell.clearTimers();
    prisms.forEach((prism, index) => {
      prismInputs[index].value = String(INITIAL_ANGLES[index]);
    });
    onAngleChange();
    shell.setHint("Rotate P-01 to split into both secondary prisms, then align P-02 & P-03.");
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateStatusUI(true);

    const allLocked =
      traceResult.lockedReceivers.size === receivers.length &&
      traceResult.mismatchedReceivers.size === 0;

    if (allLocked) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("All four split receivers locked", "NEXT: PHASE 13");
      }, 320);
    } else {
      updateDiagnosticHint();
    }
  }

  function drawPrism(ctx, prism, index) {
    const isHovered = hoverPrismIndex === index || draggingPrismIndex === index;
    const r = prism.radius;

    ctx.save();
    ctx.translate(prism.x, prism.y);

    ctx.strokeStyle = isHovered
      ? "rgba(132, 169, 31, 0.55)"
      : prism.powered
        ? "rgba(132, 169, 31, 0.25)"
        : "rgba(120, 132, 126, 0.18)";
    ctx.lineWidth = isHovered ? 2 : 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "rgba(104, 115, 111, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r + 8, 0);
    ctx.lineTo(r + 16, 0);
    ctx.stroke();

    ctx.save();
    ctx.rotate(prism.angle * L.DEG);

    [-prism.halfSpread, prism.halfSpread].forEach((offset, idx) => {
      const outRad = offset * L.DEG;
      ctx.strokeStyle = prism.powered ? prism.outputs[idx].color : "rgba(130, 142, 136, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(outRad) * (r * 0.68), Math.sin(outRad) * (r * 0.68));
      ctx.lineTo(Math.cos(outRad) * (r * 1.02), Math.sin(outRad) * (r * 1.02));
      ctx.stroke();
    });

    const pLeft = { x: -r * 0.72, y: 0 };
    const pTopRight = { x: r * 0.68, y: -r * 0.86 };
    const pBottomRight = { x: r * 0.68, y: r * 0.86 };

    if (prism.powered) {
      ctx.shadowColor = index === 0 ? "rgba(185, 228, 91, 0.38)" : "rgba(145, 198, 212, 0.45)";
      ctx.shadowBlur = 18;
    }

    const grad = ctx.createLinearGradient(pLeft.x, pTopRight.y, pTopRight.x, pBottomRight.y);
    if (prism.powered) {
      grad.addColorStop(0, "rgba(232, 246, 242, 0.78)");
      grad.addColorStop(0.5, "rgba(202, 228, 225, 0.56)");
      grad.addColorStop(1, "rgba(176, 210, 214, 0.72)");
    } else {
      grad.addColorStop(0, "rgba(220, 226, 220, 0.48)");
      grad.addColorStop(1, "rgba(195, 204, 199, 0.38)");
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y);
    ctx.lineTo(pTopRight.x, pTopRight.y);
    ctx.lineTo(pBottomRight.x, pBottomRight.y);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = prism.powered ? "rgba(255, 255, 255, 0.78)" : "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pLeft.x + 8, 0);
    ctx.lineTo(pTopRight.x - 6, pTopRight.y + 8);
    ctx.lineTo(pBottomRight.x - 6, pBottomRight.y - 8);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = isHovered
      ? "#6e9114"
      : prism.powered
        ? "rgba(69, 98, 92, 0.85)"
        : "rgba(116, 128, 122, 0.55)";
    ctx.lineWidth = isHovered ? 3.5 : 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pLeft.x, pLeft.y);
    ctx.lineTo(pTopRight.x, pTopRight.y);
    ctx.lineTo(pBottomRight.x, pBottomRight.y);
    ctx.closePath();
    ctx.stroke();

    if (prism.powered) {
      const faceGrad = ctx.createLinearGradient(0, pTopRight.y + 6, 0, pBottomRight.y - 6);
      faceGrad.addColorStop(0, prism.outputs[0].color);
      faceGrad.addColorStop(1, prism.outputs[1].color);
      ctx.strokeStyle = faceGrad;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(pTopRight.x - 3, pTopRight.y + 10);
      ctx.lineTo(pBottomRight.x - 3, pBottomRight.y - 10);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = prism.powered ? "#b9e45b" : "#9aa49d";
    ctx.beginPath();
    ctx.arc(0, 0, prism.powered ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f2a27";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const labelY = index === 1 ? -r - 22 : r + 26;
    const subLabelY = labelY + (index === 1 ? -11 : 11);
    ctx.fillStyle = "rgba(237, 240, 233, 0.86)";
    L.roundedRect(ctx, -46, Math.min(labelY, subLabelY) - 10, 92, 26, 3);
    ctx.fill();

    ctx.fillStyle = prism.powered ? "#27322f" : "#78847d";
    ctx.font = '500 9.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${prism.id} · ${L.formatAngle(prism.angle)}`, 0, labelY);
    ctx.fillStyle = prism.powered ? "#84a91f" : "#97a29b";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.fillText(prism.powered ? `${prism.role} SPLIT` : "DORMANT", 0, subLabelY);

    ctx.restore();
  }

  function drawReceiver(ctx, receiver, index) {
    const locked = beamActive && beamProgress >= 0.88 && traceResult.lockedReceivers.has(index);
    const mismatched = beamActive && beamProgress >= 0.88 && traceResult.mismatchedReceivers.has(index);

    ctx.save();
    ctx.translate(receiver.x, receiver.y);

    ctx.fillStyle = locked ? "#eef4df" : mismatched ? "#fae8e7" : "#dce2d6";
    ctx.strokeStyle = locked ? receiver.color : mismatched ? "#d96d68" : "#c0c8bc";
    ctx.lineWidth = locked || mismatched ? 2 : 1;
    L.roundedRect(ctx, -34, -25, 68, 50, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = receiver.color;
      ctx.shadowBlur = 14;
    }
    ctx.strokeStyle = locked ? receiver.color : mismatched ? "#d96d68" : "#75827b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-10, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const coreRadius = locked ? 7.5 + Math.sin(pulse * 1.4 + index) * 1.4 : 6;
    ctx.fillStyle = receiver.color;
    ctx.globalAlpha = locked || mismatched ? 1 : 0.38;
    ctx.beginPath();
    ctx.arc(-10, 0, coreRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = locked ? "#18211f" : mismatched ? "#8f3a36" : "#6f7b74";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(locked ? "OK" : mismatched ? "ERR" : "--", 10, 3);

    ctx.fillStyle = locked ? "#18211f" : "#637069";
    ctx.font = '500 9.5px "DM Mono", monospace';
    ctx.fillText(`${receiver.label} / ${receiver.name}`, 44, -2);
    ctx.fillStyle = locked ? receiver.color : "#8c9790";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.fillText(receiver.wavelength, 44, 10);
    ctx.restore();
  }

  function findPrismAt(point) {
    for (let i = 0; i < prisms.length; i++) {
      if (Math.hypot(point.x - prisms[i].x, point.y - prisms[i].y) <= prisms[i].radius + 18) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 12,
    title: "Prism Lab — Level 2 Phase 12",
    eyebrow: "PHASE 12 / SPLIT BEAM",
    heading: "Divide the beam across prisms",
    objective: "Use multiple beam-splitting prisms to divide the white source and route each wavelength into its matching receiver.",
    nextPhase: 13,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="split-strip" aria-label="Split beam target status">
          <p>RECEIVER LOCK STATUS</p>
          <div class="split-targets">
            <span class="split-chip" id="chip0" style="--chip-color: #d96d68"><i></i>R-01</span>
            <span class="split-chip" id="chip1" style="--chip-color: #7db33f"><i></i>R-02</span>
            <span class="split-chip" id="chip2" style="--chip-color: #e59a3a"><i></i>R-03</span>
            <span class="split-chip" id="chip3" style="--chip-color: #4f86b8"><i></i>R-04</span>
          </div>
          <div class="split-meta">
            <span>PRISMS ONLINE <b id="prismsOnline">1 / 3</b></span>
            <span>LOCKED <b id="lockedCount">0 / 4</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls split-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle prism-control">
          <label for="prism1"><span class="prism-dot active" id="dotP1"></span>P-01</label>
          <input id="prism1" type="range" min="-35" max="35" step="1" value="${INITIAL_ANGLES[0]}" />
          <output id="prism1Value" for="prism1">-10°</output>
        </div>
        <div class="mini-angle prism-control">
          <label for="prism2"><span class="prism-dot" id="dotP2"></span>P-02</label>
          <input id="prism2" type="range" min="-35" max="35" step="1" value="${INITIAL_ANGLES[1]}" />
          <output id="prism2Value" for="prism2">+22°</output>
        </div>
        <div class="mini-angle prism-control">
          <label for="prism3"><span class="prism-dot" id="dotP3"></span>P-03</label>
          <input id="prism3" type="range" min="-35" max="35" step="1" value="${INITIAL_ANGLES[2]}" />
          <output id="prism3Value" for="prism3">-20°</output>
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      prismInputs = [1, 2, 3].map((n) => document.getElementById(`prism${n}`));
      prismOutputs = [1, 2, 3].map((n) => document.getElementById(`prism${n}Value`));
      prismDots = [1, 2, 3].map((n) => document.getElementById(`dotP${n}`));
      receiverChips = [0, 1, 2, 3].map((n) => document.getElementById(`chip${n}`));
      prismsOnlineEl = document.getElementById("prismsOnline");
      lockedCountEl = document.getElementById("lockedCount");

      prismInputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      prisms.forEach((p, i) => {
        p.angle = INITIAL_ANGLES[i];
      });
      beamActive = false;
      beamProgress = 0;
      beamEvaluated = false;
      completed = false;
      traceResult = computeTrace();
      updateStatusUI(false);
      shell.hideSuccess();
      shell.setHint("Rotate P-01 to split into both secondary prisms, then align P-02 & P-03.");
    },
    update(dt) {
      pulse += dt * 3.2;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 0.92);
        if (beamProgress >= 0.88) updateStatusUI(true);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / DUAL-STAGE SPLITTER ARRAY");
      L.drawBench(
        ctx,
        "DRAG ANY PRISM OR USE SLIDERS TO STEER SPLIT ANGLES",
        "OPTICAL AXIS 0° → ±35°"
      );
      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      prisms.forEach((p) => L.drawMountPost(ctx, p.x, p.y + p.radius * 0.72, p.powered ? "#84a91f" : "#9ea99e"));
      L.drawMountPost(ctx, 840, receivers[3].y + 24, "#9ea99e");

      // Preview rays
      if (traceResult) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        traceResult.segments.forEach((seg) => {
          ctx.strokeStyle = seg.stage === 0 ? "rgba(120, 136, 118, 0.42)" : seg.color;
          ctx.globalAlpha = seg.stage === 0 ? 0.55 : 0.34;
          ctx.lineWidth = seg.stage === 0 ? 2 : 1.75;
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Active beams
      if (beamActive && traceResult) {
        const ranges = [[0, 0.28], [0.28, 0.60], [0.60, 1.0]];
        traceResult.segments.forEach((seg) => {
          const [startP, endP] = ranges[seg.stage];
          if (beamProgress <= startP) return;
          const local = Math.min(1, (beamProgress - startP) / (endP - startP));
          L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, seg.stage, Boolean(seg.hit || seg.hitWall));
        });
      }

      L.drawEmitter(ctx, emitter, "WHITE / BROAD", "#f2f8d8");
      prisms.forEach((p, i) => drawPrism(ctx, p, i));
      receivers.forEach((r, i) => drawReceiver(ctx, r, i));
    },
    onPointerDown(point) {
      const idx = findPrismAt(point);
      if (idx === -1) return false;
      draggingPrismIndex = idx;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingPrismIndex !== -1) {
        const prism = prisms[draggingPrismIndex];
        const angle = Math.atan2(point.y - prism.y, point.x - prism.x) / L.DEG;
        prismInputs[draggingPrismIndex].value = String(L.clamp(Math.round(angle), MIN_ANGLE, MAX_ANGLE));
        onAngleChange();
        return;
      }
      hoverPrismIndex = findPrismAt(point);
      shell.canvas.classList.toggle("can-grab", hoverPrismIndex !== -1);
    },
    onPointerUp() {
      draggingPrismIndex = -1;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
