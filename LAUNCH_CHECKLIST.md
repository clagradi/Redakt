# Redakt release checklist

## Before merging

- Run `npm ci`, install Chromium and run `npm run check` without live account variables.
- Inspect the desktop and phone layouts in `output/playwright/`.
- Require a passing CI run on the pull request. Confirm any attached deployment preview builds successfully.

## After deployment

- Confirm the production alias serves the merged commit. Open the fictional sample, review its suggestions and check that the PDF worker loads from the app’s origin.
- Verify that the sign-in dialog describes the configured account mode. A public paid deployment needs the Supabase and Stripe configuration in [SETUP.md](SETUP.md).
- In an isolated test environment, check magic link sign-in, three free exports, the upgrade prompt and the annual subscription lifecycle using test credentials only.
- Review a downloaded copy at high zoom. Check the receipt against that exact file, then confirm the optional password is required.

Use synthetic documents for verification. Keep real documents, receipts, sign-in links and billing secrets out of screenshots and logs.
