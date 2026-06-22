// src/scrapers/addis_scrappe.js
//
// Source: https://www.addisbanksc.com/
//
// STATUS: Addis Bank does NOT publish exchange rates on their website.
//
// Investigated Jun 2026:
//   - Homepage has no rate numbers (confirmed via Playwright + HTML dump)
//   - Nav menu has "Exchange" which is a loan calculator widget, not rates
//   - "Forex Bureau" link goes to a product description page, not a rate table
//   - No API calls carrying rate data were captured during page load
//   - All other nav links lead to product/info pages, none with rate data
//
// Action required: contact Addis Bank directly to ask if they publish rates
// via an API or a specific URL not linked from the main nav.
// Possible sources to check manually:
//   - https://www.addisbanksc.com/product-services/forex-bureau
//   - Their mobile app API (requires reverse engineering)
//   - National Bank of Ethiopia aggregated feed

const logger = require('../utils/logger');

const BANK_CODE = 'ADB';
const BANK_NAME = 'Addis Bank';

async function scrapeAddis() {
  const message =
    `[${BANK_CODE}] ${BANK_NAME} does not publish exchange rates on their public website. ` +
    `No rate table, API endpoint, or forex page was found at addisbanksc.com. ` +
    `Contact the bank directly or check their mobile app for rates.`;

  logger.warn(message);

  // Return empty structure so callers don't crash — just no data
  return {
    bankCode:  BANK_CODE,
    bankName:  BANK_NAME,
    sourceUrl: 'https://www.addisbanksc.com/',
    scrapedAt: new Date().toISOString(),
    available: false,
    message:   message,
    cash:        [],
    transaction: [],
    weighted:    [],
  };
}

module.exports = scrapeAddis;

if (require.main === module) {
  scrapeAddis()
    .then(r => console.log(JSON.stringify(r, null, 2)))
    .catch(err => { console.error(err.message); process.exit(1); });
}