// amhara_debug.js — run from your project folder
const { chromium } = require('playwright');

async function debug() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('https://www.amharabank.com/daily-exchange-rate/', {
    waitUntil: 'networkidle',
    timeout: 60000,
  });
  await page.waitForTimeout(4000);

  const result = await page.evaluate(() => {
    const out = {};

    // 1. How many tables exist and what classes do they have?
    out.tables = [...document.querySelectorAll('table')].map(t => ({
      class: t.className,
      rowCount: t.querySelectorAll('tr').length,
      firstRowText: t.querySelector('tr')?.innerText?.trim().slice(0, 100) ?? '',
    }));

    // 2. Does wpr-data-table exist?
    out.wprTableCount = document.querySelectorAll('table.wpr-data-table').length;

    // 3. Does wpr-table-body-row exist?
    out.wprBodyRowCount = document.querySelectorAll('tr.wpr-table-body-row').length;

    // 4. Full text of every <tr> that contains a number
    out.allDataRows = [];
    document.querySelectorAll('tr').forEach(tr => {
      const text = tr.innerText?.trim() ?? '';
      if (/1[3-9][0-9]\.[0-9]/.test(text)) {
        out.allDataRows.push({
          trClass: tr.className,
          text: text.slice(0, 200),
        });
      }
    });

    // 5. Visible page text around "US Dollar"
    const all = document.body.innerText;
    const idx = all.indexOf('US Dollar');
    out.usdContext = idx >= 0 ? all.slice(Math.max(0, idx - 50), idx + 300) : 'NOT FOUND';

    return out;
  });

  console.log('Tables found:', result.tables.length);
  result.tables.forEach((t, i) =>
    console.log(`  [${i}] class="${t.class}" rows=${t.rowCount} first="${t.firstRowText}"`)
  );
  console.log('\nwpr-data-table count:', result.wprTableCount);
  console.log('wpr-table-body-row count:', result.wprBodyRowCount);
  console.log('\nData rows with rate numbers:');
  result.allDataRows.slice(0, 5).forEach(r =>
    console.log(`  class="${r.trClass}"\n  text: ${r.text}\n`)
  );
  console.log('USD context:\n', result.usdContext);

  await browser.close();
}

debug().catch(console.error);