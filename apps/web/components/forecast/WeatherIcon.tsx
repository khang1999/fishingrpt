import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudSun,
  Cloudy,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";

import { WEATHER_LABELS } from "@/lib/format/labels";
import type { WeatherCondition } from "@/lib/types";
import { cn } from "@/lib/utils";

const DAY: Record<WeatherCondition, LucideIcon> = {
  clear: Sun,
  "mostly-clear": CloudSun,
  "partly-cloudy": CloudSun,
  "mostly-cloudy": Cloudy,
  overcast: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  "heavy-rain": CloudRainWind,
  thunderstorm: CloudLightning,
};

const NIGHT: Partial<Record<WeatherCondition, LucideIcon>> = {
  clear: Moon,
  "mostly-clear": CloudMoon,
  "partly-cloudy": CloudMoon,
};

export function WeatherIcon({
  condition,
  daylight = true,
  className,
  labelled = false,
}: {
  condition: WeatherCondition;
  daylight?: boolean;
  className?: string;
  /** Expose the condition to assistive technology when no adjacent text names it. */
  labelled?: boolean;
}) {
  const Icon = (!daylight && NIGHT[condition]) || DAY[condition];
  return (
    <Icon
      aria-hidden={!labelled}
      aria-label={labelled ? WEATHER_LABELS[condition] : undefined}
      role={labelled ? "img" : undefined}
      className={cn("shrink-0", className)}
      strokeWidth={1.6}
    />
  );
}
