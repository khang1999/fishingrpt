import { Figure, SlackWaterFigure } from "../Figures";

export default function Article() {
  return (
    <>
      <p>
        <strong>Slack water</strong> is the short time when the tidal current is close to still before it reverses. It
        is easy to assume slack happens exactly at high and low tide, but at many inlets and bays it does not, and the
        difference matters if you fish moving water.
      </p>

      <Figure caption="Tide height and tidal current through a day. Above the line the current floods in; below it, it ebbs out. Here the current keeps flowing for over an hour after each high and low, so slack (shaded) comes later. Schematic.">
        <SlackWaterFigure />
      </Figure>

      <h2>Why slack lags the tide</h2>
      <p>
        A tide is the up-and-down movement of the water level; a current is the horizontal flow that moves water in and
        out. In narrow inlets and long bays, water keeps flowing in for a while after the ocean outside has started to
        fall, because the bay behind is still lower and filling. The lag can range from minutes on an open beach to two
        hours or more far up an estuary, and it differs between the flood and the ebb.
      </p>

      <h2>Tide stage versus current speed</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>High and low tide</strong> are the highest and lowest water levels, read from a tide table.
        </li>
        <li>
          <strong>Maximum flood and ebb</strong> are the strongest currents, usually somewhere between the high and the
          low.
        </li>
        <li>
          <strong>Slack</strong> is the turn between them, read from a tidal current prediction rather than a tide
          table.
        </li>
      </ul>

      <h2>How anglers use it</h2>
      <p>
        Many anglers favor the hours on either side of a tide change, when current moves bait past structure such as
        jetties, bridge pilings and channel edges. Others prefer slack itself for fishing deep water or using lighter
        weights, because bait stays put and lines hang straight. Neither is a rule; local knowledge of each spot beats
        any general pattern.
      </p>
      <p>
        Where a nearby NOAA current station exists, Fishing Report lists its predicted slack, maximum flood and maximum
        ebb times in the water conditions section, separately from the tide table.
      </p>
    </>
  );
}
