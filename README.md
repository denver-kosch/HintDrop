# HintDrop

HintDrop is a mobile wishlist app for iOS and Android. Create a list, save gift ideas, and share the list so recipients can reserve gifts without spoiling the surprise.

## Run locally

Install dependencies with `pnpm install`. Use `.env.example` for the Expo API settings. In your local `.env`, also set `SERVER_PORT`, the PostgreSQL `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASS`, and an app `SECRET`. Then run `pnpm all` from the project root. Scan the Expo QR code to open the app on your phone. To run the two parts separately, use `pnpm front` and `pnpm back`.

## Where things live

- `app/`: Screens. `app/_layout.tsx` defines the navigators and routes.
- `components/`: Reusable controls and dialogs. Screen-specific pieces can stay in the screen.
- `styles.tsx`: Theme, colors, and styles. Screens call the matching `use…Styles` hook.
- `services/apiCall.ts`: The app's backend requests. `types.tsx` holds shared types.
- `backend/api/`: Express handlers. `backend/models.js` defines the Sequelize models, and `backend/migrations/` contains database repairs.

For a quick type check, run `pnpm exec tsc --noEmit`.
