const MAX_CANVASES = 5;
const MAX_TAGS = 10;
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
const origSnapshot = getCardSnapshot;
const origSelectCard = selectCard;
const origUpdateAdd = updateAddCardButton;

let tags = [];
let filterTag = null; // null = not filtered, "none" = cards without a tag, otherwise a tag id
let multi = new Set();
let keepMulti = false;
let canvases = [{ name: "Canvas 1", cards: [] }];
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

// --------------------------------------------------
// Welcome (comes back when a canvas is empty)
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

updateAddCardButton = function () {
  origUpdateAdd();
  syncWelcome();
};

// --------------------------------------------------
// Images
// --------------------------------------------------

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

function addImageBlock(card, src = null) {
  const holder = card.querySelector(".card-images");
  const block = el("div", "image-block");
  block.dataset.placeholder = "Drop an image here, or click to choose";

  const remove = btn(
    "×",
    (e) => {
      e.stopPropagation();
      block.remove();
      keepCardInsideCanvas(card);
    },
    "image-remove",
  );
  block.appendChild(remove);

  const show = (url) => {
    block.querySelector("img")?.remove();
    const img = new Image();
    img.draggable = false;
    img.onload = () => keepCardInsideCanvas(card);
    img.src = url;
    block.prepend(img);
    block.classList.add("has-image");
  };

  const load = (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => shrinkImage(reader.result, show);
    reader.readAsDataURL(file);
  };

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
    load(e.dataTransfer.files[0]);
  });
  block.addEventListener("click", () => {
    if (block.classList.contains("has-image")) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => load(input.files[0]);
    input.click();
  });

  holder.appendChild(block);
  if (src) show(src);
  keepCardInsideCanvas(card);
}

cardMenuActions.splice(1, 0, {
  id: "image",
  label: "Add image block",
  run: (card) => addImageBlock(card),
});

document.getElementById("add-image").addEventListener("click", () => {
  const target = selectedCard || [...multi][0];
  if (target && !target.classList.contains("is-collapsed"))
    addImageBlock(target);
});

// --------------------------------------------------
// Card wrapping (tags, images, group drag)
// --------------------------------------------------

getCardSnapshot = function (card) {
  return {
    ...origSnapshot(card),
    tag: card.dataset.tag || "",
    images: [...card.querySelectorAll(".image-block")].map(
      (b) => b.querySelector("img")?.src || null,
    ),
  };
};

createCard = function (options = {}) {
  if (filterTag !== null) clearFilter();

  const card = origCreateCard(options);
  if (!card) return card;

  card.dataset.tag = options.tag || "";

  card.querySelector(".card-body").prepend(el("div", "card-images"));
  for (const src of options.images || []) addImageBlock(card, src);

  const chip = el("span", "card-tag-chip");
  card
    .querySelector(".card-header")
    .insertBefore(chip, card.querySelector(".card-collapse"));
  refreshChip(card);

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

// Box select (capture so we can remember the existing selection before script.js clears it)
workspace.addEventListener(
  "pointerdown",
  (e) => {
    if (e.button !== 0 || e.target !== canvas || filterTag !== null) return;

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
      box.remove();
      keepMulti = true;
      origSelectCard([...multi].pop() || null);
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
    <span class="sidebar-colors-label">Tags</span>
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

function refreshChip(card) {
  const chip = card.querySelector(".card-tag-chip");
  const tag = tags.find((t) => t.id === card.dataset.tag);
  chip.replaceChildren();
  chip.style.display = tag ? "" : "none";
  if (!tag) return;
  const dot = el("span", "tag-dot");
  dot.style.background = tag.color;
  chip.append(dot, el("span", "tag-name", tag.name));
}

function applyFilter() {
  for (const c of allCards()) {
    const match =
      filterTag === null ||
      (filterTag === "none" ? !c.dataset.tag : c.dataset.tag === filterTag);
    c.style.display = match ? "" : "none";
  }
  canvas.classList.toggle("is-filtered", filterTag !== null);
  banner.style.display = filterTag !== null ? "" : "none";
}

function setFilter(value) {
  if (value === "all") return clearFilter();
  clearSelection();
  filterTag = value;
  applyFilter();
}

function clearFilter() {
  filterTag = null;
  tagSelect.value = "all";
  applyFilter();
}

function assignTag(id) {
  const cards = multi.size ? [...multi] : selectedCard ? [selectedCard] : [];
  if (!cards.length) return;
  const all = cards.every((c) => c.dataset.tag === id);
  for (const c of cards) {
    c.dataset.tag = all ? "" : id;
    refreshChip(c);
  }
  renderTags();
}

function deleteTag(tag) {
  tags = tags.filter((t) => t !== tag);
  for (const c of canvases)
    for (const s of c.cards) if (s.tag === tag.id) s.tag = "";
  for (const c of allCards()) if (c.dataset.tag === tag.id) c.dataset.tag = "";
  if (filterTag === tag.id) clearFilter();
  tagEditor.style.display = "none";
  renderTags();
}

function openTagEditor(tag) {
  tagEditor.style.display = "";
  tagEditor.replaceChildren();

  const input = el("input", "tag-name-input");
  input.value = tag.name;
  input.maxLength = 20;
  input.addEventListener("input", () => {
    tag.name = input.value.trim() || "Untitled";
    renderTags();
  });

  const swatches = el("div", "tag-swatches");
  for (const color of TAG_COLORS) {
    const s = btn(
      "",
      () => {
        tag.color = color;
        renderTags();
        openTagEditor(tag);
      },
      "color-swatch" + (color === tag.color ? " is-active" : ""),
    );
    s.style.setProperty("--swatch-color", color);
    swatches.appendChild(s);
  }

  tagEditor.append(
    input,
    swatches,
    btn("Done", () => (tagEditor.style.display = "none"), "tag-done"),
    btn("Delete", () => deleteTag(tag), "tag-delete"),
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
    pill.title = "Assign to selected cards";
    pill.classList.toggle(
      "is-active",
      selected.length > 0 && selected.every((c) => c.dataset.tag === tag.id),
    );
    row.append(
      pill,
      btn("✎", () => openTagEditor(tag), "tag-edit"),
    );
    tagList.appendChild(row);
  }

  tagSelect.replaceChildren();
  const options = [
    ["all", "Show all"],
    ["none", "No tag"],
    ...tags.map((t) => [t.id, t.name]),
  ];
  for (const [value, label] of options) {
    const o = el("option", "", label);
    o.value = value;
    tagSelect.appendChild(o);
  }
  tagSelect.value = filterTag ?? "all";

  tagPanel.querySelector(".tag-add").disabled = tags.length >= MAX_TAGS;
  for (const c of allCards()) refreshChip(c);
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

// Re-render pills when the selection changes.
const baseSelect = selectCard;
selectCard = function (card) {
  baseSelect(card);
  renderTags();
};

// Sidebar actions that would edit cards exit the filter instead.
sidebar.addEventListener(
  "click",
  (e) => {
    if (
      filterTag !== null &&
      e.target.closest(
        ".color-swatch:not(.tag-swatches .color-swatch), #add-card, #add-image, .tag-pill",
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
    <span class="sidebar-colors-label">Canvases</span>
    <button type="button" class="canvas-add" title="Add canvas" aria-label="Add canvas">+</button>
  </div>
  <div class="canvas-list"></div>`;
sidebar.insertBefore(canvasPanel, sidebar.querySelector(".sidebar-tools"));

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
    const name = btn(c.name, () => switchCanvas(i), "canvas-tab-name");
    name.addEventListener("dblclick", () => {
      const next = prompt("Rename canvas", c.name);
      if (next && next.trim()) {
        c.name = next.trim().slice(0, 24);
        renderCanvases();
      }
    });
    row.appendChild(name);
    if (canvases.length > 1) {
      row.appendChild(btn("×", () => deleteCanvas(i), "canvas-tab-delete"));
    }
    list.appendChild(row);
  });

  canvasPanel.querySelector(".canvas-add").disabled =
    canvases.length >= MAX_CANVASES;
}

function showCanvas(i) {
  clearFilter();
  for (const c of canvas.querySelectorAll(":scope > .card")) c.remove();
  hoveredCard = null;
  multi = new Set();
  clearSelection();
  toastContainer.replaceChildren();
  currentCanvas = i;
  for (const snap of canvases[i].cards) createCard(snap);
  clearSelection();
  updateAddCardButton();
  renderCanvases();
}

function switchCanvas(i) {
  if (i === currentCanvas) return;
  saveCurrentCanvas();
  showCanvas(i);
}

function deleteCanvas(i) {
  if (
    canvases.length < 2 ||
    !confirm(`Delete "${canvases[i].name}" and its cards?`)
  )
    return;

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
  canvases.push({ name: `Canvas ${canvases.length + 1}`, cards: [] });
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
