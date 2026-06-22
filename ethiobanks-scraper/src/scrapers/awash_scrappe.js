// src/scrapers/awash_scrappe.js
//
// Source: https://awashbank.com/exchange-historical/
//
// Strategy change (Jun 2026): The Amharic page loads rates via client-side JS and is unreliable with
// Playwright (placeholder never disappears, zero rows parsed). The English "Exchange Historical" page
// at /exchange-historical/ is server-rendered WordPress — the rate table is present in the raw HTML.
// We now use a plain HTTP GET (same as Dashen/BOA/Coop) instead of a browser.
//
// Table structure (verified Jun 2026):
//   <table> in the page body
//     <thead><tr><th>Currency</th><th>Buying</th><th>Selling</th></tr></thead>
//     <tbody><tr><td>USD</td><td>150.93</td><td>153.95</td></tr>…</tbody>
//
// The page only exposes a single "transaction" rate table (no separate cash table). We map the entire
// table to `transaction` and leave `cash` empty so downstream consumers can handle it gracefully.
// If the bank ever adds a cash table, check for a heading containing "cash" near a second <table>.

const cheerio = require('cheerio');
const httpClient = require('../utils/httpClient');
const { extractCurrencyCode, parseRate } = require('../utils/parseHelpers');
const logger = require('../utils/logger');

const BANK_CODE = 'AWB';
const BANK_NAME = 'Awash Bank';
const URL = 'https://awashbank.com/exchange-historical/';

function parseTables(html) {
  const $ = cheerio.load(html);
  const cash = [];
  const transaction = [];

  $('table').each((_, tableEl) => {
    const table = $(tableEl);

    // Determine rate type from nearest heading or table header text
    const headingText = table
      .closest('section, div, article')
      .find('h1,h2,h3,h4,h5,h6')
      .first()
      .text()
      .toLowerCase();
    const headerRowText = table.find('tr').first().text().toLowerCase();
    const combined = headingText + ' ' + headerRowText;

    const isCash = /cash/i.test(combined);
    const isTxn = /transaction|transfer/i.test(combined);
    // If neither keyword found, default to transaction (Awash only publishes one table)
    const bucket = isCash ? cash : transaction;

    // Parse data rows — skip the header row
    table.find('tr').each((i, rowEl) => {
      const cells = $(rowEl).find('td');
      if (cells.length === 0) return; // header row uses <th>, skip

      // First cell: currency code (may include full name, e.g. "USD - US Dollar")
      const code = extractCurrencyCode($(cells[0]).text());
      if (!code) return;

      // Collect all numeric values from remaining cells
      const numbers = [];
      cells.each((__, cellEl) => {
        const val = parseRate($(cellEl).text());
        if (val !== null) numbers.push(val);
      });
      if (numbers.length < 2) return;

      bucket.push({ currency: code, buying: numbers[0], selling: numbers[1] });
    });
  });

  return { cash, transaction };
}

async function scrapeAwash() {
  logger.info(`[${BANK_CODE}] fetching ${URL}`);
  const { data: html } = await httpClient.get(URL);
  const { cash, transaction } = parseTables(html);

  if (cash.length === 0 && transaction.length === 0) {
    throw new Error(
      `[${BANK_CODE}] No rate rows parsed from ${URL}. The page structure may have changed — inspect the HTML manually.`
    );
  }

  return {
    bankCode: BANK_CODE,
    bankName: BANK_NAME,
    sourceUrl: URL,
    scrapedAt: new Date().toISOString(),
    cash,
    transaction,
  };
}

module.exports = scrapeAwash;

if (require.main === module) {
  scrapeAwash()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((err) => {
      logger.error(err);
      process.exit(1);
    });
}