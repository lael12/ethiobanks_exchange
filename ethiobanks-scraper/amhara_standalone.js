// amhara_standalone.js
// Run directly: node amhara_standalone.js
// Tests Amhara scraping without using withPage utility

const { chromium } = require('playwright');

async function scrapeAmhara() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  try {
    console.log('Navigating...');
    await page.goto('https://www.amharabank.com/daily-exchange-rate/', {
      waitUntil: 'networkidle',
      timeout: 60000,
    });

    console.log('Waiting for rows...');
    await page.waitForSelector('tr.wpr-table-body-row', { timeout: 25000 });
    console.log('Rows found! Parsing...');

    const data = await page.evaluate(() => {
      const parseNum = (text) => {
        const n = parseFloat((text || '').replace(/,/g, ''));
        return isNaN(n) ? null : n;
      };

      const results = { cash: [], transaction: [], weighted: [] };

      document.querySelectorAll('table.wpr-data-table').forEach(table => {
        const headers = [...(table.querySelector('tr')?.querySelectorAll('td,th') ?? [])]
          .map(c => c.innerText.trim().toLowerCase());
        const hasCash = headers.some(h => h.includes('cash'));

        [...table.querySelectorAll('tr.wpr-table-body-row')].forEach(row => {
          const cells = [...row.querySelectorAll('td')].map(c => c.innerText.trim());
          if (!cells.length) return;
          const codeMatch = cells[0].match(/\(([A-Za-z]{3})\)/);
          if (!codeMatch) return;
          const currency = codeMatch[1].toUpperCase();

          if (hasCash) {
            results.cash.push({ currency, buying: parseNum(cells[1]), selling: parseNum(cells[2]) });
            results.transaction.push({ currency, buying: parseNum(cells[3]), selling: parseNum(cells[4]) });
          } else {
            results.weighted.push({ currency, buying: parseNum(cells[1]), selling: parseNum(cells[2]) });
          }
        });
      });

      return results;
    });

    console.log('Cash rows:', data.cash.length);
    console.log(JSON.stringify(data, null, 2));
    return data;

  } finally {
    await browser.close();
  }
}

scrapeAmhara().catch(console.error);
