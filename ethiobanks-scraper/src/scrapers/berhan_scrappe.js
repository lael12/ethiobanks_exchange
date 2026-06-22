// src/scrapers/berhan_scrappe.js
//
// Source: https://berhanbanksc.com/exchange-rates/
//
// DOM structure (verified Jun 2026):
//   No <table> — rates are rendered by the "daily-currency-exchange" WordPress plugin.
//   Each currency is a single <div class="row customRow mb-2"> containing:
//     - Currency name/code in text: "1 USD ($)", "1 EUR (€)", etc.
//     - First number  = Buying rate
//     - Second number = Selling rate
//
//   Berhan does NOT separate cash vs transactional — single rate pair only.
//   We report the same values under both cash and transaction for consistency.
//
// Example row text:
//   "1 USD ($)\n159.4591\n162.6483"

const { chromium } = require('playwright');
const logger = require('../utils/logger');

const BANK_CODE = 'BRH';
const BANK_NAME  = 'Berhan Bank';
const URL        = 'https://berhanbanksc.com/exchange-rates/';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function scrapeBerhan() {
  logger.info(`[${BANK_CODE}] launching browser`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ userAgent: USER_AGENT });
  const page    = await context.newPage();

  try {
    await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('.customRow', { timeout: 20000 });

    const { date, rates } = await page.evaluate(() => {
      const parseNum = (s) => {
        const n = parseFloat((s || '').replace(/,/g, ''));
        return isNaN(n) ? null : n;
      };

      // Get the displayed date
      const dateEl = document.querySelector('.exchangeDate, [class*="date"], h2, h3');
      const date = dateEl ? dateEl.innerText.trim() : '';

      const rates = [];

      document.querySelectorAll('.customRow').forEach(row => {
        // Full text of the row, split by newlines / whitespace
        const lines = row.innerText
          .split(/\n/)
          .map(l => l.trim())
          .filter(Boolean);

        // lines[0] = "1 USD ($)"  or  "1 EUR (€)"
        // lines[1] = buying rate
        // lines[2] = selling rate
        if (lines.length < 3) return;

        // Extract ISO code from image src (most reliable): .../images/USD.png
        const img = row.querySelector('img');
        let currency = null;
        if (img) {
          const srcMatch = (img.src || img.getAttribute('data-lazy-src') || '')
            .match(/\/([A-Z]{3})\.png/i);
          if (srcMatch) currency = srcMatch[1].toUpperCase();
        }
        // Fallback: parse from text "1 USD ($)"
        if (!currency) {
          const codeMatch = lines[0].match(/\b([A-Z]{2,3})\b/);
          if (codeMatch) currency = codeMatch[1].toUpperCase();
        }
        if (!currency) return;

        const buying  = parseNum(lines[1]);
        const selling = parseNum(lines[2]);
        if (buying === null || selling === null) return;

        rates.push({ currency, buying, selling });
      });

      return { date, rates };
    });

    if (rates.length === 0) {
      throw new Error(`[${BANK_CODE}] No rates parsed — page structure may have changed.`);
    }

    logger.info(`[${BANK_CODE}] scraped ${rates.length} currencies for ${date}`);

    // Berhan has no cash/transaction split — report same under both
    return {
      bankCode:    BANK_CODE,
      bankName:    BANK_NAME,
      sourceUrl:   URL,
      scrapedAt:   new Date().toISOString(),
      date,
      cash:        rates.map(r => ({ currency: r.currency, buying: r.buying, selling: r.selling })),
      transaction: rates.map(r => ({ currency: r.currency, buying: r.buying, selling: r.selling })),
    };

  } finally {
    await context.close();
    await browser.close();
  }
}

module.exports = scrapeBerhan;

if (require.main === module) {
  scrapeBerhan()
    .then(r => console.log(JSON.stringify(r, null, 2)))
    .catch(err => { console.error(err.message); process.exit(1); });
}