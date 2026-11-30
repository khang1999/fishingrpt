# Design principles

The product and frontend sources of truth are [PRODUCT_SPEC.md](PRODUCT_SPEC.md) and [NAVIGATION_SPEC.md](NAVIGATION_SPEC.md). NAVIGATION_SPEC governs the app shell, homepage, search, map and URLs; PRODUCT_SPEC governs everything else. Where anything else in the repository disagrees with them, the specs win.

The homepage is the product. No accounts, fees, marketing hero, generic card grids or arbitrary fishing scores. Use continuous sections, compact typography, meaningful data colors and shared time axes. Prioritize tides, solunar periods, wind in knots with direction, weather and weekly outlook. Preferences and favorites should be local. All forecasts must expose provenance, units, timezone and freshness. Solunar periods are traditional indicators, not guarantees. Never fabricate missing measurements.
