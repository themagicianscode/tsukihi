# koyomi

A modular almanac for web interfaces: date, date range and date-time pickers with
time zones, calendar (.ics) export and map links, with zero runtime dependencies.

Status: early development. The core module is being built first; the
`koyomi-picker` Web Component follows.

## Development

Requires Node 22.12 or later.

```sh
npm install
npm run ci          # everything below, in order
npm run check:deps  # fails if any runtime dependency sneaks in
npm run typecheck   # TypeScript 7, strictest settings
npm test            # Vitest unit and property-based tests
npm run build       # compiles src/ to dist/
```

There is no hosted CI yet: `npm run ci` is run before every push.
