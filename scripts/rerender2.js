const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const rootDir = path.join(__dirname, '..');
  const outDir = path.join(rootDir, '_temp');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();
  await page.goto('file:///' + path.join(rootDir, 'animation.html').replace(/\\/g, '/'), {
    waitUntil: 'load', timeout: 15000,
  });
  // Wait for React to mount (scene visible) + small buffer
  await page.waitForSelector('.scene', { timeout: 10000 });
  await page.waitForTimeout(200);
  console.log('Animation started, recording single pass (10.5s)...');
  await page.waitForTimeout(10500);
  await context.close();
  await browser.close();

  const webms = fs.readdirSync(outDir).filter(f => f.endsWith('.webm'))
    .map(f => ({ name: f, time: fs.statSync(path.join(outDir, f)).mtimeMs }));
  webms.sort((a, b) => b.time - a.time);
  const webmPath = path.join(outDir, webms[0].name);
  console.log('Using:', webms[0].name);

  const mp4Path = path.join(outDir, 'vasya-ceramic-promo.mp4');
  const gifPath = path.join(outDir, 'vasya-ceramic-promo.gif');

  execSync('ffmpeg -y -i "' + webmPath + '" -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "' + mp4Path + '"', { stdio: 'inherit' });
  console.log('MP4 ready');
  execSync('ffmpeg -y -i "' + mp4Path + '" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "' + gifPath + '"', { stdio: 'inherit' });
  console.log('GIF ready');
  console.log('Done!');
})();
