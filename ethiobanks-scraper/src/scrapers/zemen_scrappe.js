// src/scrapers/zemen_scrappe.js
//
// Source (verified Jun 2026): https://zemenbank.com/exchange-rates/
//
// Zemen's rate widget is a custom WordPress plugin ("zemen-exchange-rate-plugin-main") — NOT a plain
// <table>. The page shows three tabs ("Transaction Rates", "Cash Rates", "Weighted Average Rates"), but
// all three tabs' data is present in the static HTML at once (only the active tab is shown/hidden via
// CSS/JS) — confirmed by fetching the page without executing any JavaScript and finding all three
// currency lists already in the markup. So no Playwright is needed here, just a plain HTTP GET.
//
// Each currency entry looks like (after collapsing whitespace in the rendered text):
//   USD  $ US Dollar  156.5101  159.6403
// repeated once per currency, for each of the three tabs, back to back in this document order:
//   [Transaction Rates entries] [Cash Rates entries] [Weighted Average Rates entries]
//
// ASSUMPTION (please verify once against the live page): the FIRST repeating block of currencies is
// "Transaction Rates" and the SECOND is "Cash Rates", based on matching the order the tab labels
// appear in the page. If your scrape results look swapped (cash/transaction reversed), just flip
// `blocks[0]`/`blocks[1]` below — everything else stays the same.

const cheerio = require('cheerio');
const httpClient = require('../utils/httpClient');
const { parseRate, collapseWhitespace } = require('../utils/parseHelpers');
const logger = require('../utils/logger');

const BANK_CODE = 'ZMN';
const BANK_NAME = 'Zemen Bank';
const URL = 'https://zemenbank.com/exchange-rates/';

// Matches one currency row: a 3-letter code, a currency symbol + name (non-greedy), then two values
// that are either a decimal number or "No Trade".
const ENTRY_PATTERN =
  /\b([A-Z]{3})\b\s+\S+\s+[A-Za-z][A-Za-z\s]*?\s+(-?[\d,]+\.\d+|No\s*Trade)\s+(-?[\d,]+\.\d+|No\s*Trade)/g;

function parseValue(text) {
  if (/no\s*trade/i.test(text)) return null;
  return parseRate(text);
}

function extractEntries(text) {
  const matches = [];
  let m;
  ENTRY_PATTERN.lastIndex = 0;
  while ((m = ENTRY_PATTERN.exec(text)) !== null) {
    matches.push({ currency: m[1], buying: parseValue(m[2]), selling: parseValue(m[3]) });
  }
  return matches;
}

// Split the flat list of entries into blocks each time a currency code repeats (signals a new tab's
// data has started), since the three tabs list the same currencies in the same order.
function splitIntoBlocks(entries) {
  const blocks = [];
  let current = [];
  let seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.currency)) {
      blocks.push(current);
      current = [];
      seen = new Set();
    }
    seen.add(entry.currency);
    current.push(entry);
  }
  if (current.length) blocks.push(current);
  return blocks;
}

async function scrapeZemen() {
  logger.info(`[${BANK_CODE}] fetching ${URL}`);
  const { data: html } = await httpClient.get(URL);
  const $ = cheerio.load(html);

  const bodyText = collapseWhitespace($('body').text());
  const entries = extractEntries(bodyText);
  const blocks = splitIntoBlocks(entries);

  const transaction = blocks[0] || [];
  const cash = blocks[1] || [];

  if (cash.length === 0 && transaction.length === 0) {
    throw new Error(`[${BANK_CODE}] No rate rows parsed from ${URL}. The page structure may have changed.`);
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

module.exports = scrapeZemen;

if (require.main === module) {
  scrapeZemen()
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((err) => {
      logger.error(err);
      process.exit(1);
    });
}