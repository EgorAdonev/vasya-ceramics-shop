const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// Paths
const ROOT = path.join(__dirname, '..');
const MP4 = path.join(ROOT, '_temp', 'vasya-ceramic-promo.mp4');
const OUTPUT = path.join(ROOT, '_temp', 'vasya-ceramic-promo-bgm.mp4');
const SKILL = 'C:/Users/Datanomica/.config/opencode/skills/huashu-design';
const SFX_DIR = path.join(SKILL, 'assets', 'sfx');
const BGM = path.join(SKILL, 'assets', 'bgm-educational.mp3');
const FFMPEG = 'ffmpeg';

// Temp dir for mixing
const TMP = path.join(ROOT, '_temp', 'audio-mix');
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });

// Get video duration
const durStr = execSync(`${FFMPEG} -i "${MP4}" 2>&1 | findstr "Duration"`).toString();
const durMatch = durStr.match(/(\d+):(\d+):(\d+)\.(\d+)/);
const durSec = parseFloat(durMatch[1])*3600 + parseFloat(durMatch[2])*60 + parseFloat(durMatch[3]) + parseFloat(durMatch[4])/100;
console.log('Video duration:', durSec.toFixed(2) + 's');

// --- Step 1: Prepare BGM (trim to video length, fade in/out, lower volume) ---
const bgmAdjusted = path.join(TMP, 'bgm-adjusted.mp3');
execSync(
  `${FFMPEG} -y -i "${BGM}" -af "volume=0.42,afade=in:st=0:d=0.5,afade=out:st=${durSec - 1.5}:d=1.5" -t ${durSec} "${bgmAdjusted}"`,
  { stdio: 'inherit' }
);
console.log('BGM prepared');

// --- Step 2: Create gentle SFX mix ---
// SFX cues (soft, gentle)
const sfxCues = [
  { file: 'transition/dissolve.mp3', start: 0.0, vol: 0.6 },
  { file: 'magic/sparkle.mp3', start: 0.8, vol: 0.5 },
  { file: 'transition/dissolve.mp3', start: 2.3, vol: 0.5 },
  { file: 'feedback/success-chime.mp3', start: 5.2, vol: 0.45 },
  { file: 'magic/sparkle.mp3', start: 7.5, vol: 0.5 },
  { file: 'feedback/success-chime.mp3', start: 7.8, vol: 0.4 },
];

// Create individual delayed SFX files
const sfxParts = sfxCues.map((cue, i) => {
  const sfxPath = path.join(SFX_DIR, cue.file);
  if (!fs.existsSync(sfxPath)) {
    console.log('  SFX not found:', cue.file);
    return null;
  }
  const outPath = path.join(TMP, `sfx-${i}.mp3`);
  const delay = cue.start.toFixed(3);
  execSync(
    `${FFMPEG} -y -i "${sfxPath}" -af "adelay=delays=${delay}s:all=1,volume=${cue.vol}" "${outPath}"`,
    { stdio: 'inherit' }
  );
  console.log(`  SFX ${i}: ${cue.file} @ ${cue.start}s vol=${cue.vol}`);
  return outPath;
}).filter(Boolean);

// Merge all SFX into one track
if (sfxParts.length > 0) {
  const sfxMerged = path.join(TMP, 'sfx-merged.mp3');
  const inputs = sfxParts.map(f => `-i "${f}"`).join(' ');
  const filters = sfxParts.map((_, i) => `[${i}:a]`).join('');
  execSync(
    `${FFMPEG} -y ${inputs} -filter_complex "${filters}amix=inputs=${sfxParts.length}:duration=first:normalize=0[sfx]" -map "[sfx]" "${sfxMerged}"`,
    { stdio: 'inherit' }
  );
  console.log('SFX merged');

  // --- Step 3: Mix BGM + SFX into video ---
  execSync(
    `${FFMPEG} -y -i "${MP4}" -i "${bgmAdjusted}" -i "${sfxMerged}" -filter_complex "[1:a]lowpass=f=4000[bgm];[2:a]highpass=f=800[sfx];[bgm][sfx]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest "${OUTPUT}"`,
    { stdio: 'inherit' }
  );
} else {
  // Just BGM, no SFX
  execSync(
    `${FFMPEG} -y -i "${MP4}" -i "${bgmAdjusted}" -filter_complex "[1:a]lowpass=f=4000[bgm]" -map 0:v -map "[bgm]" -c:v copy -c:a aac -b:a 192k -shortest "${OUTPUT}"`,
    { stdio: 'inherit' }
  );
}

// --- Step 4: Verify audio ---
const probe = execSync(`${FFMPEG} -i "${OUTPUT}" 2>&1 | findstr /i "audio"`).toString();
console.log('\nOutput:', OUTPUT);
console.log('Audio streams:', probe.trim());

// --- Step 5: Create GIF from final version ---
const GIF = path.join(ROOT, '_temp', 'vasya-ceramic-promo-bgm.gif');
console.log('Creating GIF from BGM version...');
execSync(
  `${FFMPEG} -y -i "${OUTPUT}" -vf "fps=12,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer" -loop 0 "${GIF}"`,
  { stdio: 'inherit' }
);
console.log('GIF ready:', GIF);

// Cleanup temp
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\nDone!');
