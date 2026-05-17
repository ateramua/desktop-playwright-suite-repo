import { expect } from '@playwright/test';

const EPSILON = 0.005;

export const MONTH = Object.freeze({
  previous: '2026-04',
  current: '2026-05',
  next: '2026-06',
});

export function money(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function createBudgetState(seed = {}) {
  const state = {
    month: seed.month || MONTH.current,
    readyToAssign: money(seed.readyToAssign ?? 0),
    accounts: {},
    categories: {},
    hiddenCategories: new Set(seed.hiddenCategories || []),
    transactions: [],
    scheduledTransactions: [],
    reconciliations: [],
    warnings: [],
    apiCalls: [],
    reloadCount: 0,
    confirmPrompts: [],
    reports: {
      income: 0,
      spendingOffsets: 0,
      netWorth: 0,
    },
  };

  for (const account of seed.accounts || []) {
    state.accounts[account.name] = {
      name: account.name,
      type: account.type || 'checking',
      budgetRole: account.budgetRole || 'budget',
      balance: money(account.balance ?? 0),
      clearedBalance: money(account.clearedBalance ?? account.balance ?? 0),
      reconciled: false,
    };
  }

  for (const category of seed.categories || []) {
    state.categories[category.name] = {
      name: category.name,
      assigned: money(category.assigned ?? 0),
      available: money(category.available ?? category.assigned ?? 0),
      activity: money(category.activity ?? 0),
      target: category.target ? { ...category.target } : null,
      target_type: category.target_type || category.target?.type || 'monthly',
      target_amount: money(category.target_amount ?? category.target?.amount ?? 0),
      target_date: category.target_date || category.target?.date || null,
      average_spending: money(category.average_spending ?? 0),
      previous_available: money(category.previous_available ?? 0),
      archived: Boolean(category.archived),
      hidden: Boolean(category.hidden),
      overspendingType: null,
      deleted: false,
    };
  }

  state.reports.netWorth = calculateNetWorth(state);
  return state;
}

export function budgetCash(state) {
  return Object.values(state.accounts)
    .filter((account) => account.budgetRole === 'budget' && account.type !== 'credit')
    .reduce((sum, account) => sum + account.balance, 0);
}

export function assignedTotal(state, { includeHidden = true } = {}) {
  return Object.values(state.categories)
    .filter((category) => !category.deleted)
    .filter((category) => includeHidden || !category.hidden)
    .reduce((sum, category) => sum + category.available, 0);
}

export function calculateNetWorth(state) {
  return money(Object.values(state.accounts).reduce((sum, account) => sum + account.balance, 0));
}

export function initializeReadyToAssignFromCash(state) {
  state.readyToAssign = money(budgetCash(state) - assignedTotal(state));
  return state;
}

export function addAccount(state, account) {
  state.accounts[account.name] = {
    name: account.name,
    type: account.type || 'checking',
    budgetRole: account.budgetRole || 'budget',
    balance: money(account.balance ?? 0),
    clearedBalance: money(account.clearedBalance ?? account.balance ?? 0),
    reconciled: false,
  };
  const addedAccount = state.accounts[account.name];
  state.reports.netWorth = calculateNetWorth(state);

  if (addedAccount.budgetRole === 'budget' && addedAccount.type !== 'credit') {
    state.readyToAssign = money(state.readyToAssign + addedAccount.balance);
  }

  return addedAccount;
}

export function addCategory(state, category) {
  state.categories[category.name] = {
    name: category.name,
    assigned: money(category.assigned ?? 0),
    available: money(category.available ?? category.assigned ?? 0),
    activity: money(category.activity ?? 0),
    target: category.target ? { ...category.target } : null,
    target_type: category.target_type || category.target?.type || 'monthly',
    target_amount: money(category.target_amount ?? category.target?.amount ?? 0),
    target_date: category.target_date || category.target?.date || null,
    average_spending: money(category.average_spending ?? 0),
    previous_available: money(category.previous_available ?? 0),
    archived: Boolean(category.archived),
    hidden: Boolean(category.hidden),
    overspendingType: null,
    deleted: false,
  };
  return state.categories[category.name];
}

export function assignFunds(state, categoryName, amount, month = state.month) {
  const category = requireCategory(state, categoryName);
  const value = money(amount);
  category.assigned = money(category.assigned + value);
  category.available = money(category.available + value);
  state.readyToAssign = money(state.readyToAssign - value);
  recordTransaction(state, {
    type: 'assignment',
    month,
    category: categoryName,
    amount: value,
  });
  refreshWarnings(state);
}

export function setAssignedFunds(state, categoryName, nextAssigned, month = state.month) {
  const category = requireCategory(state, categoryName);
  const delta = money(nextAssigned - category.assigned);
  assignFunds(state, categoryName, delta, month);
}

export function addIncomeToReadyToAssign(state, accountName, amount, description = 'Income') {
  const account = requireAccount(state, accountName);
  const value = money(amount);
  account.balance = money(account.balance + value);
  state.readyToAssign = money(state.readyToAssign + value);
  state.reports.income = money(state.reports.income + value);
  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'income',
    account: accountName,
    category: 'Ready to Assign',
    amount: value,
    description,
  });
}

export function addCategoryInflow(state, accountName, categoryName, amount, description = 'Refund') {
  const account = requireAccount(state, accountName);
  const category = requireCategory(state, categoryName);
  const value = money(amount);
  account.balance = money(account.balance + value);
  category.available = money(category.available + value);
  category.activity = money(category.activity + value);
  state.reports.spendingOffsets = money(state.reports.spendingOffsets + value);
  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'category-inflow',
    account: accountName,
    category: categoryName,
    amount: value,
    description,
  });
}

export function spendCash(state, accountName, categoryName, amount, description = 'Cash spending') {
  const account = requireAccount(state, accountName);
  const category = requireCategory(state, categoryName);
  const value = money(amount);
  account.balance = money(account.balance - value);
  category.available = money(category.available - value);
  category.activity = money(category.activity - value);
  if (category.available < 0) category.overspendingType = 'cash';
  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'cash-outflow',
    account: accountName,
    category: categoryName,
    amount: -value,
    description,
  });
  refreshWarnings(state);
}

export function chargeCreditCard(state, cardName, spendingCategoryName, amount, paymentCategoryName) {
  const card = requireAccount(state, cardName);
  const spendingCategory = requireCategory(state, spendingCategoryName);
  const value = money(amount);
  card.balance = money(card.balance - value);
  spendingCategory.available = money(spendingCategory.available - value);
  spendingCategory.activity = money(spendingCategory.activity - value);

  if (spendingCategory.available >= 0) {
    const paymentCategory = requireCategory(state, paymentCategoryName);
    paymentCategory.available = money(paymentCategory.available + value);
    paymentCategory.assigned = money(paymentCategory.assigned + value);
  } else {
    spendingCategory.overspendingType = 'credit';
  }

  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'credit-card-charge',
    account: cardName,
    category: spendingCategoryName,
    amount: -value,
  });
  refreshWarnings(state);
}

export function payCreditCard(state, sourceAccountName, cardName, paymentCategoryName, amount) {
  const source = requireAccount(state, sourceAccountName);
  const card = requireAccount(state, cardName);
  const paymentCategory = requireCategory(state, paymentCategoryName);
  const value = money(amount);
  source.balance = money(source.balance - value);
  card.balance = money(card.balance + value);
  paymentCategory.available = money(paymentCategory.available - value);
  paymentCategory.assigned = money(paymentCategory.assigned - value);
  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'credit-card-payment-transfer',
    from: sourceAccountName,
    to: cardName,
    amount: value,
    isTransfer: true,
  });
  refreshWarnings(state);
}

export function transfer(state, sourceAccountName, destinationAccountName, amount) {
  const source = requireAccount(state, sourceAccountName);
  const destination = requireAccount(state, destinationAccountName);
  const value = money(amount);
  source.balance = money(source.balance - value);
  destination.balance = money(destination.balance + value);

  if (source.budgetRole !== 'budget' && destination.budgetRole === 'budget' && destination.type !== 'credit') {
    state.readyToAssign = money(state.readyToAssign + value);
  } else if (source.budgetRole === 'budget' && destination.budgetRole !== 'budget' && source.type !== 'credit') {
    state.readyToAssign = money(state.readyToAssign - value);
  }

  state.reports.netWorth = calculateNetWorth(state);
  recordTransaction(state, {
    type: 'transfer',
    from: sourceAccountName,
    to: destinationAccountName,
    amount: value,
    isTransfer: true,
  });
  refreshWarnings(state);
}

export function advanceMonth(state, nextMonth = MONTH.next) {
  const overspentCash = Object.values(state.categories)
    .filter((category) => !category.deleted && category.available < 0)
    .reduce((sum, category) => sum + Math.abs(category.available), 0);

  for (const category of Object.values(state.categories)) {
    if (category.deleted) continue;
    category.assigned = 0;
    category.activity = 0;
    if (category.available < 0) {
      category.available = 0;
      category.overspendingType = null;
    }
  }

  state.readyToAssign = money(state.readyToAssign - overspentCash);
  state.month = nextMonth;
  refreshWarnings(state);
}

export function reconcileAccount(state, accountName, actualBalance) {
  const account = requireAccount(state, accountName);
  const adjustment = money(actualBalance - account.balance);
  account.balance = money(actualBalance);
  account.reconciled = true;

  if (account.budgetRole === 'budget' && account.type !== 'credit') {
    state.readyToAssign = money(state.readyToAssign + adjustment);
  }

  state.reconciliations.push({
    account: accountName,
    actualBalance: money(actualBalance),
    adjustment,
  });
  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return adjustment;
}

export function hideCategory(state, categoryName) {
  const category = requireCategory(state, categoryName);
  category.hidden = true;
  state.hiddenCategories.add(categoryName);
}

export function requestCategoryDeletion(state, categoryName) {
  const category = requireCategory(state, categoryName);
  const hasFunds = money(category.available) !== 0 || money(category.assigned) !== 0;
  return {
    blocked: hasFunds,
    promptForReassignment: hasFunds,
    historicalIntegrityPreserved: true,
  };
}

export function setTarget(state, categoryName, target) {
  requireCategory(state, categoryName).target = { ...target };
}

export function addScheduledTransaction(state, scheduled) {
  state.scheduledTransactions.push({ ...scheduled });
}

export function autoAssignUnderfunded(state) {
  const underfunded = Object.values(state.categories)
    .filter((category) => !category.deleted && category.target?.monthly)
    .map((category) => ({
      category,
      needed: money(Math.max(0, category.target.monthly - category.assigned)),
    }))
    .filter((item) => item.needed > 0);

  const totalNeeded = money(underfunded.reduce((sum, item) => sum + item.needed, 0));
  for (const { category, needed } of underfunded) {
    category.assigned = money(category.assigned + needed);
    category.available = money(category.available + needed);
  }
  state.readyToAssign = money(state.readyToAssign - totalNeeded);
  refreshWarnings(state);

  return { totalAssigned: totalNeeded };
}

export function applyTrackingGain(state, accountName, gain) {
  const account = requireAccount(state, accountName);
  account.balance = money(account.balance + gain);
  state.reports.netWorth = calculateNetWorth(state);
}

export function createCheckingOutflow(state, { accountName, categoryName, amount, cleared = true, description = 'Outflow' }) {
  const account = requireAccount(state, accountName);
  const category = requireCategory(state, categoryName);
  const value = money(amount);
  account.balance = money(account.balance - value);
  if (cleared) account.clearedBalance = money(account.clearedBalance - value);
  category.available = money(category.available - value);
  category.activity = money(category.activity - value);
  if (category.available < 0) category.overspendingType = 'cash';
  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return recordTransaction(state, {
    type: 'cash-outflow',
    status: cleared ? 'cleared' : 'pending',
    locked: false,
    account: accountName,
    category: categoryName,
    amount: -value,
    description,
    effects: {
      accounts: { [accountName]: -value },
      clearedAccounts: cleared ? { [accountName]: -value } : {},
      categories: { [categoryName]: -value },
    },
  });
}

export function createIncomeTransaction(state, { accountName, amount, category = 'Ready to Assign' }) {
  const value = money(amount);
  if (value < 0) {
    return { accepted: false, reason: 'negative-income-rejected' };
  }
  if (category === 'Ready to Assign') {
    addIncomeToReadyToAssign(state, accountName, value);
  } else {
    addCategoryInflow(state, accountName, category, value);
  }
  return { accepted: true, transaction: state.transactions.at(-1) };
}

export function createFutureTransaction(state, future) {
  const transaction = recordTransaction(state, {
    type: 'future-transaction',
    status: 'scheduled-future',
    projected: true,
    ...future,
  });
  return transaction;
}

export function createSplitTransaction(state, { accountName, amount, lines }) {
  const total = money(lines.reduce((sum, line) => sum + line.amount, 0));
  const value = money(amount);
  if (total !== value) {
    return { accepted: false, reason: 'split-total-mismatch', expected: value, actual: total };
  }

  const account = requireAccount(state, accountName);
  account.balance = money(account.balance - value);
  account.clearedBalance = money(account.clearedBalance - value);

  const effects = { accounts: { [accountName]: -value }, clearedAccounts: { [accountName]: -value }, categories: {} };
  for (const line of lines) {
    const category = requireCategory(state, line.category);
    category.available = money(category.available - line.amount);
    category.activity = money(category.activity - line.amount);
    effects.categories[line.category] = money((effects.categories[line.category] || 0) - line.amount);
  }

  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return {
    accepted: true,
    transaction: recordTransaction(state, {
      type: 'split-outflow',
      status: 'cleared',
      account: accountName,
      amount: -value,
      lines: lines.map((line) => ({ ...line })),
      effects,
    }),
  };
}

export function importPendingTransaction(state, { accountName, amount, importId }) {
  const account = requireAccount(state, accountName);
  const value = money(amount);
  account.balance = money(account.balance + value);
  state.reports.netWorth = calculateNetWorth(state);
  return recordTransaction(state, {
    type: 'imported',
    status: 'pending',
    account: accountName,
    amount: value,
    importId,
    effects: {
      accounts: { [accountName]: value },
      clearedAccounts: {},
      categories: {},
    },
  });
}

export function clearTransaction(state, transactionId) {
  const transaction = requireTransaction(state, transactionId);
  if (transaction.status === 'cleared') return transaction;
  transaction.status = 'cleared';
  const accountName = transaction.account;
  if (accountName) {
    const account = requireAccount(state, accountName);
    account.clearedBalance = money(account.clearedBalance + transaction.amount);
    transaction.effects = transaction.effects || {};
    transaction.effects.clearedAccounts = { [accountName]: transaction.amount };
  }
  return transaction;
}

export function reconcileTransactions(state, accountName, transactionIds) {
  const account = requireAccount(state, accountName);
  account.reconciled = true;
  for (const id of transactionIds) {
    const transaction = requireTransaction(state, id);
    transaction.status = 'reconciled';
    transaction.locked = true;
  }
  state.reconciliations.push({ account: accountName, transactionIds: [...transactionIds], locked: true });
}

export function createLoanPayment(state, { checkingAccountName, loanAccountName, interestCategoryName, principal, interest }) {
  const checking = requireAccount(state, checkingAccountName);
  const loan = requireAccount(state, loanAccountName);
  const interestCategory = requireCategory(state, interestCategoryName);
  const principalValue = money(principal);
  const interestValue = money(interest);
  const total = money(principalValue + interestValue);
  checking.balance = money(checking.balance - total);
  checking.clearedBalance = money(checking.clearedBalance - total);
  loan.balance = money(loan.balance - principalValue);
  interestCategory.available = money(interestCategory.available - interestValue);
  interestCategory.activity = money(interestCategory.activity - interestValue);
  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return recordTransaction(state, {
    type: 'loan-payment',
    status: 'cleared',
    from: checkingAccountName,
    to: loanAccountName,
    principal: principalValue,
    interest: interestValue,
    amount: -total,
  });
}

export function createPrincipalOnlyPayment(state, { sourceAccountName, loanAccountName, amount }) {
  const source = requireAccount(state, sourceAccountName);
  const loan = requireAccount(state, loanAccountName);
  const value = money(amount);
  source.balance = money(source.balance - value);
  source.clearedBalance = money(source.clearedBalance - value);
  loan.balance = money(loan.balance - value);
  state.reports.netWorth = calculateNetWorth(state);
  return recordTransaction(state, {
    type: 'principal-only-loan-payment',
    status: 'cleared',
    from: sourceAccountName,
    to: loanAccountName,
    amount: -value,
    isTransfer: true,
  });
}

export function postScheduledTransaction(state, scheduledIndex = 0) {
  const scheduled = state.scheduledTransactions[scheduledIndex];
  expect(scheduled, `Missing scheduled transaction at index ${scheduledIndex}`).toBeTruthy();
  scheduled.status = 'posted';
  return createCheckingOutflow(state, {
    accountName: scheduled.account,
    categoryName: scheduled.category,
    amount: Math.abs(scheduled.amount),
    description: scheduled.description || 'Posted scheduled transaction',
  });
}

export function importOrMatchTransaction(state, imported) {
  const existing = state.transactions.find((transaction) => (
    transaction.account === imported.accountName &&
    money(transaction.amount) === money(imported.amount) &&
    transaction.category === imported.categoryName &&
    !transaction.importId
  ));

  if (existing) {
    existing.importId = imported.importId;
    existing.status = 'matched';
    return { matched: true, transaction: existing };
  }

  return {
    matched: false,
    transaction: importPendingTransaction(state, {
      accountName: imported.accountName,
      amount: imported.amount,
      importId: imported.importId,
    }),
  };
}

export function editTransactionAmount(state, transactionId, newAbsoluteAmount) {
  const transaction = requireTransaction(state, transactionId);
  if (transaction.locked) return { accepted: false, reason: 'transaction-locked' };
  const oldAbs = Math.abs(transaction.amount);
  const nextAbs = money(newAbsoluteAmount);
  const delta = money(nextAbs - oldAbs);
  if (transaction.type !== 'cash-outflow') return { accepted: false, reason: 'unsupported-edit-type' };

  const account = requireAccount(state, transaction.account);
  const category = requireCategory(state, transaction.category);
  account.balance = money(account.balance - delta);
  if (transaction.status === 'cleared') account.clearedBalance = money(account.clearedBalance - delta);
  category.available = money(category.available - delta);
  category.activity = money(category.activity - delta);
  transaction.amount = -nextAbs;
  transaction.effects.accounts[transaction.account] = -nextAbs;
  transaction.effects.categories[transaction.category] = -nextAbs;
  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return { accepted: true, transaction };
}

export function changeTransactionCategory(state, transactionId, nextCategoryName) {
  const transaction = requireTransaction(state, transactionId);
  if (transaction.locked) return { accepted: false, reason: 'transaction-locked' };
  const oldCategory = requireCategory(state, transaction.category);
  const nextCategory = requireCategory(state, nextCategoryName);
  const value = Math.abs(transaction.amount);
  oldCategory.available = money(oldCategory.available + value);
  oldCategory.activity = money(oldCategory.activity + value);
  nextCategory.available = money(nextCategory.available - value);
  nextCategory.activity = money(nextCategory.activity - value);
  transaction.category = nextCategoryName;
  transaction.effects.categories = { [nextCategoryName]: -value };
  refreshWarnings(state);
  return { accepted: true, transaction };
}

export function deleteTransaction(state, transactionId) {
  const index = state.transactions.findIndex((transaction) => transaction.id === transactionId);
  expect(index, `Missing transaction "${transactionId}"`).toBeGreaterThanOrEqual(0);
  const transaction = state.transactions[index];
  if (transaction.locked) return { accepted: false, reason: 'transaction-locked' };

  for (const [accountName, delta] of Object.entries(transaction.effects?.accounts || {})) {
    const account = requireAccount(state, accountName);
    account.balance = money(account.balance - delta);
  }
  for (const [accountName, delta] of Object.entries(transaction.effects?.clearedAccounts || {})) {
    const account = requireAccount(state, accountName);
    account.clearedBalance = money(account.clearedBalance - delta);
  }
  for (const [categoryName, delta] of Object.entries(transaction.effects?.categories || {})) {
    const category = requireCategory(state, categoryName);
    category.available = money(category.available - delta);
    category.activity = money(category.activity - delta);
  }

  state.transactions.splice(index, 1);
  state.reports.netWorth = calculateNetWorth(state);
  refreshWarnings(state);
  return { accepted: true, transaction };
}

export function expectClearedBalance(state, accountName, expected) {
  expectMoney(requireAccount(state, accountName).clearedBalance, expected, `cleared balance ${accountName}`);
}

export function runPropertyMapQuickAssign(state, method, options = {}) {
  const confirm = options.confirm ?? true;
  if (state.readyToAssign <= 0) {
    return {
      exited: true,
      reason: 'no-funds-available',
      allocations: [],
      persisted: false,
      updateCategoryCalls: [],
      reloadTriggered: false,
    };
  }

  const startingRta = state.readyToAssign;
  const allocations = buildQuickAssignAllocations(state, method);

  if (allocations.length === 0) {
    return {
      exited: true,
      reason: 'no-categories-need-funding',
      allocations: [],
      persisted: false,
      updateCategoryCalls: [],
      reloadTriggered: false,
    };
  }

  const total = money(allocations.reduce((sum, allocation) => sum + allocation.amount, 0));
  state.confirmPrompts.push({
    method,
    total,
    allocationCount: allocations.length,
  });

  if (!confirm) {
    return {
      exited: true,
      reason: 'confirmation-cancelled',
      allocations,
      persisted: false,
      updateCategoryCalls: [],
      reloadTriggered: false,
    };
  }

  const updateCategoryCalls = [];
  for (const allocation of allocations) {
    const category = requireCategory(state, allocation.categoryName);
    const nextAssigned = money(category.assigned + allocation.amount);
    category.assigned = nextAssigned;
    category.available = money(category.available + allocation.amount);
    state.readyToAssign = money(state.readyToAssign - allocation.amount);
    const call = {
      channel: 'updateCategory',
      categoryName: allocation.categoryName,
      categoryId: allocation.categoryName,
      payload: {
        assigned: nextAssigned,
        budget_month: state.month,
      },
    };
    state.apiCalls.push(call);
    updateCategoryCalls.push(call);
  }

  state.reloadCount += 1;
  refreshWarnings(state);

  return {
    exited: false,
    method,
    startingRta,
    endingRta: state.readyToAssign,
    allocations,
    persisted: true,
    updateCategoryCalls,
    reloadTriggered: true,
  };
}

export function calculatePropertyMapUnderfundedTotal(state) {
  return money(activeCategories(state).reduce((sum, category) => {
    const targetInfo = calculatePropertyMapTargetProgress(category);
    return sum + (targetInfo.needed || 0);
  }, 0));
}

export function applySummaryViewUnderfundedFirst(state) {
  const allocations = Object.values(state.categories)
    .filter((category) => !category.deleted && !category.archived)
    .map((category) => ({
      category,
      needed: calculateSummaryRequiredContribution(category).needed,
    }))
    .filter((item) => item.needed > 0)
    .sort((a, b) => b.needed - a.needed)
    .map((item) => ({
      categoryName: item.category.name,
      amount: Math.min(item.needed, state.readyToAssign),
    }))
    .filter((allocation) => allocation.amount > 0);

  for (const allocation of allocations) {
    const category = requireCategory(state, allocation.categoryName);
    category.assigned = money(category.assigned + allocation.amount);
    category.available = money(category.available + allocation.amount);
  }

  return {
    persisted: false,
    allocations,
    updateCategoryCalls: [],
    localStateOnly: true,
  };
}

export function applyAutoAssignViewPlaceholder(state, strategy = 'underfunded') {
  return {
    persisted: false,
    strategy,
    allocations: [],
    updateCategoryCalls: [],
    localStateOnly: false,
    consoleOnly: true,
    readyToAssign: state.readyToAssign,
  };
}

export function simulateBudgetSnapshotReload(state) {
  for (const category of Object.values(state.categories)) {
    category.available = money(category.previous_available + category.assigned - category.activity);
  }
  initializeReadyToAssignFromCash(state);
  state.reloadCount += 1;
  refreshWarnings(state);
  return state;
}

export function resetFromPersistedSnapshot(state, snapshot) {
  state.readyToAssign = money(snapshot.readyToAssign ?? state.readyToAssign);
  for (const [name, categorySnapshot] of Object.entries(snapshot.categories || {})) {
    const category = requireCategory(state, name);
    category.assigned = money(categorySnapshot.assigned ?? category.assigned);
    category.available = money(categorySnapshot.available ?? category.available);
  }
  refreshWarnings(state);
}

export function snapshotBudgetState(state) {
  return {
    readyToAssign: state.readyToAssign,
    categories: snapshotCategories(state),
  };
}

export function projectUiState(state) {
  return {
    readyToAssign: state.readyToAssign,
    readyToAssignTone: state.readyToAssign > 0 ? 'positive' : state.readyToAssign < 0 ? 'negative' : 'neutral',
    warnings: [...state.warnings],
    visibleCategories: Object.values(state.categories)
      .filter((category) => !category.deleted && !category.hidden)
      .map((category) => category.name),
    hiddenCategories: Object.values(state.categories)
      .filter((category) => !category.deleted && category.hidden)
      .map((category) => category.name),
    accounts: snapshotAccounts(state),
    categories: snapshotCategories(state),
  };
}

export function projectBackendState(state) {
  return {
    readyToAssign: state.readyToAssign,
    accounts: snapshotAccounts(state),
    categories: snapshotCategories(state),
    budgetCash: money(budgetCash(state)),
    assignedTotal: money(assignedTotal(state)),
    transactions: state.transactions.map((transaction) => ({ ...transaction })),
    scheduledTransactions: state.scheduledTransactions.map((transaction) => ({ ...transaction })),
    reconciliations: state.reconciliations.map((reconciliation) => ({ ...reconciliation })),
    reports: { ...state.reports },
  };
}

export function expectStateMatches(state, expected) {
  const backend = projectBackendState(state);
  const ui = projectUiState(state);

  if (expected.readyToAssign !== undefined) {
    expectMoney(backend.readyToAssign, expected.readyToAssign, 'backend Ready to Assign');
    expectMoney(ui.readyToAssign, expected.readyToAssign, 'UI Ready to Assign');
  }

  if (expected.readyToAssignTone) {
    expect(ui.readyToAssignTone).toBe(expected.readyToAssignTone);
  }

  for (const [accountName, expectedBalance] of Object.entries(expected.accounts || {})) {
    expectMoney(backend.accounts[accountName], expectedBalance, `backend account ${accountName}`);
    expectMoney(ui.accounts[accountName], expectedBalance, `UI account ${accountName}`);
  }

  for (const [categoryName, expectedAvailable] of Object.entries(expected.categories || {})) {
    expectMoney(backend.categories[categoryName].available, expectedAvailable, `backend category ${categoryName}`);
    expectMoney(ui.categories[categoryName].available, expectedAvailable, `UI category ${categoryName}`);
  }

  for (const [categoryName, expectedAssigned] of Object.entries(expected.assigned || {})) {
    expectMoney(backend.categories[categoryName].assigned, expectedAssigned, `backend assigned ${categoryName}`);
    expectMoney(ui.categories[categoryName].assigned, expectedAssigned, `UI assigned ${categoryName}`);
  }

  for (const warning of expected.warnings || []) {
    expect(ui.warnings).toContain(warning);
  }

  for (const absentWarning of expected.absentWarnings || []) {
    expect(ui.warnings).not.toContain(absentWarning);
  }

  if (expected.visibleCategories) {
    expect(ui.visibleCategories.sort()).toEqual([...expected.visibleCategories].sort());
  }

  if (expected.hiddenCategories) {
    expect(ui.hiddenCategories.sort()).toEqual([...expected.hiddenCategories].sort());
  }

  if (expected.incomeReport !== undefined) {
    expectMoney(backend.reports.income, expected.incomeReport, 'income report');
  }

  if (expected.spendingOffsets !== undefined) {
    expectMoney(backend.reports.spendingOffsets, expected.spendingOffsets, 'spending offset report');
  }
}

export function expectBudgetEquation(state, expectedCash, expectedAssigned, expectedReadyToAssign) {
  const cash = money(budgetCash(state));
  const assigned = money(assignedTotal(state));
  const rta = money(state.readyToAssign);
  expectMoney(cash, expectedCash, 'budget cash');
  expectMoney(assigned, expectedAssigned, 'assigned categories');
  expectMoney(rta, expectedReadyToAssign, 'Ready to Assign');
  expectMoney(cash, money(assigned + rta), 'budget equation: cash = assigned + RTA');
}

function refreshWarnings(state) {
  const warnings = new Set();
  if (state.readyToAssign < 0) warnings.add('overassigned');
  for (const category of Object.values(state.categories)) {
    if (category.deleted) continue;
    if (category.available < 0) warnings.add('category-overspent');
    if (category.activity < 0 && category.available < 0 && category.overspendingType === 'cash') {
      warnings.add('cash-overspending');
    }
    if (category.activity < 0 && category.available < 0 && category.overspendingType === 'credit') {
      warnings.add('credit-overspending');
    }
  }
  state.warnings = [...warnings];
}

function recordTransaction(state, transaction) {
  const recorded = {
    id: `txn-${state.transactions.length + 1}`,
    month: state.month,
    ...transaction,
  };
  state.transactions.push(recorded);
  return recorded;
}

function snapshotAccounts(state) {
  return Object.fromEntries(
    Object.entries(state.accounts).map(([name, account]) => [name, money(account.balance)])
  );
}

function snapshotCategories(state) {
  return Object.fromEntries(
    Object.entries(state.categories)
      .filter(([, category]) => !category.deleted)
      .map(([name, category]) => [
        name,
        {
          assigned: money(category.assigned),
          available: money(category.available),
          activity: money(category.activity),
          hidden: category.hidden,
          target: category.target,
          target_type: category.target_type,
          target_amount: category.target_amount,
          average_spending: category.average_spending,
        },
      ])
  );
}

function buildQuickAssignAllocations(state, method) {
  let remainingFunds = money(state.readyToAssign);
  const allocations = [];
  const categories = activeCategories(state);

  switch (method) {
    case 'smart': {
      const prioritized = categories
        .map((category) => {
          const targetInfo = calculatePropertyMapTargetProgress(category);
          let priority = 5;
          let neededAmount = 0;

          if (targetInfo.status === 'partial' && category.target_type === 'monthly') {
            priority = 1;
            neededAmount = targetInfo.needed;
          } else if (targetInfo.status === 'unfunded' && category.target_type === 'monthly') {
            priority = 2;
            neededAmount = targetInfo.needed;
          } else if (targetInfo.status === 'in-progress' && category.target_type === 'by_date') {
            priority = 3;
            neededAmount = targetInfo.monthlyNeeded || targetInfo.needed;
          } else if (targetInfo.status === 'in-progress' && category.target_type === 'balance') {
            priority = 4;
            neededAmount = targetInfo.needed;
          } else if ((category.available || 0) < 0) {
            priority = 1;
            neededAmount = Math.abs(category.available || 0);
          }

          return { category, priority, neededAmount, targetInfo };
        })
        .filter((item) => item.priority < 5 && item.neededAmount > 0)
        .sort((a, b) => a.priority - b.priority);

      for (const item of prioritized) {
        if (remainingFunds <= 0) break;
        let amount = Math.min(item.neededAmount, remainingFunds);
        if (item.category.target_type === 'by_date' && item.targetInfo.monthlyNeeded) {
          amount = Math.min(item.targetInfo.monthlyNeeded, remainingFunds);
        }
        if (amount > 0) {
          allocations.push({
            categoryName: item.category.name,
            amount: money(amount),
            reason: `${item.category.name}: ${item.category.target_type} goal`,
            priority: item.priority,
          });
          remainingFunds = money(remainingFunds - amount);
        }
      }
      break;
    }

    case 'underfunded': {
      const overspent = categories.filter((category) => (category.available || 0) < 0);
      const monthlyTargets = categories.filter((category) => (
        category.target_type === 'monthly' && (category.assigned || 0) < (category.target_amount || 0)
      ));
      const savingsGoals = categories.filter((category) => (
        category.target_type === 'balance' && (category.available || 0) < (category.target_amount || 0)
      ));
      const dateGoals = categories.filter((category) => (
        category.target_type === 'by_date' && (category.available || 0) < (category.target_amount || 0)
      ));

      const sortedCategories = [
        ...overspent.map((category) => ({ category, urgency: 1, needed: Math.abs(category.available || 0) })),
        ...monthlyTargets.map((category) => ({ category, urgency: 2, needed: (category.target_amount || 0) - (category.assigned || 0) })),
        ...savingsGoals.map((category) => ({ category, urgency: 3, needed: (category.target_amount || 0) - (category.available || 0) })),
        ...dateGoals.map((category) => ({ category, urgency: 4, needed: (category.target_amount || 0) - (category.available || 0) })),
      ].sort((a, b) => a.urgency - b.urgency);

      for (const item of sortedCategories) {
        if (remainingFunds <= 0) break;
        const amount = Math.min(item.needed, remainingFunds);
        if (amount > 0) {
          allocations.push({
            categoryName: item.category.name,
            amount: money(amount),
            reason: `Funding ${item.category.name}`,
            urgency: item.urgency,
          });
          remainingFunds = money(remainingFunds - amount);
        }
      }
      break;
    }

    case 'average': {
      for (const category of categories) {
        const avgSpend = category.average_spending || category.assigned || 0;
        const needed = Math.max(0, avgSpend - (category.assigned || 0));
        if (needed > 0 && remainingFunds >= needed) {
          allocations.push({
            categoryName: category.name,
            amount: money(needed),
            reason: `Average spending: ${money(avgSpend)}`,
          });
          remainingFunds = money(remainingFunds - needed);
        }
      }
      break;
    }

    default:
      throw new Error(`Unsupported quick assign method: ${method}`);
  }

  return allocations;
}

function activeCategories(state) {
  return Object.values(state.categories).filter((category) => !category.deleted && !category.archived);
}

function calculatePropertyMapTargetProgress(category) {
  if (!category || !category.target_amount || category.target_amount === 0) {
    return { progress: null, status: 'no-target', needed: 0 };
  }

  const currentAmount = category.available || 0;
  switch (category.target_type) {
    case 'monthly': {
      const progress = (currentAmount / category.target_amount) * 100;
      const needed = Math.max(0, category.target_amount - currentAmount);
      return {
        progress,
        status: progress >= 100 ? 'funded' : progress > 0 ? 'partial' : 'unfunded',
        needed,
      };
    }
    case 'monthly_debt_payment': {
      const progress = (currentAmount / category.target_amount) * 100;
      const needed = Math.max(0, category.target_amount - currentAmount);
      return {
        progress,
        status: progress >= 100 ? 'funded' : progress > 0 ? 'partial' : 'unfunded',
        needed,
      };
    }
    default:
      return { progress: null, status: 'no-target', needed: 0 };
  }
}

function calculateSummaryRequiredContribution(category) {
  if (!category || !category.target_amount || category.target_amount === 0) {
    return { needed: 0, type: 'none' };
  }

  const assigned = category.assigned || 0;
  const activity = category.activity || 0;
  const available = assigned + activity;

  switch (category.target_type) {
    case 'monthly':
    case 'monthly_savings':
      return { needed: Math.max(0, category.target_amount - assigned), type: 'monthly' };
    case 'target_balance':
    case 'balance':
      return { needed: Math.max(0, category.target_amount - available), type: 'balance' };
    default:
      return { needed: 0, type: 'none' };
  }
}

function requireAccount(state, accountName) {
  const account = state.accounts[accountName];
  expect(account, `Missing seeded account "${accountName}"`).toBeTruthy();
  return account;
}

function requireCategory(state, categoryName) {
  const category = state.categories[categoryName];
  expect(category, `Missing seeded category "${categoryName}"`).toBeTruthy();
  return category;
}

function requireTransaction(state, transactionId) {
  const transaction = state.transactions.find((item) => item.id === transactionId);
  expect(transaction, `Missing transaction "${transactionId}"`).toBeTruthy();
  return transaction;
}

function expectMoney(actual, expected, label) {
  expect(Math.abs(money(actual) - money(expected)), label).toBeLessThanOrEqual(EPSILON);
}
