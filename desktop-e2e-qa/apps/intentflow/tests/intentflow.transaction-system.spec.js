import { expect, test } from '../fixtures/intentflowReporting.js';
import {
  MONTH,
  addCategoryInflow,
  addIncomeToReadyToAssign,
  addScheduledTransaction,
  advanceMonth,
  assignFunds,
  budgetCash,
  changeTransactionCategory,
  chargeCreditCard,
  clearTransaction,
  createBudgetState,
  createCheckingOutflow,
  createFutureTransaction,
  createIncomeTransaction,
  createLoanPayment,
  createPrincipalOnlyPayment,
  createSplitTransaction,
  deleteTransaction,
  editTransactionAmount,
  expectBudgetEquation,
  expectClearedBalance,
  expectStateMatches,
  importOrMatchTransaction,
  importPendingTransaction,
  payCreditCard,
  postScheduledTransaction,
  reconcileAccount,
  reconcileTransactions,
  requestCategoryDeletion,
  transfer,
} from '../fixtures/readyToAssignHarness.js';

test.describe('IntentFlow transaction system regression', () => {
  test.describe('Checking account transactions', () => {
    test('should reduce checking balance and category funds for a cash outflow', async () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });

      await test.step('execute checking outflow', () => {
        createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });
      });

      await test.step('validate ledger, category, and RTA state', () => {
        expectStateMatches(state, {
          readyToAssign: 0,
          accounts: { Checking: 900 },
          categories: { Groceries: 400 },
          absentWarnings: ['category-overspent', 'overassigned'],
        });
      });
    });

    test('should increase account balance and Ready to Assign for income', () => {
      const state = createBudgetState({
        readyToAssign: 200,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      addIncomeToReadyToAssign(state, 'Checking', 300);

      expectStateMatches(state, {
        readyToAssign: 500,
        accounts: { Checking: 1_300 },
        incomeReport: 300,
      });
    });

    test('handles income categorized to a spending category without changing Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 200,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 100, available: 100 }],
      });

      createIncomeTransaction(state, { accountName: 'Checking', amount: 300, category: 'Groceries' });

      expectStateMatches(state, {
        readyToAssign: 200,
        accounts: { Checking: 1_300 },
        categories: { Groceries: 400 },
        incomeReport: 0,
        spendingOffsets: 300,
      });
    });

    test('should treat refunds as category inflow instead of income', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 200, available: 200 }],
      });

      addCategoryInflow(state, 'Checking', 'Groceries', 50);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 1_050 },
        categories: { Groceries: 250 },
        incomeReport: 0,
        spendingOffsets: 50,
      });
    });
  });

  test.describe('Category assignments and cash overspending', () => {
    test('should fund a category by reducing Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries' }],
      });

      assignFunds(state, 'Groceries', 300);

      expectStateMatches(state, {
        readyToAssign: 700,
        categories: { Groceries: 300 },
        assigned: { Groceries: 300 },
      });
    });

    test('should return unassigned category funds to Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 200,
        accounts: [{ name: 'Checking', balance: 700 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });

      assignFunds(state, 'Groceries', -200);

      expectStateMatches(state, {
        readyToAssign: 400,
        categories: { Groceries: 300 },
        assigned: { Groceries: 300 },
      });
    });

    test('handles over-unassigning by creating a negative category balance', () => {
      const state = createBudgetState({
        readyToAssign: 200,
        accounts: [{ name: 'Checking', balance: 700 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });

      assignFunds(state, 'Groceries', -600);

      expectStateMatches(state, {
        readyToAssign: 800,
        categories: { Groceries: -100 },
        warnings: ['category-overspent'],
      });
    });

    test('handles cash overspending by flagging the category', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 100, available: 100 }],
      });

      createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 140 });

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 860 },
        categories: { Groceries: -40 },
        warnings: ['category-overspent', 'cash-overspending'],
      });
    });

    test('should carry cash overspending into next month Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 860 }],
        categories: [{ name: 'Groceries', available: -40, activity: -140 }],
      });

      advanceMonth(state, MONTH.next);

      expectStateMatches(state, {
        readyToAssign: -40,
        categories: { Groceries: 0 },
        warnings: ['overassigned'],
      });
    });
  });

  test.describe('Transfers and credit cards', () => {
    test('should move money between on-budget accounts without changing budget totals', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Checking', balance: 1_000 },
          { name: 'Savings', balance: 500 },
        ],
        categories: [{ name: 'Savings Goal', assigned: 1_500, available: 1_500 }],
      });

      transfer(state, 'Checking', 'Savings', 200);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 800, Savings: 700 },
        categories: { 'Savings Goal': 1_500 },
      });
    });

    test('should increase Ready to Assign for tracking-to-budget transfers', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Tracking', type: 'investment', budgetRole: 'tracking', balance: 10_000 },
          { name: 'Checking', balance: 1_000 },
        ],
      });

      transfer(state, 'Tracking', 'Checking', 500);

      expectStateMatches(state, {
        readyToAssign: 500,
        accounts: { Tracking: 9_500, Checking: 1_500 },
      });
    });

    test('should create a payment reserve for funded credit card purchases', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Credit Card', type: 'credit', balance: 0 }],
        categories: [
          { name: 'Groceries', assigned: 200, available: 200 },
          { name: 'CC Payment', assigned: 0, available: 0 },
        ],
      });

      chargeCreditCard(state, 'Credit Card', 'Groceries', 50, 'CC Payment');

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { 'Credit Card': -50 },
        categories: { Groceries: 150, 'CC Payment': 50 },
      });
    });

    test('handles unfunded credit card purchases by increasing debt without reserve', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Credit Card', type: 'credit', balance: 0 }],
        categories: [
          { name: 'Dining', assigned: 0, available: 0 },
          { name: 'CC Payment', assigned: 0, available: 0 },
        ],
      });

      chargeCreditCard(state, 'Credit Card', 'Dining', 100, 'CC Payment');

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { 'Credit Card': -100 },
        categories: { Dining: -100, 'CC Payment': 0 },
        warnings: ['credit-overspending'],
      });
    });

    test('should consume the payment reserve when paying a credit card', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Checking', balance: 1_000 },
          { name: 'Credit Card', type: 'credit', balance: -300 },
        ],
        categories: [{ name: 'CC Payment', assigned: 300, available: 300 }],
      });

      payCreditCard(state, 'Checking', 'Credit Card', 'CC Payment', 300);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 700, 'Credit Card': 0 },
        categories: { 'CC Payment': 0 },
      });
    });
  });

  test.describe('Loans and split transactions', () => {
    test('should split loan payments between principal balance and interest category', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Checking', balance: 1_000 },
          { name: 'Loan', type: 'loan', budgetRole: 'loan', balance: 5_000 },
        ],
        categories: [{ name: 'Interest', assigned: 100, available: 100 }],
      });

      createLoanPayment(state, {
        checkingAccountName: 'Checking',
        loanAccountName: 'Loan',
        interestCategoryName: 'Interest',
        principal: 400,
        interest: 100,
      });

      expectStateMatches(state, {
        accounts: { Checking: 500, Loan: 4_600 },
        categories: { Interest: 0 },
      });
    });

    test('should reduce loan balance for principal-only payments without category spending', () => {
      const state = createBudgetState({
        accounts: [
          { name: 'Checking', balance: 1_000 },
          { name: 'Loan', type: 'loan', budgetRole: 'loan', balance: 5_000 },
        ],
      });

      createPrincipalOnlyPayment(state, { sourceAccountName: 'Checking', loanAccountName: 'Loan', amount: 200 });

      expectStateMatches(state, {
        accounts: { Checking: 800, Loan: 4_800 },
      });
    });

    test('should apply valid split transactions to each category and account total', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Groceries', assigned: 100, available: 100 },
          { name: 'Household', assigned: 100, available: 100 },
        ],
      });

      const result = createSplitTransaction(state, {
        accountName: 'Checking',
        amount: 100,
        lines: [
          { category: 'Groceries', amount: 60 },
          { category: 'Household', amount: 40 },
        ],
      });

      expect(result.accepted).toBe(true);
      expectStateMatches(state, {
        accounts: { Checking: 900 },
        categories: { Groceries: 40, Household: 60 },
      });
    });

    test('handles invalid split totals by rejecting the transaction without changes', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Groceries', assigned: 100, available: 100 },
          { name: 'Household', assigned: 100, available: 100 },
        ],
      });

      const result = createSplitTransaction(state, {
        accountName: 'Checking',
        amount: 100,
        lines: [
          { category: 'Groceries', amount: 50 },
          { category: 'Household', amount: 40 },
        ],
      });

      expect(result).toMatchObject({ accepted: false, reason: 'split-total-mismatch' });
      expectStateMatches(state, {
        accounts: { Checking: 1_000 },
        categories: { Groceries: 100, Household: 100 },
      });
      expect(state.transactions).toHaveLength(0);
    });
  });

  test.describe('Transaction state, scheduled transactions, and imports', () => {
    test('should exclude pending imported transactions from cleared balance', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000, clearedBalance: 1_000 }],
      });

      const transaction = importPendingTransaction(state, { accountName: 'Checking', amount: -100, importId: 'bank-1' });

      expect(transaction.status).toBe('pending');
      expectStateMatches(state, { accounts: { Checking: 900 } });
      expectClearedBalance(state, 'Checking', 1_000);
    });

    test('should include transactions in cleared balance after clearing', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000, clearedBalance: 1_000 }],
      });
      const transaction = importPendingTransaction(state, { accountName: 'Checking', amount: -100, importId: 'bank-1' });

      clearTransaction(state, transaction.id);

      expect(transaction.status).toBe('cleared');
      expectClearedBalance(state, 'Checking', 900);
    });

    test('should lock reconciled transactions against later edits', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });
      const transaction = createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });

      reconcileTransactions(state, 'Checking', [transaction.id]);
      const editResult = editTransactionAmount(state, transaction.id, 150);

      expect(transaction.locked).toBe(true);
      expect(editResult).toMatchObject({ accepted: false, reason: 'transaction-locked' });
    });

    test('should leave balances unchanged until scheduled transactions post', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 2_000 }],
        categories: [{ name: 'Rent', assigned: 2_000, available: 2_000 }],
      });

      addScheduledTransaction(state, { account: 'Checking', category: 'Rent', amount: -1_000, status: 'pending' });

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 2_000 },
        categories: { Rent: 2_000 },
      });
    });

    test('should apply scheduled transactions when they post', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 2_000 }],
        categories: [{ name: 'Rent', assigned: 2_000, available: 2_000 }],
      });
      addScheduledTransaction(state, { account: 'Checking', category: 'Rent', amount: -1_000, status: 'pending' });

      const posted = postScheduledTransaction(state);

      expect(posted.status).toBe('cleared');
      expect(state.scheduledTransactions[0].status).toBe('posted');
      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 1_000 },
        categories: { Rent: 1_000 },
      });
    });

    test('should match imported transactions to manual entries without duplication', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });
      createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });

      const result = importOrMatchTransaction(state, {
        accountName: 'Checking',
        categoryName: 'Groceries',
        amount: -100,
        importId: 'bank-match-1',
      });

      expect(result.matched).toBe(true);
      expect(state.transactions).toHaveLength(1);
      expectStateMatches(state, {
        accounts: { Checking: 900 },
        categories: { Groceries: 400 },
      });
    });

    test('should create a pending transaction when imports cannot be matched', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000, clearedBalance: 1_000 }],
      });

      const result = importOrMatchTransaction(state, {
        accountName: 'Checking',
        categoryName: 'Groceries',
        amount: -25,
        importId: 'bank-unmatched-1',
      });

      expect(result.matched).toBe(false);
      expect(state.transactions).toHaveLength(1);
      expect(result.transaction.status).toBe('pending');
      expectStateMatches(state, { accounts: { Checking: 975 } });
      expectClearedBalance(state, 'Checking', 1_000);
    });
  });

  test.describe('Editing, deletion, reconciliation adjustments, and edge cases', () => {
    test('should apply only the amount delta when editing a transaction', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });
      const transaction = createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });

      const result = editTransactionAmount(state, transaction.id, 150);

      expect(result.accepted).toBe(true);
      expectStateMatches(state, {
        accounts: { Checking: 850 },
        categories: { Groceries: 350 },
      });
    });

    test('should move transaction activity when a category changes', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Groceries', assigned: 500, available: 500 },
          { name: 'Dining', assigned: 200, available: 200 },
        ],
      });
      const transaction = createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });

      const result = changeTransactionCategory(state, transaction.id, 'Dining');

      expect(result.accepted).toBe(true);
      expectStateMatches(state, {
        accounts: { Checking: 900 },
        categories: { Groceries: 500, Dining: 100 },
      });
    });

    test('should reverse account and category effects when a transaction is deleted', () => {
      const state = createBudgetState({
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });
      const transaction = createCheckingOutflow(state, { accountName: 'Checking', categoryName: 'Groceries', amount: 100 });

      const result = deleteTransaction(state, transaction.id);

      expect(result.accepted).toBe(true);
      expect(state.transactions).toHaveLength(0);
      expectStateMatches(state, {
        accounts: { Checking: 1_000 },
        categories: { Groceries: 500 },
      });
    });

    test('should increase Ready to Assign after positive reconciliation adjustment', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      reconcileAccount(state, 'Checking', 1_050);

      expectStateMatches(state, {
        readyToAssign: 50,
        accounts: { Checking: 1_050 },
      });
    });

    test('should decrease Ready to Assign after negative reconciliation adjustment', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      reconcileAccount(state, 'Checking', 950);

      expectStateMatches(state, {
        readyToAssign: -50,
        accounts: { Checking: 950 },
        warnings: ['overassigned'],
      });
    });

    test('handles negative income by rejecting it without ledger changes', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      const result = createIncomeTransaction(state, { accountName: 'Checking', amount: -50 });

      expect(result).toMatchObject({ accepted: false, reason: 'negative-income-rejected' });
      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 1_000 },
      });
      expect(state.transactions).toHaveLength(0);
    });

    test('should leave current balances unchanged for future transactions', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });

      const future = createFutureTransaction(state, {
        account: 'Checking',
        category: 'Groceries',
        amount: -50,
        month: MONTH.next,
      });

      expect(future.projected).toBe(true);
      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 1_000 },
        categories: { Groceries: 500 },
      });
    });

    test('handles funded category deletion by requiring reassignment', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 400 }],
        categories: [{ name: 'Vacation', assigned: 400, available: 400 }],
      });

      const result = requestCategoryDeletion(state, 'Vacation');

      expect(result).toEqual({
        blocked: true,
        promptForReassignment: true,
        historicalIntegrityPreserved: true,
      });
    });
  });

  test.describe('RTA and full ledger integrity', () => {
    test('should preserve the budget conservation equation', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Bills', assigned: 700, available: 700 }],
      });

      expectBudgetEquation(state, 1_000, 700, 300);
    });

    test('handles assigned funds exceeding cash by flagging negative Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Bills' }],
      });

      assignFunds(state, 'Bills', 1_250);

      expectStateMatches(state, {
        readyToAssign: -250,
        warnings: ['overassigned'],
      });
    });

    test('should reconcile assets assigned categories and Ready to Assign across the ledger', () => {
      const state = createBudgetState({
        readyToAssign: 2_500,
        accounts: [
          { name: 'Checking', balance: 4_000 },
          { name: 'Savings', balance: 6_000 },
          { name: 'Credit Card', type: 'credit', balance: 0 },
          { name: 'Loan', type: 'loan', budgetRole: 'loan', balance: 0 },
        ],
        categories: [
          { name: 'Rent', assigned: 2_000, available: 2_000 },
          { name: 'Emergency', assigned: 5_000, available: 5_000 },
          { name: 'Groceries', assigned: 500, available: 500 },
        ],
      });

      const adjustedAssets = state.accounts.Checking.balance + state.accounts.Savings.balance;

      expect(adjustedAssets).toBe(10_000);
      expect(budgetCash(state)).toBe(10_000);
      expectBudgetEquation(state, 10_000, 7_500, 2_500);
    });
  });
});
