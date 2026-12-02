# Weather observations for the hours already past

The National Weather Service hourly forecast starts at the hour it was last issued, so the early
hours of today have no forecast. Wind and weather lanes were blank there. Today's hours that have
already finished now come from the nearest airport weather station when it reported them, and the
hours still ahead come from the forecast. Where neither source has a value the chart shows a dash.

Nothing is estimated. A value is a station report, a forecast, or absent.

## What each hour is

Every hourly record carries a `basis`:

| `basis` | Source | Notes |
| --- | --- | --- |
| `observed` | One station report (plus other reports in the same clock hour, see below) | `observation.stationId` and `observation.reportedAt` say which and when. No chance of precipitation: stations do not report one. |
| `forecast` | NWS forecast grid | Unchanged from before. |

A value a source did not supply is `null`: gust, sky condition, wind direction, feels-like, cloud
cover, humidity and pressure are all nullable on every hour. The UI shows a dash, never zero.

An hour that has fully elapsed uses the station's report when there is one and the forecast
otherwise. The hour in progress and every later hour use the forecast. Nothing is interpolated.
A missing hour with no forecast is simply a gap.

### From reports to clock hours

Stations report every 5 minutes (KORF, KEYW, KSAN) to hourly (KMTP, KNTU), and about half of the
5-minute ASOS records have no wind. For each clock hour in local time:

- The hour's report is the one with the most values (temperature, wind speed, direction, condition),
  the one nearest the middle of the hour on a tie. Its time is `observation.reportedAt`.
- A value that report lacks is taken from the nearest other report in the same hour that has it.
  Wind speed and direction are taken together. Nothing crosses an hour boundary.
- The hour's gust is the highest gust any report in it gave. Gusts are never derived: most reports
  carry none, and a gust below the sustained speed is discarded.
- A calm wind (speed 0) has no direction, whatever code the station used.
- Values flagged X, Q or B by the station's quality control, in unknown units, or outside plausible
  limits (temperature ±60 °C, wind above 90 m/s, pressure outside 850–1090 hPa) are dropped.
- Hours are UTC instants aligned to local midnight, so a 25-hour fall-back day keeps all 25 hours
  and a 23-hour spring-forward day keeps 23. Reports are bucketed by instant, never by wall-clock text.

### Condition from a report

From present-weather codes first (thunder, rain, drizzle, fog; "in the vicinity" is ignored;
mist is not fog), otherwise from the cloudiest reported layer. A report with neither has no
condition. KMTP (Montauk) reports no sky or weather at all, so every observed hour there has a
dash for the icon. That is the station, not a bug.

## Choosing the station

`GET /gridpoints/{office}/{x},{y}/stations` lists stations nearest the grid point first. It is
dominated by volunteer and hilltop stations (ids like `C9585`, `E9951`, `AP803`) that have no sky data
and often sit hundreds of metres up. Eligible stations are:

1. Airport stations (`K***`, `P***`, `T***`), which are the stations the NWS itself uses.
2. At most 100 m above sea level (or unknown), so a hilltop does not stand in for the shore.
3. At most 50 km from the place (measured from the place, not the grid point).

The three nearest are candidates. The nearest is asked first. If it left more than one hour of
today unreported, the next is asked and the one with more measured hours wins. This is a hard rule
with two limits:

- A candidate farther than 25 km is only used if no nearer candidate was usable. It never replaces
  a nearer station merely for reporting more. (Montauk keeps KMTP, 1.2 km away with one gap, over
  stations across the Sound.)
- A station needs temperature and wind in at least 8 of the last 24 hours to be used at all.

The source says how good the match is: `confidence: "high"` within 25 km, `"medium"` beyond,
`isNearbyStation` and `distanceKm`. Santa Cruz is "medium": its nearest usable airport station is
Monterey, 43.6 km across the bay.

When no station qualifies, `observations.status` is `unavailable` with a reason, and the
earlier hours stay empty (with a short note in the chart) instead of being guessed. Reasons:

- "No hour of today has finished yet."
- "No airport weather station near sea level is close enough."
- "Nearby stations have not reported enough today."
- "Station reports could not be loaded." / "...took too long to load." / "...could not be read."

## Requests, cache and cost

Retrieval is on demand, with no scheduled ingestion. A weather request for a place does:

| Fetch | Cache key (S3 `cache/nws/...`) | Lifetime | Shared by |
| --- | --- | --- | --- |
| Station list | `stations/{office}/{x}/{y}` | 30 days (stale up to 90) | places on one grid point |
| Station reports | `observations/{stationId}` | 15 minutes | every place that uses the station |

- Observations are fetched for today only. Opening another day of the week costs nothing extra:
  the API returns the whole week in one response, and days other than today are forecast only.
- Nothing is fetched before an hour of the local day has finished.
- Each station fetch is the last 30 hours, so it covers local midnight in any US time zone.
  Payload 4 to 38 KB of normalized JSON depending on how often the station reports.
- Fetches are bounded: 8 s for all observation work, inside the existing per-source refresh budget.
  A slow or failing station costs the elapsed hours only; the forecast is served whole
  (`observations.status = "unavailable"`, or `"stale"` with the older reports when a refresh fails).
- Response expiry follows the earlier of the forecast and the observations, so CloudFront does not
  hold a day-old observation view.
- S3 lifecycle: `observations/` expires after 3 days and `stations/` after 120 days.

### Measured against the live NWS (Dec 1, 2026)

`services/backend/scripts/validate_observations.py` replays the real pipeline with a counting
wrapper and a settable clock. Per-place results for "now" (about 7:30 PM Eastern):

| Place | Station (km) | Match | Measured hours | Gaps | Gust reported | Condition | Cold calls (stations / reports) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Rudee Inlet, VA | KORF (21.4) | high | 19 of 19 | 0 | 10 of 19 | 19 of 19 | 1 / 2 |
| Lynnhaven Inlet, VA | KORF (8.9) | high | 19 of 19 | 0 | 10 of 19 | 19 of 19 | 1 / 1 |
| Montauk Harbor, NY | KMTP (1.2) | high | 15 of 19 | 1 | 5 of 15 | none (station) | 1 / 1 |
| Key West, FL | KEYW (5.3) | high | 19 of 19 | 0 | 2 of 19 | 19 of 19 | 1 / 1 |
| San Diego, CA | KSAN (2.1) | high | 16 of 16 | 0 | 13 of 16 | 16 of 16 | 1 / 1 |
| Santa Cruz, CA | KMRY (43.6) | medium | 16 of 16 | 0 | 0 of 16 | 16 of 16 | 1 / 2 |
| Half Moon Bay, CA | KHAF (2.0) | high | 15 of 16 | 0 | 3 of 15 | 13 of 15 | 1 / 1 |
| Newport, OR | KONP (5.2) | high | 14 of 16 | 2 | 1 of 14 | 14 of 14 | 1 / 1 |
| Westport, WA | KHQM (15.9) | high | 16 of 16 | 0 | 4 of 16 | 16 of 16 | 1 / 1 |

"Gaps" are elapsed hours with neither a station report nor a forecast; they stay blank. Rudee's
nearest station, KNTU (5.4 km), reports hourly with several missing hours, which is why it
falls back to KORF. A second station is only asked when the first leaves more than one hour
unreported.

Added calls per place:

- Cold place, first visitor of the day: +1 station list (once per 30 days per grid) and +1 to +2
  observation requests. Dynamic places also pay one `points` lookup (existing behaviour).
- Any later request within 15 minutes: +0. Warm disk cache (memory cleared): 0 NWS calls, 0.0 s of
  added work. In-memory: 0.
- Within a day, the same station is requested at most 96 times (every 15 minutes) however many
  places and visitors use it.

Latency (the full weather request, forecast grid included): cold 0.6 to 1.5 s typical, up to 4 s
when NWS is slow; warm 0.01 s. Isolated observation fetches measured 0.04 to 0.76 s.

Estimated infrastructure cost, assuming the worst case of 200 distinct stations kept busy all day:
19,200 report fetches a day, so about 19,200 S3 writes ($0.10 a day), about 0.4 s of added
Lambda time each at 512 MB (about $0.06 a day), reads and storage negligible (about 6 MB).
Roughly $5 a month at that ceiling; with realistic traffic the cost is cents. There is no new
scheduled job, queue or database.

## Behaviour under failure (all covered by tests)

| Case | Behaviour |
| --- | --- |
| Station feed down or 5xx | Forecast served whole; reason "Station reports could not be loaded." |
| Feed hangs | Cut off at 8 s; "took too long to load." |
| Unparseable report | Forecast served; "could not be read." |
| Cached reports, refresh fails | `observations.status = "stale"`; the cached hours still show. |
| Reports delayed (station quiet 2 h) | Latest hours are forecast; `latestReportAt` says how old the reports are. |
| Gust not reported | Dash, never zero. Daily gust maximum covers only hours that have one. |
| Wind speed missing from an hour's chosen report | Taken from another report in the same hour or a dash. |
| Station inland, on a hill, or volunteer | Not eligible; "No airport weather station near sea level is close enough." |
| Nearest station sparse | The next is asked; a farther one is only used when no near one qualifies. |
| Before the first hour of the day ends | Not asked. |
| Future-date views | No extra request. Forecast only. |

## Daily summaries

`DailyWeather.basis` is `forecast`, `observed` or `combined`. Highs, lows and peak wind cover
every hour that has the value; `observed` and `forecast` slices carry each source's own
maximums so they are never blended into one figure. A missing value counts as nothing, so a null
cannot lower a maximum or raise a minimum. The chance of precipitation is forecast only:
`precipProbabilityMax` is null on an observed-only day. The overview shows
"Observed 11 kn · forecast 2 kn" for a combined day. The fishing-activity methodology is untouched:
it does not use weather.

## Interface

- Elapsed hours in the wind and weather lanes are lightly shaded up to the Now line.
- A solid rule above each lane marks measured hours, a dashed rule marks forecast hours. These
  rules, the shading and the legend entry appear only on days that have measured hours.
- The tooltip and the pinned readout add one row per hour: "observed at KORF, reported 3:10 PM" or
  "forecast".
- Dashes replace anything unavailable in the chart, the Wind and Weather sections, the planner
  and the overview. The wind chart draws measured lines solid and forecast lines dashed.
- Where an hour has neither source, the chart says "Earlier hours have no station reports".

## Not done on purpose

- No gap filling from a second station inside one day: it would mix places within a line.
  Nearest-station choice already prefers the one with fewer gaps within 25 km.
- No gust estimate from sustained wind, no sky from temperature, no interpolation across gaps.
- No past days: yesterday's hours are not observed, only today's.
- Tide, water temperature and the fishing-activity ratings are unchanged.
