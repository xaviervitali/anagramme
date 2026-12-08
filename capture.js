"use strict";

const captureFile = document.querySelector("#capture-file");
const capturePreview = document.querySelector("#capture-preview");
const captureImage = document.querySelector("#capture-image");
const captureStatus = document.querySelector("#capture-status");
const readCapture = document.querySelector("#read-capture");
const applyCapture = document.querySelector("#apply-capture");
const resetCrop = document.querySelector("#reset-crop");
const captureContext = captureImage.getContext("2d");
const sample = document.createElement("canvas");
sample.width = sample.height = 72;
const sampleContext = sample.getContext("2d", { willReadFrequently: true });
const maxCaptureBytes = 10_000_000;
const maxCaptureSide = 4096;

let sourceImage;
let crop;
let corner;
let pointerStart;
let captureVersion = 0;
let importedBoard;
let ocrScript;

function captureDefaults() {
  const size = Math.min(captureImage.width, captureImage.height);
  return {
    left: (captureImage.width - size) / 2,
    top: (captureImage.height - size) / 2,
    width: size,
    height: size,
  };
}

function drawCrop() {
  const { width, height } = captureImage;
  captureContext.drawImage(sourceImage, 0, 0, width, height);
  captureContext.fillStyle = "#101b15a0";
  captureContext.beginPath();
  captureContext.rect(0, 0, width, height);
  captureContext.rect(crop.left, crop.top, crop.width, crop.height);
  captureContext.fill("evenodd");
  captureContext.beginPath();
  captureContext.rect(crop.left, crop.top, crop.width, crop.height);
  for (let index = 1; index < Scrabble.size; index++) {
    const x = crop.left + crop.width * index / Scrabble.size;
    const y = crop.top + crop.height * index / Scrabble.size;
    captureContext.moveTo(x, crop.top);
    captureContext.lineTo(x, crop.top + crop.height);
    captureContext.moveTo(crop.left, y);
    captureContext.lineTo(crop.left + crop.width, y);
  }
  captureContext.strokeStyle = "#ffffffb0";
  captureContext.lineWidth = Math.max(1, width / 650);
  captureContext.stroke();
  captureContext.strokeStyle = "#38ffc0";
  captureContext.lineWidth *= 2;
  captureContext.strokeRect(crop.left, crop.top, crop.width, crop.height);
  if (corner) {
    captureContext.fillStyle = "#38ffc0";
    captureContext.beginPath();
    captureContext.arc(corner.x, corner.y, captureContext.lineWidth * 2.5, 0, Math.PI * 2);
    captureContext.fill();
  }
}

function updateCrop(next, message = "Cadre prêt. Tu peux lancer la lecture.") {
  crop = next;
  corner = undefined;
  importedBoard = undefined;
  applyCapture.hidden = true;
  captureStatus.textContent = message;
  drawCrop();
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    image.src = url;
  });
}

async function captureFormat(file) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const startsWith = (bytes, offset = 0) => bytes.every((byte, index) => header[offset + index] === byte);
  if (startsWith([137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (startsWith([255, 216, 255])) return "image/jpeg";
  if (startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8)) return "image/webp";
  return null;
}

captureFile.addEventListener("change", () => openCapture(captureFile.files[0]));

async function openCapture(file) {
  if (!file) return;
  const version = ++captureVersion;
  importedBoard = undefined;
  applyCapture.hidden = true;
  capturePreview.hidden = true;
  readCapture.disabled = false;
  resetCrop.disabled = false;
  captureStatus.textContent = "Ouverture de la capture…";
  if (file.size > maxCaptureBytes) {
    captureStatus.textContent = "Fichier trop volumineux. Choisis une image de 10 Mo maximum.";
    return;
  }
  try {
    const format = await captureFormat(file);
    if (version !== captureVersion) return;
    if (!format) {
      captureStatus.textContent = "Format non pris en charge. Choisis une image PNG, JPEG ou WebP.";
      return;
    }
    const image = await loadImage(file.slice(0, file.size, format));
    if (version !== captureVersion) return;
    if (Math.max(image.naturalWidth, image.naturalHeight) > maxCaptureSide) {
      captureStatus.textContent = "Dimensions trop grandes. Redimensionne l’image à 4 096 pixels maximum par côté.";
      return;
    }
    if (Math.min(image.naturalWidth, image.naturalHeight) < 150) {
      captureStatus.textContent = "Image trop petite. Choisis une capture où les lettres sont lisibles.";
      return;
    }
    sourceImage = image;
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    captureImage.width = Math.round(image.naturalWidth * scale);
    captureImage.height = Math.round(image.naturalHeight * scale);
    capturePreview.hidden = false;
    updateCrop(captureDefaults(), "Capture ouverte. Ajuste le cadre à la grille, puis lance la lecture.");
  } catch {
    if (version !== captureVersion) return;
    captureStatus.textContent = "Impossible d’ouvrir cette image. Essaie une capture PNG, JPEG ou WebP.";
  }
}

function pointerPosition(event) {
  const bounds = captureImage.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(captureImage.width, (event.clientX - bounds.left) * captureImage.width / bounds.width)),
    y: Math.max(0, Math.min(captureImage.height, (event.clientY - bounds.top) * captureImage.height / bounds.height)),
  };
}

captureImage.addEventListener("pointerdown", event => {
  if (readCapture.disabled || !event.isPrimary || event.button !== 0) return;
  pointerStart = pointerPosition(event);
  captureImage.setPointerCapture(event.pointerId);
});

captureImage.addEventListener("pointerup", event => {
  if (!event.isPrimary || !pointerStart) return;
  const end = pointerPosition(event);
  const drag = Math.hypot(end.x - pointerStart.x, end.y - pointerStart.y) > 15;
  const start = drag ? pointerStart : corner;
  pointerStart = undefined;
  if (!start) {
    corner = end;
    captureStatus.textContent = "Premier coin choisi. Indique le coin opposé.";
    drawCrop();
    return;
  }
  const width = Math.abs(start.x - end.x);
  const height = Math.abs(start.y - end.y);
  if (Math.min(width, height) < 75) {
    captureStatus.textContent = "Cadre trop petit. Sélectionne les deux coins de la grille entière.";
    corner = undefined;
    drawCrop();
    return;
  }
  updateCrop({ left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), width, height });
});

captureImage.addEventListener("pointercancel", () => { pointerStart = undefined; });

captureImage.addEventListener("keydown", event => {
  const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (readCapture.disabled || !deltas[event.key]) return;
  event.preventDefault();
  const [dx, dy] = deltas[event.key].map(delta => delta * (event.altKey ? 1 : 5));
  const next = { ...crop };
  if (event.shiftKey) {
    next.width = Math.max(75, Math.min(captureImage.width - next.left, next.width + dx));
    next.height = Math.max(75, Math.min(captureImage.height - next.top, next.height + dy));
  } else {
    next.left = Math.max(0, Math.min(captureImage.width - next.width, next.left + dx));
    next.top = Math.max(0, Math.min(captureImage.height - next.height, next.top + dy));
  }
  updateCrop(next);
});

resetCrop.addEventListener("click", () => updateCrop(captureDefaults()));

const ocrBase = "https://cdn.jsdelivr.net/npm";

function loadOcr() {
  if (!ocrScript) {
    ocrScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = ocrBase + "/tesseract.js@6.0.1/dist/tesseract.min.js";
      script.onload = () => resolve(globalThis.Tesseract);
      script.onerror = () => {
        script.remove();
        ocrScript = undefined;
        reject(new Error("Moteur OCR indisponible"));
      };
      document.head.append(script);
    });
  }
  return ocrScript;
}

// Convertit chaque case en lettre noire isolée sur fond blanc pour la lecture.
function prepareCell(image, source, row, column) {
  const width = source.width / Scrabble.size;
  const height = source.height / Scrabble.size;
  sampleContext.fillStyle = "white";
  sampleContext.fillRect(0, 0, 72, 72);
  sampleContext.drawImage(image, source.left + width * (column + .11), source.top + height * (row + .11),
    width * .78, height * .78, 0, 0, 72, 72);
  const pixels = sampleContext.getImageData(0, 0, 72, 72);
  const gray = new Float32Array(72 * 72);
  const edge = [];
  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < 72; x++) {
      const index = y * 72 + x;
      const offset = index * 4;
      gray[index] = pixels.data[offset] * .299 + pixels.data[offset + 1] * .587 + pixels.data[offset + 2] * .114;
      if (x < 4 || x >= 68 || y < 4 || y >= 68) edge.push(gray[index]);
    }
  }
  edge.sort((a, b) => a - b);
  const background = edge[Math.floor(edge.length / 2)];
  const cutoff = Math.max(36, (edge[Math.floor(edge.length * .9)] - edge[Math.floor(edge.length * .1)]) * .78);
  const lightInk = background < 132;
  const ink = new Uint8Array(gray.length);
  for (let index = 0; index < gray.length; index++) {
    const difference = lightInk ? gray[index] - background : background - gray[index];
    ink[index] = Number(difference >= cutoff);
  }
  const components = [];
  for (let index = 0; index < ink.length; index++) {
    if (ink[index] !== 1) continue;
    const queue = [index];
    ink[index] = 2;
    let left = 72, right = 0, top = 72, bottom = 0;
    for (let position = 0; position < queue.length; position++) {
      const cell = queue[position];
      const x = cell % 72, y = Math.floor(cell / 72);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      const neighbors = [y > 0 ? cell - 72 : -1, y < 71 ? cell + 72 : -1,
        x > 0 ? cell - 1 : -1, x < 71 ? cell + 1 : -1];
      for (const neighbor of neighbors) {
        if (ink[neighbor] !== 1) continue;
        ink[neighbor] = 2;
        queue.push(neighbor);
      }
    }
    if (queue.length < 24 || bottom - top < 14 || (right - left) > 1.4 * (bottom - top)) continue;
    if (left === 0 || right === 71 || top === 0 || bottom === 71) continue;
    components.push({ queue, left, right, top, bottom });
  }
  components.sort((a, b) => b.queue.length - a.queue.length);
  const main = components[0];
  if (!main || main.bottom - main.top < 19 || main.queue.length > 2000) return null;
  if (components[1]?.queue.length > main.queue.length * .68) return null;

  const shiftX = Math.floor((71 - main.left - main.right) / 2);
  const shiftY = Math.floor((71 - main.top - main.bottom) / 2);
  pixels.data.fill(255);
  for (const index of main.queue) {
    const offset = (index + shiftY * 72 + shiftX) * 4;
    pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = 0;
  }
  sampleContext.putImageData(pixels, 0, 0);
  return sample.toDataURL();
}

readCapture.addEventListener("click", async () => {
  const version = captureVersion;
  const image = sourceImage;
  const source = {
    left: crop.left * image.naturalWidth / captureImage.width,
    top: crop.top * image.naturalHeight / captureImage.height,
    width: crop.width * image.naturalWidth / captureImage.width,
    height: crop.height * image.naturalHeight / captureImage.height,
  };
  if (Math.min(source.width, source.height) < 150) {
    captureStatus.textContent = "Le cadre est trop petit pour lire une grille de 15 × 15 cases.";
    return;
  }
  readCapture.disabled = true;
  resetCrop.disabled = true;
  applyCapture.hidden = true;
  importedBoard = undefined;
  captureStatus.textContent = "Chargement du moteur de reconnaissance…";
  let worker;
  let timeout;
  let gaveUp = false;
  try {
    const initializing = loadOcr().then(ocr => ocr.createWorker("eng", 1, {
      workerPath: ocrBase + "/tesseract.js@6.0.1/dist/worker.min.js",
      corePath: ocrBase + "/tesseract.js-core@6.0.0/tesseract-core-lstm.wasm.js",
      langPath: ocrBase + "/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
      cacheMethod: "none",
    })).then(async created => {
      if (gaveUp) await created.terminate();
      return created;
    });
    worker = await Promise.race([initializing, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Chargement trop long")), 25000);
    })]);
    clearTimeout(timeout);
    if (version !== captureVersion) return;
    await worker.setParameters({ tessedit_pageseg_mode: "10", tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" });
    const detected = Array(Scrabble.size ** 2).fill(null);
    const candidates = [];
    for (let row = 0; row < Scrabble.size; row++) {
      for (let column = 0; column < Scrabble.size; column++) {
        const glyph = prepareCell(image, source, row, column);
        if (glyph) candidates.push({ index: row * Scrabble.size + column, glyph });
      }
    }
    for (const [position, { index, glyph }] of candidates.entries()) {
      if (version !== captureVersion) return;
      captureStatus.textContent = "Lecture des cases… " + (position + 1) + "/" + candidates.length;
      const { data } = await worker.recognize(glyph);
      const letter = data.text.trim();
      if (/^[A-Z]$/.test(letter) && data.confidence >= 55) detected[index] = { letter, blank: false };
    }
    const count = detected.filter(Boolean).length;
    if (!count) {
      captureStatus.textContent = "Aucune lettre reconnue. Ajuste le cadre ou reporte les lettres à la main.";
      return;
    }
    importedBoard = detected;
    applyCapture.hidden = false;
    captureStatus.textContent = count + (count === 1 ? " lettre reconnue." : " lettres reconnues.")
      + " Après import, vérifie les lettres et indique les jokers sur le plateau.";
  } catch (error) {
    console.error(error);
    if (version === captureVersion) {
      captureStatus.textContent = "La lecture automatique a échoué. Vérifie la connexion ou reporte les lettres à la main.";
    }
  } finally {
    gaveUp = true;
    clearTimeout(timeout);
    if (worker) await worker.terminate().catch(console.error);
    if (version === captureVersion) {
      readCapture.disabled = false;
      resetCrop.disabled = false;
    }
  }
});

applyCapture.addEventListener("click", () => {
  if (!importedBoard) return;
  board.splice(0, board.length, ...importedBoard);
  clearResults("Vérifie les lettres importées avant de chercher les coups.");
  drawBoard();
  captureStatus.textContent = "Lettres reportées. Tu peux corriger les cases directement sur le plateau.";
  importedBoard = undefined;
  applyCapture.hidden = true;
});
