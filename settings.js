// Settings, privacy and backup screen, plus the weekly reminder.
const DAY = 86400000;
let prefs = {};
const safe = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function loadPrefs() {
  prefs = Object.fromEntries((await DB.all('settings')).map(s => [s.key, s.value]));
  if (!prefs.firstUsed) await setPref('firstUsed', Date.now());
  applyLook();
}
const HIDEABLE = ['wellbeing', 'goals', 'career', 'finance', 'learning', 'admin', 'insights', 'reminders'];
const MOOD_COLOURS = { blush: 'Blush dawn', lavender: 'Lavender dusk', mint: 'Mint garden' };
function applyLook() {
  document.body.classList.toggle('calm', prefs.sparkles === false);
  document.body.classList.toggle('still', prefs.motion === false);
  document.body.dataset.theme = prefs.theme || 'blush';
}
async function setPref(key, value) {
  prefs[key] = value;
  await DB.put('settings', { key, value });
}

function reminderCard() {
  const due = Date.now() - (prefs.lastBackup || prefs.firstUsed) >= 7 * DAY;
  if (prefs.reminder === false || !due || Date.now() < (prefs.snooze || 0)) return '';
  return `<section class="card note" style="--tint:var(--mint)"><h2>A gentle backup nudge</h2><p>Keep your memories safe with a fresh copy, whenever you are ready.</p>
    <a class="btn" href="#settings">Back up</a> <button class="btn soft" id="snooze">Remind me tomorrow</button></section>`;
}

async function settingsScreen(view) {
  const notes = (await DB.all('entries')).filter(e => e.type === 'test');
  const kept = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const last = prefs.lastBackup ? new Date(prefs.lastBackup).toLocaleString('en-GB') : 'not yet';
  view.innerHTML = `<h1>Settings and backup</h1><p class="note" id="msg" role="status"></p>
  <section class="card" style="--tint:var(--blush)"><h2>About you</h2>
    <label>Your name<input id="name" maxlength="40" value="${safe(prefs.name)}"></label>
    <label class="row"><input type="checkbox" id="sparkles" ${prefs.sparkles === false ? '' : 'checked'}> Sparkles</label>
    <label class="row"><input type="checkbox" id="reminder" ${prefs.reminder === false ? '' : 'checked'}> Weekly backup reminder</label>
    <button class="btn" id="save">Save settings</button></section>
  <section class="card" style="--tint:var(--lavender)"><h2>Look and sections</h2>
    <label>Colour mood<select id="theme">${Object.entries(MOOD_COLOURS).map(([v, l]) => `<option value="${v}" ${v === (prefs.theme || 'blush') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="row"><input type="checkbox" id="motion" ${prefs.motion === false ? '' : 'checked'}> Gentle animations</label>
    <p>Show these sections (hiding never deletes anything):</p>
    ${HIDEABLE.map(k => `<label class="inline"><input type="checkbox" class="show" value="${k}" ${(prefs.hidden || []).includes(k) ? '' : 'checked'}> ${SECTIONS[k][0]}</label>`).join('')}
    <button class="btn" id="look">Save look</button></section>
  <section class="card" style="--tint:var(--champagne)"><h2>Test notes</h2><p>Use pretend notes to check backup and restore.</p>
    <label>Note<input id="note" maxlength="200"></label><button class="btn" id="add">Add note</button>
    ${notes.map(n => `<p class="row">${safe(n.text)} <button class="btn soft" data-del="${safe(n.id)}">Remove</button></p>`).join('')}</section>
  <section class="card" style="--tint:var(--mint)"><h2>Back up</h2><p>Last confirmed backup: ${last}</p>
    <label>Passphrase (optional)<input type="password" id="pass1" autocomplete="new-password"></label>
    <label>Type it again<input type="password" id="pass2" autocomplete="new-password"></label>
    <p>Without a passphrase, anyone who opens the file can read it. A forgotten passphrase cannot be recovered.</p>
    <button class="btn" id="export">Create backup</button><div id="saved"></div></section>
  <section class="card" style="--tint:var(--peri)"><h2>Restore</h2>
    <label>Passphrase (only for protected files)<input type="password" id="pass3" autocomplete="off"></label>
    <label>Backup file<input type="file" id="file"></label><div id="preview"></div></section>
  <section class="card" style="--tint:var(--lavender)"><h2>Storage</h2>
    <p>${kept ? 'Persistent storage is on. Chrome should not clear your data to free space.' : 'Persistent storage is not confirmed. Back up regularly.'}</p>
    ${kept ? '' : '<button class="btn" id="keep">Ask Chrome to keep my data</button>'}
    <p>Clearing Chrome’s site data still erases everything.</p></section>
  <section class="card" style="--tint:var(--peach)"><h2>Delete all data</h2><p>This erases everything in the app on this phone. Backup files stay where you saved them.</p>
    <label>Type DELETE to confirm<input id="word" autocomplete="off"></label><button class="btn" id="wipe">Delete all data</button></section>`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async text => { await settingsScreen(view); view.querySelector('#msg').textContent = text; window.scrollTo(0, 0); };
  const on = (selector, event, fn) => $(selector)?.addEventListener(event, async e => {
    try { await fn(e); } catch (err) { say(err.message || 'Something went wrong. Nothing was changed.'); }
  });

  on('#save', 'click', async () => {
    await setPref('name', $('#name').value.trim());
    await setPref('sparkles', $('#sparkles').checked);
    await setPref('reminder', $('#reminder').checked);
    applyLook();
    say('Settings saved.');
  });
  on('#look', 'click', async () => {
    await setPref('theme', $('#theme').value);
    await setPref('motion', $('#motion').checked);
    await setPref('hidden', [...view.querySelectorAll('.show:not(:checked)')].map(i => i.value));
    applyLook();
    say('Your look is saved.');
  });
  on('#add', 'click', async () => {
    const text = $('#note').value.trim();
    if (!text) return say('Write a note first.');
    await DB.put('entries', { id: crypto.randomUUID(), type: 'test', text, created: Date.now() });
    await redraw('Note saved.');
  });
  view.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    await DB.remove('entries', b.dataset.del);
    await redraw('Note removed.');
  });
  on('#export', 'click', async () => {
    const pass = $('#pass1').value;
    if (pass !== $('#pass2').value) return say('The two passphrases do not match.');
    if (pass && pass.length < 8) return say('Use at least 8 characters for your passphrase.');
    const name = Backup.download(await Backup.make(pass));
    $('#saved').innerHTML = `<p>Look in Downloads for <b>${name}</b>.</p><button class="btn" id="confirm">I can see the file</button>`;
    $('#confirm').onclick = async () => { await setPref('lastBackup', Date.now()); await redraw('Backup confirmed. Lovely.'); };
  });
  on('#file', 'change', async e => {
    $('#preview').innerHTML = '';
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    say('Reading your file…');
    const data = await Backup.read(await file.text(), $('#pass3').value);
    const name = data.settings.find(s => s.key === 'name')?.value;
    const found = data.entries.filter(x => x.type === 'test');
    say('Check the preview in the Restore box.');
    $('#preview').innerHTML = `<p><b>${safe(file.name)}</b><br>Made: ${safe(new Date(data.created).toLocaleString('en-GB'))}<br>Name: ${safe(name || 'not set')}<br>Settings: ${data.settings.length}, entries: ${data.entries.length}</p>
      ${found.slice(0, 3).map(n => `<p>Note: ${safe(n.text)}</p>`).join('')}
      <p>On this phone now: ${(await DB.all('entries')).length} entries. Restoring replaces all current data.</p>
      <button class="btn" id="yes">Replace my data</button> <button class="btn soft" id="no">Cancel</button>`;
    $('#preview').scrollIntoView({ block: 'center' });
    on('#no', 'click', () => { $('#preview').innerHTML = ''; say('Restore cancelled. Nothing changed.'); });
    on('#yes', 'click', async () => {
      await DB.replaceAll(data);
      await loadPrefs();
      await redraw('Your backup has been restored.');
    });
  });
  on('#keep', 'click', async () => {
    const ok = await navigator.storage.persist();
    await redraw(ok ? 'Persistent storage is on.' : 'Chrome did not grant it yet. It may after more use of the installed app.');
  });
  on('#wipe', 'click', async () => {
    if ($('#word').value.trim() !== 'DELETE') return say('Type DELETE in capital letters first.');
    await DB.replaceAll({});
    await loadPrefs();
    await redraw('All app data has been deleted.');
  });
}
