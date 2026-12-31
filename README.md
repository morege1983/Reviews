# SnapReview

Photo-first product reviews. Live at https://snapreviews-one.vercel.app

- `public/index.html`: the web app
- `api/app.js`: server API. Data and photos live in the private Vercel Blob store `snapreview-data`.
- Needs `BLOB_READ_WRITE_TOKEN` and `ADMIN_CODE` (unlocks moderation from the Profile page).
