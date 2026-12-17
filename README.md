# Grocery list

A small offline checklist page for a grocery list sent from a PC app by QR code.

- The list travels in the part of the link after `#`. Browsers never send that part to a server,
  so the list is never sent to GitHub or anyone else. The page reads it and keeps it in the
  phone's own local storage.
- A big list comes as several codes; scanning them all joins them into one list.
- Tick items as you go, mark items "Not here" to see what other stores charge, and tap an
  item's name to see which dinners use it.
- After the first visit it opens with no signal (a service worker keeps a copy of the page).

## Files

| File | What it is |
|------|------------|
| `index.html` | The page and its styles |
| `list.js` | Reading a code, joining parts, adding up prices (tested in Node) |
| `app.js` | Drawing the list and handling taps |
| `sw.js` | Keeps the page on the phone for offline use |
| `manifest.webmanifest`, `icon.svg` | Lets the page be added to the home screen |

## Changing the page

Raise the version in `CACHE` at the top of `sw.js` whenever any file changes. Phones keep the
old copy until that name changes.
