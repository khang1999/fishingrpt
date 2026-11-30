import type {
  AstronomyData,
  DataSource,
  Instant,
  LocalDate,
  TideData,
  WaterData,
  WeatherData,
} from "@/lib/types";

/** Shape of a generated demonstration fixture (fixtures/<spot-id>.json). */
export interface SpotFixture {
  spotId: string;
  timezone: string;
  /** First day of the forecast week before date shifting. */
  baseDate: LocalDate;
  /** First generated day; one day of padding precedes baseDate. */
  startDate: LocalDate;
  days: number;
  /** The fixture's "now": the latest water observation is just before it. */
  observedAt: Instant;
  tides: { source: DataSource; data: TideData };
  astronomy: { source: DataSource; data: AstronomyData };
  weather: { source: DataSource; data: WeatherData };
  water: { data: WaterData } | { unavailable: string };
}
