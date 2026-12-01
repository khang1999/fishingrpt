# Fishing Report — Homepage, Navigation & Application Layout

## 1. Overall direction

Design the homepage and persistent application shell for Fishing Report (`fishingrpt.com`).

Fishing Report should feel like a professional fishing information terminal rather than a conventional website.

Take inspiration from:

- Windy for its immediate, application-first experience.
- Google Maps for intuitive location discovery.
- TradingView for persistent favorites and effortless switching between locations.
- Tides4Fishing for comprehensive information, but not its hierarchical navigation or outdated presentation.

The application should have two primary states:

1. Location discovery, when no fishing location has been selected.
2. Location forecast, when a fishing location has been selected.

Both states should share the same application shell, visual identity, navigation, and interaction patterns.

Do not redesign the existing forecast visualizations. Focus on how users enter the application, discover locations, navigate information, and switch between fishing destinations.

## 2. Homepage philosophy

The homepage is the product itself.

Do not create a traditional landing page containing:

- Hero sections.
- Marketing slogans.
- Feature advertisements.
- Promotional illustrations.
- Registration buttons.
- Pricing information.
- Calls to action encouraging users to sign up.
- Large decorative photographs.

A first-time visitor should immediately understand that this is a fishing forecast application and be able to start using it.

A returning visitor should immediately see their previously selected fishing location.

The website should never require an account or location permissions.

## 3. Persistent application shell

Use a consistent application shell across the entire website.

The desktop layout should consist of:

- A compact global header.
- A persistent left sidebar.
- A large main content area.
- An optional contextual right-side panel that appears only when necessary.

The main content area should receive the majority of the available screen width.

Avoid permanently displaying three columns of information.

The left sidebar should remain fixed while the main content scrolls vertically.

The global header should remain accessible throughout the experience.

Navigation should feel like moving around within a single application rather than visiting unrelated webpages.

## 4. Global header

Create a compact, professional header approximately 52–60px tall.

### Left side

Display the Fishing Report wordmark.

The wordmark is the Fishing Report mark with the name beside it in live text. It should be understated and recognizable; see [DESIGN.md](DESIGN.md) for the brand rules.

Clicking the wordmark should return users to the root homepage, which restores their last viewed forecast if available.

### Center

Display a persistent global location search field.

This is the most important navigation control in the entire application.

The search field should:

- Remain visible on every desktop page.
- Support autocomplete.
- Support partial location names.
- Support misspellings.
- Support cities, beaches, inlets, piers, bays, and ZIP codes.
- Display geographic context beneath each result.
- Support keyboard navigation.
- Be accessible through Cmd+K or Ctrl+K.

Use a descriptive placeholder:

“Search a city, inlet, beach, or fishing spot”

The search should feel like a professional application command bar, not an oversized marketing search field.

### Right side

Include compact controls for:

- Explore map.
- Use my location.
- Measurement units.
- Appearance settings.
- General preferences.

Use restrained icons and tooltips where appropriate.

Do not include a user avatar, profile menu, notification bell, or account-related controls.

## 5. First-time homepage

When a visitor has no previous location history and has not explicitly selected a fishing destination, display a search-first discovery workspace.

Do not automatically assume that the visitor lives near a particular fishing location.

Do not immediately request browser location permissions.

The homepage should remain useful without knowing anything about the visitor.

### Main content hierarchy

Organize the homepage in the following order:

1. Location search and discovery.
2. Featured fishing destinations.
3. A featured fishing forecast.
4. Optional geographic exploration.

### Primary search area

At the top of the main content area, display a compact heading:

“Fishing forecasts”

Below it, provide a prominent location search field.

This may be larger than the persistent header search, but should remain functional and restrained.

Below the search field, provide two secondary actions:

- Use my location.
- Explore on map.

These are alternative discovery mechanisms, not mandatory steps.

Do not create a full-screen search hero with excessive empty space.

### Featured fishing destinations

Display a small, curated collection of recognizable coastal fishing destinations.

For example:

- Virginia Beach, Virginia.
- Outer Banks, North Carolina.
- Key West, Florida.
- Galveston, Texas.
- Montauk, New York.
- San Diego, California.

Present these as compact text-based links or structured rows.

Do not create large destination cards with photographs.

Do not display hundreds of locations.

Do not require users to navigate through countries, states, counties, and cities.

The purpose of this section is to provide useful starting points, not reproduce an exhaustive geographic directory.

### Featured forecast

Below the featured destinations, display one actual location forecast preview.

Use Rudee Inlet, Virginia Beach, as the initial featured location.

Include:

- Location name.
- Today's date.
- A compact tide chart.
- High and low tide times.
- Major and minor fishing periods.
- Wind speed and direction.
- Weather conditions.
- A link to the complete forecast.

This section should demonstrate the actual usefulness of Fishing Report rather than describe its features through marketing copy.

Clearly identify it as a featured location, not the visitor's current location.

If no valid cached forecast is available, omit this section rather than displaying fabricated environmental information.

### Geographic exploration

Provide a compact entry point to the interactive location map.

Do not make the map the dominant homepage element.

Users who know their destination should use search.

Users who do not know the names of local fishing destinations should be able to explore geographically.

## 6. Returning visitor homepage

When a visitor has previously selected a fishing location, opening the root homepage should immediately restore that location's forecast dashboard.

For example, if the visitor previously viewed Rudee Inlet, opening `fishingrpt.com` should display today's Rudee Inlet forecast.

Do not show the first-time discovery homepage again unnecessarily.

Persist the following information locally:

- Last viewed location.
- Favorite locations.
- Recently viewed locations.
- Measurement preferences.
- Appearance preferences.

No account or authentication is required.

Always restore the current day's forecast rather than a historical date the visitor previously viewed.

An explicitly requested location URL should always take precedence over the saved location.

## 7. Left sidebar

The left sidebar is the primary persistent navigation system.

Use a width of approximately 200–230px on desktop.

The sidebar should feel like a professional application navigator, not a generic SaaS administration menu.

Use compact rows, subtle separators, restrained icons, and consistent typography.

Organize the sidebar into three functional groups.

### Group 1: Location navigation

At the top, provide:

- Explore locations.
- Current selected location, when applicable.

Explore locations should return to the discovery workspace without deleting the user's last viewed location.

The selected location should be clearly distinguished through typography and a restrained active-state treatment.

### Group 2: Personal locations

Include two compact sections:

**Favorites**

Display locations the visitor has explicitly bookmarked.

Each location should be selectable with one click.

Allow users to remove favorites through a subtle contextual control.

**Recently viewed**

Display the most recently selected fishing locations.

Order them by recency.

Limit the number displayed initially to approximately five locations.

Provide an expansion control if necessary.

Favorites and recent locations should remain visible regardless of which forecast section the visitor is currently viewing.

When a first-time visitor has no favorites or history, hide these empty sections rather than filling the sidebar with empty-state cards.

### Group 3: Forecast navigation

When a fishing location is selected, display a table of contents for its forecast.

Include:

- Overview.
- Tides.
- Fishing times.
- Wind.
- Weather.
- Weekly planner.
- Water conditions.
- Sun and moon.

These are anchor links within one continuously scrolling forecast report.

They are not separate tabs or independent pages.

Clicking an item should smoothly scroll the main content area to the corresponding section.

Implement scroll-spy behavior so the active navigation item reflects the section currently visible.

Do not hide forecast information behind tabs.

When no fishing location is selected, hide the forecast navigation group entirely.

### Sidebar footer

At the bottom of the sidebar, include compact secondary links:

- Settings.
- Data sources.
- About Fishing Report.

Keep these visually subordinate to location navigation.

Do not include promotional content or upgrade buttons.

## 8. Global location search behavior

Location search should be one of Fishing Report's strongest features.

When the search field receives focus, open an anchored search results panel.

If the search field is empty, display:

- Recently viewed locations.
- Favorite locations.
- A small selection of featured destinations.

As the visitor types, update matching results immediately.

Search should understand both specific fishing locations and broader geographic areas.

For example, searching “Virginia Beach” should return:

Virginia Beach, Virginia  
City

Rudee Inlet  
Virginia Beach, Virginia · Inlet

Lynnhaven Inlet  
Virginia Beach, Virginia · Inlet

Virginia Beach Fishing Pier  
Virginia Beach, Virginia · Pier

Sandbridge Beach  
Virginia Beach, Virginia · Beach

A user searching for a city should be able to discover supported fishing locations within or near that city without navigating additional geographic levels.

Search results should include:

- Primary location name.
- Geographic context.
- Location type.
- Distance when location information is explicitly available.

Use restrained location-type icons only when they improve scanning.

Do not display tide charts or environmental forecasts inside every search result.

The search panel should remain lightweight and fast.

Selecting a supported fishing location should:

1. Close the search panel.
2. Update the selected location.
3. Update the URL.
4. Retrieve the location forecast.
5. Update recent locations.
6. Scroll the main content area to the top.
7. Preserve the persistent application shell.

Do not force the user through an intermediate location detail page.

If the visitor selects a city rather than a specific supported fishing location, display a compact list of fishing destinations associated with that city.

Do not require further hierarchical browsing.

## 9. Interactive map experience

Provide an optional geographic exploration mode.

The map is a spatial location search tool, not the primary environmental visualization.

Do not implement a Windy-style animated wind map.

Instead, display supported fishing destinations on a clean geographic map.

Include:

- Inlets.
- Beaches.
- Fishing piers.
- Bays.
- Coastal waterways.
- Other supported fishing destinations.

Use marker clustering at lower zoom levels.

Reveal individual fishing locations as the visitor zooms in.

Avoid covering the map with hundreds of overlapping location labels.

The map should support:

- Panning.
- Zooming.
- Location search.
- Marker selection.
- Optional current-location centering.

Do not automatically request location permissions.

When opening the map without location information, display a broad view of supported coastal regions.

When opening the map from a selected fishing location, center the map around that location.

### Map selection behavior

Selecting a location marker should open a contextual preview panel.

Initially display:

- Location name.
- Geographic context.
- Location type.
- Favorite control.
- Open forecast action.

Do not automatically retrieve environmental forecasts for every visible marker.

An optional forecast preview may be retrieved when the visitor explicitly selects a marker.

Selecting “Open forecast” should transition directly to the full location forecast.

The map should remain optional throughout the application.

## 10. Contextual right-side panel

Do not permanently reserve screen space for a right sidebar.

Instead, use a contextual panel that appears only when it provides additional information or interaction.

Potential uses include:

- Selected map location preview.
- Nearby fishing locations.
- Location details.
- Data source and station information.

On desktop, the panel may slide in from the right or appear within the map workspace.

Use a width of approximately 300–360px.

The panel should have a clear close control.

Opening or closing it should not reset the selected location or lose the user's current context.

When viewing the full forecast dashboard, keep this panel closed by default so the environmental charts can use the available width.

Settings should generally use a compact popover rather than a permanent panel.

Search results should remain anchored to the global search field rather than opening an unrelated sidebar.

Avoid multiple simultaneously open panels.

## 11. Page navigation and URL structure

Maintain clear, shareable URLs.

Suggested routes:

- `/` — Restore the last viewed forecast or display first-time discovery.
- `/explore` — Search-first location discovery workspace.
- `/map` — Interactive geographic exploration.
- `/us/virginia/virginia-beach/rudee-inlet` — Location-specific forecast.

Location forecast sections should use anchors when appropriate:

- `#tides`
- `#fishing-times`
- `#wind`
- `#weather`
- `#weekly-planner`
- `#water-conditions`
- `#astronomy`

Geographic directory pages may exist for SEO, but should not be required for ordinary application navigation.

Changing a selected location should update the browser URL.

Browser back and forward navigation should behave predictably.

Users should be able to bookmark and share a specific fishing location.

Opening a shared location URL should immediately display that location's forecast.

Do not override shared URLs with locally stored preferences.

## 12. Navigation transitions

The application should feel persistent and responsive.

When switching between fishing locations:

- Keep the global header visible.
- Keep the sidebar visible.
- Preserve favorite and recent locations.
- Replace only the main forecast content.
- Update the location heading immediately.
- Display loading states only where necessary.

Avoid full-page loading screens.

Avoid unnecessary animations.

When moving between forecast sections, use continuous scrolling rather than page transitions.

When moving between discovery, map, and forecast experiences, preserve the application shell.

The user should never feel like they have left Fishing Report.

## 13. Responsive mobile navigation

On mobile, remove the persistent desktop sidebar.

Use a compact header containing:

- Navigation menu.
- Fishing Report wordmark.
- Location search.
- Optional settings access.

Opening the navigation menu should display a slide-out drawer containing:

- Current location.
- Explore locations.
- Favorites.
- Recently viewed locations.
- Forecast section navigation.
- Settings.

The drawer should close automatically after selecting a location or forecast section.

Location search should expand into a focused, full-width search interface when activated.

The mobile search experience should prioritize immediate results and comfortable touch targets.

For the map experience, display selected-location information in a bottom sheet rather than a desktop right-side panel.

Do not introduce a persistent bottom navigation bar unless it clearly improves usability.

Preserve as much vertical screen space as possible for actual fishing information.

## 14. Visual styling

Maintain the existing professional environmental information aesthetic.

Use:

- Flat surfaces.
- Subtle separators.
- Precise typography.
- Compact navigation rows.
- Restrained active states.
- Consistent alignment.
- Functional whitespace.

Avoid:

- Excessively rounded navigation elements.
- Large colorful sidebar icons.
- Decorative gradients.
- Floating cards.
- Generic SaaS dashboard styling.
- Oversized headings.
- Unnecessary badges.
- Excessive shadows.
- Marketing-oriented layouts.

Use the existing project color palette and semantic design tokens.

The navigation should remain visually neutral so the forecast information receives the most attention.

Use color primarily to communicate selected states, interactive controls, and meaningful environmental information.

## 15. Expected user journeys

### First-time visitor

Opens Fishing Report → searches for a fishing location → selects a result → immediately sees the complete forecast.

### Returning visitor

Opens Fishing Report → immediately sees today's forecast for the previously viewed location.

### Experienced fisherman

Opens Fishing Report → switches between favorite fishing locations using the sidebar → compares conditions.

### Traveling fisherman

Opens Fishing Report → searches for a city or opens the map → discovers nearby fishing destinations → selects a location → views its forecast.

### Visitor arriving through Google

Opens a location-specific search result → immediately sees the corresponding fishing forecast.

### Visitor denying location permissions

Continues using search, featured locations, and map exploration normally.

No functionality should depend on mandatory location access.

## 16. Final implementation requirements

Build the homepage and navigation as a cohesive extension of the existing forecast dashboard.

Implement:

- First-time discovery homepage.
- Returning visitor forecast restoration.
- Persistent application header.
- Global location search.
- Search results panel.
- Favorites.
- Recent locations.
- Persistent desktop sidebar.
- Forecast section anchor navigation.
- Scroll-spy behavior.
- Optional interactive map.
- Contextual location preview panel.
- Responsive mobile navigation drawer.
- Shareable location URLs.
- Local preference persistence.

Do not redesign the existing environmental charts.

Do not introduce a marketing landing page.

Do not implement hierarchical geographic navigation as the primary discovery experience.

The central design objective is to minimize the distance between opening Fishing Report and accessing useful fishing information.

The first visit should be about finding a location.

Every subsequent visit should be about immediately accessing fishing information.
