// Loaded after script.js. Extends it by wrapping some of its functions.

const MAX_CANVASES = 5;
const MAX_TAGS = 10;
const MAX_NAME = 20; // character limit for tag + canvas names
const TAG_COLORS = [
  "#c97b63",
  "#d9a441",
  "#7fa36a",
  "#6d9bc3",
  "#9a82b8",
  "#c47a9d",
  "#8a8173",
];

const origCreateCard = createCard;
const origCreatePreview = createPreview;
const origSnapshot = getCardSnapshot;
const origSelectCard = selectCard;
const origUpdateAdd = updateAddCardButton;

let tags = [];
let filterTag = null; // null = not filtered, "none" = cards without tags, otherwise a tag id
let multi = new Set();
let keepMulti = false;
let pendingImages = null;
let canvases = [{ name: "Canvas 1", color: TAG_COLORS[6], cards: [] }];
let currentCanvas = 0;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function btn(label, onClick, className) {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

const allCards = () => [
  ...canvas.querySelectorAll(":scope > .card:not(.is-dissolving)"),
];
const cardTags = (card) => (card.dataset.tags || "").split(",").filter(Boolean);
const setCardTags = (card, list) => {
  card.dataset.tags = list.join(",");
  refreshTagUI(card);
};

function makeSwatches(current, onPick) {
  const row = el("div", "tag-swatches");
  for (const color of TAG_COLORS) {
    const s = btn(
      "",
      () => onPick(color),
      "color-swatch" + (color === current ? " is-active" : ""),
    );
    s.style.setProperty("--swatch-color", color);
    row.appendChild(s);
  }
  return row;
}

// --------------------------------------------------
// Welcome + counters
// --------------------------------------------------

function syncWelcome() {
  if (getCardCount() > 0) {
    welcome?.remove();
    welcome = null;
    return;
  }
  if (welcome) return;

  welcome = el("div", "welcome");
  welcome.id = "welcome";
  welcome.innerHTML = `<h2>Your Nook</h2><p>Start by adding something to your Nook.</p>
    <ul class="welcome-tips">${WELCOME_TIPS.map((t) => `<li>${escapeHTML(t)}</li>`).join("")}</ul>`;
  canvas.appendChild(welcome);
}

const cardCount = el("div", "sidebar-count");
document.querySelector(".sidebar-tools").appendChild(cardCount);

updateAddCardButton = function () {
  origUpdateAdd();
  syncWelcome();
  cardCount.textContent = `${getCardCount()}/${MAX_CARDS} cards`;
};

// --------------------------------------------------
// Images (inline, stored as a [[img:id]] line in the Markdown)
// --------------------------------------------------

registerMarkdownExtension({
  name: "image-block",
  block(lines, index) {
    const m = lines[index].trim().match(/^\[\[img:(\w+)\]\]$/);
    return m
      ? {
          html: `<div class="image-block" data-image-id="${m[1]}"></div>`,
          consumed: 1,
        }
      : null;
  },
});

function shrinkImage(url, done) {
  const img = new Image();
  img.onload = () => {
    const w = Math.min(img.width, 600);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = (img.height * w) / img.width;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    done(c.toDataURL("image/webp", 0.9));
  };
  img.src = url;
}

function refreshPreview(card) {
  const preview = card.querySelector(".card-content");
  if (preview) preview.replaceWith(createPreview(card)); // if the editor is open, it renders on close
  keepCardInsideCanvas(card);
}

function setCardImage(card, id, file) {
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () =>
    shrinkImage(reader.result, (url) => {
      card._images[id] = url;
      refreshPreview(card);
    });
  reader.readAsDataURL(file);
}

function pickImage(card, id) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = () => setCardImage(card, id, input.files[0]);
  input.click();
}

function removeImage(card, id) {
  const token = `[[img:${id}]]`;
  card.dataset.markdown = (card.dataset.markdown || "")
    .split("\n")
    .filter((line) => line.trim() !== token)
    .join("\n");
  delete card._images[id];
  refreshPreview(card);
}

function setupImageBlock(card, block) {
  const id = block.dataset.imageId;
  block.dataset.placeholder = "Drop an image here, or click to choose";

  block.appendChild(
    btn(
      "×",
      (e) => {
        e.stopPropagation();
        removeImage(card, id);
      },
      "image-remove",
    ),
  );

  if (card._images[id]) {
    const img = new Image();
    img.draggable = false;
    img.onload = () => keepCardInsideCanvas(card);
    img.src = card._images[id];
    block.prepend(img);
    block.classList.add("has-image");
  }

  for (const type of ["dragenter", "dragover"]) {
    block.addEventListener(type, (e) => {
      e.preventDefault();
      block.classList.add("is-over");
    });
  }
  block.addEventListener("dragleave", () => block.classList.remove("is-over"));
  block.addEventListener("drop", (e) => {
    e.preventDefault();
    block.classList.remove("is-over");
    setCardImage(card, id, e.dataTransfer.files[0]);
  });
  block.addEventListener("click", (e) => {
    if (block.classList.contains("has-image")) return; // clicking a picture edits the card
    e.stopPropagation();
    pickImage(card, id);
  });
}

createPreview = function (card) {
  const preview = origCreatePreview(card);
  if (!card._images) card._images = { ...(pendingImages || {}) };
  for (const block of preview.querySelectorAll(".image-block"))
    setupImageBlock(card, block);
  return preview;
};

// Toolbar tool: inserts an empty image block on the line AFTER the cursor.
EDITOR_TOOLS.splice(
  EDITOR_TOOLS.findIndex((t) => t.id === "horizontal-rule") + 1,
  0,
  {
    id: "image",
    label: "🖼",
    title: "Add image block",
    type: "image",
    primary: true,
  },
);

const origApplyEditorTool = applyEditorTool;
applyEditorTool = function (editor, tool) {
  if (tool.type !== "image") return origApplyEditorTool(editor, tool);

  const card = editor.closest(".card");
  if (!card) return;
  card._images ||= {};

  let id;
  do id = Math.random().toString(36).slice(2, 6);
  while (card._images[id]);

  const value = editor.value;
  let end = value.indexOf("\n", editor.selectionEnd);
  if (end === -1) end = value.length;

  const text = `${value.length ? "\n" : ""}[[img:${id}]]`;
  insertIntoEditor(editor, end, end, text, text.length, text.length);
};

// Stop the browser from opening a file that is dropped outside an image block.
for (const type of ["dragover", "drop"]) {
  window.addEventListener(type, (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes("Files"))
      e.preventDefault();
  });
}

// --------------------------------------------------
// Group actions (apply to every selected card)
// --------------------------------------------------

const groupOf = (card) =>
  multi.has(card) && multi.size > 1 ? [...multi] : [card];

const origSetCardColor = setCardColor;
setCardColor = (card, name) =>
  groupOf(card).forEach((c) => origSetCardColor(c, name));

const origDuplicate = duplicateCard;
duplicateCard = (card) => groupOf(card).forEach((c) => origDuplicate(c));

toggleCardCollapsed = (card) => {
  const collapse = !card.classList.contains("is-collapsed");
  groupOf(card).forEach((c) => setCardCollapsed(c, collapse));
};

// One "cards dissolved" popup for the whole group.
const origDissolve = dissolveCard;
const origToast = showUndoToast;
let dissolveBatch = null;

showUndoToast = (snapshot) =>
  dissolveBatch ? dissolveBatch.push(snapshot) : origToast(snapshot);

dissolveCard = (card) => {
  const group = groupOf(card);
  if (group.length === 1) return origDissolve(card);

  dissolveBatch = [];
  group.forEach((c) => origDissolve(c));
  const snaps = dissolveBatch;
  dissolveBatch = null;

  if (snaps.length) {
    origToast({ group: snaps });
    toastContainer.lastElementChild.querySelector(
      ".toast-message",
    ).textContent = `${snaps.length} cards dissolved`;
  }
};

// --------------------------------------------------
// Card wrapping (tags, images, group drag)
// --------------------------------------------------

getCardSnapshot = (card) => ({
  ...origSnapshot(card),
  tags: cardTags(card),
  images: { ...(card._images || {}) },
  canvasRef: canvases[currentCanvas], // where Undo puts the card back
});

createCard = function (options = {}) {
  // Restoring a group (undo of a multi-dissolve)
  if (options.group) {
    // All or nothing: a partial restore would lose the rest of the group.
    if (getCardCount() + options.group.length > MAX_CARDS) return null;

    let first = null;
    for (const snap of options.group) {
      const restored = createCard(snap);
      first = first || restored;
    }
    return first;
  }

  // Undo after switching canvases: restore the card to the canvas it came from.
  const home = options.canvasRef;
  if (home && home !== canvases[currentCanvas]) {
    if (!canvases.includes(home) || home.cards.length >= MAX_CARDS) return null;
    home.cards.push({ ...options, canvasRef: home });
    return true;
  }

  if (filterTag !== null) clearFilter();

  pendingImages = options.images || {};
  let card;
  try {
    card = origCreateCard(options);
  } finally {
    pendingImages = null;
  }
  if (!card) return card;

  card.dataset.tags = (options.tags || []).join(",");
  buildTagUI(card);
  hookGroupDrag(card);
  return card;
};

function hookGroupDrag(card) {
  const header = card.querySelector(".card-header");
  let start = null;

  header.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || multi.size < 2 || !multi.has(card)) {
      start = null;
      return;
    }
    start = {
      x: parseFloat(card.style.left) || 0,
      y: parseFloat(card.style.top) || 0,
      others: [...multi]
        .filter((c) => c !== card)
        .map((c) => ({
          c,
          x: parseFloat(c.style.left) || 0,
          y: parseFloat(c.style.top) || 0,
        })),
    };
  });

  header.addEventListener("pointermove", () => {
    if (!start) return;
    const dx = (parseFloat(card.style.left) || 0) - start.x;
    const dy = (parseFloat(card.style.top) || 0) - start.y;

    for (const o of start.others) {
      o.c.style.left = `${clamp(o.x + dx, 0, Math.max(0, canvas.clientWidth - o.c.offsetWidth))}px`;
      o.c.style.top = `${clamp(o.y + dy, 0, Math.max(0, canvas.clientHeight - o.c.offsetHeight))}px`;
    }
  });

  const stop = () => (start = null);
  header.addEventListener("pointerup", stop);
  header.addEventListener("pointercancel", stop);
}

// --------------------------------------------------
// Multi-select + box select
// --------------------------------------------------

function paintSelection() {
  for (const c of allCards()) c.classList.toggle("is-selected", multi.has(c));
}

selectCard = function (card) {
  if (!(card && multi.has(card) && multi.size > 1) && !keepMulti) {
    multi = new Set(card ? [card] : []);
  }
  origSelectCard(card);
  if (selectedCard && !multi.has(selectedCard)) {
    origSelectCard([...multi].pop() || null);
  }
  paintSelection();
  renderTags();
};

const hasModifier = (e) => e.shiftKey || e.metaKey || e.ctrlKey;

canvas.addEventListener(
  "pointerdown",
  (e) => {
    const card = e.target.closest(".card");
    if (!card) return;

    // In filtered view, any attempt to interact exits the filter.
    if (filterTag !== null) {
      e.stopPropagation();
      e.preventDefault();
      clearFilter();
      return;
    }

    if (hasModifier(e)) {
      multi.has(card) ? multi.delete(card) : multi.add(card);
      keepMulti = true;
      setTimeout(() => (keepMulti = false));
    }
  },
  true,
);

canvas.addEventListener(
  "contextmenu",
  (e) => {
    if (filterTag !== null && e.target.closest(".card")) {
      e.stopPropagation();
      e.preventDefault();
      clearFilter();
    }
  },
  true,
);

document.addEventListener(
  "keydown",
  (e) => {
    if (filterTag !== null && hoveredCard && e.key.toLowerCase() === "x") {
      e.stopImmediatePropagation();
      clearFilter();
    }
  },
  true,
);

// Close any open tag popovers when clicking elsewhere.
document.addEventListener(
  "pointerdown",
  (e) => {
    for (const w of document.querySelectorAll(".card-tags.is-open")) {
      if (!w.contains(e.target)) w.classList.remove("is-open");
    }
  },
  true,
);

// Box select (capture so we can remember the existing selection before script.js clears it)
workspace.addEventListener(
  "pointerdown",
  (e) => {
    if (e.button !== 0 || filterTag !== null) return;
    if (
      e.target !== canvas &&
      e.target !== canvasShell &&
      e.target !== workspace
    )
      return;
    if (e.target === workspace) {
      const r = workspace.getBoundingClientRect(); // ignore clicks on the scrollbars
      if (
        e.clientX - r.left > workspace.clientWidth ||
        e.clientY - r.top > workspace.clientHeight
      )
        return;
    }

    const pt = (ev) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - r.left) / zoomLevel,
        y: (ev.clientY - r.top) / zoomLevel,
      };
    };

    const s = pt(e);
    const base = hasModifier(e) ? new Set(multi) : new Set();
    const box = el("div", "select-box");
    canvas.appendChild(box);
    workspace.setPointerCapture(e.pointerId);

    // No text highlighting (and no stray typing) while dragging.
    const blockSelect = (ev) => ev.preventDefault();
    document.addEventListener("selectstart", blockSelect);
    document.body.classList.add("no-select");
    document.activeElement?.blur?.();
    window.getSelection()?.removeAllRanges();

    const move = (ev) => {
      const p = pt(ev);
      const x = Math.min(s.x, p.x);
      const y = Math.min(s.y, p.y);
      const w = Math.abs(p.x - s.x);
      const h = Math.abs(p.y - s.y);

      Object.assign(box.style, {
        left: `${x}px`,
        top: `${y}px`,
        width: `${w}px`,
        height: `${h}px`,
      });

      multi = new Set(base);
      for (const c of allCards()) {
        if (
          c.offsetLeft < x + w &&
          c.offsetLeft + c.offsetWidth > x &&
          c.offsetTop < y + h &&
          c.offsetTop + c.offsetHeight > y
        ) {
          multi.add(c);
        }
      }
      paintSelection();
    };

    const up = () => {
      workspace.removeEventListener("pointermove", move);
      workspace.removeEventListener("pointerup", up);
      workspace.removeEventListener("pointercancel", up);
      document.removeEventListener("selectstart", blockSelect);
      document.body.classList.remove("no-select");
      window.getSelection()?.removeAllRanges();
      box.remove();
      keepMulti = true;
      selectCard([...multi].pop() || null);
      keepMulti = false;
      paintSelection();
    };

    workspace.addEventListener("pointermove", move);
    workspace.addEventListener("pointerup", up);
    workspace.addEventListener("pointercancel", up);
  },
  true,
);

// --------------------------------------------------
// Tags + filtering
// --------------------------------------------------

const tagPanel = el("div", "sidebar-tags");
tagPanel.innerHTML = `
  <div class="sidebar-tags-head">
    <span class="sidebar-colors-label">Tags <span class="tag-count"></span></span>
    <button type="button" class="tag-add" title="Add tag" aria-label="Add tag">+</button>
  </div>
  <select class="tag-filter" aria-label="Filter by tag"></select>
  <div class="tag-list"></div>
  <div class="tag-editor" style="display:none"></div>`;
sidebar.insertBefore(tagPanel, colorPicker);

const tagSelect = tagPanel.querySelector(".tag-filter");
const tagList = tagPanel.querySelector(".tag-list");
const tagEditor = tagPanel.querySelector(".tag-editor");

const banner = el("div", "filter-banner");
banner.style.display = "none";
banner.append(
  el("span", "", "Filtered view: editing is paused."),
  btn("Exit filter", () => clearFilter()),
);
document.body.appendChild(banner);

// The tag icon in a card's header: hover or click to see (and remove) the card's tags.
function buildTagUI(card) {
  const wrap = el("div", "card-tags");
  const toggle = btn(
    "",
    () => wrap.classList.toggle("is-open"),
    "card-tag-toggle",
  );
  toggle.title = "Tags";
  toggle.setAttribute("aria-label", "Card tags");
  wrap.append(toggle, el("div", "card-tag-popover"));
  wrap.addEventListener("pointerdown", (e) => e.stopPropagation()); // don't start a card drag

  const header = card.querySelector(".card-header");
  header.insertBefore(wrap, card.querySelector(".card-collapse"));
  refreshTagUI(card);
}

function refreshTagUI(card) {
  const wrap = card.querySelector(".card-tags");
  if (!wrap) return;

  const list = cardTags(card)
    .map((id) => tags.find((t) => t.id === id))
    .filter(Boolean);
  wrap.style.display = list.length ? "" : "none";
  if (!list.length) wrap.classList.remove("is-open");

  wrap
    .querySelector(".card-tag-toggle")
    .replaceChildren(
      el("span", "card-tag-icon", "🏷"),
      el("span", "card-tag-num", String(list.length)),
    );

  const pop = wrap.querySelector(".card-tag-popover");
  pop.replaceChildren();
  for (const tag of list) {
    const row = el("div", "card-tag-item");
    const dot = el("span", "tag-dot");
    dot.style.background = tag.color;
    row.append(
      dot,
      el("span", "tag-name", tag.name),
      btn(
        "×",
        () => {
          setCardTags(
            card,
            cardTags(card).filter((id) => id !== tag.id),
          );
          renderTags();
        },
        "card-tag-remove",
      ),
    );
    pop.appendChild(row);
  }
}

function applyFilter() {
  for (const c of allCards()) {
    const own = cardTags(c);
    const match =
      filterTag === null ||
      (filterTag === "none" ? own.length === 0 : own.includes(filterTag));
    c.style.display = match ? "" : "none";
  }
  canvas.classList.toggle("is-filtered", filterTag !== null);
  banner.style.display = filterTag !== null ? "" : "none";
  tagSelect.value = filterTag ?? "all"; // keep the dropdown in sync
}

function setFilter(value) {
  if (value === "all") return clearFilter();
  filterTag = value; // set first so clearing the selection doesn't reset the dropdown
  clearSelection();
  applyFilter();
}

function clearFilter() {
  filterTag = null;
  applyFilter();
}

function assignTag(id) {
  const cards = multi.size ? [...multi] : selectedCard ? [selectedCard] : [];
  if (!cards.length) return;

  const everyHas = cards.every((c) => cardTags(c).includes(id));
  for (const c of cards) {
    const own = cardTags(c).filter((t) => t !== id);
    setCardTags(c, everyHas ? own : [...own, id]);
  }
  renderTags();
}

function deleteTag(tag) {
  tags = tags.filter((t) => t !== tag);
  for (const c of canvases)
    for (const s of c.cards)
      s.tags = (s.tags || []).filter((id) => id !== tag.id);
  for (const c of allCards())
    setCardTags(
      c,
      cardTags(c).filter((id) => id !== tag.id),
    );
  if (filterTag === tag.id) filterTag = null;
  tagEditor.style.display = "none";
  renderTags();
  applyFilter();
}

function openTagEditor(tag) {
  tagEditor.style.display = "";
  tagEditor.replaceChildren();

  const input = el("input", "tag-name-input");
  input.value = tag.name;
  input.maxLength = MAX_NAME;
  input.addEventListener("input", () => {
    tag.name = input.value.trim() || "Untitled";
    renderTags();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape")
      tagEditor.style.display = "none";
  });

  tagEditor.append(
    input,
    makeSwatches(tag.color, (color) => {
      tag.color = color;
      renderTags();
      openTagEditor(tag);
    }),
    btn("Done", () => (tagEditor.style.display = "none"), "tag-done"),
    btn("Delete tag", () => deleteTag(tag), "tag-delete"),
  );
  input.focus();
  input.select();
}

function renderTags() {
  const selected = multi.size ? [...multi] : selectedCard ? [selectedCard] : [];

  tagList.replaceChildren();
  for (const tag of tags) {
    const row = el("div", "tag-row");
    const pill = btn("", () => assignTag(tag.id), "tag-pill");
    const dot = el("span", "tag-dot");
    dot.style.background = tag.color;
    pill.append(dot, el("span", "tag-name", tag.name));
    pill.title = "Add to / remove from selected cards";
    pill.classList.toggle(
      "is-active",
      selected.length > 0 &&
        selected.every((c) => cardTags(c).includes(tag.id)),
    );
    row.append(
      pill,
      btn("✎", () => openTagEditor(tag), "tag-edit"),
    );
    tagList.appendChild(row);
  }

  tagSelect.replaceChildren();
  for (const [value, label] of [
    ["all", "Show all"],
    ["none", "No tag"],
    ...tags.map((t) => [t.id, t.name]),
  ]) {
    const o = el("option", "", label);
    o.value = value;
    tagSelect.appendChild(o);
  }
  tagSelect.value = filterTag ?? "all";

  tagPanel.querySelector(".tag-add").disabled = tags.length >= MAX_TAGS;
  tagPanel.querySelector(".tag-count").textContent =
    `${tags.length}/${MAX_TAGS}`;
  for (const c of allCards()) refreshTagUI(c);
}

tagPanel.querySelector(".tag-add").addEventListener("click", () => {
  if (tags.length >= MAX_TAGS) return;
  const tag = {
    id: `t${Date.now()}`,
    name: `Tag ${tags.length + 1}`,
    color: TAG_COLORS[tags.length % TAG_COLORS.length],
  };
  tags.push(tag);
  renderTags();
  openTagEditor(tag);
});

tagSelect.addEventListener("change", () => setFilter(tagSelect.value));

// Sidebar actions that would edit cards exit the filter instead.
sidebar.addEventListener(
  "click",
  (e) => {
    if (
      filterTag !== null &&
      e.target.closest(
        "#sidebar-colors-list .color-swatch, #add-card, .tag-pill",
      )
    ) {
      e.stopPropagation();
      clearFilter();
    }
  },
  true,
);

// --------------------------------------------------
// Canvases
// --------------------------------------------------

const canvasPanel = el("div", "sidebar-canvases");
canvasPanel.innerHTML = `
  <div class="sidebar-tags-head">
    <span class="sidebar-colors-label">Canvases <span class="canvas-count"></span></span>
    <button type="button" class="canvas-add" title="Add canvas" aria-label="Add canvas">+</button>
  </div>
  <div class="canvas-list"></div>
  <div class="tag-editor canvas-editor" style="display:none"></div>`;
sidebar.insertBefore(canvasPanel, sidebar.querySelector(".sidebar-tools"));

const canvasEditor = canvasPanel.querySelector(".canvas-editor");

function saveCurrentCanvas() {
  canvases[currentCanvas].cards = allCards().map((c) => getCardSnapshot(c));
}

function renderCanvases() {
  const list = canvasPanel.querySelector(".canvas-list");
  list.replaceChildren();

  canvases.forEach((c, i) => {
    const row = el(
      "div",
      "canvas-tab" + (i === currentCanvas ? " is-active" : ""),
    );
    row.style.setProperty("--tab-color", c.color);

    const name = btn("", () => switchCanvas(i), "canvas-tab-name");
    const dot = el("span", "tag-dot");
    dot.style.background = c.color;
    name.append(dot, el("span", "canvas-tab-label", c.name));
    name.addEventListener("dblclick", () => openCanvasEditor(c));

    row.append(
      name,
      btn("✎", () => openCanvasEditor(c), "canvas-tab-edit"),
    );
    list.appendChild(row);
  });

  canvasPanel.querySelector(".canvas-add").disabled =
    canvases.length >= MAX_CANVASES;
  canvasPanel.querySelector(".canvas-count").textContent =
    `${canvases.length}/${MAX_CANVASES}`;
}

function openCanvasEditor(c, confirming = false) {
  canvasEditor.style.display = "";
  canvasEditor.replaceChildren();

  if (confirming) {
    canvasEditor.append(
      el("span", "tag-editor-note", `Delete "${c.name}" and all its cards?`),
      btn("Delete", () => deleteCanvas(c), "tag-delete"),
      btn("Cancel", () => openCanvasEditor(c), "tag-done"),
    );
    return;
  }

  const input = el("input", "tag-name-input");
  input.value = c.name;
  input.maxLength = MAX_NAME;
  input.addEventListener("input", () => {
    c.name = input.value.trim() || "Untitled";
    renderCanvases();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape")
      canvasEditor.style.display = "none";
  });

  canvasEditor.append(
    input,
    makeSwatches(c.color, (color) => {
      c.color = color;
      renderCanvases();
      openCanvasEditor(c);
    }),
    btn("Done", () => (canvasEditor.style.display = "none"), "tag-done"),
  );
  if (canvases.length > 1)
    canvasEditor.append(
      btn("Delete canvas", () => openCanvasEditor(c, true), "tag-delete"),
    );

  input.focus();
  input.select();
}

function showCanvas(i) {
  clearFilter();
  for (const c of canvas.querySelectorAll(":scope > .card")) c.remove();
  hoveredCard = null;
  multi = new Set();
  clearSelection();
  currentCanvas = i;
  for (const snap of canvases[i].cards) createCard(snap);
  clearSelection();
  updateAddCardButton();
  renderCanvases();
}

function switchCanvas(i) {
  if (i === currentCanvas) return;
  saveCurrentCanvas();
  canvasEditor.style.display = "none";
  showCanvas(i);
}

function deleteCanvas(c) {
  const i = canvases.indexOf(c);
  if (canvases.length < 2 || i === -1) return;
  canvasEditor.style.display = "none";

  if (i === currentCanvas) {
    canvases.splice(i, 1);
    showCanvas(Math.max(0, i - 1));
  } else {
    saveCurrentCanvas();
    canvases.splice(i, 1);
    if (i < currentCanvas) currentCanvas--;
    renderCanvases();
  }
}

canvasPanel.querySelector(".canvas-add").addEventListener("click", () => {
  if (canvases.length >= MAX_CANVASES) return;
  saveCurrentCanvas();
  canvases.push({
    name: `Canvas ${canvases.length + 1}`,
    color: TAG_COLORS[canvases.length % TAG_COLORS.length],
    cards: [],
  });
  canvasEditor.style.display = "none";
  showCanvas(canvases.length - 1);
});

// --------------------------------------------------
// Help menu (content lives in help-content.js)
// --------------------------------------------------

function openHelp() {
  if (document.querySelector(".help-overlay")) return;

  const overlay = el("div", "help-overlay");
  const dialog = el("div", "help-dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "How to use Nook");

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => e.key === "Escape" && close();

  const head = el("div", "help-head");
  head.append(el("h2", "", "How to use Nook"), btn("×", close, "help-close"));

  const body = el("div", "help-body");
  for (const section of HELP_SECTIONS) {
    const s = el("section", "help-section");
    s.append(el("h3", "", section.title));
    const content = el("div", "help-section-body");
    content.innerHTML = renderMarkdown(section.body);
    s.append(content);
    body.append(s);
  }

  dialog.append(head, body);
  overlay.append(dialog);
  overlay.addEventListener(
    "pointerdown",
    (e) => e.target === overlay && close(),
  );
  document.addEventListener("keydown", onKey);
  document.body.appendChild(overlay);
}

document.getElementById("help-button").addEventListener("click", openHelp);

// --------------------------------------------------
// Init
// --------------------------------------------------

renderCanvases();
renderTags();
updateAddCardButton();
