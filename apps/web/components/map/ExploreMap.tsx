"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  getVersion,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { readChartColors } from "@/components/forecast/chart-theme";
import { SPOTS, SPOT_TYPE_LABELS, spotContext } from "@/lib/catalog";
import { DESKTOP_QUERY } from "@/lib/hooks/useMediaQuery";
import type { Coordinates } from "@/lib/types";

setWorkerUrl(`/vendor/maplibre-gl-worker-${getVersion()}.mjs`);

const STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

const SOURCE = "spots";
const FONT = ["Noto Sans Regular"];

const GEOJSON: GeoJSON.FeatureCollection<GeoJSON.Point> = {
  type: "FeatureCollection",
  features: SPOTS.map((s) => ({
    type: "Feature",
    id: s.id,
    geometry: { type: "Point", coordinates: [s.coordinates.lon, s.coordinates.lat] },
    properties: { id: s.id, name: s.name, context: `${spotContext(s)} · ${SPOT_TYPE_LABELS[s.type]}` },
  })),
};

function catalogBounds(): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const s of SPOTS) bounds.extend([s.coordinates.lon, s.coordinates.lat]);
  return bounds;
}

export interface ExploreMapProps {
  /** Spot to center on when the map opens, e.g. when opened from a forecast. */
  initialSpotId: string | null;
  selectedId: string | null;
  onSelect: (spotId: string) => void;
  appearance: "light" | "dark";
  userCoords: Coordinates | null;
  onError: (message: string) => void;
}

function addLayers(map: MapLibreMap) {
  const c = readChartColors();
  if (!map.getSource(SOURCE)) {
    map.addSource(SOURCE, {
      type: "geojson",
      data: GEOJSON,
      cluster: true,
      clusterRadius: 44,
      clusterMaxZoom: 8,
      promoteId: "id",
    });
  }
  map.addLayer({
    id: "clusters",
    type: "circle",
    source: SOURCE,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": c.accent,
      "circle-opacity": 0.88,
      "circle-radius": ["step", ["get", "point_count"], 13, 4, 16, 8, 19],
      "circle-stroke-color": c.surface,
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "cluster-count",
    type: "symbol",
    source: SOURCE,
    filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": FONT, "text-size": 12 },
    paint: { "text-color": "#ffffff" },
  });
  map.addLayer({
    id: "spot-points",
    type: "circle",
    source: SOURCE,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": c.accent,
      "circle-radius": ["case", ["boolean", ["feature-state", "selected"], false], 8, 5.5],
      "circle-stroke-color": ["case", ["boolean", ["feature-state", "selected"], false], c.ink, c.surface],
      "circle-stroke-width": ["case", ["boolean", ["feature-state", "selected"], false], 2.5, 2],
    },
  });
  map.addLayer({
    id: "spot-labels",
    type: "symbol",
    source: SOURCE,
    filter: ["!", ["has", "point_count"]],
    minzoom: 7,
    layout: {
      "text-field": ["get", "name"],
      "text-font": FONT,
      "text-size": 12,
      "text-offset": [0, 1.1],
      "text-anchor": "top",
      "text-optional": true,
    },
    paint: { "text-color": c.ink, "text-halo-color": c.surface, "text-halo-width": 1.5 },
  });
}

/** Catalog spots on a clean basemap, clustered at low zoom. Never fetches forecasts per marker. */
export default function ExploreMap({
  initialSpotId,
  selectedId,
  onSelect,
  appearance,
  userCoords,
  onError,
}: ExploreMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const selectedRef = useRef<string | null>(selectedId);
  const onSelectRef = useRef(onSelect);
  const userMarker = useRef<Marker | null>(null);
  const [styleKey, setStyleKey] = useState(0);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const initial = initialSpotId ? SPOTS.find((s) => s.id === initialSpotId) : undefined;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: el,
        style: STYLES[appearance],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        ...(initial
          ? { center: [initial.coordinates.lon, initial.coordinates.lat], zoom: 10 }
          : { bounds: catalogBounds(), fitBoundsOptions: { padding: 64 } }),
      });
    } catch {
      onError("The map could not be displayed in this browser. Search still works.");
      return;
    }
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    map.touchZoomRotate.disableRotation();

    map.on("style.load", () => {
      addLayers(map);
      setStyleKey((k) => k + 1);
    });

    map.on("click", "clusters", async (event: MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      const id = feature?.properties?.cluster_id as number | undefined;
      if (id === undefined || feature?.geometry.type !== "Point") return;
      const zoom = await (map.getSource(SOURCE) as GeoJSONSource).getClusterExpansionZoom(id);
      map.easeTo({ center: feature.geometry.coordinates as [number, number], zoom });
    });
    map.on("click", "spot-points", (event: MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties?.id as string | undefined;
      if (id) onSelectRef.current(id);
    });
    for (const layer of ["clusters", "spot-points"]) {
      map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
    }

    const observer = new ResizeObserver(() => map.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once; later prop changes are applied by the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (map) map.setStyle(STYLES[appearance]);
  }, [appearance]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE)) return;
    const previous = selectedRef.current;
    if (previous && previous !== selectedId) map.setFeatureState({ source: SOURCE, id: previous }, { selected: false });
    if (selectedId) {
      map.setFeatureState({ source: SOURCE, id: selectedId }, { selected: true });
      const spot = SPOTS.find((s) => s.id === selectedId);
      if (spot && previous !== selectedId) {
        // On small screens the preview is a bottom sheet, so keep the marker in the visible top part
        const sheet = window.matchMedia(DESKTOP_QUERY).matches ? 0 : map.getContainer().clientHeight * 0.55;
        map.easeTo({
          center: [spot.coordinates.lon, spot.coordinates.lat],
          zoom: Math.max(map.getZoom(), 9),
          padding: { top: 0, right: 0, left: 0, bottom: sheet },
        });
      }
    }
    selectedRef.current = selectedId;
  }, [selectedId, styleKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userCoords) return;
    if (!userMarker.current) {
      const dot = document.createElement("div");
      dot.setAttribute("aria-label", "Your location");
      dot.style.cssText =
        "width:14px;height:14px;border-radius:9999px;background:var(--tide);border:2px solid var(--surface);box-shadow:0 0 0 1px var(--tide)";
      userMarker.current = new Marker({ element: dot });
    }
    userMarker.current.setLngLat([userCoords.lon, userCoords.lat]).addTo(map);
    map.flyTo({ center: [userCoords.lon, userCoords.lat], zoom: 9 });
  }, [userCoords]);

  // MapLibre's stylesheet sets the container to position: relative, so it fills an absolute wrapper
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
