# Fishing Report — Product Design & Frontend Specification

## 1. Product overview

Design and implement a modern, professional, information-rich coastal fishing forecast website called **Fishing Report**, hosted at `fishingrpt.com`.

Fishing Report combines tidal predictions, solunar fishing periods, wind forecasts, weather conditions, and extended environmental forecasts into one unified interface.

The website is intended to become a modern alternative to Tides4Fishing and Nautide, combining their depth of information with the usability and visual sophistication of modern environmental data platforms.

This is not a fishing social network, an AI fishing assistant, a subscription service, or a startup marketing website.

It is a professional public information utility that fishermen can open every day to determine when and where they should fish.

The interface should feel like an established, authoritative environmental information platform that happens to have been designed recently.

## 2. Product philosophy

Follow these principles throughout the design:

- The homepage is the application itself.
- Users should immediately see useful information.
- No marketing landing page.
- No hero section.
- No registration or login.
- No subscription prompts.
- No pricing page.
- No onboarding wizard.
- No AI-generated recommendations or chatbots.
- No arbitrary fishing probability scores. The only rating is fishing activity (see below), an ordinal four-fish count that is not a probability.
- No unnecessary illustrations or decorative graphics.
- No social features.
- No excessive navigation or interaction requirements.

Users should be able to open the website, search for a fishing location, and immediately access everything they need.

The product should respect the intelligence of experienced fishermen while remaining understandable to beginners.

Present factual environmental information rather than attempting to make every decision for the user.

## 3. Design references

Use the following websites as conceptual design references, without directly copying their branding or layouts:

**Windy.com**
- Application-first experience.
- Immediate access to environmental information.
- Functional rather than promotional interface.
- Excellent visualization of wind direction and conditions.

**Windfinder**
- Compact forecast tables.
- Chronological weather and wind information.
- Efficient presentation of multiple environmental measurements.

**Tides4Fishing**
- Comprehensive information.
- Location-specific environmental forecasts.
- Detailed astronomical and tidal information.
- Information architecture designed specifically for fishermen.

**TradingView**
- Professional charting.
- Precise axis labels and tooltips.
- Dense information without unnecessary decoration.
- Strong visual hierarchy.

**Meteoblue**
- Environmental data visualization.
- Multi-variable forecast timelines.
- Scientific presentation of weather information.

**Our World in Data**
- Excellent typography.
- Clear data communication.
- Editorial and scientific credibility.
- Purposeful use of whitespace.

**Flightradar24**
- Utility-first application design.
- Persistent navigation.
- Information-rich interfaces.
- Functional presentation rather than marketing.

The final design should combine the information depth of Tides4Fishing, the environmental visualization of Windy, the chart quality of TradingView, and the typography and restraint of Our World in Data.

Do not make the interface look like a typical Linear-inspired SaaS dashboard.

## 4. Visual identity and aesthetic direction

The design should feel:

- Professional.
- Scientific.
- Authoritative.
- Modern.
- Information-rich.
- Calm.
- Precise.
- Practical.
- Established.
- Trustworthy.

The interface should feel more like a modern weather service, maritime information platform, or professional analytical publication than a startup dashboard.

Avoid the following common AI-generated design patterns:

- Excessive rounded cards.
- Large grids of identical KPI cards.
- Gradient backgrounds.
- Gradient text.
- Glassmorphism.
- Neon accents.
- Oversized headings.
- Excessive pill-shaped elements.
- Decorative badges.
- Unnecessary drop shadows.
- Generic illustrations of fishermen or fish.
- Large welcome messages.
- Excessive whitespace that reduces information density.
- Floating decorative elements.
- Artificially generated fishing scores (fishing activity is a documented, deterministic count, not a generated score).
- Generic blue-and-white SaaS styling.
- Repeated icons next to every section title.
- Marketing copy within the application.

Use flat surfaces, subtle separators, precise alignment, and deliberate typography.

Cards should only be used when the information genuinely needs to be visually contained.

Most sections should feel like parts of one cohesive document rather than independent floating widgets.

## 5. Color system

Use semantic design tokens and CSS variables so that the final color palette can be easily replaced.

Do not build the visual identity around a predetermined generic ocean-blue palette.

Instead, establish functional color relationships:

- A primary surface color for the main content.
- A secondary surface color for navigation and subtle section differentiation.
- A primary text color with strong contrast.
- A secondary text color for metadata and supporting labels.
- A restrained accent color for active navigation and selected states.
- A consistent semantic color for tidal information.
- A distinct semantic color for solunar fishing periods.
- A distinct semantic color for wind and weather visualization.
- Warning colors reserved for genuinely hazardous or important conditions.

Colors should complement one another rather than compete for attention.

Use saturation selectively to highlight important data.

Most of the interface should remain visually neutral so that environmental charts become the primary visual focus.

Charts should remain understandable without relying exclusively on color.

Support light and dark themes through shared design tokens, but prioritize designing an exceptional light-theme experience first.

## 6. Typography

Typography is a major part of the visual identity.

Use a highly legible, professional sans-serif typeface.

Use typography to establish hierarchy rather than relying on colored backgrounds and containers.

Typography requirements:

- Compact, confident location headings.
- Clear section headings.
- Highly legible numerical measurements.
- Tabular numerals for forecast values.
- Consistent formatting of measurement units.
- Smaller, muted typography for timestamps and sources.
- Medium-weight labels for important measurements.
- Restrained font weights.
- Comfortable reading line heights.

Numerical values should be easy to compare vertically and horizontally.

Do not use oversized dashboard numbers merely to fill space.

The information should feel carefully typeset, similar to a professional environmental report.

## 7. Understand the user's decision-making process

The primary user is an experienced recreational inshore fisherman.

When planning a fishing trip, the user generally evaluates information in this order:

1. What time is high tide?
2. What time is low tide?
3. What are the two-hour windows before and after each tide?
4. Do major or minor solunar fishing periods overlap with these windows?
5. What is the wind direction?
6. How strong is the wind in knots?
7. Are wind gusts significantly stronger?
8. Is it going to be sunny, cloudy, or raining?
9. What is the air temperature?
10. Would another day this week offer better conditions?

The interface must reflect this order of importance.

Tides are the primary information.

Fishing periods are secondary.

Wind and weather are supporting information.

Additional scientific information should be accessible further down the page.

Do not place all measurements at the same visual priority.

## 8. Desktop application layout

Design the desktop experience primarily for a 1440px-wide viewport, while supporting larger desktop monitors and smaller laptop screens.

Use a persistent application layout consisting of:

- A compact global header.
- A narrow left-hand navigation sidebar.
- A wide, continuously scrolling main content area.
- An optional contextual date navigation strip.

The main content should occupy most of the available screen.

Do not create a large right-hand sidebar that unnecessarily reduces the width available for environmental charts.

The page should feel like a unified location report.

### Global header

Create a compact global header approximately 56–64px tall.

Include:

- Fishing Report wordmark on the left.
- Prominent location search.
- Current location context where appropriate.
- Unit preferences.
- Theme control.
- Settings control.

The wordmark is the Fishing Report mark (a fish over three waves under a crescent) beside the name set in live text, stacked on two lines to stay compact. It should stay restrained and professional: the header is not a place for a larger or animated logo.

The logo is the supplied fish-and-waves design, not a generic fish clip-art mark. The files, colors, variants and minimum sizes are in [design/brand](../design/brand/README.md) and summarized in [DESIGN.md](DESIGN.md).

The location search is the most important global interaction.

It should be visible without requiring users to open a menu.

Search should support location names, cities, inlets, beaches, piers, and other coastal fishing destinations.

Search results should display location names with geographic context.

Do not fetch forecast data while the user is typing or browsing search suggestions. Forecast retrieval begins only after selecting a location.

### Left sidebar

Use a narrow sidebar approximately 180–210px wide on desktop.

The sidebar should function as a table of contents for the location report.

Include anchor navigation for:

- Overview
- Tides
- Fishing Times
- Wind
- Weather
- Weekly Forecast
- Water Conditions
- Sun & Moon

Clicking an item should smoothly scroll to the corresponding section on the same page.

Do not implement these as separate tabs that hide information.

Use scroll-spy behavior to indicate the section currently visible.

The sidebar should remain accessible as the user scrolls.

Additional sidebar content may include:

- Favorite locations.
- Recently viewed locations.
- Data source information.

Favorites and recent locations should be compact and secondary to the main navigation.

Do not include an account profile or user avatar.

### Main content area

The main content should be a vertically scrolling location report.

Organize the report into clearly defined sections using:

- Typography.
- Subtle horizontal separators.
- Consistent alignment.
- Appropriate section spacing.
- Shared time axes.
- Flat, coherent visual surfaces.

Avoid enclosing every section inside a separate rounded rectangle.

The overall experience should feel like reading a well-organized professional forecast report.

## 9. Location header

At the top of the main content area, display the selected fishing location.

Use the following demonstration location:

**Rudee Inlet**

Virginia Beach, Virginia, United States

Include:

- Location name.
- Geographic context.
- Local date and time.
- Favorite or bookmark control.
- Data freshness indicator.
- Compact date navigation.

Do not include a large photograph, map banner, or decorative location image.

The location header should be compact enough that users can immediately see the primary forecast information below it.

Include a date selector that allows users to navigate between today, tomorrow, and upcoming forecast dates.

Changing the date should update all relevant forecast sections together.

Use date navigation as a functional control, not as a set of content tabs.

## 10. Above-the-fold information

The first screen is the most important part of the entire application.

At a desktop resolution of approximately 1440 × 900, the user should be able to see:

- Location name and date.
- Upcoming high and low tides.
- Today's primary tide chart.
- Major and minor fishing periods.
- Current or relevant wind conditions.
- A concise weather summary.

The user should be able to answer most immediate fishing-planning questions without scrolling.

Do not waste the first screen on large headings, welcome messages, decorative graphics, or large empty margins.

### Compact conditions summary

Immediately below the location header, create a horizontal summary strip.

This should not be a grid of floating KPI cards.

Use a single continuous surface with subtle vertical dividers.

Include:

Six columns, in this order (amended with the fishing activity feature):

1. Fishing activity: the four-fish rating (now on today, the whole day on other dates).
2. Best fishing times: exact favorable windows, with the Peak part and secondary windows noted.
3. High tides: times and heights for the day.
4. Low tides: times and heights for the day.
5. Peak wind: speed, direction and gusts.
6. Weather: temperature and condition.

Tidal range is in the Tides table, and the tide trend is on the chart.

Measurements should be clearly labeled.

The most important information should be visually emphasized through typography.

Include measurement units directly alongside values.

Do not display a fishing quality score or probability. The one exception is the fishing activity rating defined in docs/FISHING_ACTIVITY_METHODOLOGY.md: four fish, a text label and an accessible description, never mixed with weather or safety.

## 11. Primary visualization: integrated daily forecast

This is the centerpiece of Fishing Report.

Create a sophisticated, interactive 24-hour environmental timeline that aligns tidal information, solunar fishing periods, wind, and weather.

The primary visualization should occupy most of the main content width.

Use one shared horizontal time axis across all related visualizations.

### Tide chart

Display a smooth, continuous tidal height curve across the selected day.

Include:

- Time along the horizontal axis.
- Tide height along the vertical axis.
- Clearly labeled high tide peaks.
- Clearly labeled low tide troughs.
- Exact tide event times.
- Tide heights in feet or meters.
- A subtle fill beneath the tidal curve.
- A vertical current-time indicator when viewing today.
- Rising and falling tidal segments.

Use a restrained, professional chart style.

Grid lines should be subtle.

Axis labels should be readable without becoming visually dominant.

Do not use exaggerated curves or decorative waves.

The tidal curve should communicate real predicted environmental measurements.

### Tidal fishing windows

Allow users to visualize configurable time windows around high and low tides.

The default window should be two hours before and two hours after each tide event.

Display these windows as subtle shaded regions on the chart.

Distinguish the windows around high tides and low tides without creating excessive visual complexity.

Provide a compact control allowing users to change the window duration:

- 1 hour.
- 2 hours.
- 3 hours.
- Custom, if appropriate.

Clearly label these as user-selected tidal windows, not scientifically guaranteed periods of increased fish activity.

### Solunar fishing periods

Immediately below the tide chart, display a dedicated horizontal fishing-period timeline.

Use the same time axis as the tidal chart.

Include:

- Major fishing periods.
- Minor fishing periods.
- Exact start and end times.
- Visual distinction between major and minor periods.
- Clear overlap with the tidal windows above.

Major periods should be visually more prominent than minor periods.

Do not assign unsupported percentages or fishing probability scores. Solunar periods are one of three equally counted inputs to the fishing activity rating.

Users should be able to visually identify when solunar periods overlap with their preferred tidal windows.

### Wind timeline

Below the fishing-period timeline, display a compact hourly wind forecast.

Include:

- Wind direction arrows.
- Sustained wind speed in knots.
- Gust speed in knots.
- Cardinal or intercardinal direction labels where useful.

Use a consistent meteorological wind-direction convention and clearly explain it in the legend.

Wind arrows should communicate direction accurately.

The timeline should allow users to quickly identify changing wind direction and periods of stronger wind.

Do not rely on a large decorative compass alone.

### Weather timeline

Below the wind timeline, include a compact hourly weather forecast.

Include:

- Weather condition icons.
- Air temperature.
- Precipitation probability.
- Cloud coverage where available.

Use small, consistent weather icons.

Do not use emoji as the primary weather visualization.

All environmental timelines should align with the tide chart's time axis.

### Interactive behavior

When hovering over any part of the integrated forecast:

- Display a shared vertical crosshair.
- Highlight the corresponding time across related timelines.
- Display a compact tooltip containing the relevant measurements.
- Keep the tooltip out of the way of important chart labels.
- Allow the user to compare environmental conditions at a specific time.

The visualization should feel like a professional analytical chart, not a decorative dashboard widget.

## 12. Detailed tides section

Further down the page, provide a detailed tides section.

Include:

- High and low tide event table.
- Exact local event times.
- Predicted heights.
- Rising and falling intervals.
- Tidal range.
- Tide station information.
- Measurement datum.
- Forecast source.
- Last-updated information.

Use a compact, readable table.

Distinguish high and low tide events with restrained directional indicators.

Include the next several days of tidal predictions where appropriate.

Do not duplicate the primary tide chart unnecessarily.

This section should provide additional precision and supporting information.

Do not imply that high or low water necessarily coincides with slack current. Tide height and tidal current are distinct measurements.

## 13. Fishing times section

Create a dedicated section for traditional solunar fishing periods.

Display:

- Today's major periods.
- Today's minor periods.
- Start and end times.
- Duration.
- Associated astronomical event.
- Overlap with selected tidal windows.

Use a compact table or timeline rather than individual cards.

Include a short, unobtrusive explanation of what major and minor solunar periods represent.

Make it clear that solunar periods are astronomical planning indicators, not guaranteed predictions of fish activity.

Do not create a numerical fishing rating.

The emphasis should be on the relationship between fishing periods and tidal conditions.

## 14. Detailed wind section

Wind is one of the most important environmental factors for inshore fishermen.

Create a professional wind forecast section inspired by Windfinder and Windy.

Include:

- Current or latest available sustained wind speed.
- Gust speed.
- Wind direction.
- Hourly wind forecast.
- Directional changes throughout the day.
- Forecast for upcoming days.

Use knots as the default wind measurement.

Support alternative units through global settings.

Create a compact directional compass visualization showing the wind direction.

The compass should be functional and secondary to the actual forecast data.

Include a wind-speed line chart showing sustained wind and gusts.

Use different line treatments to distinguish sustained wind from gusts.

Provide directional arrows along the timeline.

Avoid excessive red, orange, and green unless they communicate meaningful conditions.

Do not classify a wind speed as universally good or bad for fishing. Wind suitability depends on the location, shoreline orientation, vessel, and fishing method.

## 15. Weather section

Create a concise but comprehensive weather section.

Include:

- Current or latest available air temperature.
- Feels-like temperature where available.
- Weather condition.
- Precipitation probability.
- Cloud coverage.
- Humidity.
- Atmospheric pressure where available.

Provide an hourly forecast table or timeline.

Temperature and precipitation should be easy to compare throughout the day.

Weather information should support fishing decisions without attempting to replicate an entire general-purpose weather application.

Do not overwhelm the user with meteorological measurements that have limited relevance.

## 16. Seven-day forecast

The seven-day forecast is the second most important visualization after the integrated daily forecast.

Its purpose is to help users decide which day they want to fish.

Create a dense, professional comparison table or matrix rather than seven separate weather cards.

Each column represents a day.

Rows should include:

- Day and date.
- Weather condition.
- High and low air temperature.
- High tide times.
- Low tide times.
- Major fishing periods.
- Minor fishing periods.
- Sustained wind speed.
- Wind gusts.
- Prevailing wind direction.
- Precipitation probability.
- Sunrise and sunset.

Consider including a miniature tidal curve for each day if it can be done without clutter.

The table should allow users to compare conditions horizontally.

Highlight the selected day using a subtle background treatment or border.

Clicking a day should update the main daily forecast.

Do not automatically declare one day the best fishing day.

Allow users to make their own comparisons.

If useful, visually indicate when a solunar period overlaps with the user's configured tidal window.

## 17. Water conditions section

Provide additional marine environmental information where reliable data is available.

Include:

- Water temperature.
- Water temperature trend.
- Tidal current speed.
- Tidal current direction.
- Wave height.
- Wave period.
- Salinity, if available.

Not every location will have access to every measurement.

The interface must gracefully handle missing data.

Do not invent measurements or show placeholder zero values when a provider does not supply data.

Show a concise unavailable state with appropriate context.

Distinguish between observed measurements and forecast measurements.

Include the source station and observation timestamp.

If a measurement originates from a nearby station rather than the exact fishing location, clearly communicate that.

## 18. Sun and moon section

Create a compact astronomical information section.

Include:

- Sunrise.
- Sunset.
- First light and last light where available.
- Moonrise.
- Moonset.
- Moon phase.
- Moon illumination.
- Lunar transit.
- Opposite lunar transit.

Use a small, accurate moon-phase illustration.

A daylight timeline may be included if it communicates useful information.

Avoid large decorative astronomical illustrations.

This section should support fishing planning without taking priority over tides, fishing periods, wind, and weather.

## 19. Information density and spacing

Information density is a critical design requirement.

The application should present substantial amounts of information without feeling cluttered.

Achieve this through:

- Consistent alignment.
- Shared chart axes.
- Compact typography.
- Subtle separators.
- Logical grouping.
- Restrained use of color.
- Consistent measurement formatting.
- Appropriate section spacing.
- Clear distinction between primary and secondary information.

Use an approximately 4px-based spacing system.

Keep spacing within related information relatively compact.

Use larger spacing only between major report sections.

Do not create large cards with a small amount of information inside them.

Do not use excessive padding simply to make the interface appear modern.

Modernity should come from precision, hierarchy, and visual quality rather than emptiness.

## 20. Responsive mobile experience

The mobile website is equally important because fishermen will use it outdoors, at fishing locations, and while preparing for trips.

Do not simply shrink the desktop dashboard.

On mobile:

- Replace the persistent desktop sidebar with a compact section navigation control.
- Keep location search easily accessible.
- Keep the location name and date visible.
- Stack summary measurements into compact rows.
- Prioritize tide information and fishing periods.
- Preserve the relationship between tides and solunar periods.
- Use horizontally scrollable forecast timelines when necessary.
- Keep measurement labels visible during horizontal scrolling.
- Provide touch-friendly chart interactions.
- Allow the user to drag across the chart to inspect specific times.
- Make the weekly comparison table horizontally scrollable with sticky row labels.

Do not convert every forecast measurement into a separate mobile card.

Avoid excessive vertical scrolling caused by inefficient stacking.

The mobile experience should remain an information utility rather than a collection of oversized widgets.

Design for outdoor readability and strong contrast.

## 21. Search and location discovery

Location search should be fast and central to the application.

Implement a searchable location dropdown.

Example locations:

- Rudee Inlet, Virginia Beach, Virginia.
- Lynnhaven Inlet, Virginia Beach, Virginia.
- Virginia Beach Oceanfront, Virginia.
- Chesapeake Bay Bridge-Tunnel, Virginia.
- Ocean City Inlet, Maryland.
- Oregon Inlet, North Carolina.
- Hatteras Inlet, North Carolina.
- Key West, Florida.

Search results should contain:

- Location name.
- State or region.
- Country.
- Location type where useful.

Support keyboard navigation.

Display recently viewed locations when the search field is empty.

Do not require users to create an account.

Do not require location permissions before using the website.

A use-current-location option may be available, but it should be explicitly initiated by the user.

Only retrieve forecast data when a valid location is selected.

## 22. Loading, error, and unavailable states

The backend retrieves environmental data on demand and caches individual provider datasets.

Therefore, the frontend must handle different data-loading speeds.

When opening a previously unvisited location:

- Display the location header immediately.
- Preserve the final dashboard layout.
- Use subtle skeleton placeholders for pending measurements.
- Populate sections independently as their data becomes available.
- Avoid blocking the entire page while waiting for one provider.
- Avoid disruptive layout shifts.

When cached data is available:

- Display it immediately.
- Refresh expired datasets as needed.
- Avoid full-page loading screens.

When a provider fails:

- Continue displaying other available information.
- Display a compact section-specific error.
- Provide a retry action where appropriate.
- Show the age of previously cached data if it remains usable.

Clearly distinguish:

- Loading.
- Available.
- Stale.
- Unavailable.
- Error.

Do not show fake data as a fallback.

## 23. Settings and preferences

Implement a compact settings popover.

Allow users to configure:

- Wind units: knots, mph, km/h, m/s.
- Tide height units: feet or meters.
- Temperature units: Fahrenheit or Celsius.
- Time format: 12-hour or 24-hour.
- Preferred tidal window duration.
- Light or dark appearance.

Persist preferences using local storage.

Favorite locations and recently viewed locations should also use local storage.

No backend authentication or account system is required.

Changing units should update all relevant measurements consistently across the application.

## 24. Data transparency

The website should establish trust through transparent sourcing.

Display unobtrusive data source information throughout the application.

Potential providers include:

- NOAA CO-OPS for tide predictions and available tidal current information.
- National Weather Service for weather and wind forecasts.
- NOAA NDBC for available marine observations.
- Astronomical calculations for solar, lunar, and traditional solunar periods.

Include:

- Last updated timestamp.
- Provider name.
- Station identifier where relevant.
- Observation or forecast status.
- Location-specific timezone.

Distinguish predicted tide heights from observed water levels.

Distinguish forecast wind from measured wind.

Do not imply that all data is collected directly at the selected fishing location.

Data attribution should be functional and unobtrusive rather than visually dominant.

## 25. Frontend technology

Implement the frontend using:

- Next.js App Router.
- React.
- TypeScript.
- Tailwind CSS.
- CSS custom properties for design tokens.
- Lucide icons where appropriate.
- Apache ECharts for professional environmental charts.
- Reusable, typed React components.

Use shadcn/ui selectively for functional primitives such as popovers, search commands, dropdowns, and accessible controls.

Do not use the default shadcn dashboard aesthetic.

Customize components to match the professional environmental information design.

Keep the application modular and maintainable.

Separate visualization logic from data retrieval.

## 26. Suggested frontend component architecture

Organize the frontend into components such as:

- AppShell
- GlobalHeader
- LocationSearch
- SectionNavigation
- LocationHeader
- DateNavigator
- ConditionsSummary
- IntegratedForecast
- TideChart
- TidalWindowOverlay
- SolunarTimeline
- WindTimeline
- WeatherTimeline
- ForecastCrosshair
- TideEventTable
- FishingPeriodsTable
- WindCompass
- WindForecastChart
- HourlyWeatherTable
- WeeklyForecastMatrix
- WaterConditions
- AstronomySection
- DataSourceIndicator
- DataFreshnessIndicator
- UnitSettings
- FavoriteLocationButton
- ForecastSkeleton
- SectionErrorState

Use a shared selected-date state.

Use shared measurement-unit preferences.

Ensure all related timeline components synchronize correctly.

Avoid unnecessary abstraction or overengineering.

## 27. Backend integration expectations

The production backend will use Python, FastAPI, AWS Lambda, API Gateway, S3 caching, and CloudFront.

The backend will retrieve data on demand rather than continuously generating forecasts for every supported fishing location.

Do not implement the production backend in this prototype.

Instead, create a clean frontend data-access abstraction that can later connect to the real API.

Expected endpoints include:

- GET /v1/locations/search
- GET /v1/locations/{id}
- GET /v1/locations/{id}/forecast
- GET /v1/locations/{id}/tides
- GET /v1/locations/{id}/weather
- GET /v1/locations/{id}/astronomy

Use typed mock data and a mock API adapter for the initial design.

Keep mock data outside presentation components.

The frontend should not directly query NOAA or NWS.

Do not implement authentication, databases, serverless infrastructure, or payment systems.

## 28. Demonstration dataset

Use Rudee Inlet, Virginia Beach, Virginia, as the primary demonstration location.

Generate a realistic but explicitly labeled demonstration dataset containing:

- Seven days of forecasts.
- Continuous tidal height predictions.
- High and low tide events.
- Hourly weather forecasts.
- Hourly wind speeds and directions.
- Wind gusts.
- Major and minor solunar periods.
- Sunrise and sunset.
- Moonrise and moonset.
- Moon illumination.
- Water temperature where appropriate.

Ensure all timestamps are internally consistent.

High and low tide event times should correspond to the peaks and troughs of the mock tide curve.

Major and minor fishing periods should correspond to the mock astronomical events.

Hourly wind and weather data should align with the selected date.

Use realistic variations between days.

Do not generate random values every time a component renders.

The demonstration data should be deterministic and stored in a dedicated fixture.

Include a subtle prototype or demonstration-data indicator so that users do not mistake mock forecasts for actual environmental conditions.

## 29. Accessibility and performance

Follow modern accessibility practices.

Requirements include:

- Strong text contrast.
- Keyboard-accessible navigation.
- Accessible search controls.
- Visible focus indicators.
- Semantic headings.
- Appropriate ARIA labels.
- Accessible chart descriptions.
- Non-color indicators for important states.
- Touch-friendly controls.
- Reduced-motion support.

Prioritize performance.

Avoid unnecessary animation libraries.

Avoid large background images.

Avoid loading heavy chart components before they are needed.

Minimize layout shifts.

The application should feel responsive even on a mobile connection.

## 30. SEO and location page structure

Design the application to support indexable location-specific forecast pages.

Example URL:

`/us/virginia/virginia-beach/rudee-inlet`

Each location page should support descriptive metadata, including:

- Location name.
- Fishing times.
- Tide predictions.
- Wind forecast.
- Weather forecast.
- Geographic context.

The website should support organic search queries such as:

- Rudee Inlet fishing report.
- Rudee Inlet tides today.
- Best fishing times in Virginia Beach.
- Lynnhaven Inlet tide chart.
- Fishing forecast near me.

Do not compromise the application experience by inserting large blocks of generic SEO text above the forecast.

Useful location descriptions and explanatory content may appear below the primary environmental information.

## 31. Final design priorities

Prioritize the following in order:

1. Immediate access to useful information.
2. Excellent tidal visualization.
3. Clear alignment between tides and solunar periods.
4. Professional wind visualization.
5. Efficient seven-day comparison.
6. Information density without clutter.
7. Consistent typography and alignment.
8. Responsive mobile usability.
9. Transparent data sourcing.
10. Visual refinement.

The interface should be designed for someone who opens the website every day, not someone visiting a startup for the first time.

Every design decision should answer one question:

Does this make it easier for a fisherman to decide when and where to fish?

## 32. Deliverable

Generate a fully functional, high-fidelity frontend prototype.

The prototype should include:

- A complete desktop location dashboard.
- A responsive mobile layout.
- Functional location search using mock locations.
- Interactive tide charts.
- Synchronized environmental timelines.
- Date navigation.
- Weekly forecast selection.
- Unit preferences.
- Favorite locations.
- Sidebar anchor navigation.
- Scroll-spy behavior.
- Realistic demonstration data.
- Loading and unavailable states.
- Reusable React components.

Do not generate a marketing homepage.

Do not generate multiple disconnected dashboard pages.

Do not produce a generic collection of rounded cards.

Build one cohesive, continuous, professional environmental forecast report.

The final result should look like a mature fishing information service that has been carefully redesigned by an experienced product designer and data visualization specialist.

It should not look like an AI-generated SaaS template.

## Fishing activity and best fishing times

Defined in full in `docs/FISHING_ACTIVITY_METHODOLOGY.md` and implemented in `apps/web/lib/activity/`.

- Four-fish rating: 1/4 Low, 2/4 Moderate, 3/4 High, 4/4 Peak. Always four fish in a row, brand accent for active fish and a muted neutral for the rest, with a text label and an accessible description. One reusable `FishActivityRating` component (compact and standard).
- Overview figures, set openly on the page with no boxes or card borders (amended; replaces the bordered six-cell strip), in order: Predicted tide now (the day's range on other dates), the day's outlook as a fish count with the best time beneath (and "Now" on today), Next high, Next low (every high and low on other dates), Weather, Peak wind. Two columns on a phone with hairlines between rows, three on a tablet, one open row on wide screens.
- Hourly activity lane in the integrated forecast chart, aligned to the time axis: one fish per level in each hour (1 Low to 4 Peak), as a cluster in a wide hour and a short column in a narrow one, on a faint tint where the hour is High or Peak, with the contributing factors in the tooltip and pinned readout.
- Weekly planner: a rating and the day's best window for each day.
- Rating inputs are tide predictions, sunrise and sunset, and solunar periods only. Weather and hazards never enter it, the visitor's tidal-window setting never changes it, and missing inputs make it "unavailable", never Low.
