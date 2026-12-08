"use strict";

const { size, scores, premiums, normalize, buildLexicon, solve } = Scrabble;
const board = Array(size * size).fill(null);
const cells = [];
const rack = document.querySelector("#rack");
const addJoker = document.querySelector("#add-joker");
const wordStart = document.querySelector("#word-start");
const wordEnd = document.querySelector("#word-end");
const blank = document.querySelector("#blank");
const form = document.querySelector("#search");
const button = form.querySelector('button[type="submit"]');
const status = document.querySelector("#status");
const results = document.querySelector("#results");
const lexiconStatus = document.querySelector("#lexicon-status");
const premiumLabels = { l: ["LD", "ld"], L: ["LT", "lt"], D: ["MD", "md"], T: ["MT", "mt"] };
let lexicon;
let preview = null;
let revision = 0;
let dictionaryRevision = 0;

function coordinate(row, column) {
  return String.fromCharCode(65 + row) + (column + 1);
}

function drawBoard() {
  const tiles = new Map((preview?.tiles ?? []).map(tile => [tile.index, tile]));
  cells.forEach(({ box, input }, index) => {
    const proposed = tiles.get(index);
    const tile = board[index] ?? proposed;
    input.value = tile?.letter ?? "";
    box.classList.toggle("occupied", Boolean(board[index]));
    box.classList.toggle("proposed", Boolean(proposed));
    box.classList.toggle("joker", Boolean(tile?.blank));
  });
}

function clearResults(message = "Lance une recherche pour voir les coups possibles.") {
  revision++;
  preview = null;
  results.replaceChildren();
  status.textContent = message;
  button.disabled = false;
}

function advance(index, rowDelta, columnDelta) {
  const row = Math.floor(index / size) + rowDelta;
  const column = index % size + columnDelta;
  if (row >= 0 && row < size && column >= 0 && column < size) {
    cells[row * size + column].input.focus();
  }
}

function createBoard() {
  const dom = document.querySelector("#board");
  const fragment = document.createDocumentFragment();
  function addCoordinate(text) {
    const label = document.createElement("span");
    label.className = "coord";
    label.textContent = text;
    label.setAttribute("aria-hidden", "true");
    fragment.append(label);
  }

  addCoordinate("");
  for (let column = 0; column < size; column++) addCoordinate(column + 1);
  for (let row = 0; row < size; row++) {
    addCoordinate(String.fromCharCode(65 + row));
    for (let column = 0; column < size; column++) {
      const index = row * size + column;
      const box = document.createElement("div");
      box.className = "cell";
      if (premiumLabels[premiums[index]]) {
        const [text, style] = premiumLabels[premiums[index]];
        box.classList.add(style);
        const label = document.createElement("label");
        label.textContent = index === 112 ? "★" : text;
        label.setAttribute("aria-hidden", "true");
        box.append(label);
      }
      const input = document.createElement("input");
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      input.setAttribute("aria-label", "Case " + coordinate(row, column));
      input.addEventListener("focus", () => {
        if (preview) {
          preview = null;
          results.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
          drawBoard();
        }
        input.select();
      });
      input.addEventListener("input", () => {
        const letter = normalize(input.value).match(/[A-Z]/g)?.at(-1);
        board[index] = letter ? { letter, blank: blank.checked } : null;
        clearResults();
        drawBoard();
        if (letter) {
          const vertical = document.querySelector('[name="direction"]:checked').value === "vertical";
          advance(index, Number(vertical), Number(!vertical));
        }
      });
      input.addEventListener("keydown", event => {
        const deltas = {
          ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
        };
        if (deltas[event.key]) {
          event.preventDefault();
          advance(index, ...deltas[event.key]);
        }
        if (event.key === "Backspace" || event.key === "Delete") {
          event.preventDefault();
          board[index] = null;
          clearResults();
          drawBoard();
        }
      });
      box.append(input);
      fragment.append(box);
      cells.push({ box, input });
    }
  }
  dom.append(fragment);
}

function setPreview(move, selected) {
  for (const entry of results.querySelectorAll("button")) {
    entry.setAttribute("aria-pressed", String(entry === selected));
  }
  preview = move;
  drawBoard();
}

function renderMoves({ total, moves }) {
  if (!total) {
    status.textContent = "Aucun coup trouvé avec ce plateau, ce chevalet et ce lexique.";
    return;
  }
  status.textContent = total > moves.length
    ? moves.length + " meilleurs coups sur " + total.toLocaleString("fr-FR") + " trouvés."
    : total.toLocaleString("fr-FR") + (total === 1 ? " coup trouvé." : " coups trouvés.");
  for (const move of moves) {
    const item = document.createElement("li");
    const entry = document.createElement("button");
    entry.type = "button";
    entry.className = "move list-group-item list-group-item-action rounded-2 d-flex align-items-center justify-content-between gap-2";
    entry.setAttribute("aria-pressed", "false");
    const description = document.createElement("span");
    const word = document.createElement("strong");
    word.className = "d-block text-break";
    word.textContent = move.word;
    const where = document.createElement("small");
    where.className = "d-block text-body-secondary";
    where.textContent = coordinate(move.row, move.column) + " · " + (move.vertical ? "Vertical" : "Horizontal");
    const jokers = move.tiles.filter(tile => tile.blank);
    if (jokers.length) where.textContent += " · Joker " + jokers.map(tile => tile.letter).join(", ");
    const score = document.createElement("span");
    score.className = "fw-semibold text-nowrap";
    score.textContent = move.points + " pts";
    description.append(word, where);
    entry.append(description, score);
    entry.addEventListener("click", () => setPreview(move, entry));
    item.append(entry);
    results.append(item);
  }
  setPreview(moves[0], results.querySelector("button"));
}

function countJokers(letters) {
  return letters.match(/\?/g)?.length ?? 0;
}

function editRack() {
  rack.value = normalize(rack.value);
  addJoker.disabled = countJokers(rack.value) >= 2;
  clearResults();
  drawBoard();
}

rack.addEventListener("input", editRack);
addJoker.addEventListener("click", () => {
  rack.value += "?";
  editRack();
});
for (const field of [wordStart, wordEnd]) {
  field.addEventListener("input", () => {
    clearResults();
    drawBoard();
  });
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const letters = normalize(rack.value).replace(/\s/g, "");
  const jokers = countJokers(letters);
  if (!/^[A-Z?]+$/.test(letters) || jokers > 2 || letters.length - jokers > 7) {
    status.textContent = "Saisis jusqu’à 7 lettres et 2 jokers (?).";
    rack.focus();
    return;
  }
  const startsWith = normalize(wordStart.value.trim());
  const endsWith = normalize(wordEnd.value.trim());
  const wordFilter = /^[A-Z]{0,15}$/;
  if (!wordFilter.test(startsWith) || !wordFilter.test(endsWith)) {
    status.textContent = "Chaque filtre accepte jusqu’à 15 lettres.";
    (wordFilter.test(startsWith) ? wordEnd : wordStart).focus();
    return;
  }
  clearResults("Recherche en cours…");
  drawBoard();
  button.disabled = true;
  const currentRevision = revision;
  requestAnimationFrame(() => setTimeout(() => {
    if (currentRevision !== revision) return;
    try {
      lexicon ??= buildLexicon(globalThis.LEXIQUE_FR);
      renderMoves(solve(board, letters, lexicon, 100, { startsWith, endsWith }));
    } catch (error) {
      console.error(error);
      status.textContent = "Le calcul a échoué. Vérifie le lexique ou recharge la page.";
    } finally {
      button.disabled = false;
    }
  }, 0));
});

document.querySelector("#clear").addEventListener("click", () => {
  board.fill(null);
  clearResults("Le plateau est vide. Le premier coup doit couvrir l’étoile centrale.");
  drawBoard();
});

document.querySelector("#example").addEventListener("click", () => {
  board.fill(null);
  for (const [offset, letter] of [..."CHAT"].entries()) {
    board[7 * size + 5 + offset] = { letter, blank: false };
  }
  rack.value = "REJOUER";
  wordStart.value = "";
  wordEnd.value = "";
  blank.checked = false;
  editRack();
  form.requestSubmit();
});

document.querySelector("#dictionary").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  const request = ++dictionaryRevision;
  try {
    clearResults("Import du lexique en cours…");
    drawBoard();
    button.disabled = true;
    const text = await file.text();
    if (request !== dictionaryRevision) return;
    const imported = buildLexicon(text);
    if (!imported.words.size) throw new Error("Liste vide");
    lexicon = imported;
    lexiconStatus.textContent = file.name + " · " + lexicon.words.size.toLocaleString("fr-FR") + " mots importés.";
    clearResults();
  } catch {
    if (request !== dictionaryRevision) return;
    lexiconStatus.textContent = "Aucun mot lisible dans ce fichier. Le lexique précédent reste actif.";
    clearResults();
  }
});

createBoard();
drawBoard();
