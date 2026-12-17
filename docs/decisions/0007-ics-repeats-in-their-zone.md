# 0007: Repeating .ics events in their zone

Decided: 2026-12. Checked by: `test/core/ics-repeat.test.ts`, the ical.js
oracle in `test/core/repeat-oracles.test.ts` and the fixtures in
`test/fixtures/ics/`.

A repeating timed event has to keep its wall time across daylight saving.
A weekly call at 09:00 in Warsaw stays at 09:00 in summer. UTC can't say
that, so a repeating timed event is written with `TZID` and a `VTIMEZONE`.
One-off timed events stay in UTC (decision 0004).

The core builds the VTIMEZONE from the browser's zone data (Temporal):

- When the zone changes on the same weekday rule every year, two
  observances with a yearly `RRULE` describe it. The rule is checked
  against every real change until the event ends, or for 30 years when it
  doesn't end. A zone that stops changing (Apia in 2021) gets a list.
- Otherwise each change is listed, up to 200 years ahead.
- A zone with no changes gets one fixed observance.

The length goes out as an exact `DURATION`, not `DTEND`. An end in
another zone or in a repeated hour then keeps its length.

`DTSTART` keeps the wall time as given. RFC 5545 reads a skipped wall
time with the offset before the gap, and a repeated one at its first pass.
That is the `compatible` choice. A start that the caller resolved to the
other side can't be written, so `toICS` gives `time-rejected` and doesn't
move the event.

All-day events repeat by date and need no zone.
