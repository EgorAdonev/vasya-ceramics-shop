const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const rootDir = path.join(__dirname, '..');
  const outDir = path.join(rootDir, '_temp');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  const htmlPath = 'file:///' + path.join(rootDir, 'animation.html').replace(/\\/g, '/');
  await page.goto(htmlPath, { waitUntil: 'load', timeout: 15000 });

  // Wait for "Вася Керамика" heading to appear (animation fully loaded)
  await page.waitForFunction(() => {
    return document.body.innerText.includes('Вася Керамика');
  }, { timeout: 20000 });
  console.log('Content ready, starting capture...');

  // Capture frames at 25fps for 10 seconds (250 frames)
  const fps = 25;
  const durationMs = 10500;
  const totalFrames = Math.ceil(durationMs / 1000 * fps);
  const frameDir = path.join(outDir, '_frames');
  if (fs.existsSync(frameDir)) fs.rmSync(frameDir, { recursive: true });
  fs.mkdirSync(frameDir, { recursive: true });

  for (let i = 0; i < totalFrames; i++) {
    const filename = String(i).padStart(5, '0') + '.png';
    await page.screenshot({ path: path.join(frameDir, filename) });
    await page.waitForTimeout(1000 / fps);
    if (i % 50 === 0) process.stdout.write('.');
  }
  process.stdout.write('\n');

  await browser.close();
  console.log('Frames captured:', totalFrames);

  // Stitch frames into MP4
  const mp4Path = path.join(outDir, 'vasya-ceramic-promo.mp4');
  execSync(
    `ffmpeg -y -framerate 25 -i "${frameDir}\\%05d.png" -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "${mp4Path}"`,
    { stdio: 'inherit' }
  );
  console.log('MP4 ready');

  // GIF
  const gifPath = path.join(outDir, 'vasya-ceramic-promo.gif');
  execSync(
    `ffmpeg -y -i "${mp4Path}" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "${gifPath}"`,
    { stdio: 'inherit' }
  );
  console.log('GIF ready');

  // Cleanup frames
  fs.rmSync(frameDir, { recursive: true });
  console.log('Done!');
})();
