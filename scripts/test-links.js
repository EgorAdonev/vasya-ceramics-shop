const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file:///C:/Users/Datanomica/projs/flower-shop/index.html', { waitUntil: 'networkidle', timeout: 15000 });
  await page.waitForTimeout(2000);

  async function testClick(label, selector) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    const beforeY = await page.evaluate(() => window.scrollY);
    console.log(`${label}: before scroll=${beforeY}`);
    await page.click(selector);
    await page.waitForTimeout(1000);
    const afterY = await page.evaluate(() => window.scrollY);
    const ok = afterY > 50;
    console.log(`${label}: after scroll=${afterY} ${ok ? 'OK' : 'FAIL'}`);
  }

  await testClick('CTA: Смотреть каталог', 'a[href="#каталог"]');
  await testClick('CTA: Узнать больше', 'a[href="#о нас"]');
  await testClick('Nav: Каталог', 'a[href="#каталог"]');
  await testClick('Nav: О нас', 'a[href="#о нас"]');
  await testClick('Nav: Доставка', 'a[href="#доставка"]');

  console.log('Errors:', errors.length);
  errors.forEach(e => console.log('  -', e));
  await browser.close();
})();
