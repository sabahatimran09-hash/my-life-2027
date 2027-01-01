// Learning centre: courses, books, videos, links, progress and wishlist.
const LEARN_KINDS = ['Course', 'Book', 'Video', 'Link', 'Other'];
const LEARN_STATES = ['Learning', 'Wishlist', 'Finished'];
const learnState = { edit: null };

async function learningScreen(view) {
  const items = (await DB.all('entries')).filter(e => e.type === 'learn').sort((a, b) => a.created - b.created);
  if (location.hash !== '#learning') return;
  const edit = items.find(x => x.id === learnState.edit);
  const f = edit || { title: '', kind: 'Course', status: 'Learning', link: '', done: 0, total: 0, note: '' };
  const opts = (list, chosen) => list.map(v => `<option ${v === chosen ? 'selected' : ''}>${v}</option>`).join('');
  const web = link => /^https?:\/\//i.test(link);
  const card = x => `<div class="task" data-id="${safe(x.id)}"><p><b>${safe(x.title)}</b> (${safe(x.kind)})</p>
    ${x.total ? `<p>${Number(x.done)} of ${Number(x.total)} lessons or chapters</p><div class="bar"><i style="width:${Math.min(100, x.done / x.total * 100)}%;background:var(--peri)"></i></div>` : ''}
    ${x.note ? `<p class="words">${safe(x.note)}</p>` : ''}${web(x.link) ? `<p><a href="${safe(x.link)}" target="_blank" rel="noopener noreferrer">Open link</a></p>` : ''}
    ${x.total && x.done < x.total ? '<button class="mini" data-act="step">+1 done</button>' : ''}<button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button></div>`;
  const form = `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit' : 'Add something to learn'}</h2>
    <label>Title<input id="lTitle" maxlength="120" value="${safe(f.title)}"></label>
    <label>Type<select id="lKind">${opts(LEARN_KINDS, f.kind)}</select></label><label>Shelf<select id="lStatus">${opts(LEARN_STATES, f.status)}</select></label>
    <label>Web link (optional)<input type="url" id="lLink" maxlength="500" placeholder="https://" value="${safe(f.link)}"></label>
    <div class="grid"><label>Done<input type="number" min="0" id="lDone" value="${Number(f.done)}"></label><label>Total lessons<input type="number" min="0" id="lTotal" value="${Number(f.total)}"></label></div>
    <label>Notes<textarea id="lNote" rows="4" maxlength="5000">${safe(f.note)}</textarea></label>
    <button class="btn" id="lSave">Save</button> ${edit ? '<button class="btn soft" id="lCancel">Cancel</button>' : ''}</section>`;
  view.innerHTML = `<h1>Learning centre</h1><p class="note">Your notes work offline. Links need internet.</p><p id="msg" role="status"></p>${edit ? form : ''}
    ${LEARN_STATES.map(s => `<section class="card" style="--tint:var(--lavender)"><h2>${s}</h2>${items.filter(x => x.status === s).map(card).join('') || '<p>Nothing here yet.</p>'}</section>`).join('')}${edit ? '' : form}`;

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await learningScreen(view); window.scrollTo(0, y); };
  const act = (el, fn) => el?.addEventListener('click', async () => { try { await fn(); } catch { say('That did not save. Please try again.'); } });
  act($('#lCancel'), async () => { learnState.edit = null; await redraw(); });
  act($('#lSave'), async () => {
    const total = Math.max(0, Math.round(Number($('#lTotal').value)) || 0);
    const data = { title: $('#lTitle').value.trim(), kind: $('#lKind').value, status: $('#lStatus').value, link: $('#lLink').value.trim(), total,
      done: Math.min(total, Math.max(0, Math.round(Number($('#lDone').value)) || 0)), note: $('#lNote').value.trim() };
    if (!data.title) return say('Add a title first.');
    if (data.link && !web(data.link)) return say('A link needs to start with https:// or http://');
    $('#lSave').disabled = true;
    await DB.put('entries', { ...(edit || { id: crypto.randomUUID(), type: 'learn', created: Date.now() }), ...data });
    learnState.edit = null;
    await redraw();
  });
  view.querySelectorAll('[data-act]').forEach(b => act(b, async () => {
    const x = items.find(i => i.id === b.closest('[data-id]').dataset.id);
    if (b.dataset.act === 'edit') { learnState.edit = x.id; await learningScreen(view); return window.scrollTo(0, 0); }
    if (b.dataset.act === 'step') {
      b.disabled = true;
      await DB.put('entries', { ...x, done: x.done + 1, status: x.done + 1 >= x.total ? 'Finished' : 'Learning' });
    } else {
      if (b.textContent !== 'Tap again to delete') return void (b.textContent = 'Tap again to delete');
      await DB.remove('entries', x.id);
    }
    await redraw();
  }));
}
