// Edit this file to change the welcome tips and the help menu.
// Each help section's `body` is Markdown (the same Markdown cards support).

const WELCOME_TIPS = [
  "Click “+ New card” to add a card. Click a card’s text to edit it.",
  "Drag a card by its header to move it. Scroll to pan around.",
  "Ctrl/Cmd + scroll, or the +/− buttons, to zoom.",
  "Drag on empty space to select several cards. Shift/Cmd/Ctrl + click adds to a selection.",
  "Click the ? in the sidebar for the full guide.",
];

const HELP_SECTIONS = [
  {
    title: "Cards",
    body: `- Click **+ New card** to add one (up to 30 per canvas).
- Click the title or text to edit. Press **Esc** to finish.
- Cards support Markdown: **bold**, *italic*, lists, checklists, links, code and callouts. Use the toolbar under the text.
- Drag the header to move a card. Use ▾ to collapse it.
- Right-click a card to duplicate, collapse, or dissolve it. These apply to every selected card.
- Hover a card and press **X** to dissolve it. Use **Undo** in the popup to bring it back.`,
  },
  {
    title: "Images",
    body: `- While editing a card, click the 🖼 button in the toolbar. An empty image block is added on the line **after** your cursor.
- Drag an image file onto the empty block, or click the block to choose one.
- Images keep the card width and the height follows the picture.
- Click the × on an image to remove it. Click an image to keep editing the card.
- Image blocks appear in the text as a line like \`[[img:ab12]]\`. Moving that line moves the image.`,
  },
  {
    title: "Moving around and zooming",
    body: `- Scroll (or drag the scrollbars) to pan the canvas.
- **Ctrl/Cmd + scroll** zooms in and out. The +/− buttons and **Reset** are in the sidebar.`,
  },
  {
    title: "Selecting several cards",
    body: `- **Shift, Cmd or Ctrl + click** a card to add or remove it from the selection.
- **Drag on empty space** to draw a selection box. Holding Shift/Cmd/Ctrl adds to the current selection.
- Drag any selected card's header to move the whole group.
- Click empty space to deselect.`,
  },
  {
    title: "Canvases",
    body: `- Use the **Canvases** list in the sidebar. Click **+** to add one (up to 5, each with its own 30 cards).
- Click a canvas to switch to it.
- Double-click a canvas, or click its ✎, to rename it, change its color, or delete it.`,
  },
  {
    title: "Colors",
    body: `- Select one or more cards, then pick a color under **Card color** in the sidebar.`,
  },
  {
    title: "Tags and filtering",
    body: `- Click **+** next to *Tags* to make a tag (up to 10). Name it and pick a color.
- Select one or more cards and click a tag to add it. Click it again to remove it. Cards can have several tags.
- A card with tags shows a small 🏷 button in its header. Hover or click it to see the tags and remove them.
- Use the ✎ button on a tag to rename, recolor or delete it.
- Use the dropdown to show only cards with a tag, or cards with no tag.
- In a filtered view you can pan and zoom, but not edit. Trying to edit exits the filter.`,
  },
];
