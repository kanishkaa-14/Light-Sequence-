window.PrismPhases[25] = (() => {
  const L = window.PrismLab;

  const MAX_ENERGY = 100;
  const SHOT_COST = 20;
  const MAX_LOAD = 70; // Watts; exceeding 70W trips the circuit breaker
  const COOL_RATE = 11; // Watts per second

  const emitter = { x: 92, y: 295, nozzleOffset: 38 };
  const mirror = { x: 256, y: 295, halfLength: 38, angle: 0, min: -28, max: 28 };
  const RX_RADIUS = 24;
  const ARC_DIST = 265;

  const receivers = [
    {
      id: "RX-1",
      name: "ALPHA",
      color: "#3ea9ba",
      surge: 30,
      beamAngle: -36,
      mirrorAngle: -18,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(-36 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(-36 * L.DEG)),
      active: false
    },
    {
      id: "RX-2",
      name: "BETA",
      color: "#8b6fd9",
      surge: 35,
      beamAngle: -12,
      mirrorAngle: -6,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(-12 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(-12 * L.DEG)),
      active: false
    },
    {
      id: "RX-3",
      name: "GAMMA",
      color: "#e59a3a",
      surge: 40,
      beamAngle: 12,
      mirrorAngle: 6,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(12 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(12 * L.DEG)),
      active: false
    },
    {
      id: "RX-4",
      name: "DELTA",
      color: "#7db33f",
      surge: 25,
      beamAngle: 36,
      mirrorAngle: 18,
      x: Math.round(mirror.x + ARC_DIST * Math.cos(36 * L.DEG)),
      y: Math.round(mirror.y + ARC_DIST * Math.sin(36 * L.DEG)),
      active: false
    }
  ];

  let shell = null;
  let angleInput = null;
  let angleOutput = null;
  let energyEl = null;
  let energyFillEl = null;
  let loadEl = null;
  let loadFillEl = null;
  let activeCountEl = null;
  let rxButtons = [];

  let energyLeft = MAX_ENERGY;
  let circuitLoad = 0;
  let overloaded = false;
  let completed = false;
  let pulse = 0;
  let draggingMirror = false;
  let hoverTarget = null;
  let activeBeam = null;

  function traceBeam() {
    const src = { x: emitter.x + emitter.nozzleOffset, y: emitter.y };
    const origin = { x: mirror.x, y: mirror.y };
    const dir = L.reflectDir({ x: 1, y: 0 }, mirror.angle);
    let best = null;

    receivers.forEach((rx, idx) => {
      const h = L.rayCircleHit(origin, dir, rx, RX_RADIUS);
      if (h && (!best || h.t < best.t)) {
        best = { index: idx, t: h.t, point: { x: rx.x, y: rx.y } };
      }
    });

    if (best) {
      return { src, origin, end: best.point, rxIndex: best.index };
    }
    const t = Math.min(L.rayBoundsHit(origin, dir), 330);
    return { src, origin, end: { x: origin.x + dir.x * t, y: origin.y + dir.y * t }, rxIndex: -1 };
  }

  function activeCount() {
    return receivers.filter((r) => r.active).length;
  }

  function updateUI() {
    if (!energyEl) return;
    angleOutput.textContent = L.formatAngle(mirror.angle);
    energyEl.textContent = `${energyLeft} / ${MAX_ENERGY} E`;
    energyFillEl.style.width = `${L.clamp((energyLeft / MAX_ENERGY) * 100, 0, 100)}%`;
    energyFillEl.classList.toggle("low", energyLeft <= 20);

    loadEl.textContent = `${Math.round(circuitLoad)} / ${MAX_LOAD} W`;
    loadEl.className = overloaded ? "blocked" : circuitLoad >= 55 ? "running" : "";
    loadFillEl.style.width = `${L.clamp((circuitLoad / MAX_LOAD) * 100, 0, 100)}%`;
    loadFillEl.classList.toggle("urgent", overloaded || circuitLoad >= 55);

    activeCountEl.textContent = `${activeCount()} / ${receivers.length}`;

    rxButtons.forEach((btn, idx) => {
      btn.classList.toggle("active", receivers[idx].active);
      btn.disabled = completed || overloaded;
    });
  }

  function triggerOverload() {
    overloaded = true;
    circuitLoad = MAX_LOAD;
    receivers.forEach((rx) => {
      rx.active = false;
    });
    updateUI();
    shell.setHint("CIRCUIT OVERLOAD (> 70 W)! Breaker tripped — press RESET to restore power.");
  }

  function triggerReceiver(rxIdx) {
    if (completed || overloaded) return;
    if (energyLeft < SHOT_COST) {
      shell.setHint("Energy depleted (< 20 E). Press RESET to recharge the supply.");
      return;
    }

    const rx = receivers[rxIdx];
    energyLeft -= SHOT_COST;
    activeBeam = {
      rxIdx,
      end: { x: rx.x, y: rx.y },
      color: rx.color,
      progress: 0,
      evaluated: false
    };
    shell.hideHint();
    updateUI();
  }

  function evaluateBeam() {
    if (!activeBeam || activeBeam.evaluated) return;
    activeBeam.evaluated = true;

    const rx = receivers[activeBeam.rxIdx];
    circuitLoad += rx.surge;

    if (circuitLoad > MAX_LOAD) {
      triggerOverload();
      return;
    }

    rx.active = true;
    if (activeCount() === receivers.length) {
      completed = true;
      shell.scheduleTimer(() => {
        shell.showSuccess(`All 4 receivers active (${energyLeft} E left)`, "NEXT: PHASE 26");
      }, 280);
    } else {
      shell.setHint(
        `${rx.id} active (+${rx.surge} W). Let load cool below ${MAX_LOAD} W before next surge.`
      );
    }
    updateUI();
  }

  function aimAndFire(rxIdx) {
    if (completed || overloaded) return;
    mirror.angle = receivers[rxIdx].mirrorAngle;
    if (angleInput) angleInput.value = String(mirror.angle);
    updateUI();
    triggerReceiver(rxIdx);
  }

  function fire() {
    if (completed || overloaded) return;
    const trace = traceBeam();
    if (trace.rxIndex === -1) {
      if (energyLeft < SHOT_COST) {
        shell.setHint("Energy depleted (< 20 E). Press RESET to recharge.");
        return;
      }
      energyLeft -= SHOT_COST;
      activeBeam = {
        rxIdx: -1,
        end: trace.end,
        color: "#ff9e62",
        progress: 0,
        evaluated: true
      };
      shell.setHint("Beam missed all receivers (-20 E). Aim M-01 or click a receiver directly.");
      updateUI();
      return;
    }
    triggerReceiver(trace.rxIndex);
  }

  function reset() {
    shell.clearTimers();
    mirror.angle = 0;
    if (angleInput) angleInput.value = "0";
    energyLeft = MAX_ENERGY;
    circuitLoad = 0;
    overloaded = false;
    completed = false;
    activeBeam = null;
    receivers.forEach((rx) => {
      rx.active = false;
    });
    shell.hideSuccess();
    shell.setHint("Activate all 4 receivers (20 E each) without exceeding the 70 W circuit load.");
    updateUI();
  }

  function findTarget(point) {
    if (Math.hypot(point.x - mirror.x, point.y - mirror.y) <= mirror.halfLength + 12) {
      return { type: "mirror", index: 0 };
    }
    for (let i = 0; i < receivers.length; i++) {
      if (Math.hypot(point.x - receivers[i].x, point.y - receivers[i].y) <= RX_RADIUS + 10) {
        return { type: "rx", index: i };
      }
    }
    return null;
  }

  return {
    id: 25,
    level: 3,
    title: "Prism Lab — Level 3 Phase 25",
    eyebrow: "LEVEL 3 · PHASE 25 / CIRCUIT OVERLOAD",
    heading: "Manage energy without overloading",
    objective: "Activate all four receivers using the 100 E supply while pacing shots so circuit load never exceeds 70 W.",
    nextPhase: 26,
    mount(api) {
      shell = api;
      shell.statusOverlay.innerHTML = `
        <div class="overload-strip" aria-label="Circuit overload monitor">
          <p>ENERGY SUPPLY <b id="ovEnergy">100 / 100 E</b></p>
          <div class="energy-bar" style="margin-bottom:8px">
            <div class="energy-fill" id="ovEnergyFill" style="width:100%"></div>
          </div>
          <p>CIRCUIT LOAD <b id="ovLoad">0 / 70 W</b></p>
          <div class="energy-bar" style="margin-bottom:8px">
            <div class="energy-fill" id="ovLoadFill" style="width:0%"></div>
          </div>
          <div class="split-meta">
            <span>ACTIVE <b id="ovActive">0 / 4</b></span>
            <span>SHOT COST <b>20 E</b></span>
          </div>
        </div>`;

      shell.controlsBar.className = "controls lock-controls";
      shell.controlsBar.innerHTML = `
        <div class="mini-angle">
          <label for="ovAngle">M-01</label>
          <input id="ovAngle" type="range" min="-28" max="28" step="1" value="0" />
          <output id="ovAngleVal" for="ovAngle">0°</output>
        </div>
        <div class="switch-btn-group">
          ${receivers
            .map(
              (rx, idx) =>
                `<button class="switch-btn" data-rx="${idx}" type="button" style="--sw-color:${rx.color}"><i></i>${rx.id} (${rx.surge}W)</button>`
            )
            .join("")}
        </div>
        <button class="reset-button" id="resetButton" type="button">RESET</button>
        <button class="fire-button" id="fireButton" type="button">
          <span class="fire-dot"></span>FIRE BEAM
        </button>`;

      angleInput = document.getElementById("ovAngle");
      angleOutput = document.getElementById("ovAngleVal");
      energyEl = document.getElementById("ovEnergy");
      energyFillEl = document.getElementById("ovEnergyFill");
      loadEl = document.getElementById("ovLoad");
      loadFillEl = document.getElementById("ovLoadFill");
      activeCountEl = document.getElementById("ovActive");
      rxButtons = [...shell.controlsBar.querySelectorAll(".switch-btn")];

      angleInput.addEventListener("input", () => {
        mirror.angle = Number(angleInput.value);
        updateUI();
      });
      rxButtons.forEach((btn) => {
        btn.addEventListener("click", () => aimAndFire(Number(btn.dataset.rx)));
      });
      document.getElementById("resetButton").addEventListener("click", reset);
      document.getElementById("fireButton").addEventListener("click", fire);

      reset();
    },
    update(dt) {
      pulse += dt * 3.0;
      if (!overloaded && !completed && circuitLoad > 0) {
        circuitLoad = Math.max(0, circuitLoad - COOL_RATE * dt);
        updateUI();
      }
      if (activeBeam && activeBeam.progress < 1) {
        activeBeam.progress = Math.min(1, activeBeam.progress + dt * 3.4);
        if (activeBeam.progress >= 1) evaluateBeam();
      }
    },
    render(ctx) {
      ctx.clearRect(0, 0, L.LOGICAL_WIDTH, L.LOGICAL_HEIGHT);
      L.drawGrid(ctx, "QUANTUM LIGHT CORE / OVERLOAD-PROTECTED DISTRIBUTION BUS");
      L.drawBench(
        ctx,
        "CLICK ANY RECEIVER OR AIM M-01 + SPACE · COOLING RATE: 11 W/s",
        "MAX LOAD: 70 W · SUPPLY: 100 E"
      );

      // Distribution arc
      ctx.save();
      ctx.strokeStyle = overloaded ? "#d96d68" : completed ? "#84a91f" : "rgba(120, 134, 126, 0.25)";
      ctx.lineWidth = overloaded || completed ? 3 : 2;
      ctx.beginPath();
      ctx.arc(mirror.x, mirror.y, ARC_DIST, -42 * L.DEG, 42 * L.DEG);
      ctx.stroke();
      ctx.restore();

      L.drawMountPost(ctx, emitter.x, emitter.y + 25, "#9ea99e");
      L.drawMountPost(ctx, mirror.x, mirror.y + 26, overloaded ? "#d96d68" : "#3ea9ba");

      // Preview ray
      const trace = traceBeam();
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(pulse * 8);
      ctx.strokeStyle = trace.rxIndex !== -1 ? receivers[trace.rxIndex].color : "#98a49c";
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trace.src.x, trace.src.y);
      ctx.lineTo(trace.origin.x, trace.origin.y);
      ctx.lineTo(trace.end.x, trace.end.y);
      ctx.stroke();
      ctx.restore();

      // Active beam
      if (activeBeam) {
        const p1 = Math.min(1, activeBeam.progress * 2);
        const p2 = Math.max(0, Math.min(1, (activeBeam.progress - 0.3) / 0.7));
        L.drawLaserSegment(ctx, trace.src, trace.origin, "#edf6cf", p1, pulse, 0, true);
        if (p2 > 0) {
          L.drawLaserSegment(ctx, trace.origin, activeBeam.end, activeBeam.color, p2, pulse, 1, activeBeam.rxIdx !== -1);
        }
      }

      L.drawEmitter(ctx, emitter, "BUS / 100 E", "#edf6cf");
      L.drawMirrorSurface(ctx, mirror, {
        active: trace.rxIndex !== -1,
        hovered: Boolean(hoverTarget && hoverTarget.type === "mirror") || draggingMirror,
        moving: false
      });

      ctx.save();
      ctx.fillStyle = "rgba(237, 240, 233, 0.9)";
      L.roundedRect(ctx, mirror.x - 38, mirror.y + 38, 76, 17, 3);
      ctx.fill();
      ctx.fillStyle = "#27322f";
      ctx.font = '500 8.5px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`M-01 · ${L.formatAngle(mirror.angle)}`, mirror.x, mirror.y + 49.5);
      ctx.restore();

      receivers.forEach((rx, idx) => {
        const hovered = hoverTarget && hoverTarget.type === "rx" && hoverTarget.index === idx;
        ctx.save();
        ctx.translate(rx.x, rx.y);

        if (rx.active || hovered) {
          ctx.strokeStyle = overloaded ? "#d96d68" : rx.color;
          ctx.lineWidth = hovered ? 2.5 : 1.5;
          ctx.globalAlpha = rx.active ? 0.75 : 0.45;
          ctx.beginPath();
          ctx.arc(0, 0, RX_RADIUS + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = rx.active ? "#eef4df" : overloaded ? "#fae8e7" : "#dce2d6";
        ctx.strokeStyle = overloaded ? "#d96d68" : rx.active || hovered ? rx.color : "#7e8a82";
        ctx.lineWidth = rx.active || hovered ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, RX_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = overloaded ? "#d96d68" : rx.color;
        ctx.globalAlpha = rx.active ? 1 : 0.35;
        ctx.beginPath();
        ctx.arc(0, 0, rx.active ? 10 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (rx.active) {
          ctx.fillStyle = "#ffffff";
          ctx.font = '700 11px "Manrope", sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✓", 0, 0.5);
        }

        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#27322f";
        ctx.font = '500 9px "DM Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(`${rx.id} · ${rx.surge}W`, 0, -RX_RADIUS - 8);
        ctx.fillStyle = rx.color;
        ctx.font = '500 7.5px "DM Mono", monospace';
        ctx.fillText(rx.name, 0, RX_RADIUS + 13);
        ctx.restore();
      });
    },
    onPointerDown(point) {
      const target = findTarget(point);
      if (!target) return false;
      if (target.type === "rx") {
        aimAndFire(target.index);
        return true;
      }
      draggingMirror = true;
      shell.canvas.classList.add("is-dragging");
      return true;
    },
    onPointerMove(point) {
      if (draggingMirror) {
        const beamAngle = Math.atan2(point.y - mirror.y, point.x - mirror.x) / L.DEG;
        const clamped = L.clamp(Math.round(beamAngle / 2), mirror.min, mirror.max);
        mirror.angle = clamped;
        if (angleInput) angleInput.value = String(clamped);
        updateUI();
        return;
      }
      hoverTarget = findTarget(point);
      shell.canvas.classList.toggle("can-grab", Boolean(hoverTarget));
    },
    onPointerUp() {
      draggingMirror = false;
      shell.canvas.classList.remove("is-dragging");
    },
    fire,
    reset
  };
})();
