# FitMe

A personal training, nutrition and progress tracker. It installs on Android from Chrome, works offline and keeps all data on the phone.

## Run it

Needs Node.js 22 or newer.

    npm install
    npm run dev        # development
    npm test           # logic and data tests
    npm run build      # finished app in dist/
    npm run preview    # serve dist/ locally

`dist/` works from any static HTTPS host, in any folder.

## Where things are

- `src/engine/`: calculations with no UI (progression, targets, meal planner, coach)
- `src/data/`: exercises (`exercises.ts` and `exercises-more.ts`; never rename or remove an id), splits, foods, recipes
- `src/db/`: storage, backup, import, snapshots, example data
- `src/pages/`, `src/ui/`: screens and shared controls

## Food values

Foods tagged USDA use USDA FoodData Central values. Label, recipe and price values are estimates and can be edited in the app.

## Changing the data format

Raise the Dexie version in `src/db/db.ts` and `SCHEMA_VERSION` in `src/db/backup.ts`, then add a step to `migrateBackup`.
