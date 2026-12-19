# Redakt

**[Try Redakt in your browser](https://redakt-delta.vercel.app/)**

Open a PDF, cover private details and download a flattened copy. To explore the editor without using your own files, choose **Try the sample PDF**.

![Redakt and the sample collaborator record with names and contact details covered](docs/redakt.png)

## Review a document

1. Open a PDF or drop one on the page. Select words directly, or use **Draw** for signatures and scanned areas.
2. Use **Find** for a repeated phrase such as `Maya Chen`. **Detect details** groups potential matches by category. Read the surrounding text and keep only the suggestions you want to apply.
3. Inspect each page. **Undo** reverses an entire batch of marks. **Erase** removes individual marks.
4. Sign in to export. Choose a neutral filename, add an optional password or receipt and open the downloaded copy before sharing it.

[See the review screen](docs/review.png) · [Local setup](#run-locally) · [Account and billing setup](SETUP.md)

## What leaves the browser

The PDF worker, fonts and rendering code come from the app itself. Parsing, suggestions and drawing run in the current tab. The editor keeps the source in memory and does not upload documents or save an editing session. Closing the tab discards that work.

On configured deployments, Supabase handles sign-in and export counts. Stripe handles subscriptions. The free allowance is three exports each month. The annual plan is $9. Without Supabase, the local demo stores the test account and its counter in browser storage and sends no email.

The optional JSON receipt includes the chosen filename, the output SHA-256 digest, time and region coordinates. Keep it separate from the PDF if those details are sensitive. It excludes the account email, password and extracted text.

## What the copy preserves

Each page is rendered at 2× scale. Masks are rounded outward to whole pixels and painted over the page before it is embedded as a single PNG in a fresh PDF. The paper dimensions are preserved. Source text layers, attachments and metadata are not copied. Interactive fields, searchable text and digital signatures do not survive rasterization.

- Suggestions are pattern matches. They can miss details and can flag unrelated words. Check the visible page, including headers, images and handwriting.
- There is no OCR. Mark image-only pages by hand. Open an unlocked source if the original requires a password.
- Limits apply to the first of 40 MiB, 80 pages, 120 million rendered pixels or 10,000 pixels per page edge. Browser memory may impose smaller limits.
- A password protects the exported file. It cannot replace checking that all sensitive pixels are covered. Redakt cannot recover a lost password.

## Run locally

Use Node.js 24 and the committed npm lockfile.

```sh
npm ci
npm run dev
```

For the full local check, leave `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` unset. The browser test requires the local account fallback.

```sh
npx playwright install chromium
npm run check
```

The check runs Vitest, TypeScript, Vite and a production preview in Chromium with the Vercel response headers. It exercises drawing, undo, phrase search, grouped suggestions and mobile layouts. It downloads the files, compares the receipt to the PDF, reopens the copy and inspects the masked pixels. It also checks the password-protected version. The local browser test rejects external requests and makes no live payment.

The document pipeline lives in [src/pdf](src/pdf), the suggestion rules in [src/review.ts](src/review.ts) and the end-to-end checks in [scripts/check-browser.mjs](scripts/check-browser.mjs).
