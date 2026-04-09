#!/usr/bin/env node
/**
 * Generate slide thumbnails for all decks in public/decks/
 * Output: public/decks/thumbs/{slug}/{n}.jpg  (1-based index)
 * Run: node scripts/gen-thumbs.js [slug]
 */
import puppeteer from 'puppeteer-core';
import { readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir  = dirname(fileURLToPath(import.meta.url));
const ROOT   = join(__dir, '..');
const DECKS  = join(ROOT, 'public', 'decks');
const THUMBS = join(ROOT, 'public', 'decks', 'thumbs');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = 1440, H = 810;
// 2× the sidebar tile (200×113) — small file, crisp on retina
const SCALE = 400 / W; // ≈ 0.278  →  400×225 output

async function generateDeck(browser, slug) {
  const htmlPath = join(DECKS, `${slug}.html`);
  const outDir   = join(THUMBS, slug);
  await mkdir(outDir, { recursive: true });

  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: SCALE });
  await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });

  // Wait for deck to initialise
  await page.waitForSelector('.slide', { timeout: 5000 });

  // Hide toolbar (same as embed mode in viewer)
  await page.evaluate(() => document.body.classList.add('embed'));

  const count = await page.evaluate(() =>
    document.querySelectorAll('.slide').length
  );
  console.log(`  ${slug}: ${count} slides`);

  for (let i = 0; i < count; i++) {
    // Make only slide i visible
    await page.evaluate((idx) => {
      const slides = document.querySelectorAll('.slide');
      slides.forEach((s, n) => {
        if (n === idx) {
          s.classList.add('active');
          s.style.opacity = '1';
          s.style.pointerEvents = 'auto';
        } else {
          s.classList.remove('active');
          s.style.opacity = '0';
          s.style.pointerEvents = 'none';
        }
      });
    }, i);

    // Brief settle for any CSS transitions
    await new Promise(r => setTimeout(r, 80));

    const outFile = join(outDir, `${i + 1}.jpg`);
    await page.screenshot({
      path: outFile,
      type: 'jpeg',
      quality: 85,
      clip: { x: 0, y: 0, width: W, height: H },
    });
    process.stdout.write(`    saved ${i + 1}.jpg\n`);
  }

  await page.close();
}

async function main() {
  const targetSlug = process.argv[2]; // optional: only regenerate one deck

  const files = (await readdir(DECKS))
    .filter(f => f.endsWith('.html'))
    .map(f => f.replace('.html', ''))
    .filter(slug => !targetSlug || slug === targetSlug);

  if (!files.length) {
    console.error('No deck HTML files found (or slug not matched).');
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  for (const slug of files) {
    console.log(`→ ${slug}`);
    await generateDeck(browser, slug);
  }

  await browser.close();
  console.log('\nDone.');
}

main().catch(e => { console.error(e); process.exit(1); });
