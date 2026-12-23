# Warren

See your browser tabs as a map, each one connected to the tab it was opened from.

![Warren showing tabs as a connected map](store/1-pictures.png)

Warren is a free, open source extension for Brave, Chrome, Edge and other Chromium browsers. It does not work in Safari or Firefox.

## Install

1. Open `brave://extensions` (or `chrome://extensions`).
2. Turn on **Developer mode**, top right.
3. Click **Load unpacked** and choose the `extension` folder.
4. Click the puzzle icon in the toolbar and pin Warren.

Keep the folder where it is. The browser runs the extension from there.

## Use

Click the Warren icon, or press Alt+Shift+M (Option+Shift+M on a Mac), to open the map.

| To | Do this |
|---|---|
| Go to a tab | Click its card |
| Move around | Scroll in any direction, or drag the background |
| Zoom | Pinch, or hold Ctrl or Cmd and scroll |
| See everything | Press 0 |
| Tidy up | Press A, or click Arrange |
| Find a tab | Press /, type, then Enter |
| Move many cards | Hold Shift and drag a box around them, then drag any one of them. Cards stay where you put them until you click Arrange |
| Close many tabs | Hold Shift and drag a box around them, then click Close or press Delete |
| Bring closed tabs back | Click Undo, or press Cmd + Z (Ctrl + Z) on the map. Your browser’s own Cmd + Shift + T (Ctrl + Shift + T) also brings back the whole group, for 30 minutes |
| Select one more, or one less | Shift + click a card |
| Fold a branch | Point at a card and click the fold button (zoom in to see it) |
| Rename a window or change its look | Click its name at the top |

Each browser window has its own map. A tab connects when you open a link in a new tab. Tabs you open with the + button stand alone. A link opened in a new window starts a new tree there.

## Privacy

Everything stays on your computer. Warren sends nothing anywhere and ignores private windows.

- **Browsing history permission:** needed to read tab titles and addresses, and to see which tab opened which.
- **Site access:** only asked for if you turn on previews, because browsers require it for taking pictures of tabs. Turning previews off deletes the pictures and gives the access back.

The full [privacy policy](store/privacy-policy.html) is in this repository.

## Looks

| Quiet and minimal | Paper map |
|---|---|
| ![Quiet and minimal, dark](store/2-quiet-dark.png) | ![Paper map](store/5-paper.png) |

| Night sky | Metro map |
|---|---|
| ![Night sky](store/4-night-sky.png) | ![Metro map](store/3-metro.png) |

## Develop

There is no build step. Edit a file, then click reload on the extensions page.

```
npm install
npm test                                  # the tree and layout rules
npx playwright-core install chromium      # once
npm run test:browser                      # the real extension in a real browser
npm run zip                               # package for the extension stores
node tools/store-shots.mjs                # redraw the store screenshots
python3 tools/fill-in.py                  # build the store form helper from store/LISTING.md
```

- `extension/background.js` listens to the browser; `extension/tracker.js` holds the rules for connecting tabs.
- `extension/map/` is the map page.
- `extension/looks/` has one `.js` and one `.css` file per look. To add a look, copy a pair and list it in `index.js` and `map/map.html`.

## License

MIT. The bundled fonts have their own open licenses, in `extension/fonts`.
