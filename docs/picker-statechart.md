# tsukihi-picker statechart

Agreed design. The picker's behaviour as states and events, before any UI
code. Once agreed, it becomes a pure function in the core,
`next(state, event) → state`, and the component only draws what it returns.

Names match the feature map of the Paper design thread. The parts are: field,
trigger button, popover / phone sheet, header, weekday row, month grid, day
cell, time field, zone label, zone selector and footer.

## Range mode

```mermaid
stateDiagram-v2
    [*] --> closed
    closed --> awaitingStart: OPEN
    state open {
        awaitingStart --> awaitingEnd: PICK(day)
        awaitingEnd --> awaitingEnd: HOVER(day) / preview band
        awaitingEnd --> complete: PICK(day) / swap if before start
        awaitingEnd --> awaitingStart: CLEAR / commit empty
        complete --> awaitingEnd: PICK(day) / new start
        complete --> awaitingStart: CLEAR / commit empty
    }
    complete --> closed: auto on desktop / DONE on phone
    open --> closed: CANCEL (Escape, outside click) / restore committed value
```

- **committed value**: the range the form submits. It changes on
  `complete` (desktop), `DONE` (phone) and `CLEAR`. `CANCEL` restores it to
  what it was when the picker opened, or after the last `CLEAR`.
- **CLEAR** empties the committed value at once. From an open state it
  leaves the picker open in `awaitingStart`. While closed it stays closed
  (an emptied field sends it).
- **swap**: picking an end before the start swaps them (core:
  `selectRangeDay`). A range can't be inverted.
- **disabled days**: `PICK` on a disabled, before-min or after-max day
  only moves focus to that day. Disabled days stay focusable, so a later
  Enter must act on the day that has focus. `PICK` that would make a range span a disabled day is refused
  with the problem from `checkRange` (shown as a message, state unchanged).

## Single-date mode

```mermaid
stateDiagram-v2
    [*] --> closed
    closed --> open: OPEN
    open --> closed: PICK(day) / commit
    open --> closed: CANCEL / restore
    open --> open: CLEAR / commit empty
```

With the opt-in native fallback on phones, single-date mode uses the native
picker instead and none of this runs.

## Date-time mode

```mermaid
stateDiagram-v2
    [*] --> closed
    closed --> editing: OPEN
    state editing {
        [*] --> grid
        grid --> grid: PICK(day)
        grid --> time: focus time field
        time --> grid: focus month grid
        time --> zoneSelector: PANEL(zones) (only with the zone selector enabled)
        zoneSelector --> time: ZONE_PICK(zone) / PANEL(time)
        grid --> grid: CLEAR / commit empty
    }
    editing --> closed: DONE / commit date + time + zone
    editing --> closed: CANCEL / restore
```

Picking a day doesn't close it: the time still needs setting, so `DONE` (or
Enter in the time field) commits.

## Typed input (all modes)

```mermaid
stateDiagram-v2
    valid --> invalid: TYPE(text) that doesn't parse
    invalid --> valid: TYPE(text) that parses
    invalid --> valid: blur / restore committed value
```

Typing in the field parses in the user's locale. `invalid` shows a message
and never changes the committed value. A value that parses commits at
once, also while the picker is open, so `CANCEL` keeps it. This is how a
native input commits on change.

## Events

| Event               | From                                                                                                        | Notes                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `OPEN`              | trigger button, Alt+Down, tap on phone                                                                      | focus goes to the selected day, else today, else the first enabled day                                 |
| `CANCEL`            | Escape, click outside, phone sheet swipe down                                                               | restores the committed value                                                                           |
| `PICK(day)`         | click, tap, Enter or Space on a day cell                                                                    |                                                                                                        |
| `HOVER(day)`        | pointer over a day cell, or keyboard focus while `awaitingEnd`                                              | drives the preview band                                                                                |
| `MOVE(dir)`         | arrows (day, week), Page Up/Down and the header buttons (month), Shift+Page Up/Down (year), Home/End (week) | moves keyboard focus, crosses months, skips nothing (disabled days stay focusable but can't be picked) |
| `SHOW_MONTH(month)` | the month and year wheel                                                                                    | moves focus to the same day in `month`, shortened to fit a shorter month                               |
| `CLEAR`             | footer Clear, or a field emptied while closed                                                               | empties the committed value immediately. An open picker stays open, a closed one stays closed          |
| `DONE`              | footer Done (phone, date-time)                                                                              |                                                                                                        |
| `TYPE(text)`        | the field                                                                                                   | the component parses it. A value that parses arrives as `SET_DATE`, `SET_RANGE` or `SET_DATETIME`      |
| `ZONE_PICK(zone)`   | zone selector                                                                                               | opt-in. `PANEL(zones)` opens the list, `PANEL(time)` closes it                                         |

## In the core

`src/core/picker.ts` holds range and single-date mode as `nextPicker(state,
event, config)`. Date-time mode is in `src/core/picker-datetime.ts`. `src/core/typed.ts` parses typed text (`parseTypedDate`,
`parseTypedTime`). The component keeps the field's text and message, and
sends a value that parses as a `SET_*` event. The reducer commits it only
when the constraints allow it (and, for a date and time, when the wall time
exists). The types keep some rules true without a test:

- `PickerState.view` has one `focus`, so exactly one day is focusable.
- The visible month is `startOfMonth(focus)`, so it always holds the focus.
- A single-date picker can't hold a range, and the preview day exists only
  while a range waits for its end.

`DONE` before a range is complete closes the picker and keeps the committed
value. `DONE` checks the picked days against the current constraints again,
because `min`, `max` or the disabled days can change while the picker is
open. If the check fails, the picker stays open and shows the problem.

In date-time mode, `PANEL(grid / time / zones)` moves focus between the
grid, the time field and the zone list (only with the zone selector on). `TIME(time)` sets the time. `DONE` refuses with a problem
and stays open when it can't commit:

- `no-day`: no day picked yet, or the picked day is no longer selectable.
- `no-time`: no time set yet.
- `skipped-time`: the clocks skip that time in that zone (daylight saving).
  A repeated time commits: the code that turns it into an instant picks a
  `Disambiguation`.

The month and year wheel is the component's own view state, like the zone
list, so the core has no state for it. The header's title opens it in place
of the grid. Its arrow keys send `MOVE` by a month or a year. A column that
comes to rest sends `SHOW_MONTH`. So the grid behind the wheel always shows
the wheel's month. Escape, Enter and Space close the wheel first, and a second
Escape closes the picker. The wheel starts closed each time the picker opens.

`test/core/picker-walk.test.ts` checks the other rules on every state it
can reach.

## Rules the exhaustive state walk will check

- Exactly one day cell is focusable (roving tabindex) whenever the picker is open.
- A complete range never ends before it starts and never contains a refused day.
- A disabled day is never part of the committed value.
- `CANCEL` from any state leaves the committed value as it was at `OPEN`, or empty if `CLEAR` happened since.
- The visible month always contains the focused day.

## Decisions

1. Escape while `awaitingEnd` closes the picker and restores the committed
   value, like Escape anywhere else (ARIA dialog pattern). Decided 2026-12-15.
2. On desktop, a range picker closes on the second pick. There is no Done
   button. The phone sheet and date-time mode keep Done. Decided 2026-12-15.
3. Clear empties the committed value immediately and the picker stays open
   for a new pick. Escape can't bring the old value back. Decided 2026-12-15.
