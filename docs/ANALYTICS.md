# Analytics

Fishing Report uses Google Analytics 4 for acquisition and PostHog for product behavior. Both run in the browser. They are on by default for visitors on the production site, and a visitor can turn them off in Settings. The static site does not gain a server, a new AWS service, or an account system for this.

The public client tokens below are safe to ship in the production bundle. They are not personal API keys. `deploy.sh` injects them only when building the production site. Staging, local development, and Vitest do not send events.

| | |
|---|---|
| GA4 measurement ID | `G-VSZQ9B99TT` |
| GA4 stream | FishingRPT Production (`16452168741`) |
| GA4 property domain | `https://fishingrpt.com` |
| PostHog project | `517846` (US Cloud) |
| PostHog API host | `https://us.i.posthog.com` |
| PostHog project token | `phc_q3NayU9VziX3dL9S2GMxn869EUc2hA8W2KciR4X6g8kb` |

## Environment variables

Set on the production static build by `deploy.sh`:

```bash
NEXT_PUBLIC_ANALYTICS_ENABLED=true
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-VSZQ9B99TT
NEXT_PUBLIC_POSTHOG_KEY=phc_q3NayU9VziX3dL9S2GMxn869EUc2hA8W2KciR4X6g8kb
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
NEXT_PUBLIC_SITE_ENV=production
NEXT_PUBLIC_APP_VERSION=<git short sha>
```

Leave `NEXT_PUBLIC_ANALYTICS_ENABLED` unset locally. A production hostname check is a second gate: events are sent only from `fishingrpt.com` or `www.fishingrpt.com`.

`NEXT_PUBLIC_ANALYTICS_DEBUG=true` logs each event in the browser console and marks GA4 hits with `debug_mode` so they show in DebugView. It does not, by itself, enable sending.

## When an event is sent

All of the following have to be true:

- `NEXT_PUBLIC_ANALYTICS_ENABLED=true` and `NEXT_PUBLIC_SITE_ENV=production`
- The page hostname is `fishingrpt.com` or `www.fishingrpt.com`
- The visitor has not turned analytics off in Settings (stored as `fishingrpt:analytics-consent=denied`; no stored value means on)
- The browser is not sending Global Privacy Control or `DNT: 1`
- The browser is not automated (`navigator.webdriver`, or a bot-like user agent)
- This browser is not marked internal (see below)
- The runtime is not Vitest or `NODE_ENV=test`

SDKs load only when delivery is allowed, and never for a visitor who turned analytics off. GA4 is the async gtag snippet with `send_page_view: false`. PostHog is a dynamic import with autocapture, session replay, surveys, heatmaps, exception capture, and feature-flag polling disabled. Advertising storage and Google Signals are denied. Failures are caught; a blocked script does not affect the forecast.

Client navigations emit one `page_view` per path. The same path is not sent twice in a row, including React's development double render. Changing `?date=` does not count as a new page. Query strings are stripped from the URLs PostHog would otherwise attach.

## Excluding yourself

On the production site, open any page with `?analytics_internal=1` once. That stores `fishingrpt:analytics-internal=1` and removes the parameter from the address bar. Later visits from that browser are not sent.

`?analytics_debug=1` stores `fishingrpt:analytics-debug=1`. Events still send (if analytics is on for you and you are not marked internal), they log to the console, and GA4 receives `debug_mode` so they appear in Admin → DebugView. Clear the key in developer tools to stop.

In GA4, add a data filter if you also want a belt-and-suspenders exclusion for anyone who turns debug mode on: Admin → Data filters → Internal traffic, matching the `debug_mode` / developer traffic you define. The internal flag above simply never sends, so those hits never arrive.

In PostHog, internal browsers never appear. There is nothing to filter unless someone browsed with analytics on before marking the browser internal; in that case exclude their person, or ask them to turn Analytics off in Settings.

## Event registry

`feature_name` values are short and fixed: `weekly_planner`, `tide_chart`, `wind`, `weather`, `geolocation`, `pwa`, a dataset name (`tides`, `astronomy`, `weather`, `water`), or a setting (`wind_unit`, `height_unit`, `temperature_unit`, `time_format`, `tidal_window`, `appearance`).

| Event | Destination | When it fires |
|---|---|---|
| `page_view` | GA4 and PostHog | First load and each client navigation to a new path |
| `location_viewed` | GA4 and PostHog | A location forecast has at least one dataset on screen |
| `location_search_started` | PostHog | The visitor starts typing a search |
| `location_search_completed` | PostHog | The typed search settles and at least one location matches |
| `location_search_no_results` | PostHog | The typed search settles with no matches |
| `location_selected` | PostHog | The visitor chooses a location from search, recents, favorites, or a city |
| `forecast_date_changed` | PostHog | The visitor picks a different day |
| `weekly_forecast_viewed` | PostHog | The weekly planner stays on screen for about a second, with data |
| `tide_chart_interacted` | PostHog | The visitor pins an hour on the tide chart. Hovering does not count |
| `wind_forecast_viewed` | PostHog | The wind section stays on screen for about a second, with data |
| `weather_forecast_viewed` | PostHog | The weather section stays on screen for about a second, with data |
| `favorite_added` | PostHog | A location is added to favorites |
| `favorite_removed` | PostHog | A location is removed from favorites |
| `forecast_shared` | GA4 and PostHog | The share sheet, copy, or manual copy succeeds |
| `geolocation_requested` | PostHog | The visitor asks for device location |
| `geolocation_result` | PostHog | The request succeeds, is denied, times out, or is unavailable |
| `forecast_load_failed` | PostHog | A dataset errors or is unavailable. One event per dataset |
| `forecast_stale_displayed` | PostHog | A dataset is shown from stale fallback. One event per dataset |
| `settings_changed` | PostHog | Units, time format, tidal window, or appearance changes |
| `pwa_installed` | GA4 and PostHog | The browser fires `appinstalled` |
| `outbound_click` | GA4 | A click leaves fishingrpt.com. Only the destination host is sent |

These are defined and not emitted, because the product does not have the feature:

- `fishing_dial_interacted`
- `forecast_image_downloaded`
- `widget_embed_copied`

Search events wait until typing pauses (600ms) so intermediate keystrokes are not recorded. The typed text is never a property.

## Properties

Every delivered event also gets `device_type` (`mobile`, `tablet`, or `desktop` from the viewport), `app_version` (the git sha baked into the production build), and `environment` (`production` when anything is sent).

| Property | Meaning |
|---|---|
| `location_id` | Public catalog id, such as `rudee-inlet` |
| `location_name` | Public name |
| `state` | Two-letter code, such as `VA` |
| `country` | Country slug, such as `us` |
| `location_type` | `inlet`, `beach`, `pier`, `bay`, `harbor`, `bridge`, or `waterway` |
| `forecast_date` | Local date `YYYY-MM-DD`. PostHog only |
| `days_ahead` | 0 for today through 6. PostHog only |
| `search_result_count` | How many locations matched. PostHog only. Not the query |
| `search_source` | `typed`, `recent`, `favorite`, `featured`, or `city` |
| `feature_name` | Which control or dataset, from the list above |
| `device_type` | `mobile`, `tablet`, or `desktop` |
| `forecast_source` | `live` or `demonstration` |
| `is_stale` | Whether the shown dataset is past its expiry |
| `error_type` | `network`, `http`, `timeout`, `unavailable`, `unknown`, or for geolocation `success`, `denied`, `unavailable`, `timeout`, `unsupported` |
| `share_method` | `system`, `clipboard`, or `prompt` |
| `page_path` | Path only, with a trailing slash and no query |
| `page_title` | Document title |
| `link_domain` | Host of an outbound link, without `www` |
| `app_version` | Build sha. PostHog only, so GA4 is not filled with one value per deploy |
| `environment` | `production` for anything that is actually sent |

GA4 receives `location_id`, `location_name`, `state`, `country`, `location_type`, `device_type`, `share_method`, `environment`, `page_path`, `page_title`, `link_domain`, and `feature_name`. Dates, search counts, and errors stay in PostHog.

Not sent as properties: GPS coordinates, IP address, email, the raw search box text, or form input.

## Privacy

Analytics is on by default on fishingrpt.com, with no popup. Settings → Analytics turns it Off, which stores `fishingrpt:analytics-consent=denied` and stops the SDKs; turning it back On stores `granted`. Global Privacy Control and Do Not Track force analytics off and the settings control explains why; it cannot override the browser signal. The privacy page discloses the default and the cookies Google Analytics sets. This is the usual US opt-out model; it does not satisfy EU or UK opt-in consent rules, so revisit it if those visitors become a meaningful share.

The public description is [/privacy/](https://fishingrpt.com/privacy/).

## Dashboards

Create these in the GA4 and PostHog UIs. Nothing in the repository creates them.

### GA4 — Acquisition

In Explore, make a free-form exploration named Acquisition.

- Daily, weekly, and monthly visitors: technique Free form, dimensions `Date` (and a week/month via the date picker), metrics `Active users` and `Sessions`. Duplicate the tab for each date range.
- Organic, direct, and referral: dimension `Session default channel group`, metric `Sessions`. Filter the channel to Organic Search, Direct, or Referral for the three series.
- Traffic sources and campaigns: dimensions `Session source / medium` and `Session campaign`.
- Top landing pages: dimension `Landing page`, metric `Sessions`.
- Popular fishing locations: dimension `page path` for location URLs, or register `location_id` as a custom dimension (event-scoped) and use it on the `location_viewed` event. `location_name` can be a second custom dimension. Register those under Admin → Custom definitions, scope Event.
- Mobile versus desktop: dimension `Device category`.
- Geography: dimension `Country` and `Region`.
- Returning visitors: metric `Active users` with the `New / returning` dimension, or the Retention report under Reports → Retention if it is enabled for the property.
- Engagement time: the built-in User engagement metric. It does not need a custom event.
- Outbound links: event `outbound_click`, dimension `link_domain` (custom dimension).
- Forecast sharing: event `forecast_shared`.

Confirm Google signals is off: Admin → Data collection → Google signals. The site also sends `allow_google_signals: false`.

### PostHog — Product

Create an insight for each row, then pin them to a dashboard named Product.

- Daily, weekly, and monthly active users: Trends, unique users, event `page_view`, interval day. Duplicate for week and month.
- New versus returning: the Web analytics or Lifecycle insight on `page_view`. New is a first seen distinct id; returning is anyone seen on a previous day.
- Day 1, Day 7, and Day 30 retention: Retention insight, cohortizing event `page_view`, returning event `page_view`, periods Day. Read the row for day 1, 7, and 30.
- Weekly returning users: Retention, period Week, or a Trends unique-users count of `page_view` filtered to users who had a `page_view` in a prior week.
- Most viewed locations: Trends, event `location_viewed`, break down by `location_name` (or `location_id`).
- Forecast features: Trends, total count, events `weekly_forecast_viewed`, `tide_chart_interacted`, `wind_forecast_viewed`, `weather_forecast_viewed`, `forecast_date_changed`. Break down by `feature_name` where the event has one.
- Search success rate: two Trends on unique users or totals, `location_search_completed` divided by `location_search_started`. Formula insight: `A / B` where A is completed and B is started.
- Unsuccessful searches: Trends, event `location_search_no_results`. The query text is not available; this is a count.
- Sharing: Trends, event `forecast_shared`, break down by `share_method`.
- Favorites: Trends, events `favorite_added` and `favorite_removed`.
- Load failures: Trends, event `forecast_load_failed`, break down by `feature_name` and `error_type`. Rate against `location_viewed`.
- Stale forecasts: Trends, event `forecast_stale_displayed`, break down by `feature_name`.

### Activation funnel

Funnel insight, ordered, window 7 days:

1. `page_view`
2. `location_viewed`
3. any of `tide_chart_interacted`, `forecast_date_changed`, `weekly_forecast_viewed`, `wind_forecast_viewed`, `weather_forecast_viewed` (a funnel step with multiple events, if the UI offers "any of"; otherwise use `forecast_date_changed` plus a second funnel for the section views)
4. Returning within 7 days is the retention insight above, not a fourth funnel step. Pin the Day 7 retention number next to this funnel on the dashboard.

### Location search funnel

Funnel insight, ordered:

1. `location_search_started`
2. `location_search_completed`
3. `location_selected`
4. `location_viewed`

`location_search_no_results` is the drop-off beside step 2, as its own trend, because a funnel step cannot also be "zero results".

## Checking that it works

Unit tests in `apps/web/lib/analytics/analytics.test.ts` cover delivery gates, routing, property stripping, search settling, and consent signals. They do not call Google or PostHog.

After a production deploy:

1. Open fishingrpt.com in a clean browser profile. There is no popup, and the forecast renders immediately.
2. Open Settings and turn Analytics Off. In the network panel, after a reload, no requests go to `google-analytics.com` or `posthog.com`. Change the day, search, and open a location. The forecast still works.
3. Turn Analytics On. Reload. A `page_view` appears in GA4 DebugView (add `?analytics_debug=1` first if you want the debug flag) and in PostHog Activity → Live events.
4. Open a location. `location_viewed` arrives once. Change the date. One `forecast_date_changed` arrives, and the path does not produce a second `page_view`.
5. Type a location and pause. One `location_search_started` and one completed or no-results event arrive, with a count and no query text.
6. Pin an hour on the tide chart. One `tide_chart_interacted`. Moving the pointer along the curve does not add events.
7. Turn Analytics off. Further actions do not send. Block the two script hosts with an extension and confirm the forecast still loads.
8. Run `bun run test` and a staging deploy. Neither should show up in the production live views.

## Cost and performance

GA4 standard properties are free at Fishing Report's scale, including well past a few hundred thousand monthly visitors. Google Signals and ads features stay off, so this does not turn on paid advertising products.

PostHog's free allowance is the one to watch. This integration does not enable session replay, surveys, feature flags, or autocapture, which are the expensive switches. A rough ceiling: if 100,000 people each produce about 10 product events in a month, that is about 1 million PostHog events. Past the project's free quota, PostHog bills for additional events. Check Project settings → Billing before traffic gets there. No paid product is turned on by the code.

The gtag script and `posthog-js` load only while analytics is on, and PostHog is a separate async chunk. Neither runs during server rendering (the site is a static export) and neither sits on the forecast request path. Visitors who turn analytics off, send a privacy signal, or block the scripts download neither SDK.

## Known limits

- Visitors who turn analytics off, send Global Privacy Control or Do Not Track, or run a blocker are invisible. Ad blockers hide a noticeable share of browsers, so the counts are a floor.
- Unsuccessful searches are counts only. The words people typed are intentionally discarded, so the dashboard cannot list the missing place names.
- There is no fishing dial, forecast image download, or embed widget, so those three events are never sent.
- `appinstalled` does not fire on every browser. iOS Safari in particular will not report `pwa_installed`.
- The homepage featured preview is not a `location_viewed`. That event waits until a dataset is actually shown on a location page.
- GA4 still computes coarse geography from the network request. PostHog can do the same. The apps do not add IP or GPS as event properties. In PostHog, turn on "Discard client IP data" under project settings if you want the service to drop it as well.
- Marking a browser internal is local to that browser. It does not cover a new device until you repeat `?analytics_internal=1`.
