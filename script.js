const canvas = document.getElementById('asciiCanvas');
const ctx = canvas.getContext('2d');
const imageUpload = document.getElementById('imageUpload');
const animateBtn = document.getElementById('animateBtn');
const resetBtn = document.getElementById('resetBtn');
const portraitContainer = document.querySelector('.portrait-container');

// Characters ordered from sparse/light to dense/bold for sharper detail
const ASCII_CHARS = " .:-=+*#%@";

const img = new Image();
let isImageLoaded = false;
let isPaused = false;
let animationFrameId = null;

let particles = [];
let revealProgress = 0;
let isZoomed = false;
let currentScale = 1;
let targetScale = 1;
let mouse = { x: -1000, y: -1000 };

// Smaller CELL_SIZE = much higher clarity & finer facial detail
const CELL_SIZE = 4;

function drawEmptyState() {
  canvas.width = portraitContainer.clientWidth || 700;
  canvas.height = 460;
  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#555555';
  ctx.font = '14px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AWAITING PORTRAIT UPLOAD...', canvas.width / 2, canvas.height / 2);
}

drawEmptyState();
animateBtn.disabled = true;
resetBtn.disabled = true;

imageUpload.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) loadImageFile(file);
});

portraitContainer.addEventListener('dragover', (e) => e.preventDefault());
portraitContainer.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) {
    loadImageFile(file);
  }
});

function loadImageFile(file) {
  const reader = new FileReader();
  reader.onload = (event) => {
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

img.onload = () => {
  isImageLoaded = true;
  isPaused = false;
  revealProgress = 0;
  isZoomed = false;
  currentScale = 1;
  targetScale = 1;

  animateBtn.disabled = false;
  resetBtn.disabled = false;
  animateBtn.textContent = 'PAUSE ANIMATION';

  init();
  if (!animationFrameId) {
    animate();
  }
};

// Slight contrast/gamma adjustment to bring out facial features clearly
function enhanceBrightness(rawBrightness) {
  const contrasted = (rawBrightness - 0.5) * 1.25 + 0.5;
  const clamped = Math.max(0, Math.min(1, contrasted));
  return Math.pow(clamped, 0.85);
}

function init() {
  if (!isImageLoaded) return;

  const containerWidth = portraitContainer.clientWidth || 700;
  const maxHeight = Math.min(window.innerHeight * 0.68, 660);

  const scale = Math.min((containerWidth * 0.94) / img.width, (maxHeight * 0.94) / img.height);
  const drawWidth = Math.floor(img.width * scale);
  const drawHeight = Math.floor(img.height * scale);

  // Use high-DPI scaling so text renders crisply on Retina/4K screens
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const logicalWidth = containerWidth;
  const logicalHeight = Math.max(480, drawHeight + 36);

  canvas.width = logicalWidth * dpr;
  canvas.height = logicalHeight * dpr;
  canvas.style.width = `${logicalWidth}px`;
  canvas.style.height = `${logicalHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const offsetX = (logicalWidth - drawWidth) / 2;
  const offsetY = (logicalHeight - drawHeight) / 2;

  particles = [];

  const offCanvas = document.createElement('canvas');
  const offCtx = offCanvas.getContext('2d');
  const cols = Math.max(1, Math.floor(drawWidth / CELL_SIZE));
  const rows = Math.max(1, Math.floor(drawHeight / CELL_SIZE));

  offCanvas.width = cols;
  offCanvas.height = rows;
  offCtx.drawImage(img, 0, 0, cols, rows);

  const imageData = offCtx.getImageData(0, 0, cols, rows).data;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const index = (y * cols + x) * 4;
      const r = imageData[index];
      const g = imageData[index + 1];
      const b = imageData[index + 2];

      const rawBrightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const brightness = enhanceBrightness(rawBrightness);

      if (brightness > 0.06) {
        const charIndex = Math.min(
          ASCII_CHARS.length - 1,
          Math.floor(brightness * ASCII_CHARS.length)
        );
        particles.push({
          baseX: offsetX + x * CELL_SIZE + CELL_SIZE / 2,
          baseY: offsetY + y * CELL_SIZE + CELL_SIZE / 2,
          row: y,
          totalRows: rows,
          brightness: brightness,
          char: ASCII_CHARS[charIndex],
          phase: Math.random() * Math.PI * 2,
          speed: 0.015 + Math.random() * 0.025
        });
      }
    }
  }
}

function renderFrame() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const logicalWidth = canvas.width / dpr;
  const logicalHeight = canvas.height / dpr;

  ctx.fillStyle = '#080808';
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  if (!isPaused) {
    currentScale += (targetScale - currentScale) * 0.08;
    if (revealProgress < 1.2) {
      revealProgress += 0.01;
    }
  }

  ctx.save();
  ctx.translate(logicalWidth / 2, logicalHeight / 2);
  ctx.scale(currentScale, currentScale);
  ctx.translate(-logicalWidth / 2, -logicalHeight / 2);

  // Slightly oversized font fills gaps cleanly for a clearer portrait
  ctx.font = `bold ${CELL_SIZE + 2}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const rowNormalized = p.row / p.totalRows;

    const threshold = revealProgress - Math.sin(p.baseX * 0.04) * 0.03;
    if (rowNormalized > threshold) continue;

    const alphaReveal = Math.min(1, (threshold - rowNormalized) * 14);

    if (!isPaused) {
      p.phase += p.speed;
    }
    // Gentle shimmer so features stay legible rather than breaking up
    const shimmer = Math.sin(p.phase) * 0.07;
    const finalAlpha = Math.max(0.12, Math.min(1, (p.brightness * 0.95 + shimmer) * alphaReveal));

    const dx = p.baseX - mouse.x;
    const dy = p.baseY - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    let offsetX = 0;
    let offsetY = 0;

    if (dist < 65 && dist > 0) {
      const force = (65 - dist) / 65;
      offsetX = (dx / dist) * force * 4.5;
      offsetY = (dy / dist) * force * 4.5;
    }

    let displayChar = p.char;
    if (!isPaused && p.brightness > 0.7 && Math.random() < 0.004) {
      const randIdx = Math.floor(Math.random() * ASCII_CHARS.length);
      displayChar = ASCII_CHARS[randIdx];
    }

    const gray = Math.min(255, Math.floor(60 + 195 * p.brightness));
    ctx.fillStyle = `rgba(${gray}, ${gray}, ${gray}, ${finalAlpha})`;
    ctx.fillText(displayChar, p.baseX + offsetX, p.baseY + offsetY);
  }

  ctx.restore();
}

function animate() {
  renderFrame();
  animationFrameId = requestAnimationFrame(animate);
}

animateBtn.addEventListener('click', () => {
  if (!isImageLoaded) return;
  isPaused = !isPaused;
  animateBtn.textContent = isPaused ? 'RESUME ANIMATION' : 'PAUSE ANIMATION';
});

resetBtn.addEventListener('click', () => {
  if (!isImageLoaded) return;
  revealProgress = 0;
  isZoomed = false;
  targetScale = 1;
  if (isPaused) {
    isPaused = false;
    animateBtn.textContent = 'PAUSE ANIMATION';
  }
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener('mouseleave', () => {
  mouse.x = -1000;
  mouse.y = -1000;
});

canvas.addEventListener('click', () => {
  if (!isImageLoaded) return;
  isZoomed = !isZoomed;
  targetScale = isZoomed ? 1.4 : 1;
});

window.addEventListener('resize', () => {
  if (isImageLoaded) {
    init();
  } else {
    drawEmptyState();
  }
});