/* =========================================================================
 * SETTINGS — edit these to change the available colors and grid.
 * Each color needs: label (shown in the picker), color (any CSS color),
 * and key (single lowercase letter used as a desktop shortcut).
 * ========================================================================= */
const CONFIG = {
  rows: 7,
  cols: 52,
  defaultPlateColor: "#000000",
  defaultLogoColor: "#ffffff",
  colors: [
    { label: "Pink", color: "#F55A74", key: "i" },
    { label: "Red", color: "#C12E1F", key: "r" },
    { label: "Orange", color: "#FF9016", key: "o" },
    { label: "Yellow", color: "#F4EE2A", key: "y" },
    { label: "Bright Green", color: "#BECF00", key: "t" },
    { label: "Grass Green", color: "#61C680", key: "g" },
    { label: "Bambu Green", color: "#00AE42", key: "a" },
    { label: "Mistletoe Green", color: "#3F8E43", key: "m" },
    { label: "Cobalt Blue", color: "#0056B8", key: "c" },
    { label: "Blue", color: "#0A2989", key: "b" },
    { label: "Purple", color: "#5E43B7", key: "p" },
    { label: "Indigo Purple", color: "#482960", key: "d" },
    { label: "White", color: "#FFFFFF", key: "w" },
    { label: "Black", color: "#000000", key: "k" },
  ],
};
/* ===================== end of settings =================================== */

const STORAGE_KEY = "nameplate-planner-v2";
const SHARED_UNDO_KEY = `${STORAGE_KEY}-shared-undo`;
// "#" uses the selected color; letters use the palette's shortcut colors.
const SHAPES = Object.freeze({
  heart: [
    ".##.##.",
    "#######",
    "#######",
    "#######",
    ".#####.",
    "..###..",
    "...#...",
  ],
  mona: [
    "...#....#...",
    "..#.####.#..",
    "..#......#..",
    "###.#..#.###",
    "..#..##..#..",
    "###......###",
    "...######...",
  ],
  "copilot-cli": [
    "...ppp...",
    ".ccccccc.",
    ".c..c..c.",
    "pccc.cccp",
    "pp.a.a.pp",
    ".p.....p.",
    "..ppppp..",
  ],
  duckie: [
    "...yy..",
    "..yyyy.",
    "..yyky.",
    "yyyyyoo",
    "yyyyyy.",
    ".yyyyy.",
    "..yyy..",
  ],
});

// Measurements are ratios of one cell so the nameplate keeps its proportions
// as the editor is resized or zoomed.
const NAMEPLATE_LAYOUT = Object.freeze({
  gapRatio: 0.2,
  paddingRatio: 1.1,
  plateRadiusRatio: 0.8,
  cellRadiusRatio: 0.2,
  maxFittedCell: 28,
});

// Mobile zoom: multiplies the auto-fitted dot size so the nameplate can be made
// taller (larger dots), at the cost of earlier horizontal scrolling.
const ZOOM_MIN = 1;
const ZOOM_MAX = 6;
const ZOOM_STEP = 0.25;
const HISTORY_LIMIT = 100;
const DEFAULT_MOBILE_ZOOMS = {
  portrait: 2.00,
  landscape: 1.00,
};
const MOBILE_ZOOM_QUERY =
  "(max-width: 640px), (hover: none) and (pointer: coarse)";

function isMobileZoomMode() {
  return window.matchMedia(MOBILE_ZOOM_QUERY).matches;
}

function zoomOrientation() {
  return window.matchMedia("(orientation: portrait)").matches
    ? "portrait"
    : "landscape";
}

function defaultZoom() {
  return isMobileZoomMode() ? DEFAULT_MOBILE_ZOOMS[zoomOrientation()] : 1;
}

// The first time someone zooms off the default, a short tip points at the
// reset pill. Stored so it only ever shows once.
const ZOOM_HINT_KEY = "nameplate-zoom-hint-seen";
let zoomHintSeen = false;
let zoomHintTimer = null;

function validZoom(value, fallback) {
  return Number.isFinite(value)
    ? Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value))
    : fallback;
}

const { rows, cols, colors } = CONFIG;
const CONTRIBUTION_COLOR_INDICES = ["Grass Green", "Bambu Green", "Mistletoe Green"]
  .map((label) => colors.findIndex((color) => color.label === label));
if (CONTRIBUTION_COLOR_INDICES.some((index) => index < 0)) {
  throw new Error("Contribution mode requires all three green palette colors.");
}

function getNameplateMetrics(cell, { showLogo = true } = {}) {
  const gap = cell * NAMEPLATE_LAYOUT.gapRatio;
  const padding = cell * NAMEPLATE_LAYOUT.paddingRatio;
  const gridHeight = rows * cell + (rows - 1) * gap;
  const gridWidth = cols * cell + (cols - 1) * gap;
  const logoSize = gridHeight;
  return {
    cell,
    gap,
    padding,
    gridHeight,
    gridWidth,
    logoSize,
    width:
      padding * (showLogo ? 3 : 2) + (showLogo ? logoSize : 0) + gridWidth,
    height: padding * 2 + gridHeight,
    plateRadius: cell * NAMEPLATE_LAYOUT.plateRadiusRatio,
    cellRadius: cell * NAMEPLATE_LAYOUT.cellRadiusRatio,
  };
}

function setNameplateCellSize(plate, cell) {
  const cellKey = cell.toFixed(4);
  if (plate.dataset.nameplateCell === cellKey) return null;
  plate.dataset.nameplateCell = cellKey;
  const metrics = getNameplateMetrics(cell, {
    showLogo: !plate.classList.contains("nameplate-no-logo"),
  });
  plate.style.setProperty("--nameplate-cell", `${metrics.cell}px`);
  plate.style.setProperty("--nameplate-gap", `${metrics.gap}px`);
  plate.style.setProperty("--nameplate-pad", `${metrics.padding}px`);
  plate.style.setProperty("--nameplate-logo-size", `${metrics.logoSize}px`);
  plate.style.setProperty("--nameplate-grid-width", `${metrics.gridWidth}px`);
  plate.style.setProperty("--nameplate-grid-height", `${metrics.gridHeight}px`);
  plate.style.setProperty("--nameplate-width", `${metrics.width}px`);
  plate.style.setProperty("--nameplate-height", `${metrics.height}px`);
  plate.style.setProperty("--nameplate-radius", `${metrics.plateRadius}px`);
  plate.style.setProperty("--nameplate-cell-radius", `${metrics.cellRadius}px`);
  plate.style.setProperty(
    "--nameplate-line",
    `${metrics.cell * 0.05}px`
  );
  plate.style.setProperty(
    "--nameplate-highlight-inner",
    `${metrics.cell * 0.1}px`
  );
  plate.style.setProperty(
    "--nameplate-highlight-outer",
    `${metrics.cell * 0.2}px`
  );
  return metrics;
}

function emptyCellColor(plateColor) {
  return luminance(plateColor) < 0.3
    ? "rgba(255, 255, 255, 0.12)"
    : "rgba(0, 0, 0, 0.28)";
}

function setNameplateColors(plate, plateColor, logoColor) {
  plate.style.setProperty("--nameplate-plate-color", plateColor);
  plate.style.setProperty("--nameplate-logo-color", logoColor);
  plate.style.setProperty("--nameplate-empty-color", emptyCellColor(plateColor));
}

function gridValueAt(grid, row, column) {
  return Array.isArray(grid[row])
    ? grid[row][column]
    : grid[row * cols + column];
}

function createNameplate({
  grid,
  palette,
  plateColor = CONFIG.defaultPlateColor,
  logoColor = CONFIG.defaultLogoColor,
  interactive = false,
  showEmptyCells = true,
  showLogo = true,
  showShadow = true,
  showCellDepth = true,
  decorative = false,
  onCellClick = null,
} = {}) {
  const plate = document.createElement("div");
  plate.className = "nameplate";
  plate.classList.toggle("nameplate-no-logo", !showLogo);
  plate.classList.toggle("nameplate-no-shadow", !showShadow);
  plate.classList.toggle("nameplate-hide-empty", !showEmptyCells);
  plate.classList.toggle("nameplate-flat-cells", !showCellDepth);
  if (decorative) plate.setAttribute("aria-hidden", "true");
  setNameplateCellSize(plate, 20);
  setNameplateColors(plate, plateColor, logoColor);

  if (showLogo) {
    const logo = document.createElement("div");
    logo.className = "nameplate-logo";
    if (!decorative) {
      logo.setAttribute("role", "img");
      logo.setAttribute("aria-label", "GitHub logo");
    }
    plate.appendChild(logo);
  }

  const gridArea = document.createElement("div");
  gridArea.className = "nameplate-grid-area";

  const gridElement = document.createElement("div");
  gridElement.className = "nameplate-grid";
  const cells = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let column = 0; column < cols; column++) {
    for (let row = 0; row < rows; row++) {
      const value = gridValueAt(grid, row, column);
      const cell = document.createElement(interactive ? "button" : "span");
      cell.className = "nameplate-cell";
      if (interactive) {
        cell.type = "button";
        cell.tabIndex = -1;
        cell.dataset.r = String(row);
        cell.dataset.c = String(column);
        cell.setAttribute(
          "aria-label",
          `Row ${row + 1}, column ${column + 1}`
        );
        cell.addEventListener("click", () => onCellClick?.(row, column, cell));
      } else {
        cell.setAttribute("aria-hidden", "true");
      }
      if (value !== null && palette[value]) {
        cell.classList.add("filled");
        cell.style.background = palette[value];
      }
      cells[row][column] = cell;
      gridElement.appendChild(cell);
    }
  }
  gridArea.appendChild(gridElement);
  plate.appendChild(gridArea);

  return { plate, grid: gridElement, cells };
}

function fitNameplateToWidth(plate, width, zoom = 1, maxCell = Infinity) {
  if (!width || width <= 0) return null;
  const widthUnits = getNameplateMetrics(1, {
    showLogo: !plate.classList.contains("nameplate-no-logo"),
  }).width;
  const cell = Math.min(maxCell, width / widthUnits) * zoom;
  return setNameplateCellSize(plate, Math.max(1, cell));
}

const state = {
  // grid[r][c] = color index (0..n-1) or null for empty
  grid: Array.from({ length: rows }, () => Array(cols).fill(null)),
  active: 0,
  plateColor: CONFIG.defaultPlateColor,
  logoColor: CONFIG.defaultLogoColor,
  highlight: null, // { row, col } or null
  lastModified: null, // { row, col } — arrow nav starts here
  arrowStart: null, // { row, col } — set on Escape; overrides arrow-nav start
  zoom: isMobileZoomMode() ? DEFAULT_MOBILE_ZOOMS[zoomOrientation()] : 1,
  zooms: { ...DEFAULT_MOBILE_ZOOMS },
  textValue: "",
  textSize: "regular", // letter width for the write-a-word tool
  textAlign: "left",
  textCells: new Set(), // r * cols + c for dots placed by the write-a-word tool
  drawMode: false,
  paintBucket: false,
  contributionMode: false,
};

// DOM references
const el = {
  nameplateHost: document.getElementById("nameplate-host"),
  plate: null,
  grid: null,
  palette: document.getElementById("palette"),
  stage: document.getElementById("stage"),
  drawMode: document.getElementById("draw-mode"),
  paintBucket: document.getElementById("paint-bucket"),
  contributionSwatch: null,
  plateTheme: document.getElementById("plate-theme"),
  shareDesign: document.getElementById("share-design"),
  shareStatus: document.getElementById("share-status"),
  clearAll: document.getElementById("clear-all"),
  shiftLeft: document.getElementById("shift-left"),
  shiftRight: document.getElementById("shift-right"),
  undo: document.getElementById("undo"),
  redo: document.getElementById("redo"),
  zoomIn: document.getElementById("zoom-in"),
  zoomOut: document.getElementById("zoom-out"),
  zoomLabel: document.getElementById("zoom-label"),
  zoomValue: document.getElementById("zoom-value"),
  zoomStatus: document.getElementById("zoom-status"),
  zoomHint: document.getElementById("zoom-hint"),
  textInput: document.getElementById("text-input"),
  themePicker: document.getElementById("theme-picker"),
  themeToggle: document.getElementById("theme-toggle"),
  themeMenu: document.getElementById("theme-menu"),
  holidayToggle: document.getElementById("holiday-toggle"),
};

const cellEls = []; // cellEls[r][c] -> button element
const undoStack = [];
const redoStack = [];
let finishPaintingStroke = () => {};
let sharedUndoReady = false;

function setDrawMode(enabled) {
  finishPaintingStroke();
  state.drawMode = enabled && isMobileZoomMode();
  if (state.drawMode) {
    state.paintBucket = false;
    el.paintBucket?.setAttribute("aria-pressed", "false");
    if (state.contributionMode) {
      state.contributionMode = false;
      updatePaletteSelection();
      save();
    }
  }
  el.drawMode?.setAttribute("aria-pressed", String(state.drawMode));
  el.stage.classList.toggle("is-draw-mode", state.drawMode);
}

function setPaintBucket(enabled) {
  setDrawMode(false);
  state.paintBucket = enabled;
  el.paintBucket?.setAttribute("aria-pressed", String(enabled));
  if (!enabled && state.contributionMode) {
    state.contributionMode = false;
    updatePaletteSelection();
    save();
  }
}

function setContributionMode(enabled) {
  state.contributionMode = enabled;
  if (enabled) {
    setDrawMode(false);
    state.paintBucket = true;
    el.paintBucket?.setAttribute("aria-pressed", "true");
  } else {
    setPaintBucket(false);
  }
  updatePaletteSelection();
  save();
}

function updatePaletteSelection() {
  el.contributionSwatch?.setAttribute(
    "aria-pressed",
    String(state.contributionMode)
  );
  document.querySelectorAll(".swatch[data-index]").forEach((swatch) => {
    swatch.setAttribute(
      "aria-pressed",
      String(
        !state.contributionMode &&
          Number(swatch.dataset.index) === state.active
      )
    );
  });
}

/* --------------------------------------------------------------------- */
/* Build UI                                                              */
/* --------------------------------------------------------------------- */
function buildGrid() {
  cellEls.length = 0;
  const rendered = createNameplate({
    grid: state.grid,
    palette: colors.map((color) => color.color),
    plateColor: state.plateColor,
    logoColor: state.logoColor,
    interactive: true,
    onCellClick(row, column, cell) {
      activateCell(row, column);
      cell.blur();
    },
  });
  el.nameplateHost.replaceChildren(rendered.plate);
  el.plate = rendered.plate;
  el.grid = rendered.grid;
  for (const row of rendered.cells) cellEls.push(row);
  enablePointerPainting();
}

function buildPalette() {
  el.palette.innerHTML = "";
  colors.forEach((color, i) => {
    const wrap = document.createElement("span");
    wrap.className = "swatch-wrap";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch";
    btn.dataset.index = String(i);
    btn.style.background = color.color;
    btn.style.color = textColorFor(color.color);
    const shortcut = color.key ? ` (${color.key})` : "";
    btn.dataset.tip = `${color.label}${shortcut}`;
    btn.setAttribute("aria-pressed", String(i === state.active));
    btn.setAttribute(
      "aria-label",
      color.key ? `${color.label}, shortcut ${color.key}` : color.label
    );
    btn.innerHTML = `<span class="count" data-count="${i}">0</span>`;
    btn.addEventListener("click", () => setActive(i));
    wrap.appendChild(btn);
    el.palette.appendChild(wrap);
  });

  const contributionWrap = document.createElement("span");
  contributionWrap.className = "swatch-wrap";
  const contribution = document.createElement("button");
  contribution.type = "button";
  contribution.className = "swatch contribution-swatch";
  contribution.dataset.tip = "Contribution greens";
  contribution.setAttribute("aria-label", "Contribution greens");
  contribution.setAttribute("aria-pressed", String(state.contributionMode));
  contribution.setAttribute("aria-controls", "stage");
  const mark = document.createElement("span");
  mark.className = "contribution-mark";
  mark.setAttribute("aria-hidden", "true");
  [0, 1, 2, 0].forEach((colorOffset) => {
    const dot = document.createElement("span");
    dot.style.backgroundColor =
      colors[CONTRIBUTION_COLOR_INDICES[colorOffset]].color;
    mark.appendChild(dot);
  });
  contribution.appendChild(mark);
  contribution.addEventListener("click", () =>
    setContributionMode(!state.contributionMode)
  );
  contributionWrap.appendChild(contribution);
  el.palette.appendChild(contributionWrap);
  el.contributionSwatch = contribution;
}

// Relative brightness (0–1) of a hex color.
function luminance(hex) {
  const c = hex.replace("#", "");
  const n = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Pick black or white text for readable contrast on a hex background.
function textColorFor(hex) {
  return luminance(hex) > 0.6 ? "#1f2328" : "#ffffff";
}

/* --------------------------------------------------------------------- */
/* State updates                                                         */
/* --------------------------------------------------------------------- */
function setActive(i) {
  state.active = i;
  state.contributionMode = false;
  updatePaletteSelection();
  save();
}

function toggleCell(r, c, index) {
  // Toggle: painting a cell that already has this color clears it.
  const changed = setCellValue(
    r,
    c,
    state.grid[r][c] === index ? null : index
  );
  if (!changed) return;
  updateCounts();
  save();
  recordHistory();
}

function activateCell(row, col) {
  if (state.paintBucket) fillConnectedCells(row, col);
  else toggleCell(row, col, state.active);
}

function fillConnectedCells(row, col) {
  const fillEmpty = state.grid[row][col] === null;
  if (fillEmpty && !state.contributionMode) return;
  const pending = [{ row, col }];
  const visited = new Set([row * cols + col]);
  let changed = false;
  while (pending.length) {
    const cell = pending.pop();
    const currentValue = state.grid[cell.row][cell.col];
    let fillValue = state.active;
    if (state.contributionMode) {
      const currentOffset = CONTRIBUTION_COLOR_INDICES.indexOf(currentValue);
      const choiceCount =
        currentOffset === -1 ? CONTRIBUTION_COLOR_INDICES.length : 2;
      const choice = Math.floor(Math.random() * choiceCount);
      const colorOffset =
        currentOffset === -1
          ? choice
          : (currentOffset + choice + 1) % CONTRIBUTION_COLOR_INDICES.length;
      fillValue = CONTRIBUTION_COLOR_INDICES[colorOffset];
    }
    changed = setCellValue(cell.row, cell.col, fillValue) || changed;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (fillEmpty && Math.abs(dr) + Math.abs(dc) !== 1) continue;
        const r = cell.row + dr;
        const c = cell.col + dc;
        if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
        const key = r * cols + c;
        if (visited.has(key)) continue;
        if (fillEmpty ? state.grid[r][c] !== null : state.grid[r][c] === null)
          continue;
        visited.add(key);
        pending.push({ row: r, col: c });
      }
    }
  }
  if (!changed) return;
  state.lastModified = { row, col };
  state.arrowStart = null;
  updateCounts();
  save();
  recordHistory();
}

function setCellValue(r, c, value) {
  if (state.grid[r][c] === value) return false;
  state.grid[r][c] = value;
  state.textCells.delete(r * cols + c);
  state.lastModified = { row: r, col: c };
  state.arrowStart = null; // a fresh edit resets the arrow-nav start point
  paintCell(r, c);
  return true;
}

function gridCellFromPoint(clientX, clientY) {
  const rect = el.grid.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;

  const styles = getComputedStyle(el.grid);
  const cell = parseFloat(styles.getPropertyValue("--nameplate-cell"));
  const gap = parseFloat(styles.getPropertyValue("--nameplate-gap"));
  const step = cell + gap;
  const row = Math.max(0, Math.min(rows - 1, Math.round((y - cell / 2) / step)));
  const col = Math.max(0, Math.min(cols - 1, Math.round((x - cell / 2) / step)));
  return { row, col };
}

function cellsBetween(from, to) {
  const cells = [];
  let x = from.col;
  let y = from.row;
  const dx = Math.abs(to.col - x);
  const sx = x < to.col ? 1 : -1;
  const dy = -Math.abs(to.row - y);
  const sy = y < to.row ? 1 : -1;
  let error = dx + dy;

  while (true) {
    cells.push({ row: y, col: x });
    if (x === to.col && y === to.row) break;
    const doubledError = error * 2;
    if (doubledError >= dy) {
      error += dy;
      x += sx;
    }
    if (doubledError <= dx) {
      error += dx;
      y += sy;
    }
  }
  return cells;
}

function enablePointerPainting() {
  let drag = null;
  let suppressClick = false;
  let bucketGesture = null;

  function trackBucketGesture(event) {
    if (!bucketGesture || event.pointerId !== bucketGesture.pointerId) return;
    if (
      Math.hypot(
        event.clientX - bucketGesture.x,
        event.clientY - bucketGesture.y
      ) > 10
    ) {
      suppressClick = true;
    }
  }

  function finishBucketGesture() {
    if (!bucketGesture) return;
    const finished = bucketGesture;
    bucketGesture = null;
    if (finished.captureTarget.hasPointerCapture(finished.pointerId)) {
      finished.captureTarget.releasePointerCapture(finished.pointerId);
    }
  }

  function paintDragTo(cell) {
    if (!drag || !cell) return;
    const from = drag.last || drag.start;
    if (cell.row === from.row && cell.col === from.col && !drag.touch) return;
    if (cell.row !== from.row || cell.col !== from.col) drag.didDrag = true;
    for (const location of cellsBetween(from, cell)) {
      const key = `${location.row}:${location.col}`;
      if (drag.painted.has(key)) continue;
      drag.painted.add(key);
      drag.changed =
        setCellValue(location.row, location.col, drag.value) || drag.changed;
    }
    drag.last = cell;
  }

  function finishDrag(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    const finished = drag;
    drag = null;
    if (finished.didDrag || finished.touch) {
      suppressClick = true;
      if (!finished.touch) {
        setTimeout(() => {
          suppressClick = false;
        }, 0);
      }
      if (finished.changed) {
        updateCounts();
        save();
        recordHistory();
      }
    }
    if (finished.captureTarget.hasPointerCapture(finished.pointerId)) {
      finished.captureTarget.releasePointerCapture(finished.pointerId);
    }
  }
  finishPaintingStroke = () => {
    finishDrag();
    finishBucketGesture();
  };

  el.grid.addEventListener("pointerdown", (event) => {
    if (drag) return;
    suppressClick = false;
    if (state.paintBucket) {
      if (event.button !== 0 || !event.isPrimary) return;
      const captureTarget = event.target;
      bucketGesture = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        captureTarget,
      };
      captureTarget.setPointerCapture(event.pointerId);
      return;
    }
    const touch =
      event.pointerType === "touch" && state.drawMode && isMobileZoomMode();
    if (
      (!touch && event.pointerType !== "mouse") ||
      event.button !== 0 ||
      !event.isPrimary
    ) {
      return;
    }
    const start = gridCellFromPoint(event.clientX, event.clientY);
    if (!start) return;
    clearHighlight();
    drag = {
      pointerId: event.pointerId,
      touch,
      captureTarget: event.target,
      start,
      last: null,
      value:
        state.grid[start.row][start.col] === state.active ? null : state.active,
      painted: new Set(),
      changed: false,
      didDrag: false,
    };
    drag.captureTarget.setPointerCapture(event.pointerId);
    if (touch) {
      event.preventDefault();
      paintDragTo(start);
    }
  });

  el.grid.addEventListener("pointermove", (event) => {
    trackBucketGesture(event);
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.touch && !(event.buttons & 1)) {
      finishDrag(event);
      return;
    }
    paintDragTo(gridCellFromPoint(event.clientX, event.clientY));
    if (drag?.touch || drag?.didDrag) event.preventDefault();
  });

  el.grid.addEventListener("pointerup", (event) => {
    trackBucketGesture(event);
    if (event.pointerId === bucketGesture?.pointerId) finishBucketGesture();
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.touch) event.preventDefault();
    paintDragTo(gridCellFromPoint(event.clientX, event.clientY));
    finishDrag(event);
  });
  el.grid.addEventListener("pointercancel", (event) => {
    if (event.pointerId === bucketGesture?.pointerId) {
      suppressClick = true;
      finishBucketGesture();
    }
    finishDrag(event);
  });
  el.grid.addEventListener("lostpointercapture", (event) => {
    if (event.pointerId === bucketGesture?.pointerId) {
      suppressClick = true;
      bucketGesture = null;
    }
    finishDrag(event);
  });
  el.grid.addEventListener(
    "click",
    (event) => {
      if (
        event.detail === 0 ||
        (!suppressClick && !drag?.touch &&
          !(state.drawMode && event.pointerType === "touch"))
      ) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    },
    true
  );
}

function paintCell(r, c) {
  const btn = cellEls[r][c];
  const v = state.grid[r][c];
  if (v === null) {
    btn.classList.remove("filled");
    btn.style.background = "";
  } else {
    btn.classList.add("filled");
    btn.style.background = colors[v].color;
  }
  btn.classList.toggle(
    "highlight",
    !!state.highlight && state.highlight.row === r && state.highlight.col === c
  );
}

function repaintAll() {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) paintCell(r, c);
}

function updateCounts() {
  const counts = Array(colors.length).fill(0);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const v = state.grid[r][c];
      if (v !== null) counts[v]++;
    }
  document.querySelectorAll(".count").forEach((n) => {
    n.textContent = String(counts[Number(n.dataset.count)]);
  });
  return counts;
}

function applyColors() {
  setNameplateColors(el.plate, state.plateColor, state.logoColor);
  const whitePlate = luminance(state.plateColor) < 0.3;
  el.plateTheme.style.backgroundColor = whitePlate ? "#ffffff" : "#000000";
  el.plateTheme.style.color = whitePlate ? "#000000" : "#ffffff";
  el.plateTheme.title = whitePlate
    ? "Switch to white plate with black logo"
    : "Switch to black plate with white logo";
  el.plateTheme.setAttribute(
    "aria-label",
    `Swap plate & logo colors: ${el.plateTheme.title}`
  );
}

// Size the dots so the whole plate fits the available width. Mobile starts with
// a complete overview; the zoom controls can then enlarge it for precise edits.
function fitPlate() {
  const sp = getComputedStyle(el.stage);
  const stagePadX =
    (parseFloat(sp.paddingLeft) || 0) + (parseFloat(sp.paddingRight) || 0);
  const avail = el.stage.clientWidth - stagePadX;
  fitNameplateToWidth(
    el.plate,
    avail,
    state.zoom,
    NAMEPLATE_LAYOUT.maxFittedCell
  );
  el.stage.style.height = "";
}

// Change the mobile zoom and re-fit. The − button can't go below the natural
// fit (1×); the + button grows the dots up to ZOOM_MAX. The % label doubles as
// a reset button once the zoom differs from the orientation's default.
function setZoom(z, remember = true) {
  state.zoom = validZoom(z, state.zoom);
  if (remember && isMobileZoomMode()) {
    state.zooms[zoomOrientation()] = state.zoom;
    save();
  }
  fitPlate();
  const pct = Math.round(state.zoom * 100) + "%";
  const targetPct = Math.round(defaultZoom() * 100) + "%";
  const offDefault = Math.abs(state.zoom - defaultZoom()) > 1e-9;
  if (el.zoomValue) el.zoomValue.textContent = pct;
  const wasOff = el.zoomLabel?.classList.contains("is-off");
  if (el.zoomLabel) {
    el.zoomLabel.classList.toggle("is-off", offDefault);
    el.zoomLabel.setAttribute("aria-disabled", String(!offDefault));
    el.zoomLabel.setAttribute(
      "aria-label",
      offDefault
        ? `Zoom ${pct}. Reset zoom to ${targetPct}`
        : `Zoom ${pct}, default`
    );
    el.zoomLabel.title = offDefault ? `Reset zoom to ${targetPct}` : "";
  }
  if (remember && el.zoomStatus) el.zoomStatus.textContent = `Zoom ${pct}`;
  if (remember && offDefault && !wasOff) onZoomLeftDefault();
  if (!offDefault) hideZoomHint();
  if (el.zoomOut) el.zoomOut.disabled = state.zoom <= ZOOM_MIN + 1e-9;
  if (el.zoomIn) el.zoomIn.disabled = state.zoom >= ZOOM_MAX - 1e-9;
}

function onZoomLeftDefault() {
  if (!el.zoomHint || zoomHintSeen) return;
  zoomHintSeen = true;
  try {
    if (localStorage.getItem(ZOOM_HINT_KEY)) return;
    localStorage.setItem(ZOOM_HINT_KEY, "1");
  } catch {
    // Storage blocked: the in-memory flag still limits the tip to one showing.
  }
  el.zoomHint.classList.add("show");
  zoomHintTimer = setTimeout(hideZoomHint, 2500);
}

function hideZoomHint() {
  clearTimeout(zoomHintTimer);
  el.zoomHint?.classList.remove("show");
}

function resetZoomHint() {
  hideZoomHint();
  zoomHintSeen = false;
  try {
    localStorage.removeItem(ZOOM_HINT_KEY);
  } catch {
    // Storage blocked: clearing the in-memory flag is enough.
  }
  // The tip fires when zoom leaves the default, so start the next user there.
  setZoom(defaultZoom());
}

/* --------------------------------------------------------------------- */
/* Keyboard (desktop)                                                    */
/* --------------------------------------------------------------------- */
function moveHighlight(dr, dc) {
  const prev = state.highlight ? { ...state.highlight } : null;
  let row, col;
  if (state.highlight) {
    row = Math.min(rows - 1, Math.max(0, state.highlight.row + dr));
    col = Math.min(cols - 1, Math.max(0, state.highlight.col + dc));
  } else {
    // Begin navigation at the cell cleared with Escape, else the last modified
    // cell, else the origin.
    const start = state.arrowStart || state.lastModified || { row: 0, col: 0 };
    row = start.row;
    col = start.col;
  }
  state.highlight = { row, col };
  state.arrowStart = { row, col }; // remember cursor for resuming after clear
  if (prev) paintCell(prev.row, prev.col);
  paintCell(row, col);
  // Keep keyboard focus on the stage so Space/Enter target the grid.
  el.stage.focus({ preventScroll: true });
  cellEls[row][col].scrollIntoView({ block: "nearest", inline: "nearest" });
}

function clearHighlight() {
  if (!state.highlight) return;
  const { row, col } = state.highlight;
  state.highlight = null;
  paintCell(row, col);
}

// Theme picker ------------------------------------------------------------
// The index.html head script applies the saved theme before first paint;
// this code keeps the menu, storage and <meta name="theme-color"> in sync.
const THEME_KEY = "nameplate-theme-v1";
const BENCHES = {
  "": { label: "Original", color: "#f5f6f8" },
  blueprint: { label: "Blueprint", color: "#0040a7" },
  mat: { label: "Cutting mat", color: "#0a241b" },
};

function currentTheme() {
  const root = document.documentElement;
  const bench = root.dataset.bench in BENCHES ? root.dataset.bench : "";
  return { bench, holiday: root.hasAttribute("data-holiday") };
}

function applyTheme(theme, persist = true) {
  const root = document.documentElement;
  if (theme.bench) root.dataset.bench = theme.bench;
  else delete root.dataset.bench;
  root.toggleAttribute("data-holiday", theme.holiday);

  const { label, color } = BENCHES[theme.bench];
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", color);
  el.themeMenu.querySelectorAll("[data-theme-bench]").forEach((option) => {
    option.setAttribute(
      "aria-pressed",
      String(option.dataset.themeBench === theme.bench)
    );
  });
  el.holidayToggle.setAttribute("aria-checked", String(theme.holiday));
  const summary = `${label}${theme.holiday ? ", holiday decorations on" : ""}`;
  el.themeToggle.setAttribute("aria-label", `Theme: ${summary}`);
  el.themeToggle.title = `Change theme (now ${summary})`;

  if (!persist) return;
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(theme));
  } catch {
    // Storage can be unavailable (private mode); the theme still applies.
  }
}

function themeOptions() {
  return [...el.themeMenu.querySelectorAll(".theme-option")];
}

function fitThemeMenu() {
  if (el.themeMenu.hidden) return;
  const viewport = window.visualViewport;
  const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  const available = bottom - el.themeMenu.getBoundingClientRect().top - 8;
  el.themeMenu.style.maxHeight = `${Math.max(0, available)}px`;
}

function setThemeMenuOpen(open, { focusToggle = false } = {}) {
  el.themeMenu.hidden = !open;
  el.themeToggle.setAttribute("aria-expanded", String(open));
  if (open) {
    fitThemeMenu();
    const selected = el.themeMenu.querySelector('[aria-pressed="true"]');
    (selected || themeOptions()[0]).focus();
  } else if (focusToggle) {
    el.themeToggle.focus();
  }
}

// Keys inside the picker: arrows move between options, Escape closes, and Tab
// keeps its native meaning instead of cycling the dot color.
function onThemePickerKey(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    setThemeMenuOpen(false, { focusToggle: true });
    return;
  }
  if (el.themeMenu.hidden) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setThemeMenuOpen(true);
    }
    return;
  }
  const options = themeOptions();
  const index = options.indexOf(document.activeElement);
  const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 };
  if (e.key in moves) {
    e.preventDefault();
    const next = (moves[e.key] + options.length) % options.length;
    options[next].focus();
  }
}

function initThemePicker() {
  applyTheme(currentTheme(), false);
  window.addEventListener("resize", fitThemeMenu);
  window.addEventListener("scroll", fitThemeMenu, { passive: true });
  window.visualViewport?.addEventListener("resize", fitThemeMenu);
  window.visualViewport?.addEventListener("scroll", fitThemeMenu);
  el.themeToggle.addEventListener("click", () => {
    setThemeMenuOpen(el.themeMenu.hidden);
  });
  el.themeMenu.querySelectorAll("[data-theme-bench]").forEach((option) => {
    option.addEventListener("click", () => {
      applyTheme({ ...currentTheme(), bench: option.dataset.themeBench });
    });
  });
  el.holidayToggle.addEventListener("click", () => {
    const theme = currentTheme();
    applyTheme({ ...theme, holiday: !theme.holiday });
  });
  const closeThemeMenuIfOutside = (e) => {
    if (!el.themeMenu.hidden && !el.themePicker.contains(e.target)) {
      setThemeMenuOpen(false);
    }
  };
  document.addEventListener("pointerdown", closeThemeMenuIfOutside, true);
  document.addEventListener("click", closeThemeMenuIfOutside);
  // Taps that leave focus on <body> are handled by outside pointer and click events.
  el.themePicker.addEventListener("focusout", () => {
    setTimeout(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !el.themePicker.contains(active)) {
        setThemeMenuOpen(false);
      }
    });
  });
}

function onKeyDown(e) {
  if (el.themePicker.contains(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    onThemePickerKey(e);
    return;
  }
  const modifier = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const editable =
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable ||
      e.target.tagName === "INPUT" ||
      e.target.tagName === "TEXTAREA");
  if (modifier && !e.altKey && !editable) {
    if (key === "z") {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (key === "y" && !e.shiftKey) {
      e.preventDefault();
      redo();
      return;
    }
  }

  if (e.target.tagName === "INPUT") return;
  // Never override browser/OS shortcuts (e.g. Ctrl+R to refresh).
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const moves = {
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
  };
  if (moves[e.key]) {
    e.preventDefault();
    moveHighlight(moves[e.key][0], moves[e.key][1]);
    return;
  }

  // H jumps to the Theme button so keyboard users can reach the header.
  // (T is taken by Bright Green.)
  if (key === "h" && !e.shiftKey) {
    e.preventDefault();
    el.themeToggle.focus();
    return;
  }

  // Escape hides the arrow-navigation highlight; arrowStart already holds its
  // location so the next arrow press resumes from there.
  if (e.key === "Escape") {
    clearHighlight();
    return;
  }

  // Space / Enter activate the highlighted cell in the current paint mode.
  if (e.key === " " || e.key === "Enter") {
    if (e.target.tagName === "BUTTON") return; // let real buttons activate
    if (state.highlight) {
      e.preventDefault();
      const { row, col } = state.highlight;
      activateCell(row, col);
    }
    return;
  }

  if ((e.key === "Backspace" || e.key === "Delete") && state.highlight) {
    e.preventDefault();
    const { row, col } = state.highlight;
    state.grid[row][col] = null;
    state.textCells.delete(row * cols + col);
    state.lastModified = { row, col };
    paintCell(row, col);
    updateCounts();
    save();
    recordHistory();
    return;
  }

  const idx = colors.findIndex((c) => c.key === e.key.toLowerCase());
  if (idx !== -1 && state.highlight) {
    e.preventDefault();
    setActive(idx);
    const { row, col } = state.highlight;
    activateCell(row, col);
  } else if (idx !== -1) {
    setActive(idx);
  }
}

/* --------------------------------------------------------------------- */
/* Persistence                                                           */
/* --------------------------------------------------------------------- */
// Store one nullable color index per cell.
function encodeGrid() {
  const encoded = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      encoded.push(state.grid[r][c]);
    }
  return encoded;
}

function decodeGrid(g, colorCount = colors.length) {
  if (Array.isArray(g) && g.length === rows * cols) {
    return g.map((value) =>
      value === null ||
        (Number.isInteger(value) && value >= 0 && value < colorCount)
        ? value
        : null
    );
  }
  if (typeof g !== "string" || g.length !== rows * cols) return null;
  return [...g].map((ch) => {
    const value = ch === "." ? null : parseInt(ch, 36);
    return value !== null && value < colorCount ? value : null;
  });
}

function applyGridString(g) {
  const decoded = decodeGrid(g);
  if (!decoded) return;
  let k = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      state.grid[r][c] = decoded[k++];
    }
}

function encodeShareGrid() {
  const cells = encodeGrid().map((index) =>
    index === null ? "." : colors[index].key
  );
  const runs = [];
  for (let start = 0; start < cells.length; ) {
    const value = cells[start];
    let end = start + 1;
    while (end < cells.length && cells[end] === value) end++;
    const count = end - start;
    runs.push(`${count > 1 ? count : ""}${value}`);
    start = end;
  }
  return runs.join("");
}

function decodeShareGrid(encoded) {
  if (typeof encoded !== "string" || !encoded) return null;
  const colorIndices = new Map(colors.map((color, index) => [color.key, index]));
  const cells = [];
  let offset = 0;
  while (offset < encoded.length) {
    const countStart = offset;
    while (offset < encoded.length && /\d/.test(encoded[offset])) offset++;
    const count =
      countStart === offset ? 1 : Number(encoded.slice(countStart, offset));
    if (!Number.isSafeInteger(count) || count < 1) return null;
    if (offset >= encoded.length) return null;

    const key = encoded[offset++];
    const value = key === "." ? null : colorIndices.get(key);
    if (key !== "." && value === undefined) return null;
    if (count > rows * cols - cells.length) return null;
    for (let i = 0; i < count; i++) cells.push(value);
  }
  return cells.length === rows * cols ? cells : null;
}

function buildShareUrl() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("v", "1");
  url.searchParams.set(
    "p",
    luminance(state.plateColor) < 0.3 ? "k" : "w"
  );
  url.searchParams.set("g", encodeShareGrid());
  return url.href;
}

function loadSharedDesign() {
  const params = new URLSearchParams(location.search);
  if (!params.has("v") || !params.has("p") || !params.has("g")) return false;
  if (params.get("v") !== "1") return false;
  const theme = params.get("p");
  const decoded = decodeShareGrid(params.get("g"));
  if (!decoded || !["k", "w"].includes(theme)) return false;

  let savedDesign;
  let previousUndoSnapshot;
  try {
    savedDesign =
      localStorage.getItem(STORAGE_KEY) ||
      JSON.stringify({
        g: encodeGrid(),
        plate: state.plateColor,
        logo: state.logoColor,
        text: state.textValue,
      });
    previousUndoSnapshot = localStorage.getItem(SHARED_UNDO_KEY);
    localStorage.setItem(SHARED_UNDO_KEY, savedDesign);
  } catch (error) {
    console.error("Could not preserve the saved design before sharing.", error);
    showShareStatus(
      "Could not open shared design. Check browser storage, then reload.",
      10000
    );
    return false;
  }

  const plateColor = theme === "k" ? "#000000" : "#ffffff";
  const logoColor = theme === "k" ? "#ffffff" : "#000000";
  if (!save({
    g: decoded,
    plate: plateColor,
    logo: logoColor,
    text: "",
    contributionMode: false,
  })) {
    console.error("Could not save the shared design.");
    try {
      if (previousUndoSnapshot === null) {
        localStorage.removeItem(SHARED_UNDO_KEY);
      } else {
        localStorage.setItem(SHARED_UNDO_KEY, previousUndoSnapshot);
      }
    } catch (error) {
      console.error("Could not restore the previous design history.", error);
    }
    showShareStatus(
      "Could not open shared design. Check browser storage, then reload.",
      10000
    );
    return false;
  }

  recordHistory();
  state.grid = Array.from({ length: rows }, (_, row) =>
    decoded.slice(row * cols, (row + 1) * cols)
  );
  state.plateColor = plateColor;
  state.logoColor = logoColor;
  state.textValue = "";
  state.textCells = new Set();
  state.contributionMode = false;

  for (const key of ["v", "p", "g"]) params.delete(key);
  const query = params.toString();
  const cleanUrl = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  history.replaceState(history.state, "", cleanUrl);
  return true;
}

function loadSharedUndoSnapshot() {
  let data;
  try {
    const savedDesign = localStorage.getItem(SHARED_UNDO_KEY);
    if (!savedDesign) return false;
    data = JSON.parse(savedDesign);
  } catch (error) {
    console.error("Could not restore the saved design history.", error);
    return false;
  }

  if (!data || typeof data !== "object") return false;
  const decoded = decodeGrid(data.g);
  if (!decoded) return false;
  const grid = Array.from({ length: rows }, (_, row) =>
    decoded.slice(row * cols, (row + 1) * cols)
  );
  const textValue = typeof data.text === "string" ? data.text : "";
  const textCells = Array.isArray(data.textCells)
    ? validTextCells(data.textCells)
    : recoverLegacyTextCells(
        grid,
        textValue,
        savedTextSize(data.textSize) || "regular",
        savedTextAlign(data.textAlign) || "left"
      );
  undoStack.push({
    grid,
    plateColor:
      typeof data.plate === "string" ? data.plate : CONFIG.defaultPlateColor,
    logoColor:
      typeof data.logo === "string" ? data.logo : CONFIG.defaultLogoColor,
    textValue,
    textCells: [...textCells].sort((a, b) => a - b),
  });
  return true;
}

function clearSharedUndoSnapshot() {
  try {
    localStorage.removeItem(SHARED_UNDO_KEY);
  } catch (error) {
    console.error("Could not clear the saved design history.", error);
  }
}

let shareStatusTimeout = null;

function showShareStatus(message, duration = 2500) {
  el.shareStatus.textContent = message;
  clearTimeout(shareStatusTimeout);
  if (duration > 0) {
    shareStatusTimeout = setTimeout(() => {
      el.shareStatus.textContent = "";
    }, duration);
  }
}

async function copyShareUrl(url) {
  try {
    await navigator.clipboard.writeText(url);
    showShareStatus("Design link copied.");
  } catch (error) {
    console.error("Could not copy design link.", error);
    showShareStatus("Could not copy link. Check clipboard permissions.");
  }
}

async function shareDesign() {
  const url = buildShareUrl();
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: document.title, url });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }
  await copyShareUrl(url);
}

function save(overrides = {}) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        g: encodeGrid(),
        active: state.active,
        contributionMode: state.contributionMode,
        plate: state.plateColor,
        logo: state.logoColor,
        text: state.textValue,
        textSize: state.textSize,
        textAlign: state.textAlign,
        textCells: [...state.textCells],
        zooms: state.zooms,
        ...overrides,
      })
    );
    return true;
  } catch (_) {
    return false;
  }
}

function load() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  } catch (_) {
    data = null;
  }
  if (!data) return;

  applyGridString(data.g);
  if (typeof data.active === "number" && data.active < colors.length)
    state.active = data.active;
  state.contributionMode = data.contributionMode === true;
  if (typeof data.plate === "string") state.plateColor = data.plate;
  if (typeof data.logo === "string") state.logoColor = data.logo;
  if (typeof data.text === "string") state.textValue = data.text;
  state.textCells = validTextCells(data.textCells);
  if (data.zooms && typeof data.zooms === "object") {
    state.zooms.portrait = validZoom(
      data.zooms.portrait,
      DEFAULT_MOBILE_ZOOMS.portrait
    );
    state.zooms.landscape = validZoom(
      data.zooms.landscape,
      DEFAULT_MOBILE_ZOOMS.landscape
    );
  }
  if (isMobileZoomMode()) state.zoom = state.zooms[zoomOrientation()];
  state.textSize = savedTextSize(data.textSize) || state.textSize;
  state.textAlign = savedTextAlign(data.textAlign) || state.textAlign;
  if (!Array.isArray(data.textCells))
    state.textCells = recoverLegacyTextCells(
      state.grid,
      state.textValue,
      state.textSize,
      state.textAlign
    );
}

/* --------------------------------------------------------------------- */
/* Undo / redo                                                           */
/* --------------------------------------------------------------------- */
function captureHistoryState() {
  return {
    grid: state.grid.map((row) => [...row]),
    plateColor: state.plateColor,
    logoColor: state.logoColor,
    textValue: state.textValue,
    textCells: [...state.textCells].sort((a, b) => a - b),
  };
}

function validTextCells(value) {
  if (!Array.isArray(value)) return new Set();
  return new Set(
    value.filter((i) => Number.isInteger(i) && i >= 0 && i < rows * cols)
  );
}

function historyStateKey(snapshot) {
  return JSON.stringify(snapshot);
}

function updateHistoryButtons() {
  el.undo.disabled = undoStack.length <= 1;
  el.redo.disabled = redoStack.length === 0;
}

function recordHistory() {
  const snapshot = captureHistoryState();
  const previous = undoStack[undoStack.length - 1];
  if (previous && historyStateKey(previous) === historyStateKey(snapshot)) {
    updateHistoryButtons();
    return;
  }
  undoStack.push(snapshot);
  if (undoStack.length > HISTORY_LIMIT + 1) undoStack.shift();
  redoStack.length = 0;
  if (sharedUndoReady) {
    clearSharedUndoSnapshot();
    sharedUndoReady = false;
  }
  updateHistoryButtons();
}

function restoreHistoryState(snapshot) {
  state.grid = snapshot.grid.map((row) => [...row]);
  state.active = Math.min(state.active, colors.length - 1);
  state.plateColor = snapshot.plateColor;
  state.logoColor = snapshot.logoColor;
  state.textValue = snapshot.textValue;
  state.textCells = validTextCells(snapshot.textCells);
  el.textInput.value = state.textValue;
  state.highlight = null;
  state.lastModified = null;
  state.arrowStart = null;
  buildPalette();
  applyColors();
  repaintAll();
  updateCounts();
  updatePaletteSelection();
  save();
}

function undo() {
  recordHistory();
  if (undoStack.length <= 1) return;
  redoStack.push(undoStack.pop());
  restoreHistoryState(undoStack[undoStack.length - 1]);
  updateHistoryButtons();
}

function redo() {
  const snapshot = redoStack.pop();
  if (!snapshot) return;
  undoStack.push(snapshot);
  restoreHistoryState(snapshot);
  updateHistoryButtons();
}

/* --------------------------------------------------------------------- */
/* Wire up                                                               */
/* --------------------------------------------------------------------- */
// Reset also re-arms the zoom tip so the next person on a shared tablet sees it.
function clearAll() {
  if (!state.grid.some((row) => row.some((value) => value !== null))) {
    resetZoomHint();
    return;
  }
  if (!confirm("Clear all dots?")) return;
  resetZoomHint();
  state.grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  state.textCells = new Set();
  state.lastModified = null;
  state.arrowStart = null;
  state.highlight = null;
  repaintAll();
  updateCounts();
  save();
  recordHistory();
}

// Shift every dot by one column. delta = -1 shifts left, +1 shifts right.
// Wraps around the edges so no dots are ever lost and the action is reversible.
function shiftColumns(delta) {
  state.grid = state.grid.map((row) => {
    const next = Array(cols).fill(null);
    for (let c = 0; c < cols; c++) next[c] = row[(c - delta + cols) % cols];
    return next;
  });
  state.textCells = new Set(
    [...state.textCells].map((i) => {
      const r = Math.floor(i / cols);
      return r * cols + ((i % cols) + delta + cols) % cols;
    })
  );
  // Keep tracked positions (highlight / arrow-nav anchors) on the same dots.
  const shiftPos = (p) =>
    p ? { row: p.row, col: (p.col + delta + cols) % cols } : p;
  state.highlight = shiftPos(state.highlight);
  state.lastModified = shiftPos(state.lastModified);
  state.arrowStart = shiftPos(state.arrowStart);
  repaintAll();
  updateCounts();
  save();
  recordHistory();
}

function addShape(shapeName) {
  const shape = SHAPES[shapeName];
  if (!shape) return;

  const width = shape[0].length;
  let rightmost = -1;
  for (let r = 0; r < rows; r++) {
    for (let c = cols - 1; c >= 0; c--) {
      if (state.grid[r][c] !== null) {
        rightmost = Math.max(rightmost, c);
        break;
      }
    }
  }

  const start = rightmost < 0 ? 0 : rightmost + 2;
  if (start + width > cols) {
    alert("There is not enough room to add this shape.");
    return;
  }

  const palette = new Map(colors.map((color, index) => [color.key, index]));
  const pattern = shape.map((row) =>
    [...row].map((cell) => {
      if (cell === ".") return null;
      if (cell === "#") return state.active;
      const index = palette.get(cell);
      if (index === undefined) throw new Error(`Unknown shape color: ${cell}`);
      return index;
    })
  );
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < width; c++) {
      if (pattern[r][c] !== null) state.grid[r][start + c] = pattern[r][c];
    }
  }

  state.highlight = null;
  state.lastModified = null;
  state.arrowStart = null;
  repaintAll();
  updateCounts();
  save();
  recordHistory();
}

/* --------------------------------------------------------------------- */
/* Write a word (stamp text as dots)                                     */
/* --------------------------------------------------------------------- */
// Write a word in the active color after any existing dots (emoji, shapes,
// drawings). Dots from the previous word are replaced so typing edits the name
// instead of stacking copies. Letters are included until the next one would
// overflow the free space, then the word is aligned within that space.
function applyText(raw) {
  const F = window.NameplateFont;
  if (!F) return;
  const word = String(raw == null ? "" : raw);
  if (!word) return; // nothing typed — leave the current design alone

  for (const i of state.textCells) state.grid[Math.floor(i / cols)][i % cols] = null;
  state.textCells = new Set();

  let rightmost = -1;
  for (let r = 0; r < rows; r++) {
    for (let c = cols - 1; c > rightmost; c--) {
      if (state.grid[r][c] !== null) {
        rightmost = c;
        break;
      }
    }
  }
  const areaStart = rightmost < 0 ? 0 : rightmost + 2; // one blank column gap
  for (const i of layoutText(word, areaStart)) {
    state.grid[Math.floor(i / cols)][i % cols] = state.active;
    state.textCells.add(i);
  }

  state.highlight = null;
  state.lastModified = null;
  state.arrowStart = null;
  repaintAll();
  updateCounts();
  save();
  recordHistory();
}

// Return the cell indices (r * cols + c) for a word laid out in the columns
// from areaStart to the right edge, using the current size and alignment.
function layoutText(
  word,
  areaStart,
  size = state.textSize,
  align = state.textAlign
) {
  const F = window.NameplateFont;
  const cells = [];
  if (!F) return cells;
  const areaWidth = Math.max(0, cols - areaStart);

  const textColumns = [];
  for (const ch of word) {
    const glyph = F.charColumns(ch, size);
    const w = glyph.length;
    if (w === 0) continue; // unsupported character, skip it
    const spacer = textColumns.length ? 1 : 0;
    if (textColumns.length + spacer + w > areaWidth) break;
    if (spacer) textColumns.push(Array(rows).fill(false));
    textColumns.push(...glyph);
  }

  const filledColumns = textColumns
    .map((column, index) => (column.some(Boolean) ? index : -1))
    .filter((index) => index >= 0);
  if (!filledColumns.length) return cells;
  const first = filledColumns[0];
  const last = filledColumns[filledColumns.length - 1];
  const visibleWidth = last - first + 1;
  let visibleStart = areaStart;
  if (align === "center")
    visibleStart = areaStart + Math.floor((areaWidth - visibleWidth) / 2);
  else if (align === "right") visibleStart = cols - visibleWidth;
  const offset = visibleStart - first;

  for (let tc = 0; tc < textColumns.length; tc++) {
    const target = offset + tc;
    if (target < 0 || target >= cols) continue;
    for (let r = 0; r < rows; r++)
      if (textColumns[tc][r]) cells.push(r * cols + target);
  }
  return cells;
}

// Saves from before text ownership was tracked have no textCells. The old
// tool always drew the word across the whole plate, so if those dots are still
// present in a single color, treat them as the word's dots.
function recoverLegacyTextCells(grid, text, size, align) {
  if (!text) return new Set();
  const cells = layoutText(text, 0, size, align);
  if (!cells.length) return new Set();
  const color = grid[Math.floor(cells[0] / cols)][cells[0] % cols];
  if (color === null) return new Set();
  const matches = cells.every(
    (i) => grid[Math.floor(i / cols)][i % cols] === color
  );
  return matches ? new Set(cells) : new Set();
}

// Text size and alignment from a saved design, or null when not valid.
function savedTextSize(value) {
  const legacySizes = { small: "narrow", medium: "regular", large: "wide" };
  const size = legacySizes[value] || value;
  return window.NameplateFont && window.NameplateFont.SIZES[size] ? size : null;
}

function savedTextAlign(value) {
  return ["left", "center", "right"].includes(value) ? value : null;
}

// Change the letter size for the write-a-word tool and re-render the current
// word so the change is visible immediately.
function setTextSize(size) {
  if (!window.NameplateFont || !window.NameplateFont.SIZES[size]) return;
  state.textSize = size;
  document.querySelectorAll(".size-btn").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.size === size));
  });
  save();
  if (el.textInput.value) applyText(el.textInput.value);
}

function setTextAlign(align) {
  if (!["left", "center", "right"].includes(align)) return;
  state.textAlign = align;
  document.querySelectorAll(".align-btn").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.align === align)
    );
  });
  save();
  if (el.textInput.value) applyText(el.textInput.value);
}

let layoutFitFrame = null;

function scheduleLayoutFit() {
  if (layoutFitFrame !== null) return;
  layoutFitFrame = requestAnimationFrame(() => {
    layoutFitFrame = null;
    fitPlate();
  });
}

function init() {
  load();
  const shareLoad = loadSharedDesign();
  const loadedFromLink = shareLoad === true;
  const loadedSharedUndo = shareLoad === false && loadSharedUndoSnapshot();
  buildGrid();
  buildPalette();
  applyColors();
  fitPlate();
  repaintAll();
  updateCounts();
  const contributionMode = state.contributionMode;
  setActive(state.active);
  if (contributionMode) setContributionMode(true);
  else setPaintBucket(false);
  recordHistory();
  setDrawMode(false);
  el.drawMode?.addEventListener("click", () => setDrawMode(!state.drawMode));
  el.paintBucket?.addEventListener("click", () =>
    setPaintBucket(!state.paintBucket)
  );

  el.plateTheme.addEventListener("click", () => {
    const whitePlate = luminance(state.plateColor) < 0.3;
    state.plateColor = whitePlate ? "#ffffff" : "#000000";
    state.logoColor = whitePlate ? "#000000" : "#ffffff";
    applyColors();
    save();
    recordHistory();
  });
  el.shareDesign.addEventListener("click", shareDesign);
  el.clearAll.addEventListener("click", clearAll);
  el.shiftLeft.addEventListener("click", () => shiftColumns(-1));
  el.shiftRight.addEventListener("click", () => shiftColumns(1));
  el.undo.addEventListener("click", undo);
  el.redo.addEventListener("click", redo);
  el.zoomIn.addEventListener("click", () => setZoom(state.zoom + ZOOM_STEP));
  el.zoomOut.addEventListener("click", () => setZoom(state.zoom - ZOOM_STEP));
  el.zoomLabel.addEventListener("click", () => {
    if (el.zoomLabel.classList.contains("is-off")) setZoom(defaultZoom());
  });
  setZoom(state.zoom, false); // initialize label + button disabled states

  // Write-a-word tool (main screen): apply live, debounced as the user types.
  let textDebounce = null;
  el.textInput.addEventListener("input", () => {
    state.textValue = el.textInput.value;
    save();
    clearTimeout(textDebounce);
    textDebounce = setTimeout(() => applyText(el.textInput.value), 300);
  });
  el.textInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(textDebounce);
      applyText(el.textInput.value); // apply immediately on Enter
    }
  });
  document.querySelectorAll(".size-btn").forEach((b) => {
    b.addEventListener("click", () => setTextSize(b.dataset.size));
  });
  setTextSize(state.textSize); // reflect the restored/default size on the buttons
  document.querySelectorAll(".align-btn").forEach((button) => {
    button.addEventListener("click", () => setTextAlign(button.dataset.align));
  });
  setTextAlign(state.textAlign);
  document.querySelectorAll(".shape-btn").forEach((button) => {
    button.addEventListener("click", () => addShape(button.dataset.shape));
  });
  el.textInput.value = state.textValue;
  document.addEventListener("keydown", onKeyDown);
  initThemePicker();
  let mobileZoomMode = isMobileZoomMode();
  let mobileZoomOrientation = zoomOrientation();
  function syncMobileLayout() {
    finishPaintingStroke();
    const nextMobileZoomMode = isMobileZoomMode();
    const nextZoomOrientation = zoomOrientation();
    if (!nextMobileZoomMode) {
      setDrawMode(false);
      if (mobileZoomMode) setZoom(1, false);
    } else if (
      !mobileZoomMode ||
      nextZoomOrientation !== mobileZoomOrientation
    ) {
      setZoom(state.zooms[nextZoomOrientation], false);
    }
    scheduleLayoutFit();
    mobileZoomMode = nextMobileZoomMode;
    mobileZoomOrientation = nextZoomOrientation;
  }
  window.addEventListener("resize", syncMobileLayout);
  window.addEventListener("orientationchange", syncMobileLayout);
  window.matchMedia(MOBILE_ZOOM_QUERY).addEventListener("change", syncMobileLayout);

  // Any click deactivates the arrow-navigation highlight.
  document.addEventListener("click", clearHighlight);
  sharedUndoReady = loadedFromLink || loadedSharedUndo;
}

init();
