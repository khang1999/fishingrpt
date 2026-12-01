import { Figure, SolunarFigure } from "../Figures";

export default function Article() {
  return (
    <>
      <p>
        Major and minor fishing times, also called <strong>solunar periods</strong>, come from a theory published by
        John Alden Knight in the 1920s: that fish and game are more active at certain positions of the moon. The times
        are calculated from astronomy for your exact location, so they are precise, but they are a timetable of the
        moon&apos;s position, not a measurement of fish.
      </p>

      <Figure caption="Each day usually has two majors, centered on the moon passing overhead and underfoot, and two minors, centered on moonrise and moonset. Schematic.">
        <SolunarFigure />
      </Figure>

      <h2>Major periods</h2>
      <p>
        A major period is centered on the moment the moon crosses your meridian, either directly overhead (
        <strong>upper transit</strong>) or on the opposite side of the earth (<strong>lower transit</strong>, or
        underfoot). Fishing Report shows each major as two hours, one on either side of that moment.
      </p>

      <h2>Minor periods</h2>
      <p>
        A minor period is centered on <strong>moonrise</strong> or <strong>moonset</strong> and lasts about an hour.
        Some days have only one minor, because the moon can rise or set just after midnight and skip a calendar day.
      </p>

      <h2>Why they move every day</h2>
      <p>
        The moon returns to the same position about 50 minutes later each day, so every period shifts later by roughly
        that much. Around new and full moon, moonrise and moonset fall close to sunrise and sunset, so the minor periods
        line up with dawn and dusk; those days also bring the largest tidal ranges of the month.
      </p>

      <h2>Using them well</h2>
      <p>
        Treat solunar periods as one input alongside things that directly affect where fish feed: moving water around a
        tide change, low light at dawn and dusk, water temperature, and wind. When a major period overlaps the hours
        around a high or low tide, Fishing Report marks the overlap. Its fishing activity rating counts a solunar period as one of three
        factors beside moving water and low light, and gives overlap no bonus. Whether the combination matters for your
        species and spot is your call.
      </p>
    </>
  );
}
