const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

(async () => {
  const rootDir = path.join(__dirname, '..');
  const outDir = path.join(rootDir, '_temp');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const mp4Path = path.join(outDir, 'vasya-ceramic-promo.mp4');
  const gifPath = path.join(outDir, 'vasya-ceramic-promo.gif');

  // Launch browser with video recording
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: outDir, size: { width: 1920, height: 1080 } },
  });

  const page = await context.newPage();
  await page.goto('file:///' + path.join(rootDir, 'animation.html').replace(/\\/g, '/'), {
    waitUntil: 'networkidle',
    timeout: 15000,
  });

  // Wait for the animation to complete (4 scenes x 2.5s each = 10s, plus padding)
  console.log('Recording 11 seconds of animation...');
  await page.waitForTimeout(11000);

  await context.close();
  await browser.close();

  // Locate the recorded video
  const videos = fs.readdirSync(outDir).filter(f => f.endsWith('.webm'));
  if (videos.length === 0) {
    console.error('No video recorded');
    process.exit(1);
  }

  const webmPath = path.join(outDir, videos[0]);
  console.log('Raw video:', webmPath);

  // Try using just "ffmpeg" since it's in PATH
  console.log('Converting to MP4...');
  try {
    execSync(`ffmpeg -y -i "${webmPath}" -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "${mp4Path}"`, { stdio: 'inherit' });
    console.log('MP4 ready:', mp4Path);

    console.log('Creating GIF...');
    execSync(`ffmpeg -y -i "${mp4Path}" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "${gifPath}"`, { stdio: 'inherit' });
    console.log('GIF ready:', gifPath);
  } catch (e) {
    // Fallback: use full path
    const fullFfmpeg = 'C:\\Users\\Datanomica\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg.exe';
    execSync(`cmd /c ""${fullFfmpeg}" -y -i "${webmPath}" -c:v libx264 -pix_fmt yuv420p -preset medium -crf 18 "${mp4Path}""`, { stdio: 'inherit' });
    console.log('MP4 ready:', mp4Path);

    execSync(`cmd /c ""${fullFfmpeg}" -y -i "${mp4Path}" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "${gifPath}""`, { stdio: 'inherit' });
    console.log('GIF ready:', gifPath);
  }

  console.log('Done!');
})();
