// src/scrapers/index.js
// Runs all five bank scrapers in parallel. Each one is isolated (Promise.allSettled) so one failing
// bank — say, Awash's page structure changing — never blocks the other four from saving fresh data.

const scrapeDashen = require('./dashen_scrappe');
const scrapeAwash = require('./awash_scrappe');
const scrapeBoa = require('./boa_scrappe');
const scrapeCoop = require('./coop_scrappe');
const scrapeCbe = require('./cbe_scrappe');
const scrapeZemen = require('./zemen_scrappe');
const scrapeAmhara = require('./amhara_scrappe');
const scrapeAhadu = require('./ahadu_scrappe');
const scrapeAnbesa = require('./anbesa_scrappe');
const scrapeAddis = require('./addis_scrappe');
const { saveBankRates } = require('../store/rateStore');
const logger = require('../utils/logger');

const SCRAPERS = [
  { code: 'DSH',  fn: scrapeDashen },
  { code: 'AWB',  fn: scrapeAwash },
  { code: 'BOA',  fn: scrapeBoa },
  { code: 'COOP', fn: scrapeCoop },
  { code: 'CBE',  fn: scrapeCbe },
  { code: 'ZMN',  fn: scrapeZemen },
  { code: 'AMH',  fn: scrapeAmhara },
  { code: 'AHD',  fn: scrapeAhadu },
  { code: 'ANB',  fn: scrapeAnbesa },
  { code: 'ADB',  fn: scrapeAddis },
];

// Basic sanity check (mirrors the validation rule from the project spec: selling rate must exceed
// buying rate). This doesn't block saving — it just surfaces a warning so a broken scrape is visible
// instead of silently polluting the data.
function validate(result) {
  const problems = [];
  for (const list of [result.cash, result.transaction]) {
    for (const entry of list) {
      if (entry.selling <= entry.buying) {
        problems.push(`${entry.currency}: selling (${entry.selling}) <= buying (${entry.buying})`);
      }
    }
  }
  return problems;
}

async function runAll() {
  const results = await Promise.allSettled(SCRAPERS.map((s) => s.fn()));
  const summary = [];

  results.forEach((res, i) => {
    const { code } = SCRAPERS[i];

    if (res.status === 'fulfilled') {
      const problems = validate(res.value);
      if (problems.length) logger.warn(`[${code}] validation issues:`, problems);

      saveBankRates(code, res.value);
      summary.push({
        code,
        status: 'ok',
        cashCount: res.value.cash.length,
        transactionCount: res.value.transaction.length,
        problems,
      });
      logger.info(`[${code}] OK — cash:${res.value.cash.length} transaction:${res.value.transaction.length}`);
    } else {
      summary.push({ code, status: 'error', error: res.reason?.message || String(res.reason) });
      logger.error(`[${code}] FAILED —`, res.reason?.message || res.reason);
    }
  });

  return summary;
}

module.exports = { runAll };

if (require.main === module) {
  runAll().then((summary) => {
    console.log(JSON.stringify(summary, null, 2));
  });
}