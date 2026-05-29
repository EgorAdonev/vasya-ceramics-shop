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

  const startTime = Date.now();

  await page.goto('file:///' + path.join(rootDir, 'animation.html').replace(/\\/g, '/'), {
    waitUntil: 'load', timeout: 15000,
  });

  // Wait until "Вася Керамика" h1 is visible (opacity > 0)
  await page.waitForFunction(() => {
    const h1 = document.querySelector('h1');
    if (!h1) return false;
    const style = window.getComputedStyle(h1);
    return parseFloat(style.opacity) > 0;
  }, { timeout: 20000 });
  const readyTime = Date.now() - startTime;
  console.log('First content at +' + (readyTime / 1000).toFixed(2) + 's');

  // Wait for all 4 scenes (10s) + buffer
  await page.waitForTimeout(11000);
  console.log('Capture done');

  await context.close();
  await browser.close();

  // Latest webm
  const webms = fs.readdirSync(outDir).filter(f => f.endsWith('.webm'))
    .map(f => ({ name: f, time: fs.statSync(path.join(outDir, f)).mtimeMs }));
  webms.sort((a, b) => b.time - a.time);
  const webmPath = path.join(outDir, webms[0].name);
  console.log('WebM:', webms[0].name);

  // Get video duration
  const probeOut = execSync('ffprobe -v error -show_entries format=duration -of csv=p=0 "' + webmPath + '"').toString().trim();
  const rawDuration = parseFloat(probeOut);
  console.log('Raw: ' + rawDuration.toFixed(2) + 's');

  // Trim: cut loading period
  const trimStart = (readyTime / 1000) + 0.1;
  const safeDuration = Math.min(10.5, rawDuration - trimStart);
  console.log('Trim: +' + trimStart.toFixed(2) + 's x ' + safeDuration.toFixed(2) + 's');

  const mp4Path = path.join(outDir, 'vasya-ceramic-promo.mp4');
  execSync(
    'ffmpeg -y -ss ' + trimStart.toFixed(3) + ' -i "' + webmPath + '" -t ' + safeDuration.toFixed(3) +
    ' -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "' + mp4Path + '"',
    { stdio: 'inherit' }
  );
  console.log('MP4 ready');

  const gifPath = path.join(outDir, 'vasya-ceramic-promo.gif');
  execSync(
    'ffmpeg -y -i "' + mp4Path + '" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "' + gifPath + '"',
    { stdio: 'inherit' }
  );
  console.log('GIF ready');
  console.log('Done!');
})();
