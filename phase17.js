window.PrismPhases[17] = (() => {
  const L = window.PrismLab;

  // Three primary emitters feed three steerable dual-beam splitters.
  // Crossing beams mix additively (R+G = YELLOW, R+B = MAGENTA, G+B = CYAN).
  const sources = [
    { id: "R", key: "r", name: "RED", color: "#e05a52", x: 92, y: 190, nozzleOffset: 38 },
    { id: "G", key: "g", name: "GREEN", color: "#68b845", x: 92, y: 300, nozzleOffset: 38 },
    { id: "B", key: "b", name: "BLUE", color: "#4d86cf", x: 92, y: 410, nozzleOffset: 38 }
  ];

  // Solution: P-R = +8°, P-G = 0°, P-B = -8°
  const INITIAL_ANGLES = [-12, 14, 10];
  const HALF_SPREAD = [
    Math.atan2(110, 380) / L.DEG / 2, // ~8.07° (hits y=190 & y=300 at +8.07°)
    Math.atan2(110, 380) / L.DEG,     // ~16.14° (hits y=190 & y=410 at 0°)
    Math.atan2(110, 380) / L.DEG / 2  // ~8.07° (hits y=300 & y=410 at -8.07°)
  ];

  const splitters = [
    { id: "P-R", key: "r", color: "#e05a52", x: 320, y: 190, radius: 34, angle: INITIAL_ANGLES[0], halfSpread: HALF_SPREAD[0], min: -28, max: 28 },
    { id: "P-G", key: "g", color: "#68b845", x: 320, y: 300, radius: 34, angle: INITIAL_ANGLES[1], halfSpread: HALF_SPREAD[1], min: -28, max: 28 },
    { id: "P-B", key: "b", color: "#4d86cf", x: 320, y: 410, radius: 34, angle: INITIAL_ANGLES[2], halfSpread: HALF_SPREAD[2], min: -28, max: 28 }
  ];

  const receivers = [
    { id: "RX-Y", x: 700, y: 190, name: "YELLOW", req: ["r", "g"], targetColor: "#e2b93b", hitRadius: 22 },
    { id: "RX-M", x: 700, y: 300, name: "MAGENTA", req: ["r", "b"], targetColor: "#c05aa6", hitRadius: 22 },
    { id: "RX-C", x: 700, y: 410, name: "CYAN", req: ["g", "b"], targetColor: "#3ea9ba", hitRadius: 22 }
  ];

  let shell = null;
  let inputs = [];
  let outputs = [];
  let rxChips = [];
  let lockedEl = null;

  let traceResult = null;
  let beamActive = false;
  let beamProgress = 0;
  let beamEvaluated = false;
  let completed = false;
  let pulse = 0;
  let draggingIndex = -1;
  let hoverIndex = -1;

  function mixHex(keys) {
    const hasR = keys.has("r");
    const hasG = keys.has("g");
    const hasB = keys.has("b");
    if (hasR && hasG && hasB) return { color: "#eef2eb", label: "WHITE" };
    if (hasR && hasG) return { color: "#e2b93b", label: "YELLOW" };
    if (hasR && hasB) return { color: "#c05aa6", label: "MAGENTA" };
    if (hasG && hasB) return { color: "#3ea9ba", label: "CYAN" };
    if (hasR) return { color: "#e05a52", label: "RED" };
    if (hasG) return { color: "#68b845", label: "GREEN" };
    if (hasB) return { color: "#4d86cf", label: "BLUE" };
    return { color: "#98a49c", label: "NONE" };
  }

  function isExactMix(keys, req) {
    if (keys.size !== req.length) return false;
    return req.every((k) => keys.has(k));
  }

  function computeTrace() {
    const segments = [];
    const rxHits = receivers.map(() => new Set());

    splitters.forEach((sp, i) => {
      const src = sources[i];
      segments.push({
        start: { x: src.x + src.nozzleOffset, y: src.y },
        end: { x: sp.x, y: sp.y },
        color: sp.color,
        stage: 0,
        hit: true
      });

      [sp.angle - sp.halfSpread, sp.angle + sp.halfSpread].forEach((angle) => {
        const rad = angle * L.DEG;
        const dir = { x: Math.cos(rad), y: Math.sin(rad) };
        let best = null;

        receivers.forEach((rx, ri) => {
          const h = L.rayCircleHit({ x: sp.x, y: sp.y }, dir, rx, rx.hitRadius);
          if (h && (!best || h.t < best.t)) {
            best = { index: ri, t: h.t, point: { x: rx.x, y: rx.y } };
          }
        });

        if (best) {
          rxHits[best.index].add(sp.key);
          segments.push({
            start: { x: sp.x, y: sp.y },
            end: best.point,
            color: sp.color,
            stage: 1,
            hit: true
          });
        } else {
          const t = L.rayBoundsHit({ x: sp.x, y: sp.y }, dir);
          segments.push({
            start: { x: sp.x, y: sp.y },
            end: { x: sp.x + dir.x * t, y: sp.y + dir.y * t },
            color: sp.color,
            stage: 1,
            hit: false
          });
        }
      });
    });

    const lockedCount = receivers.filter((rx, i) => isExactMix(rxHits[i], rx.req)).length;
    return { segments, rxHits, lockedCount };
  }

  function updateUI(showLocks) {
    if (!lockedEl) return;
    splitters.forEach((sp, i) => {
      outputs[i].textContent = L.formatAngle(sp.angle);
    });

    let locked = 0;
    receivers.forEach((rx, i) => {
      const keys = showLocks ? traceResult.rxHits[i] : new Set();
      const ok = showLocks && isExactMix(keys, rx.req);
      const wrong = showLocks && keys.size > 0 && !ok;
      if (ok) locked += 1;
      rxChips[i].classList.toggle("locked", ok);
      rxChips[i].classList.toggle("mismatch", wrong);
    });
    lockedEl.textContent = `${locked} / 3`;
  }

  function onAngleChange() {
    shell.clearTimers();
    splitters.forEach((sp, i) => {
      sp.angle = Number(inputs[i].value);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    shell.hideSuccess();
    traceResult = computeTrace();
    updateUI(false);
    shell.setHint(
      traceResult.lockedCount === 3
        ? "All three RGB mixes aligned! Press FIRE BEAM (or Space) to energize receivers."
        : `${traceResult.lockedCount} / 3 mixes matched. Aim P-R, P-G & P-B to form Yellow, Magenta & Cyan.`
    );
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
    splitters.forEach((sp, i) => {
      sp.angle = INITIAL_ANGLES[i];
      if (inputs[i]) inputs[i].value = String(INITIAL_ANGLES[i]);
    });
    beamActive = false;
    beamProgress = 0;
    beamEvaluated = false;
    completed = false;
    traceResult = computeTrace();
    shell.hideSuccess();
    shell.setHint("Combine R+G → Yellow, R+B → Magenta, and G+B → Cyan across all three receivers.");
    updateUI(false);
  }

  function evaluateShot() {
    if (beamEvaluated) return;
    beamEvaluated = true;
    updateUI(true);

    if (traceResult.lockedCount === receivers.length) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess("Triple RGB spectrum locked", "NEXT: PHASE 18");
      }, 300);
    } else {
      const missing = receivers
        .filter((rx, i) => !isExactMix(traceResult.rxHits[i], rx.req))
        .map((rx) => rx.name)
        .join(", ");
      shell.setHint(`Mix incomplete (${traceResult.lockedCount} / 3). Check: ${missing}.`);
    }
  }

  function drawEmitterMini(ctx, src) {
    ctx.save();
    ctx.translate(src.x, src.y);
    ctx.fillStyle = "#242f2c";
    L.roundedRect(ctx, -40, -22, 76, 44, 5);
    ctx.fill();
    ctx.fillStyle = "#4d5953";
    ctx.fillRect(-32, -14, 14, 28);
    ctx.fillStyle = "#141b19";
    ctx.beginPath();
    ctx.arc(34, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = src.color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = src.color;
    ctx.beginPath();
    ctx.arc(34, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#69756f";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(src.name, -2, 36);
    ctx.restore();
  }

  function drawSplitter(ctx, sp, idx) {
    const hovered = hoverIndex === idx || draggingIndex === idx;
    const r = sp.radius;

    ctx.save();
    ctx.translate(sp.x, sp.y);

    ctx.strokeStyle = hovered ? sp.color : "rgba(120, 132, 126, 0.25)";
    ctx.lineWidth = hovered ? 1.8 : 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.rotate(sp.angle * L.DEG);

    [-sp.halfSpread, sp.halfSpread].forEach((offset) => {
      const rad = offset * L.DEG;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * (r * 0.6), Math.sin(rad) * (r * 0.6));
      ctx.lineTo(Math.cos(rad) * (r * 1.0), Math.sin(rad) * (r * 1.0));
      ctx.stroke();
    });

    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgba(232, 240, 236, 0.72)";
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, 0);
    ctx.lineTo(r * 0.65, -r * 0.82);
    ctx.lineTo(r * 0.65, r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = hovered ? sp.color : "#4a5953";
    ctx.lineWidth = hovered ? 3 : 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#18211f";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "rgba(237, 240, 233, 0.88)";
    L.roundedRect(ctx, -40, r + 14, 80, 17, 3);
    ctx.fill();
    ctx.fillStyle = "#27322f";
    ctx.font = '500 8.5px "DM Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(`${sp.id} · ${L.formatAngle(sp.angle)}`, 0, r + 25.5);
    ctx.restore();
  }

  function drawReceiver(ctx, rx, idx) {
    const keys = beamActive && beamProgress >= 0.85 ? traceResult.rxHits[idx] : new Set();
    const ok = beamActive && beamProgress >= 0.85 && isExactMix(keys, rx.req);
    const mixed = mixHex(keys);
    const reqText = rx.req.map((k) => k.toUpperCase()).join("+");

    ctx.save();
    ctx.translate(rx.x, rx.y);

    ctx.fillStyle = ok ? "#eef4df" : "#dce2d6";
    ctx.strokeStyle = ok ? rx.targetColor : "#b9c2b6";
    ctx.lineWidth = ok ? 2.5 : 1.1;
    L.roundedRect(ctx, -32, -26, 64, 52, 5);
    ctx.fill();
    ctx.stroke();

    if (ok) {
      ctx.shadowColor = rx.targetColor;
      ctx.shadowBlur = 16;
    }
    ctx.strokeStyle = ok ? rx.targetColor : keys.size ? mixed.color : "#75827b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = keys.size ? mixed.color : rx.targetColor;
    ctx.globalAlpha = keys.size ? 1 : 0.28;
    ctx.beginPath();
    ctx.arc(0, 0, ok ? 9 + Math.sin(pulse * 2 + idx) * 1.2 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Label to the right
    ctx.fillStyle = ok ? "#18211f" : "#5c6861";
    ctx.font = '500 9.5px "DM Mono", monospace';
    ctx.textAlign = "left";
    ctx.fillText(`${rx.id} / ${rx.name}`, 44, -4);
    ctx.fillStyle = ok ? rx.targetColor : "#85918a";
    ctx.font = '500 8px "DM Mono", monospace';
    ctx.fillText(
      ok ? `LOCKED (${reqText})` : keys.size ? `GOT ${[...keys].map((k) => k.toUpperCase()).join("+")} · NEED ${reqText}` : `NEED ${reqText}`,
      44,
      9
    );

    ctx.restore();
  }

  function findSplitterAt(point) {
    for (let i = 0; i < splitters.length; i++) {
      if (Math.hypot(point.x - splitters[i].x, point.y - splitters[i].y) <= splitters[i].radius + 14) {
        return i;
      }
    }
    return -1;
  }

  return {
    id: 17,
    title: "Prism Lab — Level 2 Phase 17",
    eyebrow: "PHASE 17 / TRIPLE COLOUR PUZZLE",
    heading: "Mix R, G & B into three receivers",
    objective: "Steer the Red, Green, and Blue beam splitters so overlapping beams combine into Yellow, Magenta, and Cyan.",
    nextPhase: 18,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="rgb-strip" aria-label="RGB combination status">
          <p>COLOUR MIX TARGETS <b id="rgbLocked">0 / 3</b></p>
          <div class="rgb-targets">
            <span class="rgb-chip" id="rgbChip0" style="--chip-color:#e2b93b"><i></i>YEL<small>R+G</small></span>
            <span class="rgb-chip" id="rgbChip1" style="--chip-color:#c05aa6"><i></i>MAG<small>R+B</small></span>
            <span class="rgb-chip" id="rgbChip2" style="--chip-color:#3ea9ba"><i></i>CYN<small>G+B</small></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls split-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle prism-control">
          <label for="rgbIn0"><span class="prism-dot active" style="background:#e05a52"></span>P-R</label>
          <input id="rgbIn0" type="range" min="-28" max="28" step="1" value="${INITIAL_ANGLES[0]}" />
          <output id="rgbOut0">${L.formatAngle(INITIAL_ANGLES[0])}</output>
        </div>
        <div class="mini-angle prism-control">
          <label for="rgbIn1"><span class="prism-dot active" style="background:#68b845"></span>P-G</label>
          <input id="rgbIn1" type="range" min="-28" max="28" step="1" value="${INITIAL_ANGLES[1]}" />
          <output id="rgbOut1">${L.formatAngle(INITIAL_ANGLES[1])}</output>
        </div>
        <div class="mini-angle prism-control">
          <label for="rgbIn2"><span class="prism-dot active" style="background:#4d86cf"></span>P-B</label>
          <input id="rgbIn2" type="range" min="-28" max="28" step="1" value="${INITIAL_ANGLES[2]}" />
          <output id="rgbOut2">${L.formatAngle(INITIAL_ANGLES[2])}</output>
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      inputs = [0, 1, 2].map((i) => document.getElementById(`rgbIn${i}`));
      outputs = [0, 1, 2].map((i) => document.getElementById(`rgbOut${i}`));
      rxChips = [0, 1, 2].map((i) => document.getElementById(`rgbChip${i}`));
      lockedEl = document.getElementById("rgbLocked");

      inputs.forEach((input) => input.addEventListener("input", onAngleChange));
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (beamActive && beamProgress < 1) {
        beamProgress = Math.min(1, beamProgress + dt * 1.15);
        if (beamProgress >= 0.85) updateUI(true);
        if (beamProgress >= 1) evaluateShot();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "BENCH / ADDITIVE RGB SPECTRUM COMBINER");
      L.drawBench(
        ctx,
        "DRAG ANY SPLITTER OR USE SLIDERS · R+G=YELLOW · R+B=MAGENTA · G+B=CYAN",
        "TRIPLE EMITTER ARRAY"
      );

      // Subtle guide backdrop for receiver column
      L.drawMountPost(ctx, 92, 432, "#9ea99e");
      L.drawMountPost(ctx, 320, 444, "#9ea99e");
      L.drawMountPost(ctx, 700, 436, "#9ea99e");

      // Dashed preview rays
      if (traceResult) {
        ctx.save();
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -(pulse * 8);
        traceResult.segments.forEach((seg) => {
          ctx.strokeStyle = seg.color;
          ctx.globalAlpha = 0.36;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(seg.start.x, seg.start.y);
          ctx.lineTo(seg.end.x, seg.end.y);
          ctx.stroke();
        });
        ctx.restore();
      }

      // Active glowing additive beams
      if (beamActive && traceResult) {
        traceResult.segments.forEach((seg, idx) => {
          const [startP, endP] = seg.stage === 0 ? [0, 0.34] : [0.34, 1.0];
          if (beamProgress <= startP) return;
          const local = Math.min(1, (beamProgress - startP) / (endP - startP));
          L.drawLaserSegment(ctx, seg.start, seg.end, seg.color, local, pulse, idx * 0.4, seg.hit);
        });
      }

      sources.forEach((s) => drawEmitterMini(ctx, s));
      splitters.forEach((sp, i) => drawSplitter(ctx, sp, i));
      receivers.forEach((rx, i) => drawReceiver(ctx, rx, i));
    },
    onPointerDown(point) {
      const idx = findSplitterAt(point);
      if (idx === -1) return false;
      draggingIndex = idx;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingIndex !== -1) {
        const sp = splitters[draggingIndex];
        const angle = Math.atan2(point.y - sp.y, point.x - sp.x) / L.DEG;
        inputs[draggingIndex].value = String(L.clamp(Math.round(angle), sp.min, sp.max));
        onAngleChange();
        return;
      }
      hoverIndex = findSplitterAt(point);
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
