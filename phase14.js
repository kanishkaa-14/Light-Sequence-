window.PrismPhases[14] = (() => {
  const L = window.PrismLab;

  const MAX_ENERGY = 60;
  const ROTATE_COST = 5;
  const LAUNCH_COST = 5;
  const BOUNCE_COST = 10;
  const ATTENUATOR_COST = 25;
  const STEP_DEG = 15;

  const emitter = { x: 96, y: 290, nozzleOffset: 40 };
  const receiver = { x: 740, y: 180, label: "RX-14", hitRadius: 24 };

  // Solid barrier blocking the straight center line
  const barrier = { x: 470, y1: 230, y2: 350 };
  // Amber energy-attenuating pane across the tempting lower route
  const attenuator = { x: 495, y1: 375, y2: 468 };

  // Starting angles deliberately lean toward the costly lower trap path:
  // Trap path: M-01 (+30→+45: 5E) + Launch (5E) + 3 bounces (30E) + Attenuator (25E) = 65E (> 60E!)
  // Optimal path: M-01 (+30→-45: 25E) + M-02 (-30→-45: 5E) + Launch (5E) + 2 bounces (20E) = 55E (<= 60E!)
  const INITIAL_ANGLES = [30, -30, 45, -45];
  const mirrors = [
    { id: "M-01", x: 260, y: 290, halfLength: 38, angle: INITIAL_ANGLES[0], min: -45, max: 45 },
    { id: "M-02", x: 260, y: 180, halfLength: 38, angle: INITIAL_ANGLES[1], min: -45, max: 45 },
    { id: "M-03", x: 260, y: 420, halfLength: 38, angle: INITIAL_ANGLES[2], min: -45, max: 45 },
    { id: "M-04", x: 740, y: 420, halfLength: 38, angle: INITIAL_ANGLES[3], min: -45, max: 45 }
  ];

  let shell = null;
  let energyLeft = MAX_ENERGY;
  let spentRotate = 0;
  let spentBeam = 0;
  let rotationsCount = 0;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let traceResult = null;
  let hoverIndex = -1;

  let energyValEl = null;
  let energyFillEl = null;
  let estCostEl = null;
  let rotateCountEl = null;
  let mirrorOutputs = [];
  let rotateButtons = [];

  function traceOpticalPath() {
    const segments = [];
    let curOrigin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    let curDir = { x: 1, y: 0 };
    let lastMirror = -1;
    let hitReceiver = false;
    let hitBarrier = false;
    let passedAttenuator = false;
    const hitMirrors = [];

    for (let step = 0; step < 6; step++) {
      let best = null;

      mirrors.forEach((m, idx) => {
        if (idx === lastMirror) return;
        const { p1, p2 } = L.mirrorEndpoints(m);
        const hit = L.raySegmentHit(curOrigin, curDir, p1, p2);
        if (hit && (!best || hit.t < best.t)) {
          best = { type: "mirror", index: idx, t: hit.t, point: hit.point };
        }
      });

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
        best = {
          type: "receiver",
          t: rxHit.t,
          point: { x: receiver.x, y: receiver.y }
        };
      }

      let segEnd = null;
      let hit = false;
      if (!best) {
        const t = L.rayBoundsHit(curOrigin, curDir);
        segEnd = { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t };
      } else {
        segEnd = best.point;
        hit = true;
      }

      // Check attenuator crossing along this segment
      const attHit = L.raySegmentHit(
        curOrigin,
        curDir,
        { x: attenuator.x, y: attenuator.y1 },
        { x: attenuator.x, y: attenuator.y2 }
      );
      const crossesAtt = Boolean(attHit && attHit.t < (best ? best.t : Infinity));
      if (crossesAtt) passedAttenuator = true;

      segments.push({
        start: curOrigin,
        end: segEnd,
        hit,
        stage: step,
        attenuated: passedAttenuator
      });

      if (!best) break;
      if (best.type === "barrier") {
        hitBarrier = true;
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

    const fireCost =
      LAUNCH_COST +
      hitMirrors.length * BOUNCE_COST +
      (passedAttenuator ? ATTENUATOR_COST : 0);

    return {
      segments,
      hitMirrors,
      hitReceiver,
      hitBarrier,
      passedAttenuator,
      fireCost
    };
  }

  function updateUI() {
    if (!energyValEl) return;
    energyValEl.textContent = `${energyLeft} / ${MAX_ENERGY} E`;
    const pct = L.clamp((energyLeft / MAX_ENERGY) * 100, 0, 100);
    energyFillEl.style.width = `${pct}%`;
    energyFillEl.classList.toggle("low", energyLeft <= 15);
    energyFillEl.classList.toggle("critical", energyLeft < traceResult.fireCost && !completed);

    estCostEl.textContent = `${traceResult.fireCost} E`;
    estCostEl.classList.toggle("over", traceResult.fireCost > energyLeft);
    rotateCountEl.textContent = `${rotationsCount} (${spentRotate} E)`;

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
      shell.setHint("Capacitor too low to rotate. Press RESET to recharge to 60 E.");
      return;
    }

    m.angle = next;
    energyLeft -= ROTATE_COST;
    spentRotate += ROTATE_COST;
    rotationsCount += 1;
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    traceResult = traceOpticalPath();
    updateUI();

    if (traceResult.passedAttenuator) {
      shell.setHint(`Lower route hits the attenuator (+${ATTENUATOR_COST} E). Total shot cost: ${traceResult.fireCost} E.`);
    } else if (traceResult.hitReceiver && traceResult.fireCost <= energyLeft) {
      shell.setHint(`Optimal 2-bounce path ready! Press FIRE BEAM (${traceResult.fireCost} E).`);
    } else if (traceResult.fireCost > energyLeft) {
      shell.setHint(`Only ${energyLeft} E left — not enough for this ${traceResult.fireCost} E shot. RESET to optimize.`);
    } else {
      shell.setHint(`Rotated ${m.id} (-${ROTATE_COST} E). Remaining: ${energyLeft} E.`);
    }
  }

  function fire() {
    if (completed) return;
    traceResult = traceOpticalPath();

    if (traceResult.fireCost > energyLeft) {
      shell.setHint(`Insufficient energy: shot requires ${traceResult.fireCost} E, but only ${energyLeft} E remains. Press RESET.`);
      updateUI();
      return;
    }

    shell.clearTimers();
    energyLeft -= traceResult.fireCost;
    spentBeam += traceResult.fireCost;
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
    });
    energyLeft = MAX_ENERGY;
    spentRotate = 0;
    spentBeam = 0;
    rotationsCount = 0;
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    traceResult = traceOpticalPath();
    shell.hideSuccess();
    shell.setHint("Budget: 60 E. Avoid the lower attenuator (-25 E) and find the shortest path.");
    updateUI();
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;

    if (traceResult.hitReceiver) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess(`Solved with ${energyLeft} E remaining`, "NEXT: PHASE 15");
      }, 300);
    } else if (traceResult.hitBarrier) {
      shell.setHint("Beam blocked by the central barrier. Press RESET if energy is insufficient.");
    } else if (energyLeft < LAUNCH_COST + BOUNCE_COST) {
      shell.setHint(`Energy depleted (${energyLeft} E left). Press RESET to plan a cheaper route.`);
    } else {
      shell.setHint(`Missed RX-14 (${energyLeft} E left). Adjust angles or RESET to recharge.`);
    }
    updateUI();
  }

  function drawStructures(ctx) {
    // Solid barrier
    ctx.save();
    ctx.fillStyle = "#36433e";
    L.roundedRect(ctx, barrier.x - 10, barrier.y1, 20, barrier.y2 - barrier.y1, 3);
    ctx.fill();
    ctx.strokeStyle = "#1c2421";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#7a867e";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText("BARRIER", barrier.x, barrier.y1 - 8);

    // Translucent amber attenuator across the lower corridor
    const grad = ctx.createLinearGradient(attenuator.x - 8, attenuator.y1, attenuator.x + 8, attenuator.y2);
    grad.addColorStop(0, "rgba(255, 158, 98, 0.28)");
    grad.addColorStop(0.5, "rgba(255, 158, 98, 0.48)");
    grad.addColorStop(1, "rgba(255, 158, 98, 0.22)");
    ctx.fillStyle = grad;
    L.roundedRect(ctx, attenuator.x - 7, attenuator.y1, 14, attenuator.y2 - attenuator.y1, 3);
    ctx.fill();
    ctx.strokeStyle = "#d97a41";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#b55d28";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.fillText("ATTENUATOR", attenuator.x, attenuator.y1 - 15);
    ctx.fillText(`-${ATTENUATOR_COST} E`, attenuator.x, attenuator.y1 - 5);
    ctx.restore();
  }

  function drawReceiver(ctx, locked) {
    ctx.save();
    ctx.translate(receiver.x, receiver.y);

    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? "#84a91f" : "#c0c8bc";
    ctx.lineWidth = locked ? 2.5 : 1;
    L.roundedRect(ctx, -38, -28, 76, 56, 5);
    ctx.fill();
    ctx.stroke();

    if (locked) {
      ctx.shadowColor = "#b9e45b";
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? "#84a91f" : "#6f7b74";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = locked ? "#b9e45b" : "#98a49c";
    ctx.beginPath();
    ctx.arc(0, 0, locked ? 8.5 + Math.sin(pulse * 2) * 1.3 : 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5c6861";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${receiver.label} / TARGET`, 0, -38);
    ctx.fillStyle = locked ? "#84a91f" : "#8a968f";
    ctx.fillText(locked ? "LOCKED" : "OPEN", 0, 42);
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
    id: 14,
    title: "Prism Lab — Level 2 Phase 14",
    eyebrow: "PHASE 14 / ENERGY RESTRICTIONS",
    heading: "Reach RX-14 within 60 E",
    objective: "Every 15° mirror rotation (5 E), beam launch (5 E), bounce (10 E), and attenuator crossing (25 E) drains the capacitor.",
    nextPhase: 15,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="energy-strip" aria-label="Optical energy budget">
          <p>CAPACITOR <b id="energyVal">60 / 60 E</b></p>
          <div class="energy-bar">
            <div class="energy-fill" id="energyFill" style="width: 100%"></div>
          </div>
          <div class="energy-costs">
            <span>ROT <b>-5E</b></span>
            <span>FIRE <b>-5E</b></span>
            <span>HIT <b>-10E</b></span>
          </div>
          <div class="split-meta">
            <span>SHOT EST <b id="estCost">0 E</b></span>
            <span>ROTATIONS <b id="rotCount">0 (0 E)</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls energy-controls";
      shell.controlsBar.innerHTML = mirrors
        .map(
          (m, idx) => `
          <div class="step-control">
            <span class="step-id">${m.id}</span>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="-1" type="button" title="Rotate -15° (-5E)">↺</button>
            <output id="eMirrorVal${idx}">${L.formatAngle(m.angle)}</output>
            <button class="mirror-step-btn" data-mirror="${idx}" data-dir="1" type="button" title="Rotate +15° (-5E)">↻</button>
          </div>`
        )
        .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      energyValEl = document.getElementById("energyVal");
      energyFillEl = document.getElementById("energyFill");
      estCostEl = document.getElementById("estCost");
      rotateCountEl = document.getElementById("rotCount");
      mirrorOutputs = mirrors.map((_, i) => document.getElementById(`eMirrorVal${i}`));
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
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 1.45);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / ENERGY-LIMITED DUAL-PATH CHAMBER");
      L.drawBench(
        ctx,
        "CLICK LEFT/RIGHT HALF OF A MIRROR OR USE ↺/↻ TO STEP ±15° (-5 E)",
        "CAPACITY 60 E · OPTIMAL ROUTE 55 E"
      );

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirrors[2].x, mirrors[2].y + 22, "#9ea99e");
      L.drawMountPost(ctx, mirrors[3].x, mirrors[3].y + 22, "#9ea99e");

      // Preview ray
      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        traceResult.segments.forEach((seg) => {
          ctx.strokeStyle = seg.attenuated ? "#ff9e62" : "#7fa521";
          ctx.globalAlpha = seg.attenuated ? 0.55 : 0.42;
          ctx.lineWidth = seg.attenuated ? 2.2 : 2;
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Active fired beam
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
            seg.attenuated ? "#ff9e62" : "#b9e45b",
            local,
            pulse,
            idx,
            seg.hit
          );
        });
      }

      drawStructures(ctx);
      L.drawEmitter(ctx, emitter, "CAPPED / 60 E", "#d8f09c");

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, {
          active: traceResult && traceResult.hitMirrors.includes(i),
          hovered: hoverIndex === i,
          moving: false
        });
        ctx.save();
        ctx.fillStyle = "rgba(237, 240, 233, 0.88)";
        const ly = i === 1 ? m.y - 44 : m.y + 42;
        L.roundedRect(ctx, m.x - 40, ly - 10, 80, 18, 3);
        ctx.fill();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 9px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 2);
        ctx.restore();
      });

      drawReceiver(ctx, beamActive && beamProgress >= 1 && traceResult.hitReceiver);
    },
    onPointerDown(point) {
      const idx = findMirrorAt(point);
      if (idx === -1) return false;
      const dir = point.x < mirrors[idx].x ? -1 : 1;
      rotateMirror(idx, dir);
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
