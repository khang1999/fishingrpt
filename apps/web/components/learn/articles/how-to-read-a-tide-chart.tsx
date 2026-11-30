import Link from "next/link";

import { Figure, TideChartFigure } from "../Figures";

export default function Article() {
  return (
    <>
      <p>
        A tide chart plots the <strong>predicted water level</strong> at one place over time. Time runs left to right,
        height runs bottom to top, and the curve shows how far the water is expected to rise and fall through the day.
      </p>

      <Figure caption="A typical day on the US East Coast: two high and two low tides of slightly different heights. Schematic, not a real station.">
        <TideChartFigure />
      </Figure>

      <h2>Highs, lows and the time between them</h2>
      <p>
        The peaks are <strong>high tides</strong> and the troughs are <strong>low tides</strong>. Most of the Atlantic
        coast has two of each a day, roughly 6 hours 12 minutes apart, because the tide follows the moon&apos;s lunar
        day of about 24 hours 50 minutes. That is also why the tides arrive about 50 minutes later each day. The Gulf of
        Mexico and the Pacific coast often have one high and one low, or two of very different sizes.
      </p>
      <p>
        Water rising toward high tide is the <strong>flood</strong>; water falling toward low tide is the{" "}
        <strong>ebb</strong>. The difference between a high and the next low is the <strong>range</strong>, and a bigger
        range usually means stronger tidal currents.
      </p>

      <h2>What zero means</h2>
      <p>
        Heights in the United States are measured from <strong>mean lower low water (MLLW)</strong>: the average height
        of the lower of each day&apos;s two low tides over a 19-year period. Zero is not the sea floor or mean sea
        level. A <strong>negative tide</strong>, such as &minus;0.4 ft, means the water is expected to drop below that
        average, which happens around new and full moons and exposes more flats and structure than usual.
      </p>

      <h2>How far to trust a prediction</h2>
      <p>
        Tide predictions come from the astronomical forces alone. Strong onshore wind can pile water up above the
        prediction and offshore wind can push it lower; low air pressure raises the water slightly. The prediction also
        belongs to a specific station, which may be a few miles from where you fish, and timing can differ inside
        inlets, creeks and bays.
      </p>
      <p>
        On a <Link href="/us/">Fishing Report forecast</Link>, the station and its distance are listed under the chart,
        the shaded bands mark the hours around each high and low, and you can click any hour to pin its conditions.
      </p>
    </>
  );
}
