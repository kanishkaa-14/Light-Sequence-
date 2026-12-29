const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const resetButton = document.getElementById("resetButton");
const fireButton = document.getElementById("fireButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");
const sourceButtons = [...document.querySelectorAll(".source-button")];
const sequenceSteps = [...document.querySelectorAll(".sequence-step")];

const sources = [
  { x: 150, y: 380, label: "L-01" },
  { x: 150, y: 220, label: "L-02" },
  { x: 150, y: 100, label: "L-03" }
];
const receivers = [
  { x: 760, y: 380, label: "R-01" },
  { x: 760, y: 220, label: "R-02" },
  { x: 760, y: 100, label: "R-03" }
];
const requiredOrder = [2, 1, 3];

let sequenceIndex = 0;
let activeSource = null;
let activeProgress = 0;
let activeSteps = new Set();
let completed = false;
let pulse = 0;

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawGrid() {
  ctx.save();
  ctx.strokeStyle = "rgba(109, 125, 112, 0.10)";
  ctx.lineWidth = 1;
  for (let x = 40; x < 1000; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 620);
    ctx.stroke();
  }
  for (let y = 20; y < 620; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1000, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBench() {
  ctx.save();
  ctx.fillStyle = "#dfe5da";
  ctx.fillRect(0, 500, 1000, 120);
  ctx.strokeStyle = "#c1c9bc";
  ctx.beginPath();
  ctx.moveTo(0, 500);
  ctx.lineTo(1000, 500);
  ctx.stroke();
  ctx.restore();
}

function drawSource(source, index) {
  ctx.save();
  ctx.translate(source.x, source.y);
  ctx.fillStyle = "#27322f";
  roundedRect(-42, -25, 82, 50, 5);
  ctx.fill();
  ctx.fillStyle = activeSteps.has(index) ? "#b9e45b" : "#66736d";
  roundedRect(-34, -17, 18, 34, 3);
  ctx.fill();
  ctx.fillStyle = "#151c1a";
  ctx.beginPath();
  ctx.arc(38, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = activeSteps.has(index) ? "#b9e45b" : "#87938d";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(source.label, 0, 78);
  ctx.restore();
}

function drawReceiver(receiver, index) {
  const lit = activeSteps.has(index);
  ctx.save();
  ctx.translate(receiver.x, receiver.y);
  ctx.fillStyle = "#d8ded3";
  roundedRect(-40, -30, 80, 60, 5);
  ctx.fill();
  ctx.strokeStyle = lit ? "#84a91f" : "#6f7b74";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = lit ? "#b9e45b" : "#87938d";
  ctx.beginPath();
  ctx.arc(0, 0, 9 + (lit ? Math.sin(pulse) * 2 : 0), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#27322f";
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.lineTo(12, -30);
  ctx.lineTo(19, -42);
  ctx.lineTo(-19, -42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(lit ? `${receiver.label} / ACTIVE` : receiver.label, 0, -54);
  ctx.restore();
}

function drawActiveBeam() {
  if (activeSource === null) return;

  const source = sources[activeSource - 1];
  const receiver = receivers[activeSource - 1];
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = "#b9e45b";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "rgba(224, 252, 158, 0.95)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(source.x + 38, source.y);
  ctx.lineTo(
    source.x + 38 + (receiver.x - source.x - 38) * activeProgress,
    source.y + (receiver.y - source.y) * activeProgress
  );
  ctx.stroke();
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  sources.forEach(drawSource);
  receivers.forEach(drawReceiver);
  drawActiveBeam();
}

function animate() {
  pulse += 0.08;
  if (activeSource !== null && activeProgress < 1) {
    activeProgress = Math.min(1, activeProgress + 0.025);
  }
  render();
  requestAnimationFrame(animate);
}

function updateSequenceIndicator() {
  sequenceSteps.forEach((step, index) => {
    step.classList.toggle("done", index < sequenceIndex);
    step.classList.toggle("active", index === sequenceIndex);
  });
}

function resetLab() {
  sequenceIndex = 0;
  activeSource = null;
  activeProgress = 0;
  activeSteps = new Set();
  completed = false;
  sourceButtons.forEach((button) => button.classList.remove("used"));
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Select light sources in the required receiver order.";
  updateSequenceIndicator();
}

function activateSource(sourceNumber) {
  if (completed) return;

  activeSource = sourceNumber;
  activeProgress = 0;
  const expected = requiredOrder[sequenceIndex];

  if (sourceNumber === expected) {
    activeSteps.add(sourceNumber);
    sourceButtons[sourceNumber - 1].classList.add("used");
    sequenceIndex += 1;
    updateSequenceIndicator();
    hint.classList.add("hidden");

    if (sequenceIndex === requiredOrder.length) {
      completed = true;
      window.setTimeout(() => successPanel.classList.add("visible"), 650);
    }
  } else {
    activeSteps = new Set();
    sourceButtons.forEach((button) => button.classList.remove("used"));
    sequenceIndex = 0;
    updateSequenceIndicator();
    hint.querySelector("span:last-child").textContent =
      `Sequence broken at ${sourceNumber === 1 ? "R-01" : sourceNumber === 2 ? "R-02" : "R-03"}. Start with R-02.`;
    hint.classList.remove("hidden");
  }
}

sourceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activateSource(Number(button.dataset.source));
  });
});

resetButton.addEventListener("click", resetLab);
fireButton.addEventListener("click", () => {
  if (activeSource !== null) {
    activeProgress = 1;
  } else {
    hint.querySelector("span:last-child").textContent =
      "Choose a light source to begin the sequence.";
    hint.classList.remove("hidden");
  }
});
nextButton.addEventListener("click", () => {
  nextButton.textContent = "UNLOCKED";
  nextButton.disabled = true;
});

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(ratio * rect.width / 1000, 0, 0, ratio * rect.height / 620, 0, 0);
  render();
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
updateSequenceIndicator();
requestAnimationFrame(animate);
