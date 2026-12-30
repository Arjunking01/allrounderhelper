const { chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright');
const PORT = process.env.PORT || 8765;
const fs = require('fs');
const OUT = process.argv[2];
const sizes = [[320,568],[360,640],[375,667],[390,844],[412,915],[430,932],[700,900],[768,1024],[1024,768],[1280,720],[1366,768],[667,375],[844,390]];
(async () => {
  const browser = await chromium.launch();
  const rows = [];
  for (const [w,h] of sizes) for (const theme of ['light','dark']) {
    if (theme==='dark' && ![360,390,1280,844].includes(w)) continue;
    const ctx = await browser.newContext({ viewport:{width:w,height:h}, deviceScaleFactor:1, isMobile: w<700, hasTouch: w<700 });
    await ctx.addInitScript(() => { localStorage.setItem('ar-onboarding-seen','true'); });
    const page = await ctx.newPage();
    await page.goto('http://localhost:' + PORT + '/index.html' + (theme==='dark'?'?dark':''));
    await page.waitForSelector('.welcome-hero');
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const r = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),b:Math.round(b.bottom),r:Math.round(b.right)}; };
      const img = document.querySelector('.welcome-hero__img');
      return { vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, hero: r('.welcome-hero'), bubble: r('.welcome-hero__bubble'), mascot: r('.welcome-hero__mascot'), cta: r('.welcome-hero__cta'), chips: r('.welcome-hero__secondary'), fab: r('.fab'), title: getComputedStyle(document.querySelector('.welcome-hero__title')).fontSize, imgNat: [img.naturalWidth, img.naturalHeight] };
    });
    rows.push({w,h,theme,...m});
    await page.screenshot({ path: `${OUT}/shot-${w}x${h}-${theme}.png` });
    await ctx.close();
  }
  fs.writeFileSync(OUT + '/metrics.json', JSON.stringify(rows,null,1));
  for (const r of rows) {
    const overflow = r.scrollW > r.vw ? 'OVERFLOW!' : 'ok';
    const ctaVisible = r.cta.b <= r.vh ? 'CTA-in-first-screen' : 'CTA-below-fold('+r.cta.b+'>'+r.vh+')';
    console.log(`${r.w}x${r.h} ${r.theme.padEnd(5)} hx=${overflow} hero=${r.hero.h}px mascot=${r.mascot.w}x${r.mascot.h} bubble=${r.bubble.w}x${r.bubble.h} title=${r.title} ${ctaVisible}`);
  }
  await browser.close();
})();
