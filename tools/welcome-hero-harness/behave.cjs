const { chromium } = require(process.env.PLAYWRIGHT_DIR || 'playwright');
const PORT = process.env.PORT || 8765;
const results = [];
const check = (name, cond, extra='') => { results.push(cond); console.log((cond?'PASS':'FAIL')+'  '+name+(extra?'  ['+extra+']':'')); };
const stub = (voices=true) => `
  window.__calls=[]; window.__utts=[];
  class U { constructor(t){this.text=t;this.rate=1;this.pitch=1;this.voice=null;} }
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:U,writable:true});
  const ls=new Set();
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{ getVoices:()=>${voices?`[{name:'Microsoft Guy Online (Natural)',lang:'en-US',default:false},{name:'Google हिन्दी',lang:'hi-IN',default:false},{name:'Samantha',lang:'en-US',default:true},{name:'Microsoft Aria Online (Natural)',lang:'en-US',default:false}]`:'[]'},
    speak:(u)=>{__calls.push('speak');__utts.push(u);}, cancel:()=>{__calls.push('cancel');}, addEventListener:()=>{}, removeEventListener:()=>{} }});`;
(async () => {
  const browser = await chromium.launch();
  async function open({ init='', strict=false, ls={'ar-onboarding-seen':'true'}, speech=true, voices=true, url } = {}) {
    const ctx = await browser.newContext({ viewport:{width:390,height:844} });
    const seed = "if(!sessionStorage.__seeded){ Object.entries(" + JSON.stringify(ls) + ").forEach(([k,v])=>localStorage.setItem(k,v)); sessionStorage.__seeded='1'; }";
    const noSpeech = "Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true}); delete window.speechSynthesis;";
    await ctx.addInitScript({ content: seed + '\n' + (speech ? stub(voices) : noSpeech) + '\n' + init });
    const page = await ctx.newPage(); const errs=[]; page.on('pageerror',e=>errs.push(String(e)));
    await page.goto('http://localhost:' + PORT + '/index.html'+(strict?'?strict':'')); 
    return { ctx, page, errs };
  }
  const speaks = p => p.evaluate(()=>__calls.filter(c=>c==='speak').length);

  // A. new visitor, voice on (default), once after delay; picks natural en voice; text w/ spoken form
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero'); 
    check('A1 hero visible for new visitor (tour clear)', await page.locator('.welcome-hero').count()===1);
    check('A2 no speech before delay', await speaks(page)===0);
    await page.waitForTimeout(900);
    const u = await page.evaluate(()=>({n:__calls.filter(c=>c==='speak').length,t:__utts[0]?.text,rate:__utts[0]?.rate,pitch:__utts[0]?.pitch,v:__utts[0]?.voice?.name}));
    check('A3 speaks exactly once', u.n===1, JSON.stringify(u.n));
    check('A4 spoken text uses "Allrounder Helper", greeting first', u.t.startsWith('Hey! Welcome to Allrounder Helper. I\'m your study'), u.t.slice(0,60));
    check('A5 rate 0.95 / pitch 1', u.rate===0.95&&u.pitch===1);
    check('A6 picked a natural English voice (not Hindi, not first/default blindly)', /Natural/.test(u.v), u.v);
    await ctx.close(); }
  // A'. StrictMode
  { const {ctx,page}=await open({strict:true}); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(1000);
    check('A7 StrictMode: exactly one speak', await speaks(page)===1); await ctx.close(); }
  // B. voice disabled in saved prefs
  { const {ctx,page}=await open({ls:{'ar-onboarding-seen':'true','ar-preferences':JSON.stringify({accent:'electric',reduceMotion:false,displayName:'',uiSoundEnabled:true,uiSoundVolume:.5,voiceEnabled:false})}}); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(900);
    check('B1 voice disabled: no automatic speech', await speaks(page)===0);
    check('B2 text still visible', await page.getByRole('heading',{name:/Welcome to ALLROUNDER HELPER/}).isVisible());
    check('B3 switch reflects OFF', (await page.getByRole('switch',{name:'Voice'}).getAttribute('aria-checked'))==='false');
    check('B4 Replay disabled when off', await page.getByRole('button',{name:'Replay'}).isDisabled());
    // K. toggle on from a click => speaks once immediately; toggle off => cancel
    await page.getByRole('switch',{name:'Voice'}).click();
    check('K1 toggling ON speaks once, immediately', await speaks(page)===1);
    check('K2 switch now ON + preference persisted', (await page.getByRole('switch',{name:'Voice'}).getAttribute('aria-checked'))==='true' && JSON.parse(await page.evaluate(()=>localStorage['ar-preferences'])).voiceEnabled===true);
    await page.waitForTimeout(900);
    check('K3 no second (delayed) greeting after toggle', await speaks(page)===1);
    const before = await page.evaluate(()=>__calls.filter(c=>c==='cancel').length);
    await page.getByRole('switch',{name:'Voice'}).click();
    check('K4 toggling OFF cancels speech', (await page.evaluate(()=>__calls.filter(c=>c==='cancel').length))>before);
    await ctx.close(); }
  // C. unsupported
  { const {ctx,page,errs}=await open({speech:false}); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(800);
    check('C1 unsupported: no crash', errs.length===0, errs.join('|'));
    check('C2 no voice controls rendered', await page.getByRole('switch').count()===0 && await page.getByRole('button',{name:'Replay'}).count()===0);
    check('C3 text + CTA + skip still there', await page.getByRole('button',{name:"Let's get started"}).isVisible() && await page.getByRole('button',{name:'Skip for now'}).isVisible());
    await ctx.close(); }
  // D. autoplay blocked
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(900);
    await page.evaluate(()=>{const u=__utts[0]; u.onerror({error:'not-allowed'});}); await page.waitForTimeout(100);
    check('D1 blocked: visible hint with role=status', await page.getByRole('status').filter({hasText:'blocked'}).count()===1);
    await page.waitForTimeout(800);
    check('D2 no automatic retry', await speaks(page)===1);
    await page.getByRole('button',{name:'Replay'}).click();
    check('D3 user-initiated Replay speaks (2nd call)', await speaks(page)===2);
    await page.evaluate(()=>{__utts[1].onstart();}); await page.waitForTimeout(50);
    check('D4 while speaking, button becomes Stop', await page.getByRole('button',{name:'Stop'}).count()===1);
    // stale 'interrupted' error from old utterance must NOT show blocked
    await page.evaluate(()=>{__utts[1].onerror({error:'interrupted'});}); await page.waitForTimeout(50);
    check('D5 interrupted error is not treated as blocked', await page.getByRole('status').count()===0);
    await ctx.close(); }
  // F. skip: cancels speech, persists, reload => gone, normal page remains
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(900);
    const c0 = await page.evaluate(()=>__calls.filter(c=>c==='cancel').length);
    await page.getByRole('button',{name:'Skip for now'}).click(); await page.waitForTimeout(100);
    check('F1 Skip cancels speech', (await page.evaluate(()=>__calls.filter(c=>c==='cancel').length))>c0);
    check('F2 hero removed, rest of page present', await page.locator('.welcome-hero').count()===0 && await page.locator('#below h1').isVisible());
    check('F3 dismissal persisted', await page.evaluate(()=>localStorage['ar-home-welcome-seen'])==='true');
    check('F4 focus handed to #main-content (not lost to body)', await page.evaluate(()=>document.activeElement?.id)==='main-content');
    await page.reload(); await page.waitForTimeout(900);
    check('F5 reload after dismissal: stays gone, no speech', await page.locator('.welcome-hero').count()===0 && await speaks(page)===0);
    await ctx.close(); }
  // G. save name
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero');
    await page.getByPlaceholder('What should I call you? (optional)').fill('  Arjun  ');
    await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    const prefs = JSON.parse(await page.evaluate(()=>localStorage['ar-preferences']));
    check('G1 Enter in name field submits + saves trimmed name to the existing prefs store', prefs.displayName==='Arjun', prefs.displayName);
    check('G2 hero dismissed', await page.locator('.welcome-hero').count()===0);
    await ctx.close(); }
  // G'. empty submit = just continue, no name invented
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero');
    await page.getByRole('button',{name:"Let's get started"}).click(); await page.waitForTimeout(100);
    const raw = await page.evaluate(()=>localStorage['ar-preferences']); const name = raw?JSON.parse(raw).displayName:'';
    check("G3 CTA with empty name dismisses and sets no name", (await page.locator('.welcome-hero').count())===0 && !name); await ctx.close(); }
  // H/I. existing user; tour not clear
  { const {ctx,page}=await open({ls:{'ar-onboarding-seen':'true','ar-last-visit':new Date().toISOString()}}); await page.waitForTimeout(500);
    check('H1 existing visitor (ar-last-visit): no hero, migrated', await page.locator('.welcome-hero').count()===0 && await page.evaluate(()=>localStorage['ar-home-welcome-seen'])==='true'); await ctx.close(); }
  { const {ctx,page}=await open({ls:{}}); await page.waitForTimeout(500);
    check('I1 tour not yet dismissed: hero not shown', await page.locator('.welcome-hero').count()===0);
    await page.evaluate(()=>{sessionStorage.setItem('ar-tour-dismissed-session','true'); window.dispatchEvent(new Event('ar:app-tour-dismissed'));}); await page.waitForTimeout(150);
    check('I2 after tour dismissal event, hero appears', await page.locator('.welcome-hero').count()===1); await ctx.close(); }
  // J. reload without dismissing: shown again but not spoken again (same tab session)
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(900);
    check('J0 first load spoke', await speaks(page)===1);
    await page.reload(); await page.waitForSelector('.welcome-hero'); await page.waitForTimeout(1000);
    check('J1 reload before dismissing: hero visible again, greeting NOT repeated', await page.locator('.welcome-hero').count()===1 && await speaks(page)===0); await ctx.close(); }
  // Accessibility structure
  { const {ctx,page}=await open(); await page.waitForSelector('.welcome-hero');
    const a = await page.evaluate(()=>{const s=document.querySelector('.welcome-hero'); return {role:s.getAttribute('role'),label:s.getAttribute('aria-label'),dialog:!!s.closest('[role=dialog]')||s.querySelector('[role=dialog]')!==null, alt:s.querySelector('img').alt, h2:s.querySelectorAll('h2').length, modal:s.querySelector('[aria-modal]')!==null, tab: [...s.querySelectorAll('button,input')].every(e=>e.tabIndex>=0||e.disabled)};});
    check('X1 region role+label, no dialog/aria-modal, one h2, meaningful alt', a.role==='region'&&a.label==='Welcome'&&!a.dialog&&!a.modal&&a.h2===1&&a.alt.length>5, JSON.stringify(a));
    await page.keyboard.press('Tab'); const order=[]; for(let i=0;i<5;i++){ order.push(await page.evaluate(()=>document.activeElement.textContent.trim()||document.activeElement.placeholder||document.activeElement.tagName)); await page.keyboard.press('Tab'); }
    check('X2 keyboard order: name → CTA → Skip → Voice → Replay', JSON.stringify(order.slice(0,5)).includes('What should')&&order[1].startsWith("Let's get")&&order[2]==='Skip for now'&&order[3].startsWith('Voice')&&order[4]==='Replay', order.join(' > '));
    const cta=await page.getByRole('button',{name:"Let's get started"}); await cta.focus(); 
    const outline = await cta.evaluate(e=>getComputedStyle(e).outlineStyle+' '+getComputedStyle(e).outlineWidth); check('X3 visible focus ring on CTA', /solid 2px/.test(outline), outline);
    await ctx.close(); }
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
})();
