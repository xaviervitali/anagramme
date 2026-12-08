(function (scope) {
  "use strict";

  const size = 15;
  const center = 112;
  const scores = Object.fromEntries([... "ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter, index) => [
    letter, [1, 3, 3, 2, 1, 4, 2, 4, 1, 8, 10, 1, 2, 1, 1, 3, 8, 1, 1, 1, 1, 4, 10, 10, 10, 10][index],
  ]));
  const top = [
    "T..l...T...l..T",
    ".D...L...L...D.",
    "..D...l.l...D..",
    "l..D...l...D..l",
    "....D.....D....",
    ".L...L...L...L.",
    "..l...l.l...l..",
    "T..l...D...l..T",
  ];
  const premiums = [...top, ...top.slice(0, -1).reverse()].join("");

  function normalize(text) {
    return text.toUpperCase().replaceAll("Œ", "OE").replaceAll("Æ", "AE")
      .normalize("NFD").replace(/\p{M}/gu, "");
  }

  function buildLexicon(text) {
    const words = new Set(normalize(text.replace(/^#.*$/gm, "")).split(/\s+/).filter(word => /^[A-Z]{2,15}$/.test(word)));
    const root = { children: Object.create(null), word: null };
    for (const word of words) {
      let node = root;
      for (const letter of word) {
        node.children[letter] ??= { children: Object.create(null), word: null };
        node = node.children[letter];
      }
      node.word = word;
    }
    return { root, words };
  }

  function tileValue(tile) {
    return tile.blank ? 0 : scores[tile.letter];
  }

  function solve(board, rack, lexicon, limit = 100, { startsWith = "", endsWith = "" } = {}) {
    const empty = board.every(tile => !tile);
    const maxTiles = Math.min(7, rack.length);
    const counts = Object.create(null);
    for (const letter of rack) counts[letter] = (counts[letter] ?? 0) + 1;
    const matches = new Map();

    function record(word, points, tiles, row, column, vertical) {
      if (!word.startsWith(startsWith) || !word.endsWith(endsWith)) return;
      const key = tiles.map(tile => tile.index + tile.letter + (tile.blank ? "?" : "")).join(",");
      const previous = matches.get(key);
      if (previous && (previous.points > points || (previous.points === points && previous.word.length >= word.length))) return;
      matches.set(key, { word, points, tiles: tiles.slice(), row, column, vertical });
    }

    for (const vertical of [false, true]) {
      const indexAt = (line, offset) => vertical ? offset * size + line : line * size + offset;
      for (let line = 0; line < size; line++) {
        const indexes = Array.from({ length: size }, (_, offset) => indexAt(line, offset));
        const contexts = indexes.map(index => {
          if (board[index]) return { anchor: !empty };
          const offset = vertical ? index % size : Math.floor(index / size);
          const stride = vertical ? 1 : size;
          let prefix = "";
          let suffix = "";
          let points = 0;
          for (let i = 1; i <= offset && board[index - i * stride]; i++) {
            const tile = board[index - i * stride];
            prefix = tile.letter + prefix;
            points += tileValue(tile);
          }
          for (let i = 1; i < size - offset && board[index + i * stride]; i++) {
            const tile = board[index + i * stride];
            suffix += tile.letter;
            points += tileValue(tile);
          }
          const hasCross = Boolean(prefix || suffix);
          const bonus = premiums[index];
          return {
            anchor: empty ? index === center : hasCross,
            cross: hasCross ? { prefix, suffix, points } : null,
            letterMultiplier: bonus === "L" ? 3 : bonus === "l" ? 2 : 1,
            wordMultiplier: bonus === "T" ? 3 : bonus === "D" ? 2 : 1,
          };
        });

        for (let start = 0; start < size; start++) {
          if (start > 0 && board[indexes[start - 1]]) continue;
          let needed = 0;
          let anchor = start;
          for (; anchor < size; anchor++) {
            if (!board[indexes[anchor]]) needed++;
            if (contexts[anchor].anchor) break;
          }
          if (anchor === size || needed > maxTiles) continue;
          const placed = [];
          const row = vertical ? start : line;
          const column = vertical ? line : start;

          function extend(offset, node, mainPoints, multiplier, crossPoints, connected) {
            const index = indexes[offset];
            const existing = board[index];
            if (!existing && node.word && connected && placed.length) {
              record(node.word, mainPoints * multiplier + crossPoints + (placed.length === 7 ? 50 : 0),
                placed, row, column, vertical);
            }
            if (offset === size) return;
            if (existing) {
              const next = node.children[existing.letter];
              if (next) extend(offset + 1, next, mainPoints + tileValue(existing), multiplier, crossPoints, true);
              return;
            }
            if (placed.length === maxTiles) return;
            const { anchor: connects, cross, letterMultiplier, wordMultiplier } = contexts[offset];
            for (const letter in node.children) {
              if (!counts[letter] && !counts["?"]) continue;
              if (cross && !lexicon.words.has(cross.prefix + letter + cross.suffix)) continue;
              const next = node.children[letter];
              for (const supply of [letter, "?"]) {
                if (!counts[supply]) continue;
                const blank = supply === "?";
                const points = blank ? 0 : scores[letter] * letterMultiplier;
                counts[supply]--;
                placed.push({ index, letter, blank });
                extend(offset + 1, next, mainPoints + points, multiplier * wordMultiplier,
                  crossPoints + (cross ? (cross.points + points) * wordMultiplier : 0), connected || connects);
                placed.pop();
                counts[supply]++;
              }
            }
          }
          extend(start, lexicon.root, 0, 1, 0, false);
        }
      }
    }
    const moves = [...matches.values()].sort((a, b) => b.points - a.points || a.word.localeCompare(b.word, "fr")
      || a.row - b.row || a.column - b.column || Number(a.vertical) - Number(b.vertical));
    return { total: moves.length, moves: moves.slice(0, limit) };
  }

  scope.Scrabble = { size, scores, premiums, normalize, buildLexicon, solve };
})(globalThis);
