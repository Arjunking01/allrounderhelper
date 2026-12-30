const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
const fs = require('fs'); const path = require('path');
const FX = '/tmp/bh/fx/'; const URL = 'http://localhost:8765/ui.html';
const { PDFDocument } = require('/home/claude/.npm-global/lib/node_modules/pdf-lib');
let pass = 0, fail = 0; const results = [];
const check = (id, name, cond, detail = '') => { (cond ? pass++ : fail++); results.push(`${cond ? 'PASS' : 'FAIL'} ${id} ${name}${cond ? '' : '  <<< ' + detail}`); };
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  async function fresh(viewport) {
    const ctx = await browser.newContext({ acceptDownloads: true, viewport: viewport || { width: 1000, height: 800 } });
    const page = await ctx.newPage(); const logs = []; const errs = [];
    page.on('console', m => logs.push(m.text())); page.on('pageerror', e => errs.push(String(e)));
    await page.goto(URL); await page.waitForSelector('h1');
    return { ctx, page, logs, errs };
  }
  const input = (page) => page.locator('input[type=file]');
  const pwBox = (page) => page.getByLabel('PDF open-password');
  const alertText = (page) => page.getByRole('alert').first().innerText();

  // U1 initial render + pre-processing notice
  { const { ctx, page, errs } = await fresh();
    const body = await page.locator('main').innerText();
    check('U1', 'page renders; dropzone is a focusable button with a label', await page.getByRole('button', { name: /Drop a password-protected PDF/ }).count() === 1);
    check('U2', 'fidelity + restriction notice shown BEFORE processing', /not selectable/.test(body) && /restricted printing/.test(body) && /links, forms/.test(body), body);
    check('U3', 'max size advertised in the hint', /max 50 MB/.test(body));
    check('U4', 'no page errors on load', errs.length === 0, errs.join('|'));
    await ctx.close(); }

  // U5-U12 main password flow
  { const { ctx, page, logs, errs } = await fresh();
    await input(page).setInputFiles(FX + 'aes256.pdf');
    await pwBox(page).waitFor();
    check('U5', 'protected file -> password form with labelled input (type=password)', (await pwBox(page).getAttribute('type')) === 'password');
    check('U6', 'password input is focused automatically', await pwBox(page).evaluate(e => e === document.activeElement));
    check('U7', 'role=alert tells the user a password is needed', /needs its open-password/.test(await alertText(page)));
    check('U8', 'Unlock is disabled while the field is empty', await page.getByRole('button', { name: 'Unlock' }).isDisabled());
    await pwBox(page).press('Enter'); // empty submit must do nothing
    check('U9', 'Enter on an empty field does not submit (still in form)', await pwBox(page).count() === 1);
    // visibility toggle
    const tog = page.getByRole('button', { name: /Show password/ });
    await pwBox(page).fill('WRONG');
    await tog.click();
    check('U10', 'toggle reveals the password (type=text, aria-pressed=true, label flips)', (await pwBox(page).getAttribute('type')) === 'text' && (await page.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')) === 'true');
    await pwBox(page).press('Enter');
    await page.waitForFunction(() => /did not open/.test(document.querySelector('[role=alert]')?.textContent || ''));
    check('U11', 'wrong password -> clear message, field emptied, hidden again', (await pwBox(page).inputValue()) === '' && (await pwBox(page).getAttribute('type')) === 'password');
    check('U12', 'wrong password: focus returns to the input for the next manual try', await pwBox(page).evaluate(e => e === document.activeElement));
    check('U13', 'exactly 2 pdf.js opens so far (initial + 1 manual) — no automatic retry', (await page.evaluate(() => window.__getDocCalls)).length === 2, JSON.stringify(await page.evaluate(() => window.__getDocCalls)));
    // correct password
    await pwBox(page).fill('userpw'); await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByRole('button', { name: 'Download' }).waitFor();
    const status = await page.getByRole('status').first().innerText();
    check('U14', 'success status states limitation, page count', /Unlocked/.test(status) && /3 pages/.test(status) && /not selectable/.test(status), status);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
    const saved = '/tmp/dl-' + dl.suggestedFilename(); await dl.saveAs(saved);
    const doc = await PDFDocument.load(fs.readFileSync(saved));
    check('U15', 'downloaded file: name aes256-unlocked.pdf, opens WITHOUT password, 3 pages', dl.suggestedFilename() === 'aes256-unlocked.pdf' && doc.getPageCount() === 3, dl.suggestedFilename());
    check('U16', 'tool history entry recorded once', (await page.evaluate(() => (window.__history || []).length)) === 1);
    // password never persisted/logged
    const dump = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, html: document.documentElement.innerHTML }));
    check('U17', 'password text appears nowhere in storage, DOM or console', !/userpw|WRONG/.test(dump + logs.join('|')) );
    // reset + same-file reselection
    await page.getByRole('button', { name: 'Start over' }).click();
    check('U18', 'Start over returns to the dropzone', await page.getByRole('button', { name: /Drop a password-protected PDF/ }).count() === 1);
    await input(page).setInputFiles(FX + 'aes256.pdf'); await pwBox(page).waitFor();
    check('U19', 'selecting the SAME file again works (input value cleared)', true);
    check('U20', 'no page errors in the full flow', errs.length === 0, errs.join('|'));
    await ctx.close(); }

  // U21-U24 double submit, replacement during processing, cancel
  { const { ctx, page } = await fresh();
    await input(page).setInputFiles(FX + 'large_120p_aes256.pdf'); await pwBox(page).waitFor();
    await pwBox(page).fill('userpw');
    await page.evaluate(() => { const f = document.querySelector('form'); f.requestSubmit(); f.requestSubmit(); f.requestSubmit(); });
    check('U21', 'during processing: status shown, NO file input exists (cannot replace the file), Cancel offered',
      await page.getByRole('status').count() >= 1 && await input(page).count() === 0 && await page.getByRole('button', { name: 'Cancel' }).count() === 1);
    await page.getByRole('button', { name: 'Download' }).waitFor({ timeout: 30000 });
    const calls = await page.evaluate(() => window.__getDocCalls);
    check('U22', '3 rapid submits caused exactly ONE unlock run (2 opens total incl. the initial probe)', calls.length === 2, JSON.stringify(calls));
    check('U23', '120-page result reports reduced resolution honestly', /Resolution was reduced/.test(await page.getByRole('status').first().innerText()));
    await ctx.close(); }
  { const { ctx, page, errs } = await fresh();
    await input(page).setInputFiles(FX + 'large_120p_aes256.pdf'); await pwBox(page).waitFor();
    await pwBox(page).fill('userpw'); await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: /Drop a password-protected PDF/ }).waitFor({ timeout: 15000 });
    check('U24', 'Cancel mid-processing -> back to a clean idle page, no download card, no error', await page.getByRole('button', { name: 'Download' }).count() === 0 && !(await page.locator('main').innerText()).includes('went wrong'));
    await input(page).setInputFiles(FX + 'aes128.pdf'); await pwBox(page).waitFor();
    check('U25', 'page is fully usable after a cancel', true);
    check('U26', 'no page errors after cancel', errs.length === 0, errs.join('|'));
    await ctx.close(); }

  // U27-U29 unexpected exception recovery & history failure
  { const { ctx, page } = await fresh();
    await page.evaluate(() => { window.__pdfjsFail = true; });
    await input(page).setInputFiles(FX + 'aes256.pdf');
    await page.getByRole('button', { name: 'Try another file' }).waitFor({ timeout: 8000 });
    check('U27', 'unexpected exception (pdf.js init throws) -> error state with message, NOT stuck on processing', /unexpected/.test(await page.locator('main').innerText()) && await page.getByRole('status').filter({ hasText: 'Unlocking' }).count() === 0);
    await page.evaluate(() => { window.__pdfjsFail = false; });
    await page.getByRole('button', { name: 'Try another file' }).click();
    await input(page).setInputFiles(FX + 'aes256.pdf'); await pwBox(page).waitFor();
    check('U28', 'recovers: after clearing the fault the same flow works', true);
    await page.evaluate(() => { window.__historyFail = true; });
    await pwBox(page).fill('userpw'); await page.getByRole('button', { name: 'Unlock' }).click();
    await page.getByRole('button', { name: 'Download' }).waitFor();
    check('U29', 'history write throws -> unlock still succeeds and is downloadable', true);
    await ctx.close(); }

  // U30-U36 other file outcomes
  for (const [id, file, re, ctype] of [['U30', 'plain.pdf', /not password-protected/], ['U31', 'corrupt.pdf', /Could not read/], ['U32', 'restricted_userpw.pdf', null]]) {
    const { ctx, page } = await fresh();
    await input(page).setInputFiles(FX + file);
    if (file === 'restricted_userpw.pdf') {
      await pwBox(page).waitFor(); await pwBox(page).fill('userpw'); await page.getByRole('button', { name: 'Unlock' }).click();
      await page.getByRole('button', { name: 'Try another file' }).waitFor();
      const t = await page.locator('main').innerText();
      check(id, 'restricted PDF + correct password -> refused, restriction explained, no download', /will not remove those restrictions/.test(t) && await page.getByRole('button', { name: 'Download' }).count() === 0, t);
    } else {
      await page.getByRole('button', { name: 'Try another file' }).waitFor();
      check(id, `${file}: ${re}`, re.test(await page.locator('main').innerText()));
    }
    await ctx.close(); }
  { const { ctx, page } = await fresh();
    await input(page).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await page.getByRole('button', { name: 'Try another file' }).waitFor();
    check('U33', 'non-PDF rejected with a clear message', /choose a PDF/.test(await page.locator('main').innerText()));
    await page.getByRole('button', { name: 'Try another file' }).click();
    await input(page).setInputFiles('/tmp/big.pdf');
    await page.getByRole('button', { name: 'Try another file' }).waitFor();
    check('U34', 'file over 50 MB rejected up front with a size message', /larger than 50 MB/.test(await page.locator('main').innerText()));
    check('U35', 'oversize rejection did not start an unlock (0 pdf.js opens)', !(await page.evaluate(() => window.__getDocCalls))?.length);
    await ctx.close(); }
  { const { ctx, page } = await fresh();
    await input(page).setInputFiles({ name: 'empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) });
    await page.getByRole('button', { name: 'Try another file' }).waitFor({ timeout: 8000 });
    check('U36', 'zero-byte file -> readable error, not a hang', true);
    await ctx.close(); }

  // U37 drag and drop
  { const { ctx, page } = await fresh();
    const dt = await page.evaluateHandle(async () => { const d = new DataTransfer(); const b = await (await fetch('/fx/aes256.pdf')).arrayBuffer(); d.items.add(new File([b], 'dropped.pdf', { type: 'application/pdf' })); return d; });
    await page.getByRole('button', { name: /Drop a password-protected PDF/ }).dispatchEvent('drop', { dataTransfer: dt });
    await pwBox(page).waitFor({ timeout: 8000 });
    check('U37', 'drag-and-drop of a PDF reaches the password form (file name shown)', /dropped\.pdf/.test(await page.locator('form').innerText()));
    await ctx.close(); }

  // U38-U41 keyboard + a11y
  { const { ctx, page } = await fresh();
    await page.keyboard.press('Tab');
    check('U38', 'first Tab lands on the dropzone button', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Drop a password-protected')));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
    check('U39', 'Enter on the dropzone opens the file chooser (keyboard-operable)', !!chooser);
    await chooser.setFiles(FX + 'aes256.pdf'); await pwBox(page).waitFor();
    await pwBox(page).fill('x');
    const order = [];
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent)); }
    check('U40', 'Tab order in the form: Show password -> Unlock -> Choose another file', order[0] === 'Show password' && order[1] === 'Unlock' && order[2] === 'Choose another file', JSON.stringify(order));
    const snap = await page.locator('form').ariaSnapshot();
    check('U41', 'a11y tree: labelled textbox, status/alert exposed, buttons named', /textbox "PDF open-password"/.test(snap) && /alert/.test(snap) && /button "Show password"/.test(snap), snap);
    check('U42', 'password input described by the feedback element (aria-describedby)', (await pwBox(page).getAttribute('aria-describedby')) === 'pdf-unlock-feedback');
    await page.getByRole('button', { name: 'Choose another file' }).click();
    check('U43', 'Choose another file returns to the dropzone with state cleared', await page.getByRole('button', { name: /Drop a password-protected PDF/ }).count() === 1);
    await ctx.close(); }

  // U44 mobile viewport: only behaviour/overflow (Tailwind is NOT compiled in this harness)
  { const { ctx, page } = await fresh({ width: 375, height: 700 });
    await input(page).setInputFiles(FX + 'aes256.pdf'); await pwBox(page).waitFor();
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check('U44', '375px viewport: no horizontal overflow of the form (UNSTYLED — Tailwind not compiled here; NOT a layout certification)', !over);
    await ctx.close(); }

  await browser.close();
  console.log(results.join('\n')); console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.error('HARNESS ERROR', e); process.exit(2); });
