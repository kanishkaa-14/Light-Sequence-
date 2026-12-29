const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const prismAngleInput = document.getElementById("prismAngle");
const prismAngleValue = document.getElementById("prismAngleValue");
const resetButton = document.getElementById("resetButton");
const fireButton = document.getElementById("fireButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 150, y: 320 };
const prism = { x: 470, y: 320 };
const receivers = [
  { x: 790, y: 170, label: "RED", color: "#d96d68" },
  { x: 790, y: 320, label: "GREEN", color: "#91b84a" },
  { x: 790, y: 470, label: "BLUE", color: "#6689aa" }
];

let prismAngle = 0;
let beamVisible = false;
let beamProgress = 0;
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

function drawEmitter() {
  ctx.save();
  ctx.translate(source.x, source.y);
  ctx.fillStyle = "#27322f";
  roundedRect(-42, -25, 82, 50, 5);
  ctx.fill();
  ctx.fillStyle = "#66736d";
  roundedRect(-34, -17, 18, 34, 3);
  ctx.fill();
  ctx.fillStyle = "#151c1a";
  ctx.beginPath();
  ctx.arc(38, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#eaf5c8";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("WHITE / L-06", 0, 78);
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
  ctx.moveTo(0, -88);
  ctx.lineTo(86, 62);
  ctx.lineTo(-86, 62);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(86, 112, 112, 0.76)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -88);
  ctx.lineTo(86, 62);
  ctx.lineTo(-86, 62);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-68, 54);
  ctx.lineTo(-3, -74);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("TRIANGULAR PRISM", prism.x, prism.y + 125);
  ctx.restore();
}

function drawReceiver(receiver, index) {
  const lit = completed;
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
  ctx.fillText(lit ? `${receiver.label} / ACTIVE` : receiver.label, 0, -54);
  ctx.restore();
}

function pointOnSegment(start, end, progress) {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress
  };
}

function drawBeamSegment(start, end, color, width = 3) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawSpectrum() {
  if (!beamVisible) return;

  const entrance = { x: prism.x - 86, y: prism.y };
  const totalInput = entrance.x - (source.x + 38);
  const inputProgress = Math.min(1, beamProgress * 2.6);
  drawBeamSegment(
    { x: source.x + 38, y: source.y },
    pointOnSegment({ x: source.x + 38, y: source.y }, entrance, inputProgress),
    "#edf6cf",
    4
  );

  if (beamProgress < 0.38) return;

  receivers.forEach((receiver, index) => {
    const exit = { x: prism.x + 82, y: prism.y + (index - 1) * 5 };
    const branchProgress = Math.max(0, Math.min(1, (beamProgress - 0.38) * 1.62));
    drawBeamSegment(
      exit,
      pointOnSegment(exit, receiver, branchProgress),
      receiver.color,
      3
    );
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawPrism();
  receivers.forEach(drawReceiver);
  drawSpectrum();
}

function animate() {
  pulse += 0.08;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.012);
  }
  render();
  requestAnimationFrame(animate);
}

function updatePrism() {
  prismAngle = Number(prismAngleInput.value);
  prismAngleValue.textContent = `${prismAngle > 0 ? "+" : ""}${prismAngle}°`;
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Rotate the prism until all three spectra converge.";
  render();
}

function resetLab() {
  prismAngleInput.value = "0";
  updatePrism();
}

function fireBeam() {
  if (completed) return;
  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");

  const aligned = Math.abs(prismAngle) <= 2;
  window.setTimeout(() => {
    if (aligned) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "The spectrum is refracted incorrectly. Return the prism to 0°.";
      hint.classList.remove("hidden");
    }
  }, 2400);
}

prismAngleInput.addEventListener("input", updatePrism);
resetButton.addEventListener("click", resetLab);
fireButton.addEventListener("click", fireBeam);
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
requestAnimationFrame(animate);
