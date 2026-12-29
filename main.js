const canvas = document.getElementById("lab");
const ctx = canvas.getContext("2d");
const angleAInput = document.getElementById("angleA");
const angleBInput = document.getElementById("angleB");
const angleAValue = document.getElementById("angleAValue");
const angleBValue = document.getElementById("angleBValue");
const fireButton = document.getElementById("fireButton");
const resetButton = document.getElementById("resetButton");
const nextButton = document.getElementById("nextButton");
const hint = document.getElementById("hint");
const successPanel = document.getElementById("successPanel");

const source = { x: 150, y: 380 };
const splitter = { x: 430, y: 380 };
const mirror = { x: 430, y: 170 };
const receiverRight = { x: 790, y: 380 };
const receiverTop = { x: 790, y: 170 };
const targetAngle = -45;

let splitterAngle = 0;
let mirrorAngle = 0;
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
  ctx.strokeStyle = "rgba(109, 125, 112, 0.11)";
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

  ctx.strokeStyle = "rgba(109, 125, 112, 0.19)";
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(source.x, source.y);
  ctx.lineTo(splitter.x, splitter.y);
  ctx.lineTo(receiverRight.x, receiverRight.y);
  ctx.moveTo(splitter.x, splitter.y);
  ctx.lineTo(mirror.x, mirror.y);
  ctx.lineTo(receiverTop.x, receiverTop.y);
  ctx.stroke();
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
  ctx.fillStyle = "#cfd7c9";
  ctx.fillRect(0, 518, 1000, 3);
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
  ctx.fillStyle = "#b9e45b";
  ctx.beginPath();
  ctx.arc(38, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#66736d";
  ctx.fillRect(-4, 25, 8, 32);
  ctx.fillStyle = "#27322f";
  roundedRect(-22, 54, 44, 8, 2);
  ctx.fill();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText("L-01", 0, 78);
  ctx.restore();
}

function drawSurface(position, angle, label, isSplitter = false) {
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.fillStyle = "#75817b";
  ctx.fillRect(-5, 35, 10, 58);
  ctx.fillStyle = "#27322f";
  roundedRect(-24, 88, 48, 9, 2);
  ctx.fill();
  ctx.rotate(angle * Math.PI / 180);

  ctx.strokeStyle = isSplitter ? "#62736d" : "#4e5a55";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.lineTo(70, 0);
  ctx.stroke();

  ctx.strokeStyle = isSplitter ? "#d9ebbd" : "#eef6dc";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-67, -4);
  ctx.lineTo(67, -4);
  ctx.stroke();

  if (isSplitter) {
    ctx.save();
    ctx.rotate(-90 * Math.PI / 180);
    ctx.strokeStyle = "#9dbb68";
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(-82, 0);
    ctx.lineTo(82, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = "#27322f";
  ctx.beginPath();
  ctx.arc(-70, 0, 8, 0, Math.PI * 2);
  ctx.arc(70, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#75817b";
  ctx.font = '500 9px "DM Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(label, position.x, position.y + 125);
  ctx.restore();
}

function drawReceiver(position, label, lit) {
  ctx.save();
  ctx.translate(position.x, position.y);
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
  ctx.fillText(lit ? `${label} / ACTIVE` : label, 0, -54);
  ctx.restore();
}

function reflect(incoming, mirrorAngle) {
  const radians = mirrorAngle * Math.PI / 180;
  const tangent = { x: Math.cos(radians), y: Math.sin(radians) };
  const dot = incoming.x * tangent.x + incoming.y * tangent.y;
  return {
    x: 2 * dot * tangent.x - incoming.x,
    y: 2 * dot * tangent.y - incoming.y
  };
}

function pointOnSegment(start, end, progress) {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress
  };
}

function drawBeamSegment(start, end) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = "#b9e45b";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "rgba(224, 252, 158, 0.95)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
  ctx.restore();
}

function drawSplitBeam() {
  if (!beamVisible) return;

  const segments = [
    { start: { x: source.x + 38, y: source.y }, end: splitter },
    { start: splitter, end: receiverRight },
    { start: splitter, end: mirror },
    { start: mirror, end: receiverTop }
  ];

  const lengths = segments.map((segment) =>
    Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y)
  );
  const total = lengths[0] + lengths[1];
  const branch1Distance = Math.min(total, total * beamProgress);
  let remaining = branch1Distance;

  segments.slice(0, 2).forEach((segment, index) => {
    if (remaining <= 0) return;
    const visible = Math.min(1, remaining / lengths[index]);
    drawBeamSegment(segment.start, pointOnSegment(segment.start, segment.end, visible));
    remaining -= lengths[index];
  });

  if (beamProgress > lengths[0] / (lengths[0] + lengths[2] + lengths[3])) {
    const reflectedProgress = Math.min(1,
      (beamProgress - lengths[0] / (lengths[0] + lengths[2] + lengths[3])) /
      ((lengths[2] + lengths[3]) / (lengths[0] + lengths[2] + lengths[3]))
    );
    let reflectedRemaining = reflectedProgress * (lengths[2] + lengths[3]);

    segments.slice(2).forEach((segment, offset) => {
      if (reflectedRemaining <= 0) return;
      const index = offset + 2;
      const visible = Math.min(1, reflectedRemaining / lengths[index]);
      drawBeamSegment(segment.start, pointOnSegment(segment.start, segment.end, visible));
      reflectedRemaining -= lengths[index];
    });
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  drawBench();
  drawEmitter();
  drawSurface(splitter, splitterAngle, "BS-01", true);
  drawSurface(mirror, mirrorAngle, "M-02");
  drawReceiver(receiverRight, "R-01", completed);
  drawReceiver(receiverTop, "R-02", completed);
  drawSplitBeam();
}

function animate() {
  pulse += 0.08;
  if (beamVisible && beamProgress < 1) {
    beamProgress = Math.min(1, beamProgress + 0.008);
  }
  render();
  requestAnimationFrame(animate);
}

function formatAngle(angle) {
  return `${angle > 0 ? "+" : ""}${angle}°`;
}

function updateAngles() {
  splitterAngle = Number(angleAInput.value);
  mirrorAngle = Number(angleBInput.value);
  angleAValue.textContent = formatAngle(splitterAngle);
  angleBValue.textContent = formatAngle(mirrorAngle);
  beamVisible = false;
  beamProgress = 0;
  completed = false;
  successPanel.classList.remove("visible");
  hint.classList.remove("hidden");
  hint.querySelector("span:last-child").textContent =
    "Align the splitter and mirror, then fire the beam.";
  render();
}

function fireBeam() {
  if (completed) return;
  beamVisible = true;
  beamProgress = 0;
  hint.classList.add("hidden");

  const aligned =
    Math.abs(splitterAngle - targetAngle) <= 2 &&
    Math.abs(mirrorAngle - targetAngle) <= 2;

  window.setTimeout(() => {
    if (aligned) {
      completed = true;
      successPanel.classList.add("visible");
    } else {
      hint.querySelector("span:last-child").textContent =
        "One receiver missed the beam. Align both surfaces near −45°.";
      hint.classList.remove("hidden");
    }
  }, 3200);
}

function resetLab() {
  angleAInput.value = "0";
  angleBInput.value = "0";
  updateAngles();
}

angleAInput.addEventListener("input", updateAngles);
angleBInput.addEventListener("input", updateAngles);
fireButton.addEventListener("click", fireBeam);
resetButton.addEventListener("click", resetLab);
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
