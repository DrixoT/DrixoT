# GitHub profile: the private year, redacted

1. Following drixot.com's diffusion theme, tokens and fonts, replace the workstation banner with an animated denoising hero (`assets/hero.svg`, `assets/hero-narrow.svg`) and the dashboard card with one typeset stats image per width (`assets/profile.svg`, `assets/profile-narrow.svg`), all rendered by `scripts/profile-card.mjs` per DESIGN.md. Embed the fonts from `scripts/fonts/`.
2. Put the hero above the README markers. Have `scripts/refresh-profile.mjs` write all four images and a `<picture>` block (narrow source up to 600 px) between the README markers, and have the daily workflow commit the stats images and README. Keep the last good snapshot when the API fails.
3. Verify with live data and with empty and quiet calendars. Inspect the README in light and dark at 375 and 1280 px, step through the animation frame by frame, and check reduced motion, contrast and alternate text.
