const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const mirrorAInput = document.getElementById("mirrorA");
const mirrorBInput = document.getElementById("mirrorB");
const prismInput = document.getElementById("prismAngle");
const mirrorAValue = document.getElementById("mirrorAValue");
const mirrorBValue = document.getElementById("mirrorBValue");
const prismValue = document.getElementById("prismAngleValue");
const moveCount = document.getElementById("moveCount");
const resetButton = document.getElementById("resetButton");
const fireButton = document.getElementById("fireButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");
const sequenceItems = [...document.querySelectorAll(".exit-sequence span")];

const source = { x: 150, y: 380 };
const mirrorA = { x: 350, y: 380 };
const prism = { x: 510, y: 380 };
const mirrorB = { x: 510, y: 170 };
const receivers = [
  { x: 820, y: 170, label: "R-01", color: "#d96d68", name: "RED" },
  { x: 820, y: 320, label: "R-02", color: "#91b84a", name: "GREEN" },
  { x: 820, y: 470, label: "R-03", color: "#6689aa", name: "BLUE" }
];

let angleA = 0;
let angleB = 0;
let prismAngle = 0;
let movements = 0;
let beamVisible = false;
let beamProgress = 0;
let activeReceivers = new Set();
let sequenceIndex = 0;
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
  ctx.restore();
}

function drawEmitter() {
  ctx.save();
  ctx.translate(source.x, source.y);
  ctx.fillStyle = "#27322f";
  roundedRect(-42, -25, 82, 50, 5);
  ctx.fill();
  ctx.fillStyle = "#66736d";
  ctx.fillRect(-34, -17, 18, 34);
  ctx.fillStyle = "#151c1a";
  ctx.beginPath();
  ctx.arc(38, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#edf6cf";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("WHITE / EXIT", 0, 78);
  ctx.restore();
}

function drawMirror(position, angle, label) {
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(angle * Math.PI / 180);
  ctx.strokeStyle = "#4e5a55";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-64, 0);
  ctx.lineTo(64, 0);
  ctx.stroke();
  ctx.strokeStyle = "#eef6dc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-61, -4);
  ctx.lineTo(61, -4);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(label, position.x, position.y + 74);
  ctx.restore();
}

function drawPrism() {
  ctx.save();
  ctx.translate(prism.x, prism.y);
  ctx.rotate(prismAngle * Math.PI / 180);
  ctx.shadowColor = "rgba(152, 199, 210, 0.45)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "rgba(205, 229, 226, 0.52)";
  ctx.beginPath();
  ctx.moveTo(0, -68);
  ctx.lineTo(66, 48);
  ctx.lineTo(-66, 48);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(86, 112, 112, 0.76)";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

function drawReceiver(receiver, index) {
  const lit = activeReceivers.has(index);
  ctx.save();
  ctx.translate(receiver.x, receiver.y);
  ctx.fillStyle = "#d8ded3";
  roundedRect(-40, -30, 80, 60, 5);
  ctx.fill();
  ctx.strokeStyle = lit ? receiver.color : "#6f7b74";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = lit ? receiver.color : "#87938d";
  ctx.beginPath();
  ctx.arc(0, 0, 9 + (lit ? Math.sin(pulse + index) * 2 : 0), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(lit ? `${receiver.label} / ${receiver.name}` : `${receiver.label} / ${receiver.name}`, 0, -54);
  ctx.restore();
}

function pointOnSegment(start, end, progress) {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress
  };
}

function drawBeamSegment(start, end, color) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawBeams() {
  if (!beamVisible) return;

  const paths = [
    { start: { x: source.x + 38, y: source.y }, end: mirrorA, color: "#edf6cf" },
    { start: mirrorA, end: prism, color: "#edf6cf" },
    { start: prism, end: mirrorB, color: "#edf6cf" },
    { start: mirrorB, end: receivers[1], color: "#91b84a" },
    { start: mirrorB, end: receivers[0], color: "#d96d68" },
    { start: mirrorB, end: receivers[2], color: "#6689aa" }
  ];
  let remaining = beamProgress * paths.reduce((sum, path) =>
    sum + Math.hypot(path.end.x - path.start.x, path.end.y - path.start.y), 0);

  paths.forEach((path) => {
    if (remaining <= 0) return;
    const length = Math.hypot(path.end.x - path.start.x, path.end.y - path.start.y);
    const visible = Math.min(1, remaining / length);
    drawBeamSegment(path.start, pointOnSegment(path.start, path.end, visible), path.color);
    remaining -= length;
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawMirror(mirrorA, angleA, "M-01");
  drawPrism();
  drawMirror(mirrorB, angleB, "M-02");
  receivers.forEach(drawReceiver);
  drawBeams();
}

function formatAngle(value) {
  return `${value > 0 ? "+" : ""}${value}°`;
}

function updateControls() {
  angleA = Number(mirrorAInput.value);
  angleB = Number(mirrorBInput.value);
  prismAngle = Number(prismInput.value);
  mirrorAValue.textContent = formatAngle(angleA);
  mirrorBValue.textContent = formatAngle(angleB);
  prismValue.textContent = formatAngle(prismAngle);
  moveCount.textContent = `${movements} / 6`;
  beamVisible = false;
  beamProgress = 0;
  activeReceivers.clear();
  sequenceIndex = 0;
  completed = false;
  successPanel.classList.remove("visible");
  updateSequence();
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Set the spectrum and preserve the movement limit.";
}

function updateSequence() {
  sequenceItems.forEach((item, index) => {
    item.classList.toggle("done", index < sequenceIndex);
  });
}

function registerMovement() {
  if (movements < 6) movements += 1;
  moveCount.textContent = `${movements} / 6`;
}

function animate() {
  pulse += 0.08;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.006);
  }
  render();
  requestAnimationFrame(animate);
}

function fireBeam() {
  if (completed) return;
  beamVisible = true;
  beamProgress = 0;
  activeReceivers.clear();
  sequenceIndex = 0;
  hint.classList.add("hidden");

  const aligned =
    Math.abs(angleA + 45) <= 2 &&
    Math.abs(angleB - 45) <= 2 &&
    Math.abs(prismAngle) <= 2;

  if (!aligned || movements > 6) {
    window.setTimeout(() => {
      hint.querySelector("span:last-child").textContent =
        movements > 6
          ? "Movement limit exceeded. Reset and retry."
          : "Exit route incomplete. M-01 −45°, M-02 +45°, Prism 0°.";
      hint.classList.remove("hidden");
    }, 1200);
    return;
  }

  [1, 0, 2].forEach((receiverIndex, index) => {
    window.setTimeout(() => {
      activeReceivers.add(receiverIndex);
      sequenceIndex = index + 1;
      updateSequence();
      if (index === 2) {
        completed = true;
        window.setTimeout(() => successPanel.classList.add("visible"), 500);
      }
    }, 900 + index * 900);
  });
}

function resetLab() {
  mirrorAInput.value = "0";
  mirrorBInput.value = "0";
  prismInput.value = "0";
  movements = 0;
  updateControls();
}

[mirrorAInput, mirrorBInput, prismInput].forEach((input) => {
  let lastValue = input.value;
  input.addEventListener("input", updateControls);
  input.addEventListener("change", () => {
    if (input.value !== lastValue) {
      lastValue = input.value;
      registerMovement();
    }
  });
});

fireButton.addEventListener("click", fireBeam);
resetButton.addEventListener("click", resetLab);
nextButton.addEventListener("click", () => {
  nextButton.textContent = "LEVEL 2 UNLOCKED";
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
updateControls();
requestAnimationFrame(animate);
