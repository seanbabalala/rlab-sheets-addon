/**
 * rlab.works Finance & EU Compliance for Google Sheets
 * Uses minimal spreadsheets.currentonly scope (no broad Drive access).
 * Powered by https://mcp.sente.in (stateless edge API).
 */

var RLAB_API_BASE = 'https://mcp.sente.in';

function onOpen(e) {
  SpreadsheetApp.getUi()
    .createAddonMenu()
    .addItem('Open rlab.works Sidebar', 'showRlabSidebar')
    .addItem('Check License Status', 'showLicenseAlert')
    .addToUi();
}

function onInstall(e) {
  onOpen(e);
}

function showRlabSidebar() {
  var html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('rlab.works Tools');
  SpreadsheetApp.getUi().showSidebar(html);
}

function saveRlabLicenseKey(key) {
  var clean = String(key || '').trim();
  if (!clean) {
    PropertiesService.getUserProperties().deleteProperty('RLAB_API_KEY');
    return { active: false, message: 'License key cleared (using free daily tier).' };
  }
  var res = UrlFetchApp.fetch(RLAB_API_BASE + '/api/license/verify', {
    method: 'get',
    headers: { Authorization: 'Bearer ' + clean },
    muteHttpExceptions: true
  });
  var data = JSON.parse(res.getContentText() || '{}');
  if (data.active) {
    PropertiesService.getUserProperties().setProperty('RLAB_API_KEY', clean);
    return { active: true, tier: data.tier, used: data.used, monthlyQuota: data.monthlyQuota };
  }
  return { active: false, message: 'Invalid or inactive key. Purchase at https://mcp.sente.in/#pricing' };
}

function getRlabLicenseStatus() {
  var key = PropertiesService.getUserProperties().getProperty('RLAB_API_KEY');
  if (!key) return { active: false, hasKey: false };
  var res = UrlFetchApp.fetch(RLAB_API_BASE + '/api/license/verify', {
    method: 'get',
    headers: { Authorization: 'Bearer ' + key },
    muteHttpExceptions: true
  });
  var data = JSON.parse(res.getContentText() || '{}');
  data.hasKey = true;
  data.maskedKey = key.slice(0, 10) + '...' + key.slice(-4);
  return data;
}

function showLicenseAlert() {
  var st = getRlabLicenseStatus();
  var ui = SpreadsheetApp.getUi();
  if (st.active) {
    ui.alert('rlab.works Pro Active', 'Tier: ' + st.tier + '\nUsage this month: ' + st.used + ' / ' + st.monthlyQuota, ui.ButtonSet.OK);
  } else {
    ui.alert('rlab.works Free Tier', '25 free edge calls/day included.\nUpgrade for 3,000-10,000 calls/month at https://mcp.sente.in/#pricing', ui.ButtonSet.OK);
  }
}

function callRlabTool_(toolName, payload) {
  var cacheKey = 'rlab_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, toolName + ':' + JSON.stringify(payload))).slice(0, 32);
  var cache = CacheService.getUserCache();
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var key = PropertiesService.getUserProperties().getProperty('RLAB_API_KEY');
  var headers = { 'Content-Type': 'application/json' };
  if (key) headers['Authorization'] = 'Bearer ' + key;

  var res = UrlFetchApp.fetch(RLAB_API_BASE + '/v1/tools/' + toolName, {
    method: 'post',
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var text = res.getContentText();
  if (code === 402) {
    throw new Error('Daily free limit reached. Activate an rlab.works Pro key ($9/mo or $49/yr) in Extensions -> rlab.works Sidebar.');
  }
  if (code >= 400) {
    throw new Error('rlab.works API error (' + code + '): ' + text.slice(0, 140));
  }
  cache.put(cacheKey, text, 1800); // 30-min cache to save quota
  return JSON.parse(text);
}

/**
 * Verify an EU VAT ID via official EC VIES registry.
 * @param {string} vatNumber EU VAT number, e.g. "DE143593636".
 * @return {string} Status and registered legal name.
 * @customfunction
 */
function RLAB_VAT(vatNumber) {
  if (!vatNumber) return '';
  var res = callRlabTool_('eu_compliance_verify', { vatNumber: String(vatNumber) });
  var v = res.vat || {};
  return v.valid ? ('VALID: ' + (v.entityName || v.normalized)) : ('INVALID (' + (v.status || 'UNKNOWN') + ')');
}

/**
 * Validate an IBAN checksum via ISO 13616 Mod-97.
 * @param {string} iban IBAN string, e.g. "DE89370400440532013000".
 * @return {string} VALID or INVALID.
 * @customfunction
 */
function RLAB_IBAN(iban) {
  if (!iban) return '';
  var res = callRlabTool_('eu_compliance_verify', { iban: String(iban) });
  return res.iban && res.iban.valid ? 'VALID' : 'INVALID';
}

/**
 * Convert currency using official European Central Bank (ECB) reference rates.
 * @param {number} amount Amount to convert.
 * @param {string} fromCurrency Source 3-letter ISO currency code, e.g. "USD".
 * @param {string} toCurrency Target 3-letter ISO currency code, e.g. "EUR".
 * @param {string=} rateDate Optional YYYY-MM-DD historical ECB date.
 * @return {number} Converted amount rounded to 2 decimals.
 * @customfunction
 */
function RLAB_ECB_FX(amount, fromCurrency, toCurrency, rateDate) {
  if (amount === '' || amount === null || amount === undefined) return '';
  var payload = {
    mode: 'fx_convert',
    amount: Number(amount),
    fromCurrency: String(fromCurrency || 'USD').toUpperCase(),
    toCurrency: String(toCurrency || 'EUR').toUpperCase()
  };
  if (rateDate) payload.rateDate = String(rateDate);
  var res = callRlabTool_('eu_vat_ecb_fx', payload);
  return Number(res.convertedAmount);
}

/**
 * Calculate cross-border EU VAT rate and EN 16931 tax category code.
 * @param {string} sellerCountry 2-letter seller country code (e.g. "DE").
 * @param {string} buyerCountry 2-letter buyer country code (e.g. "FR").
 * @param {boolean=} buyerHasVatId TRUE for B2B with valid EU VAT ID.
 * @return {string} Tax rate, EN 16931 code, and treatment summary.
 * @customfunction
 */
function RLAB_EU_VAT(sellerCountry, buyerCountry, buyerHasVatId) {
  var res = callRlabTool_('eu_vat_ecb_fx', {
    mode: 'eu_vat_calculate',
    sellerCountry: String(sellerCountry || 'DE'),
    buyerCountry: String(buyerCountry || 'FR'),
    buyerHasValidEuVatId: buyerHasVatId !== false,
    amount: 100
  });
  return res.vatRate + '% (' + res.en16931CategoryCode + ' — ' + res.treatment + ')';
}

/**
 * Fetch latest annual revenue (USD) from US SEC EDGAR XBRL filings.
 * @param {string} ticker US stock ticker symbol, e.g. "AAPL".
 * @return {number} Latest reported annual revenue in USD.
 * @customfunction
 */
function RLAB_SEC_REVENUE(ticker) {
  if (!ticker) return '';
  var res = callRlabTool_('sec_edgar_lookup', { ticker: String(ticker), mode: 'financials', limit: 1 });
  var rev = res.metrics && res.metrics.revenue && res.metrics.revenue.series && res.metrics.revenue.series[0];
  return rev ? Number(rev.value) : 'N/A';
}

/**
 * Audit a domain's DMARC, SPF, and security grade.
 * @param {string} domain Domain name, e.g. "sente.in".
 * @return {string} Score, grade, and DMARC policy summary.
 * @customfunction
 */
function RLAB_DMARC(domain) {
  if (!domain) return '';
  var res = callRlabTool_('dmarc_domain_audit', { domain: String(domain) });
  return res.score + '/100 (' + res.grade + ') · DMARC=' + (res.dmarc ? res.dmarc.policy : 'missing');
}

/**
 * Verify a corporate Legal Entity Identifier (LEI) via GLEIF API.
 * @param {string} query 20-char LEI or legal company name.
 * @return {string} Active LEI code and legal name.
 * @customfunction
 */
function RLAB_LEI(query) {
  if (!query) return '';
  var res = callRlabTool_('eu_compliance_verify', { leiQuery: String(query) });
  var l = res.lei || {};
  return l.valid ? (l.lei + ' — ' + l.entityName) : ('NOT_ACTIVE (' + (l.status || 'UNKNOWN') + ')');
}
