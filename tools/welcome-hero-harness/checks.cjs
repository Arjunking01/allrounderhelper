const { chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright');
const PORT = process.env.PORT || 8765;
const sizes = [[320,568],[360,640],[375,667],[390,844],[412,915],[430,932],[700,900],[768,1024],[1024,768],[1280,720],[1366,768],[667,375],[844,390]];
const inter = ['.welcome-hero__cta','.welcome-hero__input','.welcome-hero__secondary .welcome-hero__chip'];
(async () => {
  const browser = await chromium.launch();
  let problems = 0;
  for (const variant of ['normal','largetext','longname']) for (const [w,h] of sizes) {
    const ctx = await browser.newContext({ viewport:{width:w,height:h}, isMobile:w<700 });
    await ctx.addInitScript(() => localStorage.setItem('ar-onboarding-seen','true'));
    const page = await ctx.newPage();
    await page.goto('http://localhost:' + PORT + '/index.html');
    await page.waitForSelector('.welcome-hero');
    if (variant==='largetext') await page.addStyleTag({content:'html{font-size:150%}'});
    if (variant==='longname') { await page.evaluate(()=>window.__store.getState().setDisplayName('Maximilian-Alexander Wolfeschlegelstein')); await page.waitForTimeout(100); }
    await page.waitForTimeout(150);
    const r = await page.evaluate((inter) => {
      const rect = e => e.getBoundingClientRect();
      const fab = rect(document.querySelector('.fab'));
      const hits = [];
      for (const sel of inter) document.querySelectorAll(sel).forEach(e => { const b = rect(e); if (!(b.right<=fab.left||b.left>=fab.right||b.bottom<=fab.top||b.top>=fab.bottom)) hits.push(sel+'@'+Math.round(b.top)); });
      // After scrolling to the very bottom, nothing interactive may sit under the FAB.
      const bubble = rect(document.querySelector('.welcome-hero__bubble')), mascot = rect(document.querySelector('.welcome-hero__mascot'));
      const img = rect(document.querySelector('.welcome-hero__img'));
      const imgBad = img.width < 100 || Math.abs(img.width - img.height) > 1.5 || img.bottom > mascot.bottom + 1 || img.top < mascot.top - 1 || img.right > mascot.right + 1 || img.left < mascot.left - 1;
      const title = document.querySelector('.welcome-hero__title');
      return { imgBad, sw: document.documentElement.scrollWidth, vw: innerWidth, hits, bubbleOverMascot: bubble.bottom > mascot.top + 12 && bubble.top < mascot.bottom && bubble.left < mascot.right && bubble.right > mascot.left && getComputedStyle(document.querySelector('.welcome-hero__inner')).gridTemplateColumns.split(' ').length===1, titleOverflow: title.scrollWidth > title.clientWidth+1, ctaBottom: Math.round(rect(document.querySelector('.welcome-hero__cta')).bottom), vh: innerHeight };
    }, inter);
    // scrolled-to-end overlap check
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await page.waitForTimeout(50);
    const end = await page.evaluate((inter)=>{ const fab=document.querySelector('.fab').getBoundingClientRect(); const hits=[]; for (const sel of inter) document.querySelectorAll(sel).forEach(e=>{const b=e.getBoundingClientRect(); if(!(b.right<=fab.left||b.left>=fab.right||b.bottom<=fab.top||b.top>=fab.bottom)) hits.push(sel)}); return hits;}, inter);
    const bad = r.imgBad || r.sw>r.vw || r.titleOverflow || r.bubbleOverMascot || end.length;
    if (bad) problems++;
    console.log(`${variant.padEnd(9)} ${w}x${h} ${bad?'PROBLEM':'ok'} ${r.imgBad?'MASCOT-MISSING-OR-DISTORTED ':''}${r.sw>r.vw?'H-OVERFLOW ':''}${r.titleOverflow?'TITLE-OVERFLOW ':''}${r.bubbleOverMascot?'BUBBLE-OVERLAPS-MASCOT ':''}${end.length?'FAB-OVER:'+end.join(','):''} firstScreenFabHits=${r.hits.length} ctaBottom=${r.ctaBottom}/${r.vh}`);
    await ctx.close();
  }
  console.log('problems:', problems);
  await browser.close();
})();
