const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const rootDir = path.join(__dirname, '..');
  const outDir = path.join(rootDir, '_temp');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: outDir, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();

  const startTime = Date.now();

  await page.goto('file:///' + path.join(rootDir, 'index.html').replace(/\\/g, '/'), {
    waitUntil: 'load', timeout: 15000,
  });

  // Wait for React to mount
  await page.waitForFunction(() => {
    return document.querySelector('nav') !== null;
  }, { timeout: 20000 });
  const readyTime = Date.now() - startTime;
  console.log('Site ready at +' + (readyTime / 1000).toFixed(2) + 's');

  // Wait a moment for initial animations
  await page.waitForTimeout(1500);

  // Get total scroll height
  const totalHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log('Total height:', totalHeight);

  // Scroll through the page smoothly in ~12 seconds
  const scrollDuration = 12000;
  const steps = 80;
  const stepDelay = scrollDuration / steps;
  const stepSize = totalHeight / steps;

  for (let i = 0; i < steps; i++) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(stepSize * (i + 1)));
    await page.waitForTimeout(stepDelay);
    if (i % 20 === 0) process.stdout.write('.');
  }
  process.stdout.write('\n');

  // Hold at bottom for 1 second
  await page.waitForTimeout(1000);
  console.log('Scroll complete');

  // Now scroll back up smoothly in ~4 seconds
  const backSteps = 30;
  const backDelay = 4000 / backSteps;
  const backStepSize = totalHeight / backSteps;

  for (let i = backSteps; i > 0; i--) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.round(backStepSize * i));
    await page.waitForTimeout(backDelay);
  }

  // Hold at top for 1 second
  await page.waitForTimeout(1000);
  console.log('Demo complete');

  await context.close();
  await browser.close();

  // Find the recorded webm
  const webms = fs.readdirSync(outDir).filter(f => f.endsWith('.webm'))
    .map(f => ({ name: f, time: fs.statSync(path.join(outDir, f)).mtimeMs }));
  webms.sort((a, b) => b.time - a.time);
  const webmPath = path.join(outDir, webms[0].name);
  console.log('WebM:', webms[0].name);

  // Get duration
  const probeOut = execSync('ffprobe -v error -show_entries format=duration -of csv=p=0 "' + webmPath + '"').toString().trim();
  const rawDuration = parseFloat(probeOut);
  console.log('Raw: ' + rawDuration.toFixed(2) + 's');

  // Trim loading period
  const trimStart = (readyTime / 1000) + 0.1;
  const safeDuration = Math.min(rawDuration - trimStart, 18);
  console.log('Trim: +' + trimStart.toFixed(2) + 's x ' + safeDuration.toFixed(2) + 's');

  const mp4Path = path.join(outDir, 'vasya-ceramic-demo.mp4');
  execSync(
    'ffmpeg -y -ss ' + trimStart.toFixed(3) + ' -i "' + webmPath + '" -t ' + safeDuration.toFixed(3) +
    ' -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "' + mp4Path + '"',
    { stdio: 'inherit' }
  );
  console.log('MP4 ready');

  // Add same BGM
  const bgmPath = 'C:/Users/Datanomica/.config/opencode/skills/huashu-design/assets/bgm-educational.mp3';
  const mp4WithAudio = path.join(outDir, 'vasya-ceramic-demo-bgm.mp4');
  execSync(
    'ffmpeg -y -i "' + mp4Path + '" -i "' + bgmPath + '" -filter_complex "' +
    '[1:a]volume=0.35,afade=t=in:st=0:d=1,afade=t=out:st=' + (safeDuration - 1).toFixed(1) + ':d=1[bgm];' +
    '[bgm]lowpass=f=4000[bgmFiltered];' +
    '[bgmFiltered]amix=inputs=1:duration=first:normalize=0[out]"' +
    ' -map 0:v -map "[out]" -c:v copy -c:a aac -b:a 192k "' + mp4WithAudio + '"',
    { stdio: 'inherit' }
  );
  console.log('BGM added');
  console.log('Done!');
})();
