window.PrismPhases[16] = (() => {
  const L = window.PrismLab;

  const emitter = { x: 92, y: 290, nozzleOffset: 38 };
  const receiver = { x: 675, y: 290, label: "RX-16", hitRadius: 24 };
  const HOLD_DURATION = 0.9; // Sustained uninterrupted lock required
  const PULSE_DURATION = 2.6; // Live beam active window per shot
  const OMEGA = 0.80;

  // Moving shutter obstacles sweeping out of the center gap in tandem.
  // Direct route (y = 290) only opens ~0.26s at zero-crossing — too brief for a 0.9s lock.
  // Upper bypass (y = 165) stays clear ~4.6s; Lower bypass (y = 420) stays clear ~4.8s.
  const obstacles = [
    {
      id: "OBS-A",
      x: 372,
      baseY: 235,
      amp: 85,
      halfW: 13,
      halfH: 46,
      y: 235
    },
    {
      id: "OBS-B",
      x: 525,
      baseY: 345,
      amp: 85,
      halfW: 13,
      halfH: 46,
      y: 345
    }
  ];

  // Five player-adjustable mirrors supporting two alternative bypass routes:
  // Upper bypass: M-01 (-45°) → M-02 (-45°) → M-03 (+45°) → RX-16
  // Lower bypass: M-01 (+45°) → M-04 (+45°) → M-05 (-45°) → RX-16
  const INITIAL_ANGLES = [0, -30, 30, 30, -30];
  const mirrors = [
    { id: "M-01", x: 235, y: 290, halfLength: 36, angle: INITIAL_ANGLES[0], min: -60, max: 60 },
    { id: "M-02", x: 235, y: 165, halfLength: 36, angle: INITIAL_ANGLES[1], min: -60, max: 60 },
    { id: "M-03", x: 675, y: 165, halfLength: 36, angle: INITIAL_ANGLES[2], min: -60, max: 60 },
    { id: "M-04", x: 235, y: 420, halfLength: 36, angle: INITIAL_ANGLES[3], min: -60, max: 60 },
    { id: "M-05", x: 675, y: 420, halfLength: 36, angle: INITIAL_ANGLES[4], min: -60, max: 60 }
  ];

  let shell = null;
  let mirrorInputs = [];
  let mirrorOutputs = [];
  let routeStateEl = null;
  let chargeFillEl = null;
  let chargeValEl = null;
  let obsAEl = null;
  let obsBEl = null;

  let simTime = 1.2;
  let pulse = 0;
  let completed = false;
  let beamTimer = 0; // Remaining time the fired beam stays energized
  let lockCharge = 0; // Seconds of uninterrupted hit on RX-16
  let lastTrace = null;
  let draggingIndex = -1;
  let hoverIndex = -1;
  let lastBlockedId = null;

  function updateObstacles() {
    const wave = Math.sin(simTime * OMEGA);
    obstacles.forEach((obs) => {
      obs.y = obs.baseY + obs.amp * wave;
    });
    return wave;
  }

  function rayObstacleHit(origin, dir, obs) {
    // Check intersection with the left/right vertical faces and top/bottom faces
    const minX = obs.x - obs.halfW;
    const maxX = obs.x + obs.halfW;
    const minY = obs.y - obs.halfH;
    const maxY = obs.y + obs.halfH;

    let best = null;
    const edges = [
      [{ x: minX, y: minY }, { x: minX, y: maxY }],
      [{ x: maxX, y: minY }, { x: maxX, y: maxY }],
      [{ x: minX, y: minY }, { x: maxX, y: minY }],
      [{ x: minX, y: maxY }, { x: maxX, y: maxY }]
    ];
    edges.forEach(([p1, p2]) => {
      const h = L.raySegmentHit(origin, dir, p1, p2);
      if (h && (!best || h.t < best.t)) {
        best = { type: "obstacle", id: obs.id, t: h.t, point: h.point };
      }
    });
    return best;
  }

  function traceOpticalPath() {
    const segments = [];
    let curOrigin = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    let curDir = { x: 1, y: 0 };
    let lastMirror = -1;
    let hitReceiver = false;
    let blockedBy = null;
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

      obstacles.forEach((obs) => {
        const hit = rayObstacleHit(curOrigin, curDir, obs);
        if (hit && (!best || hit.t < best.t)) {
          best = hit;
        }
      });

      const rxHit = L.rayCircleHit(curOrigin, curDir, receiver, receiver.hitRadius);
      if (rxHit && (!best || rxHit.t < best.t)) {
        best = { type: "receiver", t: rxHit.t, point: { x: receiver.x, y: receiver.y } };
      }

      if (!best) {
        const t = L.rayBoundsHit(curOrigin, curDir);
        const end = { x: curOrigin.x + curDir.x * t, y: curOrigin.y + curDir.y * t };
        segments.push({ start: curOrigin, end, hit: false, stage: step });
        break;
      }

      segments.push({ start: curOrigin, end: best.point, hit: true, stage: step, hitType: best.type });
      if (best.type === "obstacle") {
        blockedBy = best.id;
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

    let route = "UNROUTED";
    if (hitMirrors.includes(1) && hitMirrors.includes(2)) route = "UPPER BYPASS";
    else if (hitMirrors.includes(3) && hitMirrors.includes(4)) route = "LOWER BYPASS";
    else if (hitMirrors.length === 0) route = "DIRECT LINE";

    return { segments, hitMirrors, hitReceiver, blockedBy, route };
  }

  function updateUI(trace) {
    if (!chargeFillEl) return;
    const pct = L.clamp((lockCharge / HOLD_DURATION) * 100, 0, 100);
    chargeFillEl.style.width = `${pct}%`;
    chargeValEl.textContent = `${lockCharge.toFixed(1)} / ${HOLD_DURATION.toFixed(1)}s`;

    routeStateEl.textContent = completed
      ? `${trace.route} LOCKED`
      : trace.blockedBy
        ? `BLOCKED (${trace.blockedBy})`
        : trace.route;
    routeStateEl.className = completed
      ? "ready"
      : trace.blockedBy
        ? "blocked"
        : trace.hitReceiver
          ? "ready"
          : "";

    const upperBlocked = obstacles[0].y - obstacles[0].halfH <= 165 && obstacles[0].y + obstacles[0].halfH >= 165;
    const lowerBlocked = obstacles[1].y - obstacles[1].halfH <= 420 && obstacles[1].y + obstacles[1].halfH >= 420;
    obsAEl.textContent = upperBlocked ? "BLOCKING UP" : "UPPER CLEAR";
    obsAEl.className = upperBlocked ? "blocked" : "clear";
    obsBEl.textContent = lowerBlocked ? "BLOCKING LOW" : "LOWER CLEAR";
    obsBEl.className = lowerBlocked ? "blocked" : "clear";
  }

  function onAngleChange() {
    mirrors.forEach((m, i) => {
      m.angle = Number(mirrorInputs[i].value);
      mirrorOutputs[i].textContent = L.formatAngle(m.angle);
    });
    if (!completed) {
      lockCharge = 0;
      shell.hideSuccess();
    }
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    beamTimer = PULSE_DURATION;
    lockCharge = 0;
    lastBlockedId = null;
    shell.hideHint();
  }

  function reset() {
    shell.clearTimers();
    mirrors.forEach((m, i) => {
      m.angle = INITIAL_ANGLES[i];
      if (mirrorInputs[i]) {
        mirrorInputs[i].value = String(INITIAL_ANGLES[i]);
        mirrorOutputs[i].textContent = L.formatAngle(INITIAL_ANGLES[i]);
      }
    });
    simTime = 1.2;
    beamTimer = 0;
    lockCharge = 0;
    completed = false;
    lastBlockedId = null;
    shell.hideSuccess();
    shell.setHint("Direct path is guarded by moving shutters. Route via Upper (M-02/M-03) or Lower (M-04/M-05).");
  }

  function drawObstacles(ctx) {
    obstacles.forEach((obs) => {
      // Track slot
      ctx.save();
      ctx.strokeStyle = "rgba(130, 144, 136, 0.28)";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(obs.x, obs.baseY - obs.amp - obs.halfH);
      ctx.lineTo(obs.x, obs.baseY + obs.amp + obs.halfH);
      ctx.stroke();

      // Solid matte shutter block
      ctx.fillStyle = "#2b3733";
      L.roundedRect(ctx, obs.x - obs.halfW, obs.y - obs.halfH, obs.halfW * 2, obs.halfH * 2, 4);
      ctx.fill();
      ctx.strokeStyle = "#18211f";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Diagonal hazard stripes on shutter
      ctx.strokeStyle = "rgba(255, 158, 98, 0.48)";
      ctx.lineWidth = 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(obs.x - obs.halfW + 3, obs.y - obs.halfH + 4, obs.halfW * 2 - 6, obs.halfH * 2 - 8);
      ctx.clip();
      for (let sy = -obs.halfH - 20; sy < obs.halfH + 20; sy += 12) {
        ctx.beginPath();
        ctx.moveTo(obs.x - obs.halfW, obs.y + sy);
        ctx.lineTo(obs.x + obs.halfW, obs.y + sy + 14);
        ctx.stroke();
      }
      ctx.restore();

      // Label badge
      ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
      L.roundedRect(ctx, obs.x - 24, obs.y - obs.halfH - 18, 48, 14, 2);
      ctx.fill();
      ctx.fillStyle = "#3a4641";
      ctx.font = '500 7.5px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(obs.id, obs.x, obs.y - obs.halfH - 8);
      ctx.restore();
    });
  }

  function drawReceiver(ctx, charging, locked) {
    ctx.save();
    ctx.translate(receiver.x, receiver.y);

    ctx.fillStyle = locked ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = locked ? "#84a91f" : charging ? "#b9e45b" : "#c0c8bc";
    ctx.lineWidth = locked || charging ? 2.5 : 1;
    L.roundedRect(ctx, -36, -28, 72, 56, 5);
    ctx.fill();
    ctx.stroke();

    // Charge ring around receiver aperture
    if (lockCharge > 0 || locked) {
      const frac = locked ? 1 : lockCharge / HOLD_DURATION;
      ctx.strokeStyle = "#84a91f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
    }

    if (locked) {
      ctx.shadowColor = "#b9e45b";
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = locked ? "#84a91f" : "#6f7b74";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = locked ? "#b9e45b" : charging ? "#d7f08c" : "#98a49c";
    ctx.beginPath();
    ctx.arc(0, 0, locked ? 8 + Math.sin(pulse * 2) * 1.2 : 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5c6861";
    ctx.font = '500 9px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(receiver.label, 46, -2);
    ctx.fillStyle = locked ? "#84a91f" : charging ? "#84a91f" : "#8a968f";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.fillText(locked ? "LOCKED" : charging ? "CHARGING" : "HOLD 0.9s", 46, 10);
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
    id: 16,
    title: "Prism Lab — Level 2 Phase 16",
    eyebrow: "PHASE 16 / MOVING OBSTACLES",
    heading: "Route around moving shutters",
    objective: "Oscillating obstacles continuously interrupt the direct path. Redirect the beam via an upper or lower bypass and hold RX-16 for 0.9s.",
    nextPhase: null,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="obstacle-strip" aria-label="Obstacle bypass monitor">
          <p>ROUTE <b id="routeState">DIRECT LINE</b></p>
          <div class="charge-bar">
            <div class="charge-fill" id="chargeFill" style="width: 0%"></div>
          </div>
          <div class="obs-row">
            <span>OBS-A <b id="obsAState">UPPER CLEAR</b></span>
            <span>OBS-B <b id="obsBState">LOWER CLEAR</b></span>
          </div>
          <div class="split-meta">
            <span>RECEIVER LOCK</span>
            <b id="chargeVal">0.0 / 0.9s</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls obstacle-controls";
      shell.controlsBar.innerHTML =
        mirrors
          .map(
            (m, idx) => `
          <div class="mini-angle compact-angle">
            <label for="o16m${idx}">${m.id}</label>
            <input id="o16m${idx}" type="range" min="-60" max="60" step="1" value="${INITIAL_ANGLES[idx]}" />
            <output id="o16v${idx}" for="o16m${idx}">${L.formatAngle(INITIAL_ANGLES[idx])}</output>
          </div>`
          )
          .join("") +
        `
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      mirrorInputs = mirrors.map((_, i) => document.getElementById(`o16m${i}`));
      mirrorOutputs = mirrors.map((_, i) => document.getElementById(`o16v${i}`));
      routeStateEl = document.getElementById("routeState");
      chargeFillEl = document.getElementById("chargeFill");
      chargeValEl = document.getElementById("chargeVal");
      obsAEl = document.getElementById("obsAState");
      obsBEl = document.getElementById("obsBState");

      mirrorInputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
      updateObstacles();
      lastTrace = traceOpticalPath();
      updateUI(lastTrace);
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!completed) {
        simTime += dt;
      }

      updateObstacles();
      lastTrace = traceOpticalPath();

      if (!completed && beamTimer > 0) {
        beamTimer = Math.max(0, beamTimer - dt);

        if (lastTrace.hitReceiver) {
          lockCharge = Math.min(HOLD_DURATION, lockCharge + dt);
          if (lockCharge >= HOLD_DURATION) {
            completed = true;
            shell.showSuccess(`${lastTrace.route} held clear`, "LEVEL 2 COMPLETE");
          }
        } else {
          if (lastTrace.blockedBy) lastBlockedId = lastTrace.blockedBy;
          lockCharge = Math.max(0, lockCharge - dt * 1.4);
        }

        if (beamTimer === 0 && !completed) {
          if (lastBlockedId) {
            shell.setHint(`Beam interrupted by ${lastBlockedId}! Time your alternative route when the corridor clears.`);
          } else {
            shell.setHint("Beam missed RX-16. Align Upper (M-01 -45°, M-02 -45°, M-03 +45°) or Lower bypass.");
          }
        }
      }

      updateUI(lastTrace);
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / DUAL-BYPASS SHUTTER CORRIDOR");
      L.drawBench(
        ctx,
        "DRAG MIRRORS OR USE SLIDERS · PRESS SPACE TO FIRE A 2.6s SUSTAINED BEAM",
        "BYPASS ROUTES: UPPER (M-02/M-03) OR LOWER (M-04/M-05)"
      );

      // Subtle bypass guide lines
      ctx.save();
      ctx.strokeStyle = "rgba(132, 169, 31, 0.14)";
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(235, 290);
      ctx.lineTo(235, 165);
      ctx.lineTo(675, 165);
      ctx.lineTo(675, 290);
      ctx.moveTo(235, 290);
      ctx.lineTo(235, 420);
      ctx.lineTo(675, 420);
      ctx.lineTo(675, 290);
      ctx.stroke();
      ctx.restore();

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirrors[3].x, mirrors[3].y + 22, "#9ea99e");
      L.drawMountPost(ctx, mirrors[4].x, mirrors[4].y + 22, "#9ea99e");

      // Preview ray
      if (lastTrace && !completed && beamTimer <= 0) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        ctx.strokeStyle = lastTrace.blockedBy ? "#ff9e62" : lastTrace.hitReceiver ? "#84a91f" : "#7fa521";
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        lastTrace.segments.forEach((seg) => {
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Live sustained beam
      if (lastTrace && (beamTimer > 0 || completed)) {
        const beamColor = lastTrace.blockedBy ? "#ff9e62" : "#b9e45b";
        lastTrace.segments.forEach((seg, idx) => {
          L.drawLaserSegment(ctx, seg.start, seg.end, beamColor, 1, pulse, idx, seg.hit);
        });
      }

      drawObstacles(ctx);
      L.drawEmitter(ctx, emitter, "HOLD / 532nm", "#d8f09c");

      mirrors.forEach((m, i) => {
        L.drawMirrorSurface(ctx, m, {
          active: lastTrace && lastTrace.hitMirrors.includes(i),
          hovered: hoverIndex === i || draggingIndex === i,
          moving: false
        });
        ctx.save();
        const above = i === 1 || i === 2;
        const ly = above ? m.y - 42 : i === 0 ? m.y + 42 : m.y + 42;
        ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
        L.roundedRect(ctx, m.x - 38, ly - 10, 76, 17, 3);
        ctx.fill();
        ctx.fillStyle = "#27322f";
        ctx.font = '500 8.5px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${m.id} · ${L.formatAngle(m.angle)}`, m.x, ly + 1.5);
        ctx.restore();
      });

      drawReceiver(ctx, Boolean(beamTimer > 0 && lastTrace && lastTrace.hitReceiver), completed);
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
        const clamped = L.clamp(Math.round(raw), m.min, m.max);
        mirrorInputs[draggingIndex].value = String(clamped);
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
