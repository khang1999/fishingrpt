# Design principles

The product and frontend sources of truth are [PRODUCT_SPEC.md](PRODUCT_SPEC.md) and [NAVIGATION_SPEC.md](NAVIGATION_SPEC.md). NAVIGATION_SPEC governs the app shell, homepage, search, map and URLs; PRODUCT_SPEC governs everything else. Where anything else in the repository disagrees with them, the specs win.

The homepage is the product. No accounts, fees, marketing hero, generic card grids or arbitrary fishing scores. The one rating, fishing activity, is a transparent four-fish count documented in FISHING_ACTIVITY_METHODOLOGY.md. Use continuous sections, compact typography, meaningful data colors and shared time axes. Prioritize tides, solunar periods, wind in knots with direction, weather and weekly outlook. Preferences and favorites should be local. All forecasts must expose provenance, units, timezone and freshness. Solunar periods are traditional indicators, not guarantees. Never fabricate missing measurements.

## Brand

The logo is a fish over three waves under a crescent, in the logo's navy and teals. Source files and the build script that regenerates them are in `design/brand/` (see its README for variants and sizes). The site draws the logo from `apps/web/components/brand/logo-paths.ts`, which that script generates, so there is one set of shapes for the header, favicon, app icons and social images.

### Palette

Colors are semantic tokens in `apps/web/app/globals.css`; components use roles (`text-accent`, `bg-accent-soft`, `text-brand`), never hex values. `lib/brand/tokens.test.ts` reads the tokens and fails if text or graphic contrast drops below the limits in the right-hand column.

| Role | Light | Dark | Use | Minimum contrast |
|---|---|---|---|---|
| `--brand` | `#043155` (logo navy) | `#e6f2f2` | Wordmark and brand surfaces only, not body text | 4.5:1 |
| `--accent` | `#2f6d73` | `#6fb9bd` | Links, selected states, the "now" marker, focus ring, map markers | 4.5:1 as text on every surface |
| `--accent-soft` | `#e4f0f0` | `#162b2d` | Selected rows and chips | |
| `--tide` | `#2b6a93` | `#6aa9d6` | Tide data only | 3:1 as a graphic |
| `--solunar-major/minor`, `--wind`, `--warning` | unchanged | unchanged | Data and conditions, never decoration | 3:1 |
| `--logo-*` | logo colors | navy and dark teal lightened | The four logo layers | |

The logo's own teals (`#179ba1`, `#3e7c82`) do not reach 4.5:1 on the muted surface, so they appear only in the logo, never as text. The accent is a deeper teal chosen to meet that ratio. Keep tide blue distinct from the teal accent so a data line is never mistaken for an interactive element, and do not use brand teal for a condition (good or bad) on a forecast.

### Using the logo

- Light surfaces: `logo-horizontal.svg` or the mark; dark surfaces: the `-reversed` variants (the navy fish disappears on dark otherwise).
- Below 32 px wide use `icon.svg` (fish and waves on a navy tile), not the full mark.
- In the site, use `BrandMark` and `Wordmark` (`components/brand/Wordmark.tsx`); the lettering is Montserrat 700 and 600, loaded for the wordmark only. In images, the lettering is the traced logo lettering.
- Do not recolor outside the token set, stretch, rotate, or place the full-color logo on a busy or low-contrast background.

