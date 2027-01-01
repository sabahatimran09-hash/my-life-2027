// Finance basics. Amounts are stored as whole paisa/cents so sums stay exact.
const CATS = { out: ['Food and groceries', 'Home and rent', 'Bills', 'Transport', 'Health', 'Learning', 'Work', 'Shopping', 'Giving', 'Joy', 'Other'], in: ['Client work', 'Salary', 'Gift', 'Refund', 'Other'] };
const moneyState = { kind: 'out', month: '', edit: null };
const toMinor = text => {
  const t = String(text).replace(/[,\s]/g, '');
  return /^-?\d{1,11}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
};
const money = n => `${prefs.currency || 'PKR'} ${(n / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const balance = (a, txns) => txns.reduce((sum, t) =>
  sum + (t.account === a.id ? (t.kind === 'in' ? t.amount : -t.amount) : 0) + (t.kind === 'move' && t.to === a.id ? t.amount : 0), a.opening);

async function financeScreen(view) {
  const all = await DB.all('entries');
  if (location.hash !== '#finance') return;
  const of = type => all.filter(e => e.type === type).sort((a, b) => a.created - b.created);
  const accounts = of('account'), txns = of('txn'), own = of('category');
  const today = iso(new Date());
  const month = moneyState.month || today.slice(0, 7);
  const edit = txns.find(t => t.id === moneyState.edit);
  const kind = moneyState.kind;
  const f = edit || { amount: '', account: accounts[0]?.id, to: accounts[1]?.id, category: '', note: '', date: today };
  const names = k => [...CATS[k], ...own.filter(c => c.kind === k).map(c => c.name)];
  const nameOf = id => accounts.find(a => a.id === id)?.name || 'Removed account';
  const opt = (value, label, chosen) => `<option value="${safe(value)}" ${value === chosen ? 'selected' : ''}>${safe(label)}</option>`;
  const inMonth = txns.filter(t => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const total = k => inMonth.filter(t => t.kind === k).reduce((s, t) => s + t.amount, 0);
  const spent = {};
  inMonth.filter(t => t.kind === 'out').forEach(t => spent[t.category] = (spent[t.category] || 0) + t.amount);

  const form = !accounts.length ? '' : `<section class="card" style="--tint:var(--blush)"><h2>${edit ? 'Edit entry' : 'Add money movement'}</h2>
    <p>${[['out', 'Expense'], ['in', 'Income'], ['move', 'Transfer']].map(([k, l]) => `<button class="mini ${k === kind ? 'on' : ''}" data-kind="${k}">${l}</button>`).join('')}</p>
    <label>Amount<input id="amount" inputmode="decimal" value="${edit ? edit.amount / 100 : ''}"></label>
    <label>${kind === 'move' ? 'From' : 'Account'}<select id="account">${accounts.map(a => opt(a.id, a.name, f.account)).join('')}</select></label>
    ${kind === 'move' ? `<label>To<select id="to">${accounts.map(a => opt(a.id, a.name, f.to)).join('')}</select></label>`
      : `<label>Category<select id="category">${[...new Set([...names(kind), ...(edit && edit.kind === kind ? [edit.category] : [])])].map(n => opt(n, n, f.category)).join('')}</select></label>`}
    <label>Date<input type="date" id="tDate" value="${safe(f.date)}"></label>
    <label>Note (optional)<input id="tNote" maxlength="120" value="${safe(f.note)}"></label>
    <button class="btn" id="tSave">${edit ? 'Save changes' : 'Save'}</button> ${edit ? '<button class="btn soft" id="tCancel">Cancel</button>' : ''}</section>`;

  view.innerHTML = `<h1>Your money</h1><p class="note">Entered by you, kept on this phone. Never type account or card numbers.</p><p id="msg" role="status"></p>
    ${edit ? form : ''}
    <section class="card" style="--tint:var(--mint)"><h2>Balances</h2>
      ${accounts.map(a => `<p class="row"><span>${safe(a.name)}: <b>${money(balance(a, txns))}</b></span> <button class="mini" data-account="${safe(a.id)}">Remove</button></p>`).join('') || '<p>Add your first account below: cash, bank or wallet.</p>'}
      ${accounts.length > 1 ? `<p>Together: <b>${money(accounts.reduce((s, a) => s + balance(a, txns), 0))}</b></p>` : ''}</section>
    ${edit ? '' : form}
    <section class="card" style="--tint:var(--champagne)"><h2>This month’s movements</h2><label>Month<input type="month" id="month" value="${month}"></label>
      <p>Income: <b>${money(total('in'))}</b><br>Expenses: <b>${money(total('out'))}</b></p>
      ${Object.entries(spent).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<p>${safe(n)}: ${money(v)}</p>`).join('')}
      ${inMonth.map(t => `<div class="task" data-id="${safe(t.id)}"><p><b>${t.kind === 'in' ? '+' : t.kind === 'out' ? '−' : '⇄'} ${money(t.amount)}</b> ${safe(t.kind === 'move' ? nameOf(t.account) + ' to ' + nameOf(t.to) : t.category + ', ' + nameOf(t.account))}<br>${nice(t.date)} ${safe(t.note)}</p><button class="mini" data-act="edit">Edit</button><button class="mini" data-act="delete">Delete</button></div>`).join('') || '<p>No entries for this month.</p>'}</section>
    <section class="card" style="--tint:var(--peri)"><h2>Add an account</h2><label>Name, such as Cash<input id="aName" maxlength="40"></label>
      <label>Balance before your first entry here<input id="aOpen" inputmode="decimal" value="0"></label><button class="btn" id="aSave">Add account</button></section>
    <section class="card" style="--tint:var(--lavender)"><h2>Categories and currency</h2>
      ${own.map(c => `<p class="row">${safe(c.name)} (${c.kind === 'in' ? 'income' : 'expense'}) <button class="mini" data-cat="${safe(c.id)}">Remove</button></p>`).join('')}
      <label>New category<input id="cName" maxlength="40"></label><label>Used for<select id="cKind">${opt('out', 'Expenses', 'out')}${opt('in', 'Income')}</select></label><button class="btn" id="cSave">Add category</button>
      <label>Currency label (changes the label only, no conversion)<select id="currency">${['PKR', 'USD', 'GBP', 'EUR', 'AED', 'SAR'].map(c => opt(c, c, prefs.currency || 'PKR')).join('')}</select></label></section>`;

  moneyPlan(view, all, month);

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await financeScreen(view); window.scrollTo(0, y); };
  const act = (el, event, fn) => el?.addEventListener(event, async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const put = value => DB.put('entries', value);
  const fresh = (type, data) => ({ id: crypto.randomUUID(), type, created: Date.now(), ...data });
  const sure = b => b.textContent === 'Tap again to remove' || void (b.textContent = 'Tap again to remove');

  view.querySelectorAll('[data-kind]').forEach(b => act(b, 'click', async () => {
    // Keep what is already typed when switching type.
    const typed = ['amount', 'tDate', 'tNote'].map(id => $('#' + id).value);
    moneyState.kind = b.dataset.kind;
    await redraw();
    ['amount', 'tDate', 'tNote'].forEach((id, i) => view.querySelector('#' + id).value = typed[i]);
  }));
  act($('#tSave'), 'click', async () => {
    const amount = toMinor($('#amount').value), date = $('#tDate').value, account = $('#account').value;
    const to = kind === 'move' ? $('#to').value : '';
    if (!(amount > 0)) return say('Enter an amount above zero, such as 1500 or 99.50.');
    if (!date) return say('Choose a date.');
    if (kind === 'move' && to === account) return say('Choose two different accounts for a transfer.');
    const data = { kind, amount, date, account, to, category: kind === 'move' ? '' : $('#category').value, note: $('#tNote').value.trim() };
    $('#tSave').disabled = true; // stops a double tap saving twice
    await put(edit ? { ...edit, ...data } : fresh('txn', data));
    Object.assign(moneyState, { edit: null, month: date.slice(0, 7) });
    await financeScreen(view);
    view.querySelector('#msg').textContent = 'Saved.';
    window.scrollTo(0, 0);
  });
  act($('#tCancel'), 'click', async () => { moneyState.edit = null; await redraw(); });
  act($('#aSave'), 'click', async () => {
    const name = $('#aName').value.trim(), opening = toMinor($('#aOpen').value || '0');
    if (!name || opening === null) return say('Give the account a name and a valid starting balance.');
    await put(fresh('account', { name, opening }));
    await redraw();
  });
  act($('#cSave'), 'click', async () => {
    const name = $('#cName').value.trim(), k = $('#cKind').value;
    if (!name || names(k).includes(name)) return say('Type a new category name.');
    await put(fresh('category', { name, kind: k }));
    await redraw();
  });
  act($('#month'), 'change', async () => { moneyState.month = $('#month').value; await redraw(); });
  act($('#currency'), 'change', async () => { await setPref('currency', $('#currency').value); await redraw(); });
  view.querySelectorAll('[data-account]').forEach(b => act(b, 'click', async () => {
    if (txns.some(t => t.account === b.dataset.account || t.to === b.dataset.account)) return say('This account has entries. Delete or move them first, so your history stays correct.');
    if (!sure(b)) return;
    await DB.remove('entries', b.dataset.account);
    await redraw();
  }));
  view.querySelectorAll('[data-cat]').forEach(b => act(b, 'click', async () => { if (!sure(b)) return; await DB.remove('entries', b.dataset.cat); await redraw(); }));
  view.querySelectorAll('[data-act]').forEach(b => act(b, 'click', async () => {
    const t = txns.find(x => x.id === b.closest('[data-id]').dataset.id);
    if (b.dataset.act === 'edit') { Object.assign(moneyState, { edit: t.id, kind: t.kind }); await financeScreen(view); return window.scrollTo(0, 0); }
    if (!sure(b)) return;
    await DB.remove('entries', t.id);
    await redraw();
  }));
}
