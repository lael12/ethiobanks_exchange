// src/scrapers/bunna_scrappe.js
//
// Source: https://bunnabanksc.com/foreign-exchange/
//
// DOM structure (verified Jun 2026):
//   One <table class="currency-table"> with rows <tr class="data-row">
//   Header columns: CURRENCY | CODE | BUYING | SELLING | BUYING | SELLING | BUYING | SELLING
//                              (Cash)          (Transaction)       (Average)
//   Values: plain <td> text. N/A means no trade → stored as null.
//
// Note: page.goto times out on 'networkidle' — use 'domcontentloaded' + explicit
//       wait for the table selector instead.

const { chromium } = require('playwright');
const logger = require('../utils/logger');

const BANK_CODE  = 'BUN';
const BANK_NAME  = 'Bunna Bank';
const URL        = 'https://bunnabanksc.com/foreign-exchange/';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function scrapeBunna() {
  logger.info(`[${BANK_CODE}] launching browser`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page    = await context.newPage();

  try {
    // Use domcontentloaded — networkidle times out on this site
    await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Wait until actual data rows are in the DOM
    await page.waitForSelector('table.currency-table tr.data-row', { timeout: 30000 });

    const { date, cash, transaction, average } = await page.evaluate(() => {
      const parseVal = (text) => {
        if (!text || /n\/a/i.test(text.trim())) return null;
        const n = parseFloat(text.replace(/,/g, '').trim());
        return isNaN(n) ? null : n;
      };

      // Date shown on page e.g. "Jun, 22 2026"
      const dateEl = document.querySelector('.date, [class*="date"], h2, h3, h4');
      const date   = dateEl ? dateEl.innerText.trim() : '';

      const cash        = [];
      const transaction = [];
      const average     = [];

      document.querySelectorAll('table.currency-table tr.data-row').forEach(row => {
        const cells = [...row.querySelectorAll('td')].map(c => c.innerText.trim());
        // Expected: [currencyName, code, cashBuy, cashSell, txnBuy, txnSell, avgBuy, avgSell]
        if (cells.length < 6) return;

        const currency = cells[1].toUpperCase(); // CODE column e.g. "USD"
        if (!currency || currency.length < 2) return;

        cash.push({
          currency,
          buying:  parseVal(cells[2]),
          selling: parseVal(cells[3]),
        });
        transaction.push({
          currency,
          buying:  parseVal(cells[4]),
          selling: parseVal(cells[5]),
        });
        if (cells.length >= 8) {
          average.push({
            currency,
            buying:  parseVal(cells[6]),
            selling: parseVal(cells[7]),
          });
        }
      });

      return { date, cash, transaction, average };
    });

    if (cash.length === 0) {
      throw new Error(`[${BANK_CODE}] No rates parsed — page structure may have changed.`);
    }

    logger.info(`[${BANK_CODE}] scraped ${cash.length} currencies for ${date}`);

    return {
      bankCode:    BANK_CODE,
      bankName:    BANK_NAME,
      sourceUrl:   URL,
      scrapedAt:   new Date().toISOString(),
      date,
      cash,
      transaction,
      average,
    };

  } finally {
    await context.close();
    await browser.close();
  }
}

module.exports = scrapeBunna;

if (require.main === module) {
  scrapeBunna()
    .then(r => console.log(JSON.stringify(r, null, 2)))
    .catch(err => { console.error(err.message); process.exit(1); });
}