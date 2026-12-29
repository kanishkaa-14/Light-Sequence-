(() => {
  const L = window.PrismLab;
  const canvas = document.getElementById("lab");
  const ctx = canvas.getContext("2d");

  const eyebrowEl = document.getElementById("missionEyebrow");
  const headingEl = document.getElementById("missionHeading");
  const objectiveEl = document.getElementById("missionObjective");
  const statusOverlay = document.getElementById("statusOverlay");
  const controlsBar = document.getElementById("controlsBar");
  const hint = document.getElementById("hint");
  const hintText = document.getElementById("hintText");
  const successPanel = document.getElementById("successPanel");
  const successTitle = document.getElementById("successTitle");
  const nextButton = document.getElementById("nextButton");
  const levelBadge = document.getElementById("levelBadge");
  const phaseTabs = [...document.querySelectorAll(".phase-tab")];
  const levelTabs = [...document.querySelectorAll(".level-tab")];

  let activePhase = null;
  let timers = [];
  let lastFrame = performance.now();

  function clearTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  }

  function scheduleTimer(callback, delay) {
    const id = window.setTimeout(callback, delay);
    timers.push(id);
    return id;
  }

  const shellApi = {
    canvas,
    statusOverlay,
    controlsBar,
    clearTimers,
    scheduleTimer,
    setHint(text) {
      hintText.textContent = text;
      hint.classList.remove("hidden");
    },
    hideHint() {
      hint.classList.add("hidden");
    },
    showSuccess(title, buttonLabel) {
      successTitle.textContent = title;
      nextButton.textContent = buttonLabel || "CONTINUE";
      nextButton.disabled = false;
      successPanel.classList.add("visible");
    },
    hideSuccess() {
      successPanel.classList.remove("visible");
    }
  };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(
      (ratio * rect.width) / L.LOGICAL_WIDTH,
      0,
      0,
      (ratio * rect.height) / L.LOGICAL_HEIGHT,
      0,
      0
    );
    if (activePhase) activePhase.render(ctx);
  }

  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (L.LOGICAL_WIDTH / rect.width),
      y: (event.clientY - rect.top) * (L.LOGICAL_HEIGHT / rect.height)
    };
  }

  function loadPhase(phaseNumber) {
    const phase = window.PrismPhases[phaseNumber];
    if (!phase) return;

    clearTimers();
    activePhase = phase;
    canvas.classList.remove("can-grab", "is-dragging");

    document.title = phase.title;
    eyebrowEl.textContent = phase.eyebrow;
    headingEl.textContent = phase.heading;
    objectiveEl.textContent = phase.objective;

    const level = phase.level || (phaseNumber >= 21 ? 3 : 2);
    if (levelBadge) {
      levelBadge.textContent = String(level).padStart(2, "0");
      levelBadge.classList.toggle("level-3", level === 3);
    }
    eyebrowEl.classList.toggle("level-3", level === 3);

    levelTabs.forEach((lt) => {
      lt.classList.toggle("active", Number(lt.dataset.level) === level);
    });
    phaseTabs.forEach((tab) => {
      const belongs = Number(tab.dataset.level) === level;
      tab.hidden = !belongs;
      tab.classList.toggle("active", Number(tab.dataset.phase) === phaseNumber);
    });

    nextButton.textContent = phase.nextPhase ? `NEXT: PHASE ${phase.nextPhase}` : `PHASE ${phaseNumber} CLEARED`;
    nextButton.disabled = false;
    phase.mount(shellApi);
    resizeCanvas();
  }

  levelTabs.forEach((lt) => {
    lt.addEventListener("click", () => {
      const lvl = Number(lt.dataset.level);
      loadPhase(lvl === 3 ? 21 : 12);
    });
  });

  phaseTabs.forEach((tab) => {
    tab.addEventListener("click", () => loadPhase(Number(tab.dataset.phase)));
  });

  nextButton.addEventListener("click", () => {
    if (!activePhase) return;
    if (activePhase.nextPhase) {
      loadPhase(activePhase.nextPhase);
    } else {
      nextButton.textContent = "ALL PHASES CLEARED";
      nextButton.disabled = true;
    }
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (!activePhase) return;
    if (activePhase.onPointerDown(getCanvasPoint(event))) {
      canvas.setPointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!activePhase) return;
    activePhase.onPointerMove(getCanvasPoint(event));
  });

  canvas.addEventListener("pointerup", () => {
    if (activePhase) activePhase.onPointerUp();
  });

  canvas.addEventListener("pointercancel", () => {
    if (activePhase) activePhase.onPointerUp();
  });

  canvas.addEventListener("pointerleave", () => {
    if (activePhase) {
      activePhase.onPointerUp();
      canvas.classList.remove("can-grab");
    }
  });

  window.addEventListener("keydown", (event) => {
    if (!activePhase) return;
    const tag = document.activeElement ? document.activeElement.tagName : "";
    if (event.code === "Space" && tag !== "BUTTON") {
      event.preventDefault();
      activePhase.fire();
    } else if (event.key.toLowerCase() === "r" && tag !== "INPUT") {
      activePhase.reset();
    }
  });

  window.addEventListener("resize", resizeCanvas);

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    if (activePhase) {
      activePhase.update(dt);
      activePhase.render(ctx);
    }
    requestAnimationFrame(loop);
  }

  loadPhase(26);
  requestAnimationFrame(loop);
})();
