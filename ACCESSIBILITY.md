# Accessibility

The `<tsukihi-picker>` element must work for everyone: with a keyboard, a
screen reader, touch, zoom and in any language. The goal is
[WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA. No outside audit checked this yet.

The picker element is not on npm yet. Version 0.0.x holds the headless core
only. This statement describes the element in this repository.

## What the picker does

Keyboard

- The calendar follows the [date picker dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/)
  of the ARIA Authoring Practices Guide.
- Arrow keys move by day and week. Page Up and Page Down move by month, and
  with Shift by year. Home and End go to the start and end of the week.
- Enter or Space picks the day. Escape closes the calendar and keeps the
  value from before it opened.
- In right-to-left languages, the left and right arrows follow the screen.
- Only one day in the grid is in the tab order. Focus stays on a button
  when the month changes.
- The time zone list works with the arrow keys and Enter.

Screen readers

- The calendar is a dialog, named by its month and year heading. The
  heading announces a new month.
- Each day button has the full date as its name, such as "Thursday,
  24 December 2026".
- Picked days, today and unavailable days have `aria-pressed`,
  `aria-current` and `aria-disabled`. Unavailable days stay focusable.
- A typed value that does not parse keeps the text and shows a message
  under the field. The field gets `aria-invalid`. Screen readers read the
  message with the field and announce it when it changes.
- Screen readers announce the range summary on the phone sheet when it
  changes.

Touch, zoom and theme

- Buttons and day cells are at least 44 by 44 CSS pixels.
- Text inputs use 16px or more, so iOS does not zoom on focus. The picker
  never turns off zoom.
- People can type a date in their own format, as an alternative to the
  calendar.
- Focus has a visible ring.
- The dark theme follows `prefers-color-scheme`. The picker has no motion.
- Dates, words and digits follow the page's language with `Intl`.

## How we test it

The browser tests run in Chromium and WebKit with Playwright
(`test/component/*.browser.test.ts`). They cover keyboard use, focus,
right-to-left arrows, form reset, disabled fieldsets, input text size and
error messages. `npm run ci` runs them on each change.

## Known limitations

- No automated check measures colour contrast or runs an accessibility
  rule engine.
- No one tested the picker with VoiceOver, NVDA, JAWS or TalkBack yet.
- Windows high contrast mode (`forced-colors`) has no special styles yet.
- The picker supports current Safari and iOS (27.3 or later) and current
  Chromium. Other browsers are not tested.

## Report a barrier

If something stops you from using the picker, please tell us. Open an
[accessibility issue](https://github.com/themagicianscode/tsukihi/issues/new?template=accessibility.yml).
Say which browser, assistive technology and language you use, and what
happened. A barrier is a bug, and it gets the same priority as other bugs.
