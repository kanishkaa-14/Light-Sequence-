window.PrismPhases[22] = (() => {
  const L = window.PrismLab;

  // Real optical path-length synchronization (speed of light c = 400 px/s).
  // Beam A (Cyan) & Beam B (Violet) travel through movable trombone delay bridges.
  // Beam B also traverses a glass index slab (n = 1.4, adds +48px optical path).
  const SPEED = 400; // px/s optical speed
  const GLASS_EXTRA = 48; // extra optical path inside n=1.4 slab
  const SYNC_TOLERANCE_SEC = 0.04; // ±40ms arrival window (≈ ±16px)

  const INIT_DA = 20;
  const INIT_DB = 70;
  const MIN_D = 15;
  const MAX_D = 95;

  let dA = INIT_DA;
  let dB = INIT_DB;

  let shell = null;
  let inA = null;
  let inB = null;
  let outA = null;
  let outB = null;
  let deltaEl = null;
  let lenAEl = null;
  let lenBEl = null;
  let statusEl = null;
  let pipA = null;
  let pipB = null;

  let shot = null; // { time, lenA, lenB, tA, tB, ptsA, ptsB, evaluated }
  let completed = false;
  let pulse = 0;
  let dragging = null; // "A" | "B" | null
  let hover = null;

  function buildPaths() {
    const ptsA = [
      { x: 128, y: 215 },
      { x: 250, y: 215 },
      { x: 250, y: 215 - dA },
      { x: 470, y: 215 - dA },
      { x: 470, y: 215 },
      { x: 795, y: 215 }
    ];
    const ptsB = [
      { x: 128, y: 345 },
      { x: 250, y: 345 },
      { x: 250, y: 345 + dB },
      { x: 560, y: 345 + dB },
      { x: 560, y: 345 },
      { x: 795, y: 345 }
    ];

    const polyLen = (pts) => {
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      }
      return total;
    };

    const lenA = polyLen(ptsA);
    const lenB = polyLen(ptsB) + GLASS_EXTRA;
    const tA = lenA / SPEED;
    const tB = lenB / SPEED;
    return { ptsA, ptsB, lenA, lenB, tA, tB, delta: Math.abs(tA - tB) };
  }

  function pointAlongPoly(pts, dist) {
    let remaining = dist;
    for (let i = 0; i < pts.length - 1; i++) {
      const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (remaining <= segLen) {
        return { index: i, point: L.pointOnSegment(pts[i], pts[i + 1], remaining / segLen) };
      }
      remaining -= segLen;
    }
    return { index: pts.length - 2, point: pts[pts.length - 1] };
  }

  function drawPartialPoly(ctx, pts, dist, color, width, alpha) {
    let remaining = dist;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = width >= 3.5 ? 14 : 0;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1 && remaining > 0; i++) {
      const segLen = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (remaining >= segLen) {
        ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
        remaining -= segLen;
      } else {
        const end = L.pointOnSegment(pts[i], pts[i + 1], remaining / segLen);
        ctx.lineTo(end.x, end.y);
        remaining = 0;
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function updateUI() {
    if (!deltaEl) return;
    const paths = buildPaths();
    outA.textContent = `${Math.round(dA)}mm`;
    outB.textContent = `${Math.round(dB)}mm`;
    lenAEl.textContent = `${Math.round(paths.lenA)}mm`;
    lenBEl.textContent = `${Math.round(paths.lenB)}mm`;
    const ms = Math.round(paths.delta * 1000);
    deltaEl.textContent = `Δt ${ms}ms`;

    const synced = paths.delta <= SYNC_TOLERANCE_SEC;
    deltaEl.className = synced ? "ready" : "blocked";
    statusEl.textContent = completed ? "SYNC LOCKED" : synced ? "IN PHASE" : "OUT OF SYNC";
    statusEl.className = completed || synced ? "ready" : "";

    const maxT = Math.max(paths.tA, paths.tB, 2.5);
    pipA.style.left = `${L.clamp((paths.tA / maxT) * 90, 5, 95)}%`;
    pipB.style.left = `${L.clamp((paths.tB / maxT) * 90, 5, 95)}%`;
  }

  function onSliderChange() {
    dA = Number(inA.value);
    dB = Number(inB.value);
    shot = null;
    completed = false;
    shell.hideSuccess();
    updateUI();
  }

  function fire() {
    if (completed) return;
    shell.clearTimers();
    const paths = buildPaths();
    shot = { ...paths, time: 0, evaluated: false };
    shell.hideHint();
  }

  function reset() {
    shell.clearTimers();
    dA = INIT_DA;
    dB = INIT_DB;
    if (inA) inA.value = String(dA);
    if (inB) inB.value = String(dB);
    shot = null;
    completed = false;
    shell.hideSuccess();
    shell.setHint("Match both optical path lengths (Δt ≤ 40ms) by dragging or sliding DL-A and DL-B.");
    updateUI();
  }

  function evaluateShot() {
    if (!shot || shot.evaluated) return;
    shot.evaluated = true;

    if (shot.delta <= SYNC_TOLERANCE_SEC) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess(`Arrived together (Δt ${Math.round(shot.delta * 1000)}ms)`, "NEXT: PHASE 23");
      }, 300);
    } else {
      const faster = shot.tA < shot.tB ? "Cyan (A)" : "Violet (B)";
      const hintDir = shot.tA < shot.tB ? "lengthen DL-A or shorten DL-B" : "shorten DL-A or lengthen DL-B";
      shell.setHint(`${faster} arrived ${Math.round(shot.delta * 1000)}ms early. Adjust to ${hintDir}.`);
    }
    updateUI();
  }

  function drawCarriage(ctx, x1, x2, y, color, label, isHovered, isUpper) {
    ctx.save();
    // Vertical slide rails
    ctx.strokeStyle = "rgba(130, 144, 136, 0.3)";
    ctx.lineWidth = 4;
    const minY = isUpper ? 215 - MAX_D - 8 : 345 + MIN_D - 8;
    const maxY = isUpper ? 215 - MIN_D + 8 : 345 + MAX_D + 8;
    [x1, x2].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
      ctx.stroke();
    });

    // Connecting carriage bridge bar
    ctx.fillStyle = isHovered ? "#eef4df" : "#dfe6dc";
    ctx.strokeStyle = isHovered ? color : "#8c9a92";
    ctx.lineWidth = isHovered ? 2 : 1.25;
    L.roundedRect(ctx, x1 - 14, y - 9, x2 - x1 + 28, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Two 45° retro-corner mirrors on the carriage
    const drawCorner = (x, angle) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle * L.DEG);
      ctx.strokeStyle = "#263330";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.strokeStyle = "#eef7de";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    };
    drawCorner(x1, isUpper ? -45 : 45);
    drawCorner(x2, isUpper ? 45 : -45);

    ctx.fillStyle = color;
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(label, (x1 + x2) / 2, isUpper ? y - 16 : y + 24);
    ctx.restore();
  }

  function drawReceiver(ctx, x, y, label, color, arrived) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = arrived ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = arrived ? color : "#b5bfb3";
    ctx.lineWidth = arrived ? 2.5 : 1.2;
    L.roundedRect(ctx, -28, -24, 56, 48, 5);
    ctx.fill();
    ctx.stroke();
    if (arrived) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = arrived ? color : "#6f7b74";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.globalAlpha = arrived ? 1 : 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, arrived ? 8 + Math.sin(pulse * 2) * 1.1 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#5c6861";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(label, 36, -2);
    ctx.fillStyle = arrived ? color : "#8a968f";
    ctx.font = '500 7.5px "DM Mono", monospace';
    ctx.fillText(arrived ? "HIT!" : "WAITING", 36, 9);
    ctx.restore();
  }

  function hitCarriage(point) {
    if (point.x >= 230 && point.x <= 490 && Math.abs(point.y - (215 - dA)) <= 20) return "A";
    if (point.x >= 230 && point.x <= 580 && Math.abs(point.y - (345 + dB)) <= 20) return "B";
    return null;
  }

  return {
    id: 22,
    level: 3,
    title: "Prism Lab — Level 3 Phase 22",
    eyebrow: "LEVEL 3 · PHASE 22 / DUAL BEAM SYNCHRONISATION",
    heading: "Synchronise beam arrival times",
    objective: "Balance both optical delay bridges (accounting for Beam B's n=1.4 glass index slab) so both pulses arrive within 40ms.",
    nextPhase: 23,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="quantum-strip" style="width:292px" aria-label="Dual beam sync monitor">
          <p>SYNC MONITOR <b id="s22Status">OUT OF SYNC</b></p>
          <div class="sync-track">
            <div class="sync-pip cyan" id="pipA"></div>
            <div class="sync-pip violet" id="pipB"></div>
          </div>
          <div class="split-meta">
            <span>A: <b id="lenA">0mm</b> · B: <b id="lenB">0mm</b></span>
            <b id="deltaT">Δt 0ms</b>
          </div>
        </div>`;

      shell.controlsBar.className = "controls sync22-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="dlAIn">DL-A</label>
          <input id="dlAIn" type="range" min="${MIN_D}" max="${MAX_D}" step="1" value="${INIT_DA}" />
          <output id="dlAOut">${INIT_DA}mm</output>
        </div>
        <div class="mini-angle">
          <label for="dlBIn">DL-B</label>
          <input id="dlBIn" type="range" min="${MIN_D}" max="${MAX_D}" step="1" value="${INIT_DB}" />
          <output id="dlBOut">${INIT_DB}mm</output>
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BOTH
        </button>`;

      inA = document.getElementById("dlAIn");
      inB = document.getElementById("dlBIn");
      outA = document.getElementById("dlAOut");
      outB = document.getElementById("dlBOut");
      deltaEl = document.getElementById("deltaT");
      lenAEl = document.getElementById("lenA");
      lenBEl = document.getElementById("lenB");
      statusEl = document.getElementById("s22Status");
      pipA = document.getElementById("pipA");
      pipB = document.getElementById("pipB");

      inA.addEventListener("input", onSliderChange);
      inB.addEventListener("input", onSliderChange);
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (shot) {
        shot.time += dt;
        const maxT = Math.max(shot.tA, shot.tB);
        if (shot.time >= maxT) {
          evaluateShot();
        }
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / DUAL OPTICAL DELAY INTERFEROMETER");
      L.drawBench(
        ctx,
        "DRAG DL-A OR DL-B BRIDGES UP/DOWN · GLASS SLAB ADDS +48mm OPTICAL PATH",
        "TARGET: |tA − tB| ≤ 40ms"
      );

      const paths = buildPaths();

      // Index glass slab inside Beam B's exit straightaway
      ctx.save();
      ctx.fillStyle = "rgba(139, 111, 217, 0.2)";
      ctx.strokeStyle = "#8b6fd9";
      ctx.lineWidth = 2;
      L.roundedRect(ctx, 615, 323, 120, 44, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5f45a8";
      ctx.font = '500 8px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("GLASS SLAB · n=1.4", 675, 315);
      ctx.fillText("+48mm PATH", 675, 381);
      ctx.restore();

      // Guide dashed lines
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      drawPartialPoly(ctx, paths.ptsA, 2000, "#3ea9ba", 2, 0.35);
      drawPartialPoly(ctx, paths.ptsB, 2000, "#8b6fd9", 2, 0.35);
      ctx.restore();

      // Fixed turning mirrors along main baselines
      const fixedMirrors = [
        [250, 215, -45], [470, 215, 45],
        [250, 345, 45], [560, 345, -45]
      ];
      fixedMirrors.forEach(([x, y, ang]) => {
        L.drawMirrorSurface(ctx, { x, y, halfLength: 18, angle: ang }, { active: false, moving: false });
      });

      // Movable delay carriages
      drawCarriage(ctx, 250, 470, 215 - dA, "#3ea9ba", `DL-A · ${Math.round(dA)}mm`, hover === "A" || dragging === "A", true);
      drawCarriage(ctx, 250, 560, 345 + dB, "#8b6fd9", `DL-B · ${Math.round(dB)}mm`, hover === "B" || dragging === "B", false);

      // Active racing photon pulses
      let hitA = false;
      let hitB = false;
      if (shot) {
        const distA = Math.min(shot.lenA, shot.time * SPEED);
        const geoLenB = shot.lenB - GLASS_EXTRA;
        const progB = Math.min(1, shot.time / shot.tB);
        const distB = progB * geoLenB;
        hitA = shot.time >= shot.tA;
        hitB = shot.time >= shot.tB;

        drawPartialPoly(ctx, shot.ptsA, distA, "#3ea9ba", 4, 0.9);
        drawPartialPoly(ctx, shot.ptsB, distB, "#8b6fd9", 4, 0.9);

        const pA = pointAlongPoly(shot.ptsA, distA).point;
        const pB = pointAlongPoly(shot.ptsB, distB).point;
        [
          [pA, "#3ea9ba"],
          [pB, "#8b6fd9"]
        ].forEach(([pt, col]) => {
          ctx.save();
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = col;
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      L.drawEmitter(ctx, { x: 92, y: 215, nozzleOffset: 36 }, "BEAM A", "#3ea9ba");
      L.drawEmitter(ctx, { x: 92, y: 345, nozzleOffset: 36 }, "BEAM B", "#8b6fd9");
      drawReceiver(ctx, 795, 215, "RX-A", "#3ea9ba", hitA);
      drawReceiver(ctx, 795, 345, "RX-B", "#8b6fd9", hitB);
    },
    onPointerDown(point) {
      const target = hitCarriage(point);
      if (!target) return false;
      dragging = target;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (dragging === "A") {
        dA = L.clamp(Math.round(215 - point.y), MIN_D, MAX_D);
        inA.value = String(dA);
        shot = null;
        completed = false;
        updateUI();
        return;
      }
      if (dragging === "B") {
        dB = L.clamp(Math.round(point.y - 345), MIN_D, MAX_D);
        inB.value = String(dB);
        shot = null;
        completed = false;
        updateUI();
        return;
      }
      hover = hitCarriage(point);
      shell.canvas.classList.toggle("can-grab", Boolean(hover));
    },
    onPointerUp() {
      dragging = null;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
