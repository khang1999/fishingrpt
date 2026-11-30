"use client";

import { Star } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

export function FavoriteLocationButton({ spotId, name }: { spotId: string; name: string }) {
  const { favorites, toggleFavorite } = usePreferences();
  const active = favorites.includes(spotId);
  const label = active ? `Remove ${name} from favorites` : `Add ${name} to favorites`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          onClick={() => toggleFavorite(spotId)}
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-md hover:bg-surface-sunken",
            active ? "text-solunar-major" : "text-ink-muted hover:text-ink",
          )}
        >
          <Star aria-hidden className="size-[18px]" strokeWidth={1.75} fill={active ? "currentColor" : "none"} />
        </button>
      </TooltipTrigger>
      <TooltipContent>{active ? "Remove from favorites" : "Add to favorites"}</TooltipContent>
    </Tooltip>
  );
}
