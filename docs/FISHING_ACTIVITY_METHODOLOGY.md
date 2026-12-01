# Fishing activity and best fishing times: methodology (v1)

Status: **approved and implemented.** Code: `apps/web/lib/activity/engine.ts` (pure, deterministic, no I/O),
tests in `engine.test.ts`. The public description is the "Fishing activity" section of `/data-sources/`. Any
change to this method is a new version (`ACTIVITY_METHOD_VERSION`) and must update this file, that page and the
tests together.

Approved decisions: equal counting of three factors with moon phase as context only; daily rating is the highest
level held for two consecutive hourly ratings; the visitor's tidal-window setting does not affect any rating.

## What the rating is, and is not

- A four-level, **ordinal** rating of how many documented fishing-activity factors line up at a place and
  time: 1/4 Low, 2/4 Moderate, 3/4 High, 4/4 Peak.
- Not a probability, not a catch forecast, not species-specific, and **not scientifically validated** as a
  predictor of catch. The literature supports parts of it for some species and fails to support other
  parts (see Evidence).
- Independent of weather. Wind, waves, rain, lightning, warnings and every other hazard are shown
  separately and never change the rating. A high rating never means conditions are safe.

## Evidence review (what the factors rest on)

| Factor | What the evidence says | How v1 treats it |
| --- | --- | --- |
| Tidal movement | Field studies of nearshore predators (marsh-creek piscivores, seabird/seal/forage-fish systems) find more feeding and higher catch rates in moving water, especially flooding currents; slack water is generally not the high phase. The direction effect is site-specific (creek mouths, channel constrictions) and ebb results are inconsistent. | Factor: tide is moving (rising or falling alike). Direction is not weighted because it cannot be generalised without inlet geometry. |
| Low light (dawn and dusk) | Diel studies show dawn/dusk peaks for many predators, but not for all species or gear, and studies define "dawn/dusk" differently (civil twilight, the hour containing sunrise, hours either side). There is no single standard. | Factor: within one hour of sunrise or sunset, widened to the full civil twilight where twilight is longer. The one hour is a stated convention. |
| Solunar major/minor periods | A century-old tradition (Knight, 1926). Controlled tests are mostly negative: a 361-trip trout study found no relationship between catch and any solunar rating, major peak, minor peak or moon phase, and minor peaks were associated with lower catch. Evidence is weakest of all factors. | Factor: inside a major (moon overhead/underfoot, 2 h) or minor (moonrise/moonset, 1 h) period. Kept because the product is solunar based and users expect it; labelled as traditional. |
| Moon phase | Small, species-specific effects (muskellunge about 5% more catch around new/full moon; snapper about 14% between best and worst lunar point), none found for trout or striped marlin. Confounded with angler effort and with spring tides. | **Not in the score.** Shown as context. A day-wide factor also saturates the hourly rating (tested, below). |
| Overlap of tidal and solunar periods | No study tests the overlap as a synergy. Solunar theory says the periods track tides, but the lunitidal interval differs by place so the coincidence is location-specific. | **No bonus for overlap.** Overlap happens naturally when both factors are true in the same hour (two points instead of one). |
| Sunrise/sunset together with solunar periods | Part of traditional solunar rating; no independent evidence. | Same as overlap: counted through the individual factors, no extra credit. |

Sources consulted (to be listed on the public page, links re-checked before publishing):

- Solunar tables and trout catch: Discover Applied Sciences 2023, doi 10.1007/s42452-023-05379-8.
- Lunar cycle and muskellunge catch: PMC4037224.
- Lunar and Māori fishing calendars and snapper catch: Environmental and Ecological Statistics 2013,
  doi 10.1007/s10651-013-0236-5.
- Lunar phase and striped marlin catch: Revista de Biología Tropical 2003.
- Tide-dependent predation by piscivores in marsh creeks, North Inlet SC (Coastal Carolina University thesis).
- Feeding aggregations and flooding tidal currents: Marine Ecology Progress Series 261:243.
- Harbour seal predation and tidal currents: Fisheries Oceanography 2001, doi 10.1046/j.1365-2419.2001.00180.x.
- Diel activity of centrarchids in an Ohio lake: Shoup et al. 2004.

## Rating definition (hourly)

Three factors, each true or false, evaluated at the **middle of each local hour**:

1. **Moving tide.** Between each pair of consecutive predicted high/low tides, the tide is moving except
   during the first and last sixth of that interval. For a sinusoidal tide this is exactly where the rate of
   change is at least half its peak, so slack water is excluded without an invented threshold.
2. **Low light.** Within [sunrise − 1 h, sunrise + 1 h] or [sunset − 1 h, sunset + 1 h], each widened to include
   civil twilight (first light to last light) if that is longer.
3. **Solunar period.** Inside any major or minor period from the existing astronomy dataset.

`level = 1 + (moving tide) + (low light) + (solunar period)`, so 0 factors is 1/4 Low, 1 is 2/4 Moderate,
2 is 3/4 High, 3 is 4/4 Peak.

**Equal counting is the only weighting.** The evidence does not support any different weighting, so none is
invented. The weakest-evidence factor is one of three, and moon phase is excluded entirely.

### Behaviour of this rule (throwaway analysis, not part of the repo)

6 NOAA stations (NY, NC, Key West, Pensacola diurnal, San Francisco, Seattle), 60 days each in summer and winter
(17,280 hours), computed independently in Python and cross-checked against the TypeScript engine on one station
(identical counts): hours rate **Low 24%, Moderate 48%, High 25%, Peak 3%**. Station by station Peak is 2-4% and
the pattern is the same in both seasons. A variant with a "new or full moon day" factor pushed every hour of those
days up one level and made about a quarter of days far more favourable than the rest, which is why moon phase is
context rather than a factor.

## Best fishing times

The level is a step function whose boundaries are exact (tide extremes, sunrise, sunset, solunar start/end), so
windows are computed exactly rather than from the hourly samples.

- A **window** is a continuous run in which every moment is rated 3/4 High or 4/4 Peak. Neighbouring High and
  Peak stretches are one window, and the Peak part inside it is called out.
- **Primary windows** are those containing a Peak stretch. If nothing in the day reaches Peak, every window is
  primary. **Secondary windows** are the remaining High-only windows.
- Windows shorter than 30 minutes are not listed (display only; the rating is unchanged).
- Windows are clipped to the local day, so one that crosses midnight appears on both days.
- On today, the summary lists only windows that have not yet ended.
- The hover tooltip and pinned readout name the factors behind any hour.

## Daily rating

The day's rating is the highest level reached in **two consecutive hourly ratings** (two hours is the
traditional major period length). It is unavailable if any hour of the local day cannot be rated. Honest limitation from the analysis above: because every day has a dawn and a
dusk and the tide is moving two thirds of the time, this rule gives High on about 87% of days and Peak on about
12%. Days differ little on this evidence, so the planner also lists each day's best window so days stay
distinguishable. Alternatives are listed under Decisions.

## Missing data

A rating is **unavailable**, never Low, when a required input is missing for that hour:

- tide predictions do not bracket the hour (no tide station, fetch failure, or outside the forecast), or
- no sunrise or sunset that day (polar day or night), or
- astronomy data is missing for the date.

Weather data is not an input, so a weather outage never changes the rating. Unavailable hours are drawn as a
dashed outline in the chart and described as "unavailable: needs ..." in text and for screen readers. The
engine reports which input is missing: tide predictions, sunrise and sunset, or fishing periods. The astronomy
data comes from a fixed forecast range, so the first and last hour of that range are also unavailable (a solunar
period can start before the range and is not in the data).

## User-configured tidal windows

The ±1/±2/±3 h/custom setting is **a personal planning overlay only**. It shades the chart and feeds the
existing period-overlap table. It does **not** change the rating, the best times, or the daily rating, so every
visitor and every prerendered page sees the same activity. The control's tooltip already says it is not a
prediction of fish activity.

## Time zones, DST, midnight

- Everything is evaluated on absolute instants from the existing datasets. The local day is
  `dayRange(date, timeZone)`, so DST days have 23 or 25 hourly slots, not 24.
- Periods crossing midnight count on both days (instant based). Windows crossing midnight are split at local
  midnight for per-day display and merged in the continuous timeline.
- No external requests: inputs are the tide, astronomy and (display only) weather datasets already loaded.
- Curated and dynamic places use the same function; the only difference is the tide station's match confidence,
  which is shown next to the rating's source line.

## Limitations to state publicly

- General, not species-specific; no water temperature, clarity, pressure, season, bait or pressure from anglers.
- Tide factor treats rising and falling alike and does not account for inlet geometry; in microtidal places
  (very small ranges) tide movement is a weak driver and the factor is still computed.
- Solunar evidence is weak; moon phase and tide range are context only.
- Not a safety indicator.
