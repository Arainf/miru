# Miru's landing page

A plain website: no build step and nothing to install. It is separate from the app.

- **Look at it:** double-click `start.bat` (needs Node), then open http://localhost:4600.
- **Change words:** `index.html`. **Looks:** `style.css`. **Behaviour:** `main.js`.
- **New model:** run `node tools/sync.mjs`. It copies the model and its code from `../mlbb-hud-reader` into `engine/`. Then update the numbers in the "Miru Focus" section by hand.
- **New app version:** add the new setup file to a new release on GitHub, then change the link, version and size in the "Get Miru" section.

## Online

The page is served by Vercel from the `main` branch: every push updates it. The setup file is in this repository's releases, because it is too big for the page itself. The app's source code is not here.

## What is real

- The match screen is a real capture. The numbers on the stream side are what Miru Focus read on it.
- Miru Focus and the checks run the app's own code.
- All teams, players and matches are invented. The overlay screens were drawn by the app with those teams.
- Heroes and game art belong to Moonton. Ask or replace them before using the page commercially.
