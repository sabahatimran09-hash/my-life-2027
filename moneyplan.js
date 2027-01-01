// Budgets, recurring payments, savings, debts, charts and CSV. Added below the Finance basics.
function makeCsv(txns, accounts) {
  const name = id => accounts.find(a => a.id === id)?.name || '';
  const cell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stops spreadsheets running text as a formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = [...txns].sort((a, b) => a.date.localeCompare(b.date)).map(t =>
    [cell(t.date), cell({ in: 'Income', out: 'Expense', move: 'Transfer' }[t.kind]), (t.amount / 100).toFixed(2), cell(prefs.currency || 'PKR'), cell(name(t.account)), cell(name(t.to)), cell(t.category), cell(t.note)].join(','));
  return '\uFEFF' + ['Date,Type,Amount,Currency,Account,To,Category,Note', ...rows].join('\r\n');
}

function moneyPlan(view, all, month) {
  const of = type => all.filter(e => e.type === type).sort((a, b) => a.created - b.created);
  const accounts = of('account'), txns = of('txn'), budgets = of('budget'), repeats = of('recurring'), savings = of('saving'), debts = of('debt');
  const cats = [...CATS.out, ...of('category').filter(c => c.kind === 'out').map(c => c.name)];
  const inCats = [...CATS.in, ...of('category').filter(c => c.kind === 'in').map(c => c.name)];
  const now = iso(new Date()), thisMonth = now.slice(0, 7);
  const sum = (m, kind, cat) => txns.filter(t => t.date.startsWith(m) && t.kind === kind && (!cat || t.category === cat)).reduce((s, t) => s + t.amount, 0);
  const bar = (value, max, tint) => `<div class="bar"><i style="width:${max > 0 ? Math.min(100, value / max * 100) : 0}%;background:var(${tint})"></i></div>`;
  const remove = (id) => `<button class="mini" data-gone="${safe(id)}">Remove</button>`;
  const section = (title, tint, body) => `<section class="card plan" style="--tint:var(${tint})"><h2>${title}</h2>${body}</section>`;
  const opts = list => list.map(([v, l]) => `<option value="${safe(v)}">${safe(l)}</option>`).join('');

  const budgetHtml = budgets.map(b => {
    const used = sum(month, 'out', b.category);
    return `<p>${safe(b.category)}: ${money(used)} of ${money(b.amount)}<br>${used > b.amount ? money(used - b.amount) + ' beyond what you planned' : money(b.amount - used) + ' left'} ${remove(b.id)}</p>${bar(used, b.amount, '--rose')}`;
  }).join('') + `<label>Category<select id="bCat">${opts(cats.map(c => [c, c]))}</select></label><label>Monthly amount<input id="bAmt" inputmode="decimal"></label><button class="btn" id="bSave">Set budget</button>`;

  const repeatHtml = repeats.map(r => {
    const done = txns.some(t => t.recurringId === r.id && t.date.startsWith(thisMonth));
    return `<p>${safe(r.name)}: ${money(r.amount)} ${r.kind === 'in' ? 'in' : 'out'}, around day ${Number(r.day)}<br>${done ? 'Recorded this month ✓' : `<button class="mini" data-record="${safe(r.id)}">Record today</button>`} ${remove(r.id)}</p>`;
  }).join('') + (accounts.length ? `<label>Name<input id="rName" maxlength="60"></label><label>Amount<input id="rAmt" inputmode="decimal"></label>
    <label>Type<select id="rKind">${opts([['out', 'Payment'], ['in', 'Income']])}</select></label>
    <label>Category<select id="rCat">${opts(cats.map(c => [c, c]))}</select></label><label>Account<select id="rAcc">${opts(accounts.map(a => [a.id, a.name]))}</select></label>
    <label>Day of the month<input id="rDay" type="number" min="1" max="31" value="1"></label><button class="btn" id="rSave">Add recurring</button>` : '<p>Add an account first.</p>');

  const savingHtml = savings.map(g => `<div data-saving="${safe(g.id)}"><p>${safe(g.name)}: ${money(g.saved)} of ${money(g.target)} ${remove(g.id)}</p>${bar(g.saved, g.target, '--peri')}
    <label>Amount<input class="part" inputmode="decimal"></label><button class="mini" data-save="1">Add</button><button class="mini" data-save="-1">Take out</button></div>`).join('')
    + `<label>Saving for<input id="sName" maxlength="60"></label><label>Target<input id="sAmt" inputmode="decimal"></label><button class="btn" id="sSave">Add savings goal</button>`;

  const debtHtml = debts.map(d => `<div data-debt="${safe(d.id)}"><p><b>${d.dir === 'owe' ? 'I owe' : 'Lent to'} ${safe(d.person)}</b><br>${d.paid >= d.amount ? 'Settled ✓' : money(d.amount - d.paid) + ' remaining of ' + money(d.amount)} ${remove(d.id)}</p>
    ${d.paid >= d.amount ? '' : '<label>Repayment<input class="part" inputmode="decimal"></label><button class="mini" data-pay>Record repayment</button>'}</div>`).join('')
    + `<label>Direction<select id="dDir">${opts([['owe', 'I owe someone'], ['lent', 'Someone owes me']])}</select></label><label>Person<input id="dName" maxlength="60"></label><label>Amount<input id="dAmt" inputmode="decimal"></label><button class="btn" id="dSave">Add</button>`;

  const spent = [...new Set(txns.filter(t => t.date.startsWith(month) && t.kind === 'out').map(t => t.category))].map(c => [c, sum(month, 'out', c)]).sort((a, b) => b[1] - a[1]);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(month + '-15T12:00'); d.setMonth(d.getMonth() - 5 + i); return iso(d).slice(0, 7); });
  const top = Math.max(...months.flatMap(m => [sum(m, 'in'), sum(m, 'out')]));
  const chartHtml = `<p>Spending in ${month}</p>${spent.map(([c, v]) => `<p>${safe(c)}: ${money(v)}</p>${bar(v, spent[0][1], '--peach')}`).join('') || '<p>Nothing recorded yet.</p>'}
    <p><b>Six months</b></p>${months.map(m => `<p>${m}: in ${money(sum(m, 'in'))}, out ${money(sum(m, 'out'))}</p>${bar(sum(m, 'in'), top, '--peri')}${bar(sum(m, 'out'), top, '--rose')}`).join('')}<p>Blue bars are income, rose bars are expenses.</p>`;

  view.insertAdjacentHTML('beforeend', section('Monthly budgets', '--blush', budgetHtml) + section('Recurring', '--champagne', repeatHtml)
    + section('Savings goals', '--mint', '<p>A tracker only: it does not move money between accounts.</p>' + savingHtml)
    + section('Debts and lending', '--peach', '<p>Tracks what remains. To change a balance, also add the income or expense above.</p>' + debtHtml)
    + section('Charts', '--lavender', chartHtml)
    + section('Spreadsheet export', '--peri', '<p>A CSV file of all entries. It is readable by anyone and is not a backup.</p><button class="btn" id="csv">Download CSV</button>'));

  const $ = s => view.querySelector(s);
  const say = text => { $('#msg').textContent = text; $('#msg').scrollIntoView({ block: 'center' }); };
  const redraw = async () => { const y = window.scrollY; await financeScreen(view); window.scrollTo(0, y); };
  const act = (el, fn) => el?.addEventListener('click', async () => {
    try { await fn(); } catch { say('That did not save. Please try again.'); }
  });
  const put = value => DB.put('entries', value);
  const fresh = (type, data) => ({ id: crypto.randomUUID(), type, created: Date.now(), ...data });
  const add = async value => { await put(value); await redraw(); };
  const amountIn = el => { const n = toMinor(el.value); return n > 0 ? n : null; };
  const needed = 'Fill in the name and an amount above zero.';

  act($('#bSave'), async () => {
    const amount = amountIn($('#bAmt')), category = $('#bCat').value;
    if (!amount) return say(needed);
    const old = budgets.find(b => b.category === category);
    await add(old ? { ...old, amount } : fresh('budget', { category, amount }));
  });
  if ($('#rKind')) $('#rKind').onchange = e => $('#rCat').innerHTML = opts((e.target.value === 'in' ? inCats : cats).map(c => [c, c]));
  act($('#rSave'), async () => {
    const name = $('#rName').value.trim(), amount = amountIn($('#rAmt')), day = Number($('#rDay').value);
    if (!name || !amount || !(day >= 1 && day <= 31)) return say(needed + ' Day must be 1 to 31.');
    await add(fresh('recurring', { name, amount, day, kind: $('#rKind').value, category: $('#rCat').value, account: $('#rAcc').value }));
  });
  view.querySelectorAll('[data-record]').forEach(b => act(b, async () => {
    b.disabled = true;
    const r = repeats.find(x => x.id === b.dataset.record);
    if (!accounts.some(a => a.id === r.account)) return say('Its account was removed. Remove this item and add it again.');
    await add(fresh('txn', { kind: r.kind, amount: r.amount, account: r.account, to: '', category: r.category, note: r.name, date: now, recurringId: r.id }));
  }));
  act($('#sSave'), async () => {
    const name = $('#sName').value.trim(), target = amountIn($('#sAmt'));
    if (!name || !target) return say(needed);
    await add(fresh('saving', { name, target, saved: 0 }));
  });
  view.querySelectorAll('[data-save]').forEach(b => act(b, async () => {
    const box = b.closest('[data-saving]'), g = savings.find(x => x.id === box.dataset.saving), n = amountIn(box.querySelector('.part'));
    if (!n) return say('Enter an amount above zero.');
    await add({ ...g, saved: Math.max(0, g.saved + n * Number(b.dataset.save)) });
  }));
  act($('#dSave'), async () => {
    const person = $('#dName').value.trim(), amount = amountIn($('#dAmt'));
    if (!person || !amount) return say(needed);
    await add(fresh('debt', { person, amount, paid: 0, dir: $('#dDir').value }));
  });
  view.querySelectorAll('[data-pay]').forEach(b => act(b, async () => {
    const box = b.closest('[data-debt]'), d = debts.find(x => x.id === box.dataset.debt), n = amountIn(box.querySelector('.part'));
    if (!n || n > d.amount - d.paid) return say('Enter an amount up to what remains.');
    await add({ ...d, paid: d.paid + n });
  }));
  view.querySelectorAll('[data-gone]').forEach(b => act(b, async () => {
    if (b.textContent !== 'Tap again to remove') return void (b.textContent = 'Tap again to remove');
    await DB.remove('entries', b.dataset.gone);
    await redraw();
  }));
  act($('#csv'), async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([makeCsv(txns, accounts)], { type: 'text/csv' }));
    a.download = `mylife-money-${now}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
}
