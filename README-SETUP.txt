PKKMCAS ARTS RESULTS — CLOUDFLARE + GITHUB

UPLOAD THE CONTENTS OF THIS ZIP DIRECTLY INTO YOUR GITHUB REPOSITORY ROOT.
Do not upload the ZIP itself or an enclosing folder.

Correct root:
  public/
    index.html
    styles.css
    script.js
  src/
    index.js
  schema.sql
  wrangler.jsonc
  README-SETUP.txt

Before deploying:
1. Create Cloudflare D1 database: pkkmcas-arts-results.
2. Replace YOUR_ACTUAL_D1_DATABASE_ID in wrangler.jsonc with the real database ID.
3. Run schema.sql in the D1 database SQL console.
4. Connect the GitHub repository to Cloudflare Workers Builds.
5. Root directory: / (repository root). Build command: empty.
   Deploy command: npx wrangler deploy
6. Add encrypted Worker secrets:
   ADMIN_PASSWORD = your new strong admin password
   AUTH_SECRET = a random secret of at least 32 characters
   Never commit these secret values to GitHub.
7. Deploy the Worker.

The website is publicly viewable. Only the admin password allows saving.
Shared results are stored in D1 and visitor browsers refresh approximately every 5 seconds.
Do not reuse the old password embedded in the original HTML.
