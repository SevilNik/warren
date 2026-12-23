# Chrome Web Store: what to paste where

## Package

Upload `warren-extension.zip` (in the folder above this one).

## Store listing

**Title and summary** come from the package:
Warren: tab map / See your tabs as a map, each connected to the tab it was opened from.

**Description**

```
Warren shows your open tabs as a map. Every tab is connected by a line to the tab it was opened from, so you can see how you got somewhere and find your way back.

HOW IT WORKS
Open links in new tabs as you normally do. Click the Warren icon to see them as a tree. Click any card to go to that tab.

WHAT YOU CAN DO
• Move around freely: scroll in any direction and zoom in or out
• Tidy everything into a neat tree with one click
• Fold a branch into a small stack when you don't need it
• Search your tabs by name
• Drag cards, one or many, wherever you like. They stay there until you tidy up
• Hold Shift and drag a box to move or close many tabs at once
• Close a tab and keep its branch connected, or undo
• Pick from four looks: Quiet and minimal, Paper map, Night sky and Metro map
• Give each window its own map, name and look
• Get your map back when your browser restores your tabs after a restart

PICTURES ARE OPTIONAL
Cards show a tab's icon and title. If you like, turn on small pictures of the tabs you have looked at. Your browser asks for site access only then.

PRIVATE BY DESIGN
To draw the map, Warren saves the titles and addresses of your open tabs, and which tab opened which. This stays on your computer. Nothing is sent anywhere, there are no accounts, no ads and no tracking, and private windows are ignored.

Warren is free and open source under the MIT license.
```

**Category:** Workflow & Planning (or Tools)
**Language:** English
**Store icon:** `store-icon-128.png`
**Screenshots:** the five numbered images in this folder, in order
**Small promo tile:** `promo-440x280.png`

## Privacy

**Single purpose**

```
Shows the user's open tabs as a visual map, with each tab connected to the tab it was opened from.
```

**Permission justifications**

tabs
```
Reads the title, address and opener of open tabs to draw them on the map, and switches to or closes a tab when the user clicks its card.
```
webNavigation
```
Used only for the onCreatedNavigationTarget event, which says which tab a new tab was opened from. This is what connects the cards.
```
storage
```
Saves the map (tab titles, addresses, connections and card positions) and the user's settings on their device.
```
unlimitedStorage
```
Optional tab pictures can go over the normal storage limit when many tabs are open. They are stored only on the user's device.
```
sessions
```
Powers the Undo button, which reopens a tab the user has just closed from the map.
```
favicon
```
Shows each site's icon on its card, using the browser's own stored icons.
```
Host permission (optional, all sites)
```
Optional and off by default. Requested only when the user turns on "Show previews". The browser requires it to take a picture of the visible tab with captureVisibleTab. Warren never injects code into pages. Turning previews off removes the permission and deletes the pictures.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick **Web history** (tab titles and addresses) and **Website content** (optional pictures). Google asks for this even though the data never leaves the device. Leave the others empty, then tick the statements that you don't sell or misuse data. All of them are true for Warren.

**Privacy policy:** the public link to the privacy policy page.

## Test instructions (if shown)

```
No account needed. Open any page, then open two or three of its links in new tabs (Ctrl or Cmd + click). Click the Warren icon to see the tabs connected on the map.
```
