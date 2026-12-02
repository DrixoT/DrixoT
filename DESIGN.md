---
name: DrixoT GitHub profile
description: An animated hero that denoises the DrixoT wordmark out of pixel noise, then one typeset, live stats image. Visual language taken from drixot.com.
---

# DrixoT GitHub profile

## Idea

The profile borrows drixot.com's diffusion theme. The hero is a reverse diffusion process: a field of pixel noise resolves into the DrixoT wordmark while a timestep counts from T=1000 down to T=0. Below it, the stats image leads with the private work: the private contribution count, the last days as a redacted log (real dates and counts, content blacked out), and every day of the year as one plotted line, labelled in plain sentences. No photos, no glows, no dashboard tiles.

## Color

drixot.com tokens, used as is:

- `bg #0E0D0C`, `surface #161513`, `line #2B2824`, `line-strong #3E3A34`.
- `ink #F3EFE8` for text, `muted #9E978D` for secondary text. Dimmed ink uses at least 50% opacity.
- `ember #E8763C`: labels, redaction bars, the plotted line, key numbers and the noise. `ember-hi #F2874E`: only for "now" (the caret on today's row and the end point of the line).

## Type

drixot.com fonts, embedded in the SVG from `scripts/fonts/` (SIL Open Font License; licences alongside).

- Instrument Serif 400: the wordmark and the private count.
- Geist 400: the hero subtitle and the sentence under the count.
- Geist Mono 400: labels, dates, counts and chart notes. Section labels follow the site: ember, uppercase, prefixed with `//` (for example `// LAST 11 DAYS / CONTENTS REDACTED`). Data and notes stay in sentence case. No em dashes.

## Composition

- `assets/hero.svg` (1200 wide) and `assets/hero-narrow.svg` (600 wide): the timestep tag, the full-width wordmark, and a site-style subtitle box with an ember left rule ("Building Meaningful Apps" over "AI developer focused on intelligent, real-world systems."). The noise is seeded, so the image never changes between refreshes.
- `assets/profile.svg` (1200 wide) for desktop, with the count, sentence and streak line on the left and the redacted log on the right. The streak line sits on the log's last row. The year line spans the full width below.
- `assets/profile-narrow.svg` (600 wide) for screens up to 600 px. It stacks the same blocks: count, sentence, streaks on two lines, an 8-day log and the year line, with every other month labelled.
- Year notes are generated from the data: the busiest day ("Aug 21. 293 in one day.") and the longest run of whole quiet months under a tenth of the busiest month ("Eight quiet months."). A note is left out when the data doesn't support it.
- Under the images, one native Markdown line holds the public repository count and the latest public repository as a link. GitHub's own contribution graph and pinned repos follow, so the images don't repeat them.
- Uses the published anonymous private contribution total and the public contribution calendar only.

## Motion

- Hero, about 3 seconds: noise pixels drop out step by step while signal pixels fill in the letters, the tag counts T=1000 to T=0000 and flips from DENOISING to DENOISED, then the subtitle box rises in. Afterwards a few ember pixels of residual noise flicker just above and below the name.
- Stats image, about 4.5 seconds: the private count rolls up from blank, digit by digit; the log rows appear in turn, each blacked out by quick marker swipes; a pen draws the year left to right, and each note appears as the pen reaches it. Afterwards a caret blinks on today's row and a ripple leaves the line's end point.
- Easing follows the site (`cubic-bezier(.22,1,.36,1)`).
- Every animated element rests in its finished state, so reduced motion shows the complete images.
- The alt text states the private and total counts, recent activity, streaks and the busiest day.
