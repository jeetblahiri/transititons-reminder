# Transit Lab

Transit Lab is a static, privacy-preserving reminder system for upcoming planetary geometry. It separates three things that are often blurred together:

1. **Astronomical measurements** — apparent planetary positions, longitude speed, angular separation, and eclipse geometry.
2. **Astrological conventions** — tropical signs, retrograde labels, “hard” aspects, and chosen orbs.
3. **Personal prompts** — optional reminders to pause, reread, journal, or defer an avoidable snap decision.

The interface makes no claim that planetary positions cause changes in mood, cognition, luck, or life events.

## Features

- Calculates the next 365 days at runtime rather than relying on a dated event list.
- Animated geocentric tropical-zodiac and heliocentric Solar System views.
- Stations for every planet from Mercury through Pluto; solar and lunar eclipses; selected 0°/90°/180° aspects; and slow-planet sign crossings.
- Exact local and UTC times, explicit angular definitions, and visible scaling notes.
- Device-local tracking, optional browser alerts while the page is open, and `.ics` calendar export for dependable reminders.
- Static export and automated GitHub Pages deployment.

## Calculation model

Positions are calculated with [Astronomy Engine](https://github.com/cosinekitty/astronomy), which uses compact VSOP87/NOVAS-derived models and validates its supported calculations against sources including [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html). The library targets accuracy within one arcminute for supported calculations.

Transit Lab defines:

- a station as a zero-crossing of apparent geocentric ecliptic-longitude speed;
- an aspect as an exact 0°, 90°, or 180° separation in geocentric ecliptic longitude;
- a tropical sign crossing as passage across one of twelve equal 30° sectors anchored to the March equinox;
- an eclipse using Astronomy Engine's solar and lunar eclipse searches.

The surrounding reminder windows and aspect orbs are planning conventions, not additional astronomical events.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed in the terminal.

## Build and verify

```bash
npm run build
npm test
```

To produce the static GitHub Pages export:

```bash
npm run build:pages
```

The static files are written to `out/`.

## Publish on GitHub Pages

1. Create a GitHub repository and push this project to its `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **GitHub Actions** as the source.
4. Push to `main`, or run the “Deploy Transit Lab to GitHub Pages” workflow manually.

The workflow automatically handles both project sites (`username.github.io/repository`) and account sites (`username.github.io`).

## Privacy and reminder limitations

Tracked event IDs and lead-time preferences are stored in browser local storage. No birth details, account, analytics, or server database are used. Browser notifications can only fire while the page is open; export events to a calendar for reliable system-level alerts.

## Evidence note

[NASA distinguishes astronomy from astrology](https://spaceplace.nasa.gov/constellations/en/) and notes that astrological claims are not based on scientific evidence. Transit Lab preserves the cultural coordinate conventions while keeping that evidentiary boundary explicit.
