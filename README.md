# SnagReview

Photo-first product reviews. Live at https://snagreview.vercel.app

- `public/index.html`: the web app
- `api/app.js`: server API. Data and photos live in the private Vercel Blob store `snapreview-data`.
- Needs `BLOB_READ_WRITE_TOKEN` and `ADMIN_CODE` (unlocks moderation from the Profile page).
- Needs `FEEDBACK_ADMIN_CODE` to open `/admin/feedback` and read beta feedback. Set it in the Vercel project environment variables; never commit the value.
