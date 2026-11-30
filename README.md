# Nook

Nook is meant to be a space where you can organize your thoughts. It has a canvas where you can drop cards, arrange them how you want, and write in Markdown, with a few extra features like callouts, images, tags, and multiple canvases to help keep things organized.

Built for the Hack Club YSWS: Hideout

_Note: This was created using the assistance of AI_

**This website is still in progress**

_Saving will be added soon_

_This website may not work well on mobile_

You can find the demo here: https://starcoder369.github.io/Nook/

## Getting started

Click **+ New card** in the sidebar to add a card. Click the title to rename it, and you can click the text to start writing. Click outside the card to see the formatted version.

Cards are limited to 200 characters of text and 40 characters in the title. This helps keep things more focused, and also keeps the canvas more organized. You can have up to 30 cards on one canvas, with up to five separate canvases.

## Moving around

- You can drag a card around by holding on the edges or the top left corner.
- You can scroll to pan
- Hold Ctrl (or Cmd on Mac) and scroll to zoom, or use the + and − buttons in the sidebar. Reset makes it go back to default (100%)
- Click the arrow on the header to collapse a card, or right click then click collapse.

## Selecting multiple cards

You can select multiple cards by holding Shift, Ctrl, or Cmd and clicking a card. You can also drag on empty space to draw a box that selects everything it touches. When multiple cards are selected, moving one of them moves the whole group, and actions like changing the color, tag, or dissolving happens to all of the cards.

## Colors

You can select a card then pick a color from the sidebar. The color is only for the card's background, and it makes it easy to group cards visually

## Tags

You can create up to 10 cards, which help you sort things by topic. Click **+** next to Tags, give the tag a name, and pick a color. Select one or more cards and click a tag to add it. Click the tag again to remove it from the selection.

A card can have as many tags as you want. When it has any, a small tag icon with a count will show up in its header. You can hover over it or click it to see the list, and use the 'x' next to a tag to remove it from that card.

To find cards by tag, you can use the dropdown under the Tags heading. You can show only the cards with a certain tag, or only the cards that have no tags. When you are in this filtered view, you can still pan and zoom, but you can't edit anything. Trying to edit a card, or clicking Exit filter, returns you to the normal view where you can edit stuff.

Double-click a tag, or click its edit icon to rename it, change its color, or delete it. Deleting a tag removes it from every card that has it.

## Canvases

You can have up to five canvases, and each one can hold its own set of 30 cards. Use the Canvases list in the sidebar to switch between them. Each canvas can have its own color, which shows on its button in the list, so you can tell them apart more easily. Double-click a canvas, or click its edit icon, to rename it, change its color, or delete it. Changing a color of a canvas only changes it on the button, not the actual canvas itself.

## Images

Click the 🖼 button in the card's toolbar while you're editing. An empty image block will appear on the line after your cursor. You can drag an image file onto the block, or click it to choose a file to add. The image keeps the card's width, and its height uses the picture. Images are scaled down to a maximum of 600 pixels wide.

Each image is stored in the card's text as a short line, like `[[img:ab12]]`. If you move that line, the image will move with it. To remove an image, click the 'x' in its corner.

## Markdown

Cards support the usual Markdown. You can use bold, italics, strikethrough, headings, bulleted/numbered lists, checklists, links, inline code, code blocks, quotes, and horizontal lines.

You don't have to type the syntax yourself. While you're editing a card, the toolbar at the bottom has buttons for the most common formatting, and a **...** button for the rest of the formatting tools.

Formatting is applied when you click out of a card. While you're editing, you see the plain text.

## Custom callouts

Nook has eight custom callouts: Warning, Error, Tip, Success, Info, Reminder, Notification, and Personal. To create one, start a line with `::: ` followed by the name of the callout. Write the text on the next lines, and end the block with `:::` on its own line. For example:

```
::: warning
This is a warnign!!!
:::
```

You can also insert a callout from the **...** menu in the toolbar. Inside a callout(and most other formatting blocks), only simple formatting like bold and italics works. Headings and lists don't, so it's best to keep callouts short.

## Help

The **?** button in the sidebar opens a guide to everything in Nook.

## Running Nook

To run Nook, download or clone this repository and open `index.html` in a browser. Keep all the files in the same folder so it works.

## Files

- `index.html`: The main page structure
- `style.css`: The main styles
- `script.js`: Cards, dragging, zooming, Markdown rendering, and the editor
- `extras.js`: Canvases, tags, images, multi-select, and the help menu
- `extras.css`: Layout for the extra features
- `help-content.js`: The welcome text and help guide

## Limitations

Nook doesn't save anything yet. Reloading the page clears your canvases. Saving will be implemented soon!

Most formatting also doesn't work inside other formatting to keep things simple and make it easier for you to edit when typing in a card.
