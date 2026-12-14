# src

The app's source. Read `CLAUDE.md` and `docs/SPEC.md` first; this file is a map.

## Layers

Imports point downward only:

```
App.tsx
features/   screens and their parts (React)
  └─ stores/   app state (zustand), the only place that ties data, mesh and domain together
       ├─ domain/  pure TypeScript rules: no React, SDK, SQLite or I/O; `now` and `timeZone` are parameters
       ├─ data/    SQLite tables and the one internet module (`bookLookup.ts`)
       └─ mesh/    the only folder that imports `@offline-protocol/mesh-sdk`
ui/         shared components and the theme; used by features (and `App.tsx`)
config.ts   app id and limits
```

- Every file starts with `// SPDX-License-Identifier: AGPL-3.0-or-later`.
- Use `import type` for types.
- Tests live in `__tests__/`, mirroring these folders (see `__tests__/README.md`).
- Each folder has its own README with what lives there and how to change it.

## Where a change usually goes

| You want to… | Start in |
|---|---|
| Change a rule or a number (stats, Bloom, unlocks, layouts) | `domain/`, with a test in `__tests__/domain/` |
| Store something new on the phone | a migration in `data/migrations/`, then `data/`, then a store |
| Send or receive something over the mesh | `mesh/MeshService.ts`, both services, then a store's `attach…()` |
| Change a screen | `features/<area>/`; colours, type and spacing only from `ui/theme.ts` |
