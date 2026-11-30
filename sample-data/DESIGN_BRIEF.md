# Fishing Report: UI/UX Design Brief

> **Superseded by [docs/PRODUCT_SPEC.md](../docs/PRODUCT_SPEC.md).** Do not use this brief for design decisions. It conflicts with the spec, for example by referencing Linear and proposing a 1–5 solunar rating. Kept only for history.

## Product philosophy

Build a professional, information-dense coastal fishing forecast rather than a typical fishing app with gamified scores, social features, or premium tiers.

The interface should behave like a well-designed weather application. Users want to understand current conditions, see when tides change, identify optimal fishing windows, and plan for the upcoming week.

Design for natural discovery through scrolling. All essential information for a single location should be visible in one continuous page without tabs or navigation.

## Visual direction

Use Stripe, Linear, and Plausible as references for data visualization, typography, and visual restraint.

The application should feel like a professional meteorological tool rather than a recreational fishing app.

Use clean typography, tabular numerals, compact components, subtle borders, restrained elevation, and generous section-level spacing.

Avoid oversized hero images, decorative fishing illustrations, gamified "fishing score" badges, card-heavy layouts with uniform sizing, and unnecessary animation.

## Color system

| Role | Light | Dark |
|------|-------|------|
| Canvas | `#FAFAFA` | `#0F1419` |
| Surface | `#FFFFFF` | `#1A1F26` |
| Surface elevated | `#FFFFFF` | `#242B35` |
| Text primary | `#1A1A1A` | `#E8E8E8` |
| Text secondary | `#6B7280` | `#9CA3AF` |
| Text muted | `#9CA3AF` | `#6B7280` |
| Border | `#E5E7EB` | `#2D3748` |
| Accent (tide high) | `#3B82F6` | `#60A5FA` |
| Accent (tide low) | `#10B981` | `#34D399` |
| Accent (solunar major) | `#F59E0B` | `#FBBF24` |
| Accent (solunar minor) | `#FCD34D` | `#FDE68A` |

Fonts: **Inter** (UI and numbers), system sans-serif fallback.

Use tonal variations to establish surface hierarchy. Reserve color for meaningful data: tide direction, solunar intensity, wind warnings.

Light mode is the default. Dark mode must also be fully supported.

## Page architecture

Single continuous page per location. No tabs, no accordions for primary content.

Provide compact global navigation (location search, settings) and a sticky sidebar table of contents.

Clicking a sidebar item should smooth-scroll to the corresponding section. The active item should update automatically as the user scrolls.

The sidebar should be collapsible on smaller screens.

## Section order

1. **Overview** — location, current conditions, next tide, next solunar period
2. **Tides** — continuous tide chart, high/low schedule
3. **Fishing times** — solunar periods with moon phase context
4. **Wind** — direction, speed, gusts, timeline
5. **Weather** — hourly conditions
6. **7-day outlook** — daily forecasts with tide and solunar highlights

Each section should answer a distinct question and have clear internal hierarchy.

---

## Overview

Display location name, region, timezone, and current time.

Show compact inline indicators for:
- Current tide state (rising/falling, next high/low with time)
- Current or next solunar period (if within 2 hours)
- Current wind speed and direction
- Current temperature and conditions

Avoid individually boxed "stat cards" with icons. Use inline text with clear labels.

## Tides

### Continuous tide chart

Primary visualization: 24-48 hour continuous tide curve.

- X-axis: time (hourly marks, synchronized with other charts)
- Y-axis: water level (feet above MLLW)
- Highlight current time with a vertical rule
- Mark high and low points on the curve
- Show dawn/dusk shading for context

### High/low schedule

Compact table or list showing upcoming high and low tides for the next 7 days.

| Date | High | Low | High | Low |
|------|------|-----|------|-----|
| Mon 11/30 | 6:48 AM (2.9 ft) | 12:54 PM (0.1 ft) | 7:12 PM (2.7 ft) | — |

Use tabular numerals. Right-align times and values.

### Data provenance

Display NOAA station name, datum (MLLW), and last-fetched timestamp in small text below the chart.

## Fishing times (Solunar)

### Period visualization

Show major and minor solunar periods on a 24-hour timeline.

- Major periods: 2-hour blocks (moon transit/underfoot)
- Minor periods: 1-hour blocks (moonrise/moonset)
- Color intensity based on moon phase

Align with the tide chart timeline so users can correlate.

### Moon phase

Display current moon phase with:
- Phase name (Waxing Gibbous, Full Moon, etc.)
- Illumination percentage
- Simple moon phase icon

### Context (not prediction)

Include a brief note: "Solunar periods are traditional indicators based on moon position. Actual fishing conditions depend on many factors."

Do not assign numerical "fishing scores" or quality ratings.

## Wind

### Current conditions

Large, prominent display of:
- Wind speed (knots or mph, user preference)
- Wind direction (compass bearing and cardinal)
- Wind gusts if significantly higher than sustained

### Direction visualization

Compass rose or simple directional arrow showing wind direction relative to the coastline.

### Timeline

24-hour wind speed chart with:
- Sustained wind as a line or area
- Gust overlay if available
- Wind direction indicators at regular intervals (small arrows)

### Warnings

Highlight periods with:
- Small craft advisory conditions (>15 knots)
- Gale warnings (>34 knots)

## Weather

### Hourly forecast

Compact 24-hour timeline showing:
- Temperature
- Conditions (icon + short description)
- Precipitation probability if >20%

Align with tide and solunar timelines.

### Current conditions

Temperature, conditions, humidity, barometric pressure (if available).

## 7-day outlook

### Daily cards or rows

For each day:
- Date and day name
- High/low temperature
- Conditions summary
- Number of high/low tides
- Major/minor solunar periods (count or time range)
- Wind summary (avg speed and direction)

### Expandable detail

Clicking a day could expand inline to show hourly breakdown without navigating away.

---

## Layout and information density

Use a flexible 12-column grid for the content area.

Target sidebar width: 180-200px. Compact header height: 48-56px.

Design the initial viewport to show overview + beginning of tide chart without scrolling.

Use full-width layouts for charts. Use compact, left-aligned layouts for text and tables.

Target 24-32px spacing between major sections. Tighter spacing (12-16px) within sections.

Establish hierarchy through typography, alignment, and whitespace—not excessive card containers.

## Interaction

- Smooth scroll navigation from sidebar
- Hover tooltips on chart data points
- Click on chart to see exact values at that time
- Collapsible sidebar for mobile
- Deep links to sections (e.g., `/rudee-inlet#tides`)

Use short, functional animations. Respect `prefers-reduced-motion`.

## Responsive behavior

Desktop-first design that adapts to mobile.

Mobile:
- Collapse sidebar to hamburger or bottom navigation
- Stack sections vertically
- Reduce chart detail (fewer labels, simplified tooltips)
- Full-width charts and content

## Performance

Charts should lazy-render as they approach viewport.

Cache API responses appropriately (tides: days, weather: hours, solunar: days).

Display loading states that reserve layout space to prevent shift.

## Data integrity

### Provenance

Every data section must display:
- Source (NOAA, NWS, calculated)
- Station/location identifier
- Last updated timestamp
- Timezone

### Missing data

If an API fails or returns partial data:
- Show clear empty state with explanation
- Do not show stale data without warning
- Do not fabricate or interpolate missing values

### Units

- Tide heights: feet (US default), meters (optional)
- Wind speed: knots (nautical), mph (optional)
- Temperature: Fahrenheit (US default), Celsius (optional)
- Times: local timezone of the location

---

## Design acceptance criteria

A user should understand current conditions, next tide change, and optimal fishing windows without scrolling past the overview.

All forecast data should be accessible through natural scrolling—no hidden tabs or collapsed sections for primary content.

The sidebar should provide immediate access to any section.

The application should feel like a professional forecast tool, not a gamified fishing app.

No screen should display fabricated scores, unsupported predictions, or data without clear provenance.

The finished experience should feel like a carefully designed meteorological report, not a collection of dashboard widgets.
