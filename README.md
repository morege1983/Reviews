# SnapReview

Photo-first product reviews. Live at https://snapreviews-one.vercel.app

- `public/index.html`: the web app
- `api/app.js`: server API. Creates its own tables in the private `snapreview` schema on first run.
- Uses `POSTGRES_URL` from the Supabase integration on Vercel. `ADMIN_CODE` unlocks moderation from the Profile page.
