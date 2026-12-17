# rlab.works Finance & EU Compliance for Google Sheets

Custom Google Sheets formulas for EU VAT (VIES), IBAN Mod-97, official European Central Bank (ECB) FX reference rates, EU Reverse-Charge VAT rules, GLEIF LEI corporate identity lookup, US SEC EDGAR XBRL financials, and DMARC domain security grading.

Built by **[rlab.works](https://rlab.works)** · Powered by [`https://mcp.sente.in`](https://mcp.sente.in).

## Formulas
- `=RLAB_VAT("DE143593636")` — Official EC VIES EU VAT verification
- `=RLAB_IBAN("DE89370400440532013000")` — ISO 13616 IBAN Mod-97 checksum
- `=RLAB_ECB_FX(1000, "USD", "EUR")` — Live & historical European Central Bank FX conversion
- `=RLAB_EU_VAT("DE", "FR", TRUE)` — EN 16931 tax category & reverse-charge treatment
- `=RLAB_SEC_REVENUE("AAPL")` — Latest annual revenue from SEC EDGAR XBRL
- `=RLAB_DMARC("sente.in")` — Live DMARC / SPF / DKIM security grade
- `=RLAB_LEI("SAP SE")` — Official GLEIF LEI corporate entity verification

## Security & Scope Minimization
- Requests only `spreadsheets.currentonly`, `script.container.ui`, and `script.external_request`.
- Does **not** request broad Google Drive read/write access.
- Zero spreadsheet content stored on rlab.works servers.

## Install / Deploy
1. Open Google Sheets → **Extensions → Apps Script**, paste `Code.gs`, `Sidebar.html`, and `appsscript.json` (or push via `clasp push`).
2. Free tier includes **25 live edge formula calls/day** with zero signup.
3. Unlock 3,000–10,000 monthly calls via Stripe at [https://mcp.sente.in/#pricing](https://mcp.sente.in/#pricing).
