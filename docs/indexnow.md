# IndexNow

The public root key file verifies Pollybase ownership. Its value is intentionally public. The submission tool checks the deployed key before notifying participating search engines.

After deploying public content, run the following command from the repository.

```powershell
npm run indexnow
```

This submits the public URLs listed in the live sitemap. To submit only changed pages, including the URL of a deleted public page, supply paths.

```powershell
npm run indexnow -- /docs/core-concepts/pollydb /pricing
npm run indexnow -- --dry-run
```

Private dashboard, API and authentication URLs are rejected. The command exits with an error for failed requests. HTTP 200 confirms receipt. HTTP 202 means key verification is pending. Neither guarantees crawling or indexing.

Submission is manual after publishing. Do not resubmit the entire sitemap repeatedly when nothing has changed. The sitemap remains the source of public URLs.

Protocol documentation is available at https://www.indexnow.org/documentation.
