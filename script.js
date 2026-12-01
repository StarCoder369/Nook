const addCardButton = document.getElementById("add-card");
const workspace = document.getElementById("workspace");
const canvas = document.getElementById("canvas");
const sidebar = document.getElementById("sidebar");
const sidebar_footer = document.getElementById("sidebar-footer");
const colorPicker = document.getElementById("sidebar-colors");
const colorPickerList = document.getElementById("sidebar-colors-list");

let welcome = document.getElementById("welcome");
let hoveredCard = null;
let selectedCard = null;
let contextMenu = null;
let toastContainer = null;

let spawnIndex = 0;
let highestZIndex = 0;

const MAX_CARDS = 30;
const MAX_CARD_CHARACTERS = 200;
const MAX_TITLE_CHARACTERS = 40;
const CANVAS_WIDTH = 4800;
const CANVAS_HEIGHT = 3200;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

const UNDO_DURATION = 3000; // how long the "Undo" popup stays (ms)
const MAX_TOASTS = 4; // max undo popups visible at once

// Preset card colors. Add/remove/rename here and the sidebar updates itself.
// Each card gets the class `card-color-<name>` and the CSS variable `--card-color`.
// Each swatch gets `color-swatch-<name>` and the CSS variable `--swatch-color`.
// The FIRST color is the default: new cards start with it and it's pre-selected in the sidebar.
// `value` = card background (--card-color), `border` = card border (--card-border).
const CARD_COLORS = [
  { name: "cream", label: "Default", value: "#fffdf8", border: "#e7e0d5" },
  { name: "rose", label: "Rose", value: "#fbe6e2", border: "#ecc9c3" },
  { name: "honey", label: "Honey", value: "#fcf1cf", border: "#ead9a3" },
  { name: "sage", label: "Sage", value: "#e6f0dc", border: "#c9dbb6" },
  { name: "sky", label: "Sky", value: "#e0edf8", border: "#b9d3e8" },
];

const DEFAULT_COLOR = CARD_COLORS[0].name;

let zoomLevel = 1;
let canvasShell = null;

const spawnOffsets = [
  { x: 0, y: 0 },
  { x: 85, y: -35 },
  { x: -70, y: 45 },
  { x: 145, y: 65 },
  { x: -135, y: -75 },
  { x: 40, y: 125 },
  { x: -35, y: -130 },
  { x: 180, y: -15 },
  { x: -185, y: 95 },
  { x: 105, y: 155 },
  { x: -115, y: -160 },
  { x: 195, y: 130 },
];

// --------------------------------------------------
// General helpers
// --------------------------------------------------

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function flashElement(element) {
  element.classList.add("is-flashing");
  setTimeout(() => element.classList.remove("is-flashing"), 400);
}

function getCardCount() {
  return canvas.querySelectorAll(":scope > .card:not(.is-dissolving)").length;
}

function updateAddCardButton() {
  const full = getCardCount() >= MAX_CARDS;

  addCardButton.disabled = full;
  addCardButton.title = full
    ? `You can have up to ${MAX_CARDS} cards`
    : "Add card";
}

function centerCanvasOnStart() {
  const scaledWidth = canvas.clientWidth * zoomLevel;
  const scaledHeight = canvas.clientHeight * zoomLevel;

  workspace.scrollLeft = Math.max(0, (scaledWidth - workspace.clientWidth) / 2);
  workspace.scrollTop = Math.max(
    0,
    (scaledHeight - workspace.clientHeight) / 2,
  );
}

function setupCanvasZoom() {
  canvasShell = document.createElement("div");
  canvasShell.className = "canvas-zoom-shell";

  canvas.parentNode.insertBefore(canvasShell, canvas);
  canvasShell.appendChild(canvas);

  canvas.style.width = `${CANVAS_WIDTH}px`;
  canvas.style.height = `${CANVAS_HEIGHT}px`;
  canvas.style.transformOrigin = "top left";

  const controls = document.createElement("div");
  controls.className = "canvas-zoom-controls";

  controls.innerHTML = `
    <button type="button" class="zoom-out" aria-label="Zoom out">−</button>
    <span class="zoom-level">100%</span>
    <button type="button" class="zoom-in" aria-label="Zoom in">+</button>
    <button type="button" class="zoom-reset">Reset</button>
  `;

  sidebar.insertBefore(controls, sidebar_footer);

  controls.querySelector(".zoom-out").addEventListener("click", () => {
    setZoom(zoomLevel - ZOOM_STEP);
  });

  controls.querySelector(".zoom-in").addEventListener("click", () => {
    setZoom(zoomLevel + ZOOM_STEP);
  });

  controls.querySelector(".zoom-reset").addEventListener("click", () => {
    setZoom(1);
  });

  workspace.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }

      event.preventDefault();
      setZoom(zoomLevel + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    },
    { passive: false },
  );

  updateZoomLayout();
}

function updateZoomLayout() {
  if (!canvasShell) {
    return;
  }

  canvas.style.transform = `scale(${zoomLevel})`;

  canvasShell.style.width = `${CANVAS_WIDTH * zoomLevel}px`;
  canvasShell.style.height = `${CANVAS_HEIGHT * zoomLevel}px`;

  const label = sidebar.querySelector(".zoom-level");

  if (label) {
    label.textContent = `${Math.round(zoomLevel * 100)}%`;
  }
}

function setZoom(nextZoom) {
  const next = clamp(Math.round(nextZoom * 100) / 100, MIN_ZOOM, MAX_ZOOM);

  if (next === zoomLevel) {
    return;
  }

  const centerX =
    (workspace.scrollLeft + workspace.clientWidth / 2) / zoomLevel;
  const centerY =
    (workspace.scrollTop + workspace.clientHeight / 2) / zoomLevel;

  zoomLevel = next;
  updateZoomLayout();

  workspace.scrollLeft = Math.max(
    0,
    centerX * zoomLevel - workspace.clientWidth / 2,
  );
  workspace.scrollTop = Math.max(
    0,
    centerY * zoomLevel - workspace.clientHeight / 2,
  );
}

function bringCardToFront(card) {
  card.style.zIndex = String(++highestZIndex);
}

function keepCardInsideCanvas(card) {
  const maxX = Math.max(0, canvas.clientWidth - card.offsetWidth);
  const maxY = Math.max(0, canvas.clientHeight - card.offsetHeight);

  const x = clamp(parseFloat(card.style.left) || 0, 0, maxX);
  const y = clamp(parseFloat(card.style.top) || 0, 0, maxY);

  card.style.left = `${x}px`;
  card.style.top = `${y}px`;
}

// --------------------------------------------------
// Card state helpers (used by duplicate + undo)
// --------------------------------------------------

function getCardMarkdown(card) {
  // If the card is being edited, the live text is in the textarea.
  const editor = card.querySelector(".markdown-editor");
  return editor ? editor.value : card.dataset.markdown || "";
}

function getCardSnapshot(card) {
  return {
    title: card.querySelector(".card-title").textContent,
    markdown: getCardMarkdown(card),
    color: card.dataset.color || null,
    collapsed: card.classList.contains("is-collapsed"),
    x: parseFloat(card.style.left) || 0,
    y: parseFloat(card.style.top) || 0,
  };
}

// --------------------------------------------------
// Card selection + color picker
// --------------------------------------------------

function selectCard(card) {
  if (selectedCard === card) {
    return;
  }

  if (selectedCard) {
    selectedCard.classList.remove("is-selected");
  }

  selectedCard = card;

  if (card) {
    card.classList.add("is-selected");
  }

  updateColorPicker();
}

function clearSelection() {
  selectCard(null);
}

function setCardColor(card, name) {
  for (const color of CARD_COLORS) {
    card.classList.remove(`card-color-${color.name}`);
  }

  // Unknown/missing names fall back to the default (first) color.
  const color = CARD_COLORS.find((c) => c.name === name) ?? CARD_COLORS[0];

  card.dataset.color = color.name;
  card.classList.add(`card-color-${color.name}`);
  card.style.setProperty("--card-color", color.value);
  card.style.setProperty("--card-border", color.border);
}

function setupColorPicker() {
  for (const color of CARD_COLORS) {
    const swatch = document.createElement("button");

    swatch.type = "button";
    swatch.className = `color-swatch color-swatch-${color.name}`;
    swatch.dataset.color = color.name;
    swatch.style.setProperty("--swatch-color", color.value);
    swatch.title = color.label;
    swatch.setAttribute("aria-label", `Set card color to ${color.label}`);
    swatch.setAttribute("aria-pressed", "false");

    // Keep focus where it is (so an open editor doesn't close).
    swatch.addEventListener("mousedown", (event) => event.preventDefault());

    swatch.addEventListener("click", () => {
      if (!selectedCard) {
        return;
      }

      setCardColor(selectedCard, color.name);
      updateColorPicker();
    });

    colorPickerList.appendChild(swatch);
  }

  updateColorPicker();
}

function updateColorPicker() {
  const visible = Boolean(selectedCard);
  const current = selectedCard?.dataset.color ?? "";

  colorPicker.classList.toggle("is-visible", visible);
  // Inline display so it hides/shows no matter what your CSS does.
  colorPicker.style.display = visible ? "" : "none";

  for (const swatch of colorPickerList.querySelectorAll(".color-swatch")) {
    const active = swatch.dataset.color === current;

    swatch.classList.toggle("is-active", active);
    swatch.setAttribute("aria-pressed", String(active));
  }
}

// --------------------------------------------------
// Card spawning
// --------------------------------------------------

function getSpawnPosition(card) {
  const cardWidth = card.offsetWidth;
  const cardHeight = card.offsetHeight;

  const offset = spawnOffsets[spawnIndex % spawnOffsets.length];
  spawnIndex++;

  const jitterX = (Math.random() - 0.5) * 30;
  const jitterY = (Math.random() - 0.5) * 30;

  const centerX =
    (workspace.scrollLeft + workspace.clientWidth / 2) / zoomLevel;
  const centerY =
    (workspace.scrollTop + workspace.clientHeight / 2) / zoomLevel;

  const desiredX = centerX - cardWidth / 2 + offset.x + jitterX;
  const desiredY = centerY - cardHeight / 2 + offset.y + jitterY;

  const maxX = Math.max(0, canvas.clientWidth - cardWidth);
  const maxY = Math.max(0, canvas.clientHeight - cardHeight);

  return {
    x: clamp(desiredX, 0, maxX),
    y: clamp(desiredY, 0, maxY),
  };
}

// --------------------------------------------------
// Card dragging
// --------------------------------------------------

function enableCardDragging(card, dragSurface) {
  let dragState = null;

  dragSurface.addEventListener("pointerdown", (event) => {
    if (
      event.button !== 0 ||
      event.target.closest("[contenteditable='true']")
    ) {
      return;
    }

    if (card.classList.contains("is-dissolving")) {
      return;
    }

    dragState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: parseFloat(card.style.left) || 0,
      startTop: parseFloat(card.style.top) || 0,
    };

    bringCardToFront(card);
    card.classList.add("is-dragging");

    dragSurface.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  dragSurface.addEventListener("pointermove", (event) => {
    if (
      !dragState ||
      event.pointerId !== dragState.pointerId ||
      !dragSurface.hasPointerCapture(event.pointerId)
    ) {
      return;
    }

    const deltaX = (event.clientX - dragState.startX) / zoomLevel;
    const deltaY = (event.clientY - dragState.startY) / zoomLevel;

    const maxX = Math.max(0, canvas.clientWidth - card.offsetWidth);
    const maxY = Math.max(0, canvas.clientHeight - card.offsetHeight);

    const newX = clamp(dragState.startLeft + deltaX, 0, maxX);
    const newY = clamp(dragState.startTop + deltaY, 0, maxY);

    card.style.left = `${newX}px`;
    card.style.top = `${newY}px`;
  });

  function stopDragging(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return;
    }

    dragState = null;
    card.classList.remove("is-dragging");
  }

  dragSurface.addEventListener("pointerup", (event) => {
    if (dragSurface.hasPointerCapture(event.pointerId)) {
      dragSurface.releasePointerCapture(event.pointerId);
    }
    stopDragging(event);
  });
  dragSurface.addEventListener("pointercancel", stopDragging);
}

// --------------------------------------------------
// Card collapsing
// --------------------------------------------------

function setCardCollapsed(card, collapsed) {
  const body = card.querySelector(".card-body");
  const button = card.querySelector(".card-collapse");

  if (collapsed) {
    // Close the editor first so the text gets saved.
    card.querySelector(".markdown-editor")?.blur();
  }

  card.classList.toggle("is-collapsed", collapsed);

  // Inline display so collapsing works even before you style it.
  body.style.display = collapsed ? "none" : "";

  button.setAttribute("aria-expanded", String(!collapsed));
  button.title = collapsed ? "Expand card" : "Collapse card";

  keepCardInsideCanvas(card);
}

function toggleCardCollapsed(card) {
  setCardCollapsed(card, !card.classList.contains("is-collapsed"));
}

// --------------------------------------------------
// Card dissolving + undo popups
// --------------------------------------------------

function dissolveCard(card) {
  if (card.classList.contains("is-dissolving")) {
    return;
  }

  const snapshot = getCardSnapshot(card);

  card.classList.add("is-dissolving");

  if (hoveredCard === card) {
    hoveredCard = null;
  }

  if (selectedCard === card) {
    clearSelection();
  }

  updateAddCardButton();

  let removed = false;

  function removeCard() {
    if (removed) {
      return;
    }

    removed = true;
    card.remove();
    updateAddCardButton();
  }

  card.addEventListener("transitionend", (event) => {
    if (event.target === card && event.propertyName === "transform") {
      removeCard();
    }
  });

  setTimeout(removeCard, 300);

  showUndoToast(snapshot);
}

function setupToasts() {
  toastContainer = document.createElement("div");
  toastContainer.className = "toast-container";
  toastContainer.setAttribute("aria-live", "polite");
  document.body.appendChild(toastContainer);
}

function showUndoToast(snapshot) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");

  const message = document.createElement("span");
  message.className = "toast-message";
  message.textContent = "Card dissolved";

  const undoButton = document.createElement("button");
  undoButton.type = "button";
  undoButton.className = "toast-undo";
  undoButton.textContent = "Undo";

  toast.appendChild(message);
  toast.appendChild(undoButton);

  let timer = null;

  function dismiss() {
    clearTimeout(timer);

    if (!toast.isConnected || toast.classList.contains("is-leaving")) {
      return;
    }

    toast.classList.add("is-leaving");
    setTimeout(() => toast.remove(), 200);
  }

  function startTimer() {
    clearTimeout(timer);
    timer = setTimeout(dismiss, UNDO_DURATION);
  }

  toast._dismiss = dismiss;

  // Pause while hovering so it doesn't vanish under the cursor.
  toast.addEventListener("pointerenter", () => clearTimeout(timer));
  toast.addEventListener("pointerleave", startTimer);

  undoButton.addEventListener("click", () => {
    const restored = createCard({ ...snapshot });

    if (restored) {
      clearTimeout(timer);
      toast.remove();
      return;
    }

    message.textContent = "Card limit reached";
    undoButton.disabled = true;
    startTimer();
  });

  toastContainer.appendChild(toast);
  startTimer();

  // Each dissolve gets its own popup, but don't let them pile up forever.
  const active = toastContainer.querySelectorAll(".toast:not(.is-leaving)");

  if (active.length > MAX_TOASTS) {
    active[0]._dismiss();
  }
}

// --------------------------------------------------
// Card duplicating
// --------------------------------------------------

function duplicateCard(card) {
  const snapshot = getCardSnapshot(card);

  return createCard({
    ...snapshot,
    x: snapshot.x + 30,
    y: snapshot.y + 30,
  });
}

// --------------------------------------------------
// Right-click context menu
// --------------------------------------------------

// Add more actions here later. `label` can be a string or a function(card).
const cardMenuActions = [
  {
    id: "duplicate",
    label: "Duplicate",
    disabled: () => getCardCount() >= MAX_CARDS,
    run: (card) => duplicateCard(card),
  },
  {
    id: "collapse",
    label: (card) =>
      card.classList.contains("is-collapsed") ? "Expand" : "Collapse",
    run: (card) => toggleCardCollapsed(card),
  },
  {
    id: "dissolve",
    label: "Dissolve",
    danger: true,
    run: (card) => dissolveCard(card),
  },
];

function closeContextMenu() {
  if (!contextMenu) {
    return;
  }

  contextMenu.remove();
  contextMenu = null;
}

function showCardContextMenu(card, x, y) {
  closeContextMenu();
  selectCard(card);

  const menu = document.createElement("div");
  menu.className = "card-context-menu";
  menu.setAttribute("role", "menu");

  for (const action of cardMenuActions) {
    const item = document.createElement("button");
    const isDisabled = action.disabled ? action.disabled(card) : false;

    item.type = "button";
    item.className = `context-menu-item context-menu-item-${action.id}`;
    item.setAttribute("role", "menuitem");
    item.textContent =
      typeof action.label === "function" ? action.label(card) : action.label;

    if (action.danger) {
      item.classList.add("is-danger");
    }

    if (isDisabled) {
      item.disabled = true;
      item.classList.add("is-disabled");
    }

    item.addEventListener("click", () => {
      closeContextMenu();
      action.run(card);
    });

    menu.appendChild(item);
  }

  menu.addEventListener("contextmenu", (event) => event.preventDefault());

  menu.style.position = "fixed";
  document.body.appendChild(menu);

  // Keep it on screen.
  const left = clamp(x, 8, window.innerWidth - menu.offsetWidth - 8);
  const top = clamp(y, 8, window.innerHeight - menu.offsetHeight - 8);

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  contextMenu = menu;
}

function setupContextMenuDismissal() {
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (contextMenu && !contextMenu.contains(event.target)) {
        closeContextMenu();
      }
    },
    true,
  );

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeContextMenu();
    }
  });

  workspace.addEventListener("scroll", closeContextMenu);
  window.addEventListener("resize", closeContextMenu);
  window.addEventListener("blur", closeContextMenu);
}

// --------------------------------------------------
// Markdown renderer
// --------------------------------------------------

const markdownBlockExtensions = [];
const markdownInlineExtensions = [];

function registerMarkdownExtension(extension) {
  if (typeof extension.block === "function") {
    markdownBlockExtensions.push(extension);
  }

  if (typeof extension.inline === "function") {
    markdownInlineExtensions.push(extension);
  }
}

function escapeHTML(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function createMarkdownContext() {
  const protectedHTML = [];

  return {
    protect(html) {
      const index = protectedHTML.push(html) - 1;
      return `\u0000${index}\u0000`;
    },

    restore(text) {
      return text.replace(/\u0000(\d+)\u0000/g, (match, index) => {
        return protectedHTML[Number(index)] ?? match;
      });
    },
  };
}

function renderInlineMarkdown(source) {
  const context = createMarkdownContext();
  let text = escapeHTML(source);

  for (const extension of markdownInlineExtensions) {
    text = extension.inline(text, context);
  }

  return context.restore(text);
}

function findMarkdownBlock(lines, index) {
  for (const extension of markdownBlockExtensions) {
    const result = extension.block(lines, index, {
      renderInline: renderInlineMarkdown,
      escapeHTML,
    });

    if (result) {
      return result;
    }
  }

  return null;
}

function renderMarkdown(source) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const output = [];

  let index = 0;

  while (index < lines.length) {
    if (lines[index].trim() === "") {
      index++;
      continue;
    }

    const block = findMarkdownBlock(lines, index);

    if (block) {
      output.push(block.html);
      index += block.consumed;
      continue;
    }

    const paragraphLines = [];

    while (
      index < lines.length &&
      lines[index].trim() !== "" &&
      !findMarkdownBlock(lines, index)
    ) {
      paragraphLines.push(lines[index]);
      index++;
    }

    output.push(
      `<p>${paragraphLines.map(renderInlineMarkdown).join("<br>")}</p>`,
    );
  }

  return output.join("\n");
}
// --------------------------------------------------
// Built-in Markdown extensions
// --------------------------------------------------

// Inline code: `code`
registerMarkdownExtension({
  name: "inline-code",

  inline(text, context) {
    return text.replace(/`([^`]+)`/g, (match, code) => {
      return context.protect(`<code>${code}</code>`);
    });
  },
});

// Links: [text](https://example.com)
registerMarkdownExtension({
  name: "links",

  inline(text, context) {
    return text.replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi,
      (match, label, url) => {
        return context.protect(
          `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`,
        );
      },
    );
  },
});

// Bold: **text** or __text__
registerMarkdownExtension({
  name: "bold",

  inline(text, context) {
    return text.replace(/\*\*(.+?)\*\*|__(.+?)__/g, (match, a, b) => {
      return context.protect(`<strong>${a ?? b}</strong>`);
    });
  },
});

// Italics: *text* or _text_
registerMarkdownExtension({
  name: "italics",

  inline(text, context) {
    return text.replace(
      /(?<!\*)\*([^*]+)\*(?!\*)|(?<!_)_([^_]+)_(?!_)/g,
      (match, a, b) => {
        return context.protect(`<em>${a ?? b}</em>`);
      },
    );
  },
});

// Strikethrough: ~~text~~
registerMarkdownExtension({
  name: "strikethrough",

  inline(text, context) {
    return text.replace(/~~(.+?)~~/g, (match, content) => {
      return context.protect(`<del>${content}</del>`);
    });
  },
});

// Headings: # through ######
registerMarkdownExtension({
  name: "headings",

  block(lines, index, context) {
    const match = lines[index].match(/^(#{1,6})\s+(.+)$/);

    if (!match) {
      return null;
    }

    const level = match[1].length;
    const content = context.renderInline(match[2]);

    return {
      html: `<h${level}>${content}</h${level}>`,
      consumed: 1,
    };
  },
});

// Horizontal rules: ---, ***, or ___
registerMarkdownExtension({
  name: "horizontal-rule",

  block(lines, index) {
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(lines[index])) {
      return {
        html: "<hr>",
        consumed: 1,
      };
    }

    return null;
  },
});

// Blockquotes: > quoted text
registerMarkdownExtension({
  name: "blockquote",

  block(lines, index, context) {
    if (!/^\s*>\s?/.test(lines[index])) {
      return null;
    }

    const quoteLines = [];

    while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
      quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
      index++;
    }

    return {
      html: `<blockquote>${quoteLines.map(context.renderInline).join("<br>")}</blockquote>`,
      consumed: quoteLines.length,
    };
  },
});

// Lists: - item or 1. item
registerMarkdownExtension({
  name: "lists",

  block(lines, index, context) {
    const firstMatch = lines[index].match(/^\s*([-*+]|\d+\.)\s+(.+)$/);

    if (!firstMatch) {
      return null;
    }

    const ordered = /^\d+\.$/.test(firstMatch[1]);
    const tag = ordered ? "ol" : "ul";
    const items = [];

    while (index < lines.length) {
      const match = lines[index].match(/^\s*([-*+]|\d+\.)\s+(.+)$/);

      if (!match || /^\d+\.$/.test(match[1]) !== ordered) {
        break;
      }

      let itemText = match[2];
      let checkbox = "";

      const sourceLineIndex = index;
      const taskMatch = itemText.match(/^\[([ xX])\]\s*(.*)$/);

      if (taskMatch) {
        const checked = taskMatch[1].toLowerCase() === "x";

        checkbox = `<input class="markdown-task-checkbox" type="checkbox" data-task-line="${sourceLineIndex}" ${checked ? "checked" : ""}>`;

        itemText = taskMatch[2];
      }

      items.push(`<li>${checkbox}${context.renderInline(itemText)}</li>`);
      index++;
    }

    return {
      html: `<${tag}>${items.join("")}</${tag}>`,
      consumed: items.length,
    };
  },
});

// Fenced code blocks: ``` code ```
registerMarkdownExtension({
  name: "code-blocks",

  block(lines, index) {
    if (!/^```/.test(lines[index])) {
      return null;
    }

    const startIndex = index;
    index++;

    const codeLines = [];

    while (index < lines.length && !/^```/.test(lines[index])) {
      codeLines.push(lines[index]);
      index++;
    }

    if (index < lines.length) {
      index++;
    }

    return {
      html: `<pre><code>${escapeHTML(codeLines.join("\n"))}</code></pre>`,
      consumed: index - startIndex,
    };
  },
});

// --------------------------------------------------
// Custom callout Markdown extensions
// --------------------------------------------------

const calloutTypes = {
  warning: "Warning",
  info: "Info",
  success: "Success",
  error: "Error",
  tip: "Tip",
  reminder: "Reminder",
  notification: "Notification",
  personal: "Personal",
};

function createCalloutExtension(lines, index, context, type) {
  const openingLine = lines[index].trim().toLowerCase();

  if (openingLine !== `::: ${type}`) {
    return null;
  }

  const contentLines = [];
  let closingIndex = -1;

  for (let i = index + 1; i < lines.length; i++) {
    if (lines[i].trim() === ":::") {
      closingIndex = i;
      break;
    }

    contentLines.push(lines[i]);
  }

  if (closingIndex === -1) {
    return null;
  }

  const content = contentLines
    .map((line) => context.renderInline(line))
    .join("<br>");

  return {
    html: `
      <div class="markdown-callout markdown-callout-${type}">
        <div class="markdown-callout-title markdown-callout-title-${type}">
          ${calloutTypes[type]}
        </div>
        <div class="markdown-callout-content-${type}">
          ${content}
        </div>
      </div>
    `,
    consumed: closingIndex - index + 1,
  };
}

function registerCustomMarkdownExtensions() {
  for (const type of Object.keys(calloutTypes)) {
    registerMarkdownExtension({
      name: `${type}-callout`,

      block(lines, index, context) {
        return createCalloutExtension(lines, index, context, type);
      },
    });
  }
}

registerCustomMarkdownExtensions();

// --------------------------------------------------
// Editor toolbar (Markdown helpers)
// --------------------------------------------------

// Tool types:
//   wrap   - puts markers around the selection (or around the cursor)
//   line   - adds/removes a prefix on the selected line(s)
//   insert - inserts text on its own line
//   block  - wraps the selection in a multi-line block
//   link   - inserts [text](url)
// `primary: true` shows the tool on the toolbar, everything else goes in the "..." menu.
const EDITOR_TOOLS = [
  // Shown on the toolbar
  {
    id: "bold",
    label: "B",
    title: "Bold (Ctrl+B)",
    type: "wrap",
    before: "**",
    after: "**",
    primary: true,
  },
  {
    id: "italic",
    label: "I",
    title: "Italic (Ctrl+I)",
    type: "wrap",
    before: "*",
    after: "*",
    primary: true,
  },
  {
    id: "heading",
    label: "H",
    title: "Heading",
    type: "line",
    prefix: "# ",
    detect: /^#{1,6}\s+/,
    primary: true,
  },
  {
    id: "bullet-list",
    label: "•",
    title: "Bulleted list",
    type: "line",
    prefix: "- ",
    detect: /^[-*+]\s+/,
    primary: true,
  },
  {
    id: "task-list",
    label: "☑",
    title: "Checklist",
    type: "line",
    prefix: "- [ ] ",
    detect: /^[-*+]\s+\[[ xX]\]\s+/,
    primary: true,
  },
  {
    id: "horizontal-rule",
    label: "―",
    title: "Horizontal line",
    type: "insert",
    text: "---",
    primary: true,
  },

  // "..." menu: more formatting
  {
    id: "strikethrough",
    label: "Strikethrough",
    title: "Strikethrough",
    type: "wrap",
    before: "~~",
    after: "~~",
    group: "Formatting",
  },
  {
    id: "inline-code",
    label: "Inline code",
    title: "Inline code",
    type: "wrap",
    before: "`",
    after: "`",
    group: "Formatting",
  },
  {
    id: "link",
    label: "Link",
    title: "Link",
    type: "link",
    group: "Formatting",
  },
  {
    id: "heading-2",
    label: "Heading 2",
    title: "Heading 2",
    type: "line",
    prefix: "## ",
    detect: /^#{1,6}\s+/,
    group: "Formatting",
  },
  {
    id: "heading-3",
    label: "Heading 3",
    title: "Heading 3",
    type: "line",
    prefix: "### ",
    detect: /^#{1,6}\s+/,
    group: "Formatting",
  },
  {
    id: "numbered-list",
    label: "Numbered list",
    title: "Numbered list",
    type: "line",
    prefix: (i) => `${i + 1}. `,
    detect: /^\d+\.\s+/,
    group: "Formatting",
  },
  {
    id: "quote",
    label: "Quote",
    title: "Quote",
    type: "line",
    prefix: "> ",
    detect: /^>\s?/,
    group: "Formatting",
  },
  {
    id: "code-block",
    label: "Code block",
    title: "Code block",
    type: "block",
    before: "```\n",
    after: "\n```",
    group: "Formatting",
  },

  // "..." menu: custom callouts (built from calloutTypes above)
  ...Object.entries(calloutTypes).map(([type, name]) => ({
    id: `callout-${type}`,
    label: name,
    title: `${name} callout`,
    type: "block",
    before: `::: ${type}\n`,
    after: "\n:::",
    group: "Callouts",
  })),
];

// Replaces text in the textarea. Uses execCommand when possible so Ctrl+Z still works,
// and respects the card character limit. Returns false if it would go over the limit.
function insertIntoEditor(editor, start, end, text, selStart, selEnd) {
  const newLength = editor.value.length - (end - start) + text.length;

  if (newLength > MAX_CARD_CHARACTERS) {
    const counter = editor
      .closest(".markdown-editor-wrapper")
      ?.querySelector(".markdown-character-count");

    if (counter) {
      flashElement(counter);
    }

    return false;
  }

  editor.focus();
  editor.setSelectionRange(start, end);

  let ok = false;

  try {
    ok = document.execCommand("insertText", false, text);
  } catch (error) {
    ok = false;
  }

  if (!ok) {
    editor.setRangeText(text, start, end, "end");
    editor.dispatchEvent(new Event("input", { bubbles: true }));
  }

  editor.setSelectionRange(start + selStart, start + selEnd);
  return true;
}

function applyEditorTool(editor, tool) {
  const value = editor.value;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const selected = value.slice(start, end);

  switch (tool.type) {
    case "wrap": {
      const { before, after } = tool;
      const single = before.length === 1;

      // Already wrapped? Then remove the markers instead.
      const alreadyWrapped =
        start >= before.length &&
        value.slice(start - before.length, start) === before &&
        value.slice(end, end + after.length) === after &&
        !(single && (value[start - 2] === before || value[end + 1] === after));

      if (alreadyWrapped) {
        insertIntoEditor(
          editor,
          start - before.length,
          end + after.length,
          selected,
          0,
          selected.length,
        );
      } else {
        insertIntoEditor(
          editor,
          start,
          end,
          before + selected + after,
          before.length,
          before.length + selected.length,
        );
      }
      break;
    }

    case "line": {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      let lineEnd = value.indexOf("\n", end);

      if (lineEnd === -1) {
        lineEnd = value.length;
      }

      const lines = value.slice(lineStart, lineEnd).split("\n");
      const prefixFor = (i) =>
        typeof tool.prefix === "function" ? tool.prefix(i) : tool.prefix;

      const allHavePrefix = lines.every((line, i) =>
        line.startsWith(prefixFor(i)),
      );

      const newLines = lines.map((line, i) => {
        if (allHavePrefix) {
          return line.slice(prefixFor(i).length);
        }

        return prefixFor(i) + line.replace(tool.detect, "");
      });

      const newBlock = newLines.join("\n");

      if (start === end) {
        const delta = newLines[0].length - lines[0].length;
        const caret = Math.max(0, start - lineStart + delta);

        insertIntoEditor(editor, lineStart, lineEnd, newBlock, caret, caret);
      } else {
        insertIntoEditor(
          editor,
          lineStart,
          lineEnd,
          newBlock,
          0,
          newBlock.length,
        );
      }
      break;
    }

    case "insert": {
      const lead = end > 0 && value[end - 1] !== "\n" ? "\n" : "";
      const text = `${lead}${tool.text}\n`;

      insertIntoEditor(editor, end, end, text, text.length, text.length);
      break;
    }

    case "block": {
      // Callouts can't be nested: ignore the button inside an open callout.
      if (tool.id.startsWith("callout-")) {
        let inCallout = false;

        for (const line of value.slice(0, start).split("\n")) {
          const text = line.trim().toLowerCase();

          if (text.startsWith("::: ")) inCallout = true;
          else if (text === ":::") inCallout = false;
        }

        if (inCallout) {
          flashElement(editor);
          break;
        }
      }

      const lead = start > 0 && value[start - 1] !== "\n" ? "\n" : "";
      const trail = end < value.length && value[end] !== "\n" ? "\n" : "";
      const text = lead + tool.before + selected + tool.after + trail;
      const innerStart = lead.length + tool.before.length;

      insertIntoEditor(
        editor,
        start,
        end,
        text,
        innerStart,
        innerStart + selected.length,
      );
      break;
    }

    case "link": {
      if (selected) {
        const text = `[${selected}](https://)`;
        const urlStart = selected.length + 3;

        insertIntoEditor(editor, start, end, text, urlStart, urlStart + 8);
      } else {
        insertIntoEditor(editor, start, end, "[](https://)", 1, 1);
      }
      break;
    }
  }
}

function createEditorToolbar(editor) {
  const toolbar = document.createElement("div");
  toolbar.className = "editor-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Formatting");

  const moreMenu = document.createElement("div");
  moreMenu.className = "editor-more-menu";
  moreMenu.style.display = "none";

  const moreButton = document.createElement("button");

  function setMoreOpen(open) {
    moreMenu.classList.toggle("is-open", open);
    moreMenu.style.display = open ? "" : "none";
    moreButton.classList.toggle("is-open", open);
    moreButton.setAttribute("aria-expanded", String(open));
  }

  function makeToolButton(tool, className) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = `${className} editor-tool-${tool.id}`;
    button.textContent = tool.label;
    button.title = tool.title;
    button.setAttribute("aria-label", tool.title);
    button.tabIndex = -1;

    // Don't steal focus from the textarea (that would close the editor).
    button.addEventListener("mousedown", (event) => event.preventDefault());

    button.addEventListener("click", () => {
      applyEditorTool(editor, tool);
      setMoreOpen(false);
    });

    return button;
  }

  for (const tool of EDITOR_TOOLS.filter((t) => t.primary)) {
    toolbar.appendChild(makeToolButton(tool, "editor-tool"));
  }

  moreButton.type = "button";
  moreButton.className = "editor-tool editor-tool-more";
  moreButton.textContent = "…";
  moreButton.title = "More options";
  moreButton.tabIndex = -1;
  moreButton.setAttribute("aria-label", "More formatting options");
  moreButton.setAttribute("aria-expanded", "false");
  moreButton.addEventListener("mousedown", (event) => event.preventDefault());
  moreButton.addEventListener("click", () => {
    setMoreOpen(!moreMenu.classList.contains("is-open"));
  });

  toolbar.appendChild(moreButton);

  let currentGroup = null;

  for (const tool of EDITOR_TOOLS.filter((t) => !t.primary)) {
    if (tool.group !== currentGroup) {
      currentGroup = tool.group;

      const heading = document.createElement("div");
      heading.className = "editor-more-heading";
      heading.textContent = currentGroup;
      moreMenu.appendChild(heading);
    }

    moreMenu.appendChild(makeToolButton(tool, "editor-more-item"));
  }

  toolbar.appendChild(moreMenu);

  return toolbar;
}

// --------------------------------------------------
// Card title (character limit)
// --------------------------------------------------

function placeCaretAtEnd(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);

  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function setupTitleLimit(title) {
  // Single line only.
  title.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      title.blur();
    }
  });

  // Block typing once the limit is reached.
  title.addEventListener("beforeinput", (event) => {
    if (
      event.inputType === "insertParagraph" ||
      event.inputType === "insertLineBreak"
    ) {
      event.preventDefault();
      return;
    }

    if (event.inputType !== "insertText") {
      return;
    }

    const selectedLength = window.getSelection().toString().length;
    const incoming = (event.data ?? "").length;

    if (
      title.textContent.length - selectedLength + incoming >
      MAX_TITLE_CHARACTERS
    ) {
      event.preventDefault();
      flashElement(title);
    }
  });

  // Paste: plain text, single line, trimmed to what fits.
  title.addEventListener("paste", (event) => {
    event.preventDefault();

    const pasted = (event.clipboardData?.getData("text") ?? "").replace(
      /\s*[\r\n]+\s*/g,
      " ",
    );
    const selectedLength = window.getSelection().toString().length;
    const available =
      MAX_TITLE_CHARACTERS - (title.textContent.length - selectedLength);

    if (available <= 0) {
      flashElement(title);
      return;
    }

    document.execCommand("insertText", false, pasted.slice(0, available));
  });

  // Safety net (drag-and-drop text, IME composition, etc.).
  title.addEventListener("input", () => {
    if (title.textContent.length > MAX_TITLE_CHARACTERS) {
      title.textContent = title.textContent.slice(0, MAX_TITLE_CHARACTERS);
      placeCaretAtEnd(title);
      flashElement(title);
    }
  });

  title.addEventListener("blur", () => {
    title.textContent = title.textContent.trim() || "Untitled";
  });
}

// --------------------------------------------------
// Card editing
// --------------------------------------------------

function toggleTaskInMarkdown(card, checkbox) {
  const lineIndex = Number(checkbox.dataset.taskLine);
  const lines = (card.dataset.markdown || "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  if (!Number.isInteger(lineIndex) || !lines[lineIndex]) {
    return;
  }

  lines[lineIndex] = lines[lineIndex].replace(
    /^([\s>*+-]*\d*\.?\s*)\[([ xX])\]/,
    (match, prefix) => `${prefix}[${checkbox.checked ? "x" : " "}]`,
  );

  card.dataset.markdown = lines.join("\n");
}

// Builds the rendered (non-editing) view of a card's Markdown.
function createPreview(card) {
  const preview = document.createElement("div");
  preview.classList.add("card-content");
  preview.setAttribute("data-placeholder", "Write something...");
  preview.innerHTML = renderMarkdown(card.dataset.markdown || "");

  preview.addEventListener("click", (event) => {
    if (event.target.closest(".markdown-task-checkbox")) {
      return;
    }

    beginEditingCard(card, preview);
  });

  preview.addEventListener("change", (event) => {
    const checkbox = event.target.closest(".markdown-task-checkbox");

    if (checkbox) {
      toggleTaskInMarkdown(card, checkbox);
    }
  });

  return preview;
}

function beginEditingCard(card, preview) {
  if (
    card.classList.contains("is-dissolving") ||
    card.classList.contains("is-collapsed") ||
    card.querySelector(".markdown-editor-wrapper")
  ) {
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "markdown-editor-wrapper";

  const editor = document.createElement("textarea");
  editor.classList.add("markdown-editor");
  editor.value = card.dataset.markdown || "";
  editor.maxLength = MAX_CARD_CHARACTERS;
  editor.placeholder = "Write something...";
  editor.setAttribute("aria-label", "Card content in Markdown");

  const counter = document.createElement("div");
  counter.className = "markdown-character-count";
  counter.textContent = `${editor.value.length}/${MAX_CARD_CHARACTERS}`;

  const footer = document.createElement("div");
  footer.className = "markdown-editor-footer";
  footer.appendChild(createEditorToolbar(editor));
  footer.appendChild(counter);

  wrapper.appendChild(editor);
  wrapper.appendChild(footer);
  preview.replaceWith(wrapper);

  function resizeEditor() {
    editor.style.height = "auto";
    editor.style.height = `${Math.max(120, editor.scrollHeight)}px`;
    keepCardInsideCanvas(card);
  }

  function updateCounter() {
    counter.textContent = `${editor.value.length}/${MAX_CARD_CHARACTERS}`;
    counter.classList.toggle(
      "is-limit",
      editor.value.length >= MAX_CARD_CHARACTERS,
    );
  }

  editor.addEventListener("input", () => {
    if (editor.value.length > MAX_CARD_CHARACTERS) {
      const cursor = Math.min(editor.selectionStart, MAX_CARD_CHARACTERS);
      editor.value = editor.value.slice(0, MAX_CARD_CHARACTERS);
      editor.setSelectionRange(cursor, cursor);
    }

    updateCounter();
    resizeEditor();
  });

  editor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      editor.blur();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      const key = event.key.toLowerCase();
      const toolId = key === "b" ? "bold" : key === "i" ? "italic" : null;

      if (toolId) {
        event.preventDefault();
        applyEditorTool(
          editor,
          EDITOR_TOOLS.find((tool) => tool.id === toolId),
        );
      }
    }
  });

  editor.addEventListener("paste", (event) => {
    const pastedText = event.clipboardData?.getData("text") ?? "";
    const selectionLength = editor.selectionEnd - editor.selectionStart;
    const available =
      MAX_CARD_CHARACTERS - (editor.value.length - selectionLength);

    if (pastedText.length > available) {
      event.preventDefault();

      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const acceptedText = pastedText.slice(0, Math.max(0, available));

      editor.setRangeText(acceptedText, start, end, "end");

      updateCounter();
      resizeEditor();
    }
  });

  editor.addEventListener("blur", (event) => {
    if (!wrapper.isConnected) {
      return;
    }

    // Focus moved to something inside the editor (e.g. the toolbar): stay open.
    if (event.relatedTarget && wrapper.contains(event.relatedTarget)) {
      return;
    }

    card.dataset.markdown = editor.value;

    wrapper.replaceWith(createPreview(card));
    keepCardInsideCanvas(card);
  });

  editor.focus();
  resizeEditor();
  updateCounter();
}

// --------------------------------------------------
// Card creation
// --------------------------------------------------

// options (all optional): { title, markdown, color, collapsed, x, y }
// Returns the new card, or null if the card limit has been reached.
function createCard(options = {}) {
  if (getCardCount() >= MAX_CARDS) {
    updateAddCardButton();
    return null;
  }

  if (welcome) {
    welcome.remove();
    welcome = null;
  }

  const {
    title: titleText = "Untitled",
    markdown = "",
    color = DEFAULT_COLOR,
    collapsed = false,
    x = null,
    y = null,
  } = options;

  const card = document.createElement("div");
  card.classList.add("card");
  card.dataset.markdown = markdown;

  const header = document.createElement("div");
  header.classList.add("card-header");

  const dragGrip = document.createElement("span");
  dragGrip.classList.add("drag-grip");
  dragGrip.setAttribute("aria-hidden", "true");

  const title = document.createElement("h3");
  title.classList.add("card-title");
  title.textContent = titleText.slice(0, MAX_TITLE_CHARACTERS) || "Untitled";
  title.contentEditable = "true";
  title.setAttribute("role", "textbox");
  title.setAttribute("aria-label", "Card title");
  title.spellcheck = false;
  setupTitleLimit(title);

  const collapseButton = document.createElement("button");
  collapseButton.type = "button";
  collapseButton.classList.add("card-collapse");
  collapseButton.textContent = "▾";
  collapseButton.setAttribute("aria-label", "Collapse card");
  collapseButton.setAttribute("aria-expanded", "true");
  collapseButton.title = "Collapse card";

  // Don't start a drag when pressing the button.
  collapseButton.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
  });

  collapseButton.addEventListener("click", (event) => {
    event.stopPropagation();
    selectCard(card);
    toggleCardCollapsed(card);
  });

  const deleteButton = document.createElement("button");
  deleteButton.classList.add("card-delete");
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", "Dissolve card");
  deleteButton.title = "Dissolve card (X)";

  deleteButton.addEventListener("pointerdown", (event) => {
    event.stopPropagation();
  });

  deleteButton.addEventListener("click", (event) => {
    event.stopPropagation();
    dissolveCard(card);
  });

  // Everything that collapses lives in the body.
  const body = document.createElement("div");
  body.classList.add("card-body");
  body.appendChild(createPreview(card));

  header.appendChild(dragGrip);
  header.appendChild(title);
  header.appendChild(collapseButton);

  card.appendChild(header);
  card.appendChild(deleteButton);
  card.appendChild(body);

  canvas.appendChild(card);

  const position = x !== null && y !== null ? { x, y } : getSpawnPosition(card);

  card.style.left = `${position.x}px`;
  card.style.top = `${position.y}px`;

  setCardColor(card, color);

  if (collapsed) {
    setCardCollapsed(card, true);
  }

  bringCardToFront(card);
  keepCardInsideCanvas(card);

  enableCardDragging(card, header);

  card.addEventListener("pointerenter", () => {
    hoveredCard = card;
  });

  card.addEventListener("pointerleave", () => {
    if (hoveredCard === card) {
      hoveredCard = null;
    }
  });

  // Anything you do to a card makes it the selected one.
  card.addEventListener("pointerdown", () => {
    bringCardToFront(card);
    selectCard(card);
  });

  card.addEventListener("focusin", () => {
    selectCard(card);
  });

  card.addEventListener("contextmenu", (event) => {
    // Keep the normal browser menu inside text fields (copy/paste, etc.).
    if (event.target.closest("textarea, [contenteditable='true']")) {
      return;
    }

    if (card.classList.contains("is-dissolving")) {
      return;
    }

    event.preventDefault();
    showCardContextMenu(card, event.clientX, event.clientY);
  });

  selectCard(card);
  updateAddCardButton();

  return card;
}

// --------------------------------------------------
// Keyboard shortcuts
// --------------------------------------------------

document.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() !== "x" || !hoveredCard) {
    return;
  }

  const activeElement = document.activeElement;

  if (
    activeElement &&
    (activeElement.isContentEditable ||
      activeElement.tagName === "TEXTAREA" ||
      activeElement.tagName === "INPUT")
  ) {
    return;
  }

  dissolveCard(hoveredCard);
});

// --------------------------------------------------
// App events
// --------------------------------------------------

addCardButton.addEventListener("click", () => createCard());

// Clicking empty canvas space deselects the card.
workspace.addEventListener("pointerdown", (event) => {
  if (event.button === 0 && !event.target.closest(".card")) {
    clearSelection();
  }
});

setupCanvasZoom();
setupColorPicker();
setupToasts();
setupContextMenuDismissal();

workspace.addEventListener("scroll", () => {
  spawnIndex = 0;
});

centerCanvasOnStart();
