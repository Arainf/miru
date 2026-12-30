# Miru's landing page

A plain website: nothing to install to look at it or to change its words. It is separate from the app.

- **Look at it:** double-click `start.bat` (needs Node), then open http://localhost:4600.
- **Change words:** `index.html`. **Looks:** `style.css`. **Behaviour:** `main.js`.
- **The moving page:** `board.css`, and `src/` for the 3D board and the scroll. After a change in `src/`, run `npm install` (once) and `npm run build` there; it writes `js/`, which belongs in git too.
- **New model:** run `node tools/sync.mjs`. It copies the model and its code from `../mlbb-hud-reader` into `engine/`. Then update the numbers in the "Miru Focus" section by hand.
- **New app version:** add the new setup file to a new release on GitHub, then change the link, version and size in the "Get Miru" section.

## The board

One 3D billboard of 40 three-sided slats carries the page: Miru's name, the game, the stream, the four match screens and Miru's name again. A slat turns like the ones in a stadium, and the lines are those of the logo.

- `src/board.js` (Three.js) draws it. All slats are one draw call, and it only draws while it is in the window.
- `src/stage.js` (GSAP) ties it to the scroll, and opens headings and pictures in lines.
- `src/islands.jsx` has the three React Bits parts: the tape, the counting numbers and the button that leans to the pointer. Their license is in `js/react-bits-LICENSE.md`: fine to use in a website, not to sell or pass on by themselves.
- Without WebGL 2 the page shows the flat opening with the slanted bar. With "reduce motion" on, nothing moves and none of `js/` is loaded.

## Online

The page is served by Vercel from the `main` branch: every push updates it. The setup file is in this repository's releases, because it is too big for the page itself. The app's source code is not here.

## What is real

- The video at the top is a real recording (18 December 2026). Miru Focus read it 10 times a second, the app's own rules chose what to trust, and the app's own overlay drew the result. `clip.js` holds those reads. Three heroes were not recognised by themselves and were named by hand, as you would in the app. The recording is 16:10, so the two player cards sit a little lower than on a 16:9 stream.
- The match screen under "Point at a number" is a real capture too.
- Miru Focus and the checks run the app's own code.
- All teams, players and matches are invented. The overlay screens were drawn by the app with those teams.
- Heroes and game art belong to Moonton. Ask or replace them before using the page commercially.
