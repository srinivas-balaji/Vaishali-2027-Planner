/* ==========================================================================
   Vaishali's 2027 Planner — Finance Tracker Module (Exact Decimal Math, INR)
   ========================================================================== */

import { getAll, saveRecord, deleteRecord, getSettings } from './storage.js';
import {
  escapeHtml, getTodayISO, formatDateShort, formatCurrency,
  toMinorUnits, fromMinorUnits, openModal, closeModal, confirmAction, showToast, uid
} from './utils.js';
import { icon } from './icons.js';
import { renderDonutChart, renderBarChart } from './charts.js';

const EXPENSE_CATEGORIES = ['Groceries', 'Dining', 'Shopping', 'Travel', 'Bills', 'Wellness', 'Gifts', 'Other'];
const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Business', 'Gift', 'Investment', 'Other'];
const PAYMENT_METHODS = ['UPI', 'Card', 'Cash', 'NetBanking', 'Other'];
const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];

let financeState = {
  month: new Date().getFullYear() === 2027 ? `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}` : '2027-01',
};

function openTransactionModal(defaultType = 'expense', existing = null, currency = 'INR') {
  const type = existing?.type || defaultType;
  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const todayISO = getTodayISO();
  const defaultDate = existing?.date || (todayISO.startsWith(financeState.month) ? todayISO : `${financeState.month}-01`);

  const html = `
    <form id="tx-form" class="form-grid">
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="tx-type">Type</label>
          <select class="form-control" id="tx-type">
            <option value="expense" ${type === 'expense' ? 'selected' : ''}>Expense</option>
            <option value="income" ${type === 'income' ? 'selected' : ''}>Income</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tx-amount">Amount (${escapeHtml(currency)}) *</label>
          <input class="form-control" id="tx-amount" type="number" step="0.01" min="0.01" required
            value="${existing ? fromMinorUnits(toMinorUnits(existing.amount)) : ''}" placeholder="0.00" autofocus>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="tx-cat">Category</label>
          <select class="form-control" id="tx-cat">
            ${cats.map((c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tx-date">Date *</label>
          <input class="form-control" id="tx-date" type="date" required value="${escapeHtml(defaultDate)}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="tx-method">Payment Method</label>
          <select class="form-control" id="tx-method">
            ${PAYMENT_METHODS.map((m) => `<option value="${m}" ${existing?.method === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="tx-desc">Description</label>
          <input class="form-control" id="tx-desc" value="${escapeHtml(existing?.description || '')}" placeholder="e.g., Fresh bouquet & coffee">
        </div>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="tx-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Save Transaction'}</button>
      </div>
    </form>
  `;

  openModal(existing ? 'Edit Transaction' : 'Record Transaction', html, (body) => {
    const typeEl = body.querySelector('#tx-type');
    const catEl = body.querySelector('#tx-cat');
    typeEl.addEventListener('change', () => {
      const list = typeEl.value === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      catEl.innerHTML = list.map((c) => `<option value="${c}">${c}</option>`).join('');
    });
    body.querySelector('#tx-cancel').addEventListener('click', closeModal);
    body.querySelector('#tx-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawAmt = body.querySelector('#tx-amount').value;
      const minor = toMinorUnits(rawAmt);
      if (minor <= 0) return;

      await saveRecord('transactions', {
        ...(existing || {}),
        id: existing?.id || uid('tx'),
        type: typeEl.value,
        amount: Number(fromMinorUnits(minor)),
        category: catEl.value,
        date: body.querySelector('#tx-date').value,
        method: body.querySelector('#tx-method').value,
        description: body.querySelector('#tx-desc').value.trim(),
      });
      closeModal();
      showToast('Transaction saved');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('finance')) renderFinance(viewEl);
    });
  });
}

function openBudgetModal(month, existingBudget, currency) {
  const html = `
    <form id="budget-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="b-total">Monthly Budget for ${month} (${currency})</label>
        <input class="form-control" id="b-total" type="number" step="0.01" min="0" value="${existingBudget?.total || ''}" placeholder="e.g., 25000" autofocus>
      </div>
      <div class="form-grid" style="gap:8px;">
        <span class="form-label">Category Budgets (optional)</span>
        ${EXPENSE_CATEGORIES.map((c) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <span style="font-size:0.88rem;">${c}</span>
            <input class="form-control b-cat-input" data-cat="${c}" type="number" step="0.01" min="0"
              value="${existingBudget?.categories?.[c] || ''}" placeholder="0" style="max-width:140px;">
          </div>
        `).join('')}
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="b-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Budget</button>
      </div>
    </form>
  `;
  openModal('Monthly & Category Budgets', html, (body) => {
    body.querySelector('#b-cancel').addEventListener('click', closeModal);
    body.querySelector('#budget-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const categories = {};
      body.querySelectorAll('.b-cat-input').forEach((el) => {
        const val = Number(el.value);
        if (val > 0) categories[el.dataset.cat] = val;
      });
      await saveRecord('budgets', {
        id: `bud_${month}`,
        month,
        total: Number(body.querySelector('#b-total').value) || 0,
        categories,
      });
      closeModal();
      showToast('Budget updated');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('finance')) renderFinance(viewEl);
    });
  });
}

function openSavingsModal(existing = null, currency = 'INR') {
  const html = `
    <form id="sav-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="s-title">Savings Goal Title *</label>
        <input class="form-control" id="s-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Japan Cherry Blossom Trip" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="s-target">Target (${currency}) *</label>
          <input class="form-control" id="s-target" type="number" step="0.01" min="1" required value="${existing?.target || ''}">
        </div>
        <div class="form-group">
          <label class="form-label" for="s-saved">Saved So Far (${currency})</label>
          <input class="form-control" id="s-saved" type="number" step="0.01" min="0" value="${existing?.saved || 0}">
        </div>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="s-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Goal</button>
      </div>
    </form>
  `;
  openModal(existing ? 'Edit Savings Goal' : 'New Savings Goal', html, (body) => {
    body.querySelector('#s-cancel').addEventListener('click', closeModal);
    body.querySelector('#sav-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveRecord('savingsGoals', {
        ...(existing || {}),
        id: existing?.id || uid('sav'),
        title: body.querySelector('#s-title').value.trim(),
        target: Number(body.querySelector('#s-target').value) || 0,
        saved: Number(body.querySelector('#s-saved').value) || 0,
      });
      closeModal();
      showToast('Savings goal saved');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('finance')) renderFinance(viewEl);
    });
  });
}

export async function renderFinance(container) {
  const [settings, transactions, budgets, savingsGoals] = await Promise.all([
    getSettings(),
    getAll('transactions'),
    getAll('budgets'),
    getAll('savingsGoals'),
  ]);
  const currency = settings.currency || 'INR';

  const monthTx = transactions
    .filter((t) => (t.date || '').startsWith(financeState.month))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const incomeMinor = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + toMinorUnits(t.amount), 0);
  const expenseMinor = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + toMinorUnits(t.amount), 0);
  const balanceMinor = incomeMinor - expenseMinor;

  const budget = budgets.find((b) => b.month === financeState.month) || { total: 0, categories: {} };
  const budgetMinor = toMinorUnits(budget.total || 0);
  const budgetPct = budgetMinor > 0 ? Math.min(100, Math.round((expenseMinor / budgetMinor) * 100)) : 0;

  // Category breakdown (expenses)
  const byCatMinor = new Map();
  monthTx.filter((t) => t.type === 'expense').forEach((t) => {
    const c = t.category || 'Other';
    byCatMinor.set(c, (byCatMinor.get(c) || 0) + toMinorUnits(t.amount));
  });
  const catSegments = Array.from(byCatMinor.entries()).map(([label, minor], idx) => ({
    label,
    value: minor / 100,
    color: CHART_COLORS[idx % CHART_COLORS.length],
  }));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Finance Tracker</h1>
        <p class="page-header-subtitle">Mindful budgeting &amp; real-time expense clarity in ${escapeHtml(currency)}</p>
      </div>
      <div class="page-actions">
        <input type="month" class="form-control" id="fin-month" value="${financeState.month}" style="max-width:165px;">
        <button type="button" class="btn btn-secondary btn-sm" id="fin-budget-btn">Set Budget</button>
        <button type="button" class="btn btn-soft btn-sm" id="fin-add-income">${icon('plus', 15)} Income</button>
        <button type="button" class="btn btn-primary btn-sm" id="fin-add-expense">${icon('plus', 15)} Expense</button>
      </div>
    </div>

    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card card-blush">
        <div class="muted">Monthly Income</div>
        <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;color:var(--status-success);">
          ${formatCurrency(incomeMinor, currency, true)}
        </div>
      </div>
      <div class="card card-peach">
        <div class="muted">Monthly Expenses</div>
        <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;color:var(--status-danger);">
          ${formatCurrency(expenseMinor, currency, true)}
        </div>
      </div>
      <div class="card">
        <div class="muted">Monthly Balance</div>
        <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">
          ${formatCurrency(balanceMinor, currency, true)}
        </div>
        ${budgetMinor > 0 ? `
          <div class="muted" style="font-size:0.78rem;margin-top:6px;">Budget used: ${budgetPct}% of ${formatCurrency(budgetMinor, currency, true)}</div>
          <div class="progress-bar-track" style="margin-top:4px;">
            <div class="progress-bar-fill" style="width:${budgetPct}%;background:${budgetPct >= 90 ? 'var(--status-danger)' : 'var(--sage-deep)'};"></div>
          </div>
        ` : ''}
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:20px;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Expense Breakdown</h2>
        </div>
        ${renderDonutChart(catSegments, formatCurrency(expenseMinor, currency, true))}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Income vs Expenses</h2>
        </div>
        ${renderBarChart([
          { label: 'Income', value: incomeMinor / 100, color: 'var(--chart-2, var(--sage-deep))' },
          { label: 'Expenses', value: expenseMinor / 100, color: 'var(--chart-1, var(--dusty-rose-deep))' },
        ], (v) => formatCurrency(v, currency))}
      </div>
    </div>

    <!-- Savings Goals -->
    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <h2 class="card-title">Savings Goals</h2>
        <button type="button" class="btn btn-soft btn-sm" id="fin-add-savings">${icon('plus', 15)} Add Savings Goal</button>
      </div>
      ${savingsGoals.length ? `
        <div class="grid-auto">
          ${savingsGoals.map((s) => {
            const pct = s.target > 0 ? Math.min(100, Math.round((s.saved / s.target) * 100)) : 0;
            return `
              <div class="card card-elevated" style="padding:14px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>${escapeHtml(s.title)}</strong>
                  <div>
                    <button type="button" class="btn-icon btn-sm" data-edit-sav="${s.id}" aria-label="Edit savings goal">${icon('edit', 14)}</button>
                    <button type="button" class="btn-icon btn-sm" data-del-sav="${s.id}" aria-label="Delete savings goal">${icon('trash', 14)}</button>
                  </div>
                </div>
                <div class="muted" style="font-size:0.84rem;margin:6px 0;">
                  ${formatCurrency(s.saved, currency)} / ${formatCurrency(s.target, currency)} (${pct}%)
                </div>
                <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      ` : '<p class="muted">No savings goals yet. Create one for travel, gifts, or milestones.</p>'}
    </div>

    <!-- Transaction History -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Transaction History (${monthTx.length})</h2>
      </div>
      ${monthTx.length ? `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${monthTx.map((t) => `
            <div class="item-row" style="align-items:center;">
              <div style="flex:1;min-inline-size:0;">
                <div style="font-weight:700;">${escapeHtml(t.description || t.category)}</div>
                <div class="muted" style="font-size:0.78rem;">
                  ${formatDateShort(t.date)} • ${escapeHtml(t.category)} • ${escapeHtml(t.method || 'UPI')}
                </div>
              </div>
              <strong style="color:${t.type === 'income' ? 'var(--status-success)' : 'var(--status-danger)'};">
                ${t.type === 'income' ? '+' : '-'}${formatCurrency(t.amount, currency)}
              </strong>
              <button type="button" class="btn-icon btn-sm" data-edit-tx="${t.id}" aria-label="Edit transaction">${icon('edit', 15)}</button>
              <button type="button" class="btn-icon btn-sm" data-del-tx="${t.id}" aria-label="Delete transaction">${icon('trash', 15)}</button>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="empty-state">
          <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
          <p class="muted">No transactions recorded for ${financeState.month}.</p>
        </div>
      `}
    </div>
  `;

  container.querySelector('#fin-month')?.addEventListener('change', (e) => {
    if (e.target.value) { financeState.month = e.target.value; renderFinance(container); }
  });
  container.querySelector('#fin-add-income')?.addEventListener('click', () => openTransactionModal('income', null, currency));
  container.querySelector('#fin-add-expense')?.addEventListener('click', () => openTransactionModal('expense', null, currency));
  container.querySelector('#fin-budget-btn')?.addEventListener('click', () => openBudgetModal(financeState.month, budget, currency));
  container.querySelector('#fin-add-savings')?.addEventListener('click', () => openSavingsModal(null, currency));

  container.querySelectorAll('[data-edit-tx]').forEach((b) => {
    b.addEventListener('click', () => {
      const tx = transactions.find((x) => x.id === b.dataset.editTx);
      if (tx) openTransactionModal(tx.type, tx, currency);
    });
  });

  container.querySelectorAll('[data-del-tx]').forEach((b) => {
    b.addEventListener('click', async () => {
      const tx = transactions.find((x) => x.id === b.dataset.delTx);
      if (!tx) return;
      if (await confirmAction(`Delete transaction "${tx.description || tx.category}"?`, 'Delete Transaction')) {
        await deleteRecord('transactions', tx.id);
        showToast('Transaction deleted');
        renderFinance(container);
      }
    });
  });

  container.querySelectorAll('[data-edit-sav]').forEach((b) => {
    b.addEventListener('click', () => {
      const s = savingsGoals.find((x) => x.id === b.dataset.editSav);
      if (s) openSavingsModal(s, currency);
    });
  });

  container.querySelectorAll('[data-del-sav]').forEach((b) => {
    b.addEventListener('click', async () => {
      const s = savingsGoals.find((x) => x.id === b.dataset.delSav);
      if (!s) return;
      if (await confirmAction(`Delete savings goal "${s.title}"?`, 'Delete Savings Goal')) {
        await deleteRecord('savingsGoals', s.id);
        showToast('Savings goal deleted');
        renderFinance(container);
      }
    });
  });
}
