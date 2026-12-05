# GitHub Pages Development

## Preview the site locally

Serve the folder over HTTP instead:

```sh
cd github-pages
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. Alternatively, use the VS Code
[Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)
extension or run `npx serve github-pages`.

## Drawing on a phone

Select **Draw mode** to paint dots by swiping across the grid. A stroke that
starts on a dot in the selected color erases dots instead. Turn Draw mode off
to scroll the plate horizontally. Each stroke can be undone as one action.

## Sharing a design

Select **Share** to open the device share sheet or copy a link. The link stores
the grid and plate theme in versioned query parameters. Opening a valid link
loads that design and removes the parameters from the address bar. Undo restores
the design that was open before the link, including after a reload if you have
not edited the shared design.
If the browser cannot save the backup, the editor keeps the current design.
Check browser storage and reload the link to try again.

## Add text

Type in the **Add text** field to write a word in the selected color. The word
starts one blank column after the rightmost dot already on the plate, so emoji,
shapes, and drawings stay in place. Editing the word replaces only its own
letters. Alignment buttons position the word within the free space after the
existing dots. Letters that do not fit are left off.

## Paint bucket

Turn on **Paint bucket** (next to Undo and Redo), pick a color, then click a
filled dot. Every filled dot connected to it horizontally, vertically, or
diagonally changes to the selected color, whatever its original color.
Clicking an empty spot does nothing. Each fill can be undone as one action.
Select **Contribution greens** in the palette to fill an empty connected area
or recolor a connected filled area with Grass Green, Bambu Green, and Mistletoe
Green. Empty areas connect horizontally and vertically. Filled dots also
connect diagonally. Each spot gets a random green, and undo restores the prior
colors. The selection stays active after a reload; selecting a regular color
or opening a shared design switches it off.
On desktop, use the arrow keys to highlight a cell, then press Enter or Space
to fill its connected group. With a cell highlighted, pressing a palette
shortcut selects that color and fills the group. Use Tab and Shift+Tab to move
between controls. Turning on Draw mode turns the bucket off, and turning on
the bucket turns Draw mode off.

## Themes

Select **Theme** in the header to change the background. Cutting mat with
holiday decorations is the default. Original and Blueprint are also available,
and the plate stays black or white on every background. Use the Holiday
decorations switch to add or remove string lights, snow, and a garland. The
browser remembers the choice between visits when storage is available.

Press <kbd>H</kbd> to move focus to the Theme button. Tab moves between
controls. Undo and redo shortcuts work while the menu is focused. On short
screens, scroll inside the menu to reach all options.

## Run the regression tests

The [Playwright](https://playwright.dev/) suite in [`tests/`](../tests/)
covers the designer on desktop, mobile portrait, and mobile landscape
viewports: placing dots, Draw mode, Paint bucket, undo and redo, mobile zoom
and reset, the one-time zoom hint, the Reset button, the theme menu, sharing
and opening designs, layout fit, and tap target sizes. It needs Node.js 20 or
later.

```sh
npm install
npx playwright install chromium
npm test
```

Playwright starts a local server for `github-pages/` on port 4173. The run
fails if port 4173 is in use, so it never tests another checkout. Use
`npm run test:ui` to debug tests interactively. The
[Playwright tests workflow](../.github/workflows/playwright.yml) runs the
suite on every pull request.

## Mobile zoom

Use the minus and plus buttons to resize the nameplate. Tap the percentage
to return to the default zoom for the current orientation. A hint appears
the first time the zoom changes from its default and is remembered between
visits when browser storage is available. The red Reset button also returns
the zoom to its default and brings the hint back for the next person using a
shared device.

## Legacy example design files

- Example designs live in [`github-pages/inspiration/`](../github-pages/inspiration/)
as one JSON file per design. They are retained for reference; the editor no
longer displays examples or imports and exports design files.
- The `grid` property contains seven 52-character rows:
    - `.` is an empty spot in the grid
    - `r` red,
    - `o` orange
    - `y` yellow
    - `g` green
    - `b` blue
    - `i` pink
    - `p` purple
    - `w` white
    - `n` gray
    - `k` black
- Custom colors are listed in the optional `customColors` array and referenced in order with `1`–`9`.


## Deployment

- The github pages site is automatically deployed if any file changes in the `github-pages` folder are pushed to the `main` branch.