import { expect, test } from '../fixtures/intentflowReporting.js';
import {
  MONTH,
  addAccount,
  addCategory,
  addCategoryInflow,
  addIncomeToReadyToAssign,
  addScheduledTransaction,
  applyTrackingGain,
  assignFunds,
  autoAssignUnderfunded,
  budgetCash,
  chargeCreditCard,
  createBudgetState,
  expectBudgetEquation,
  expectStateMatches,
  hideCategory,
  initializeReadyToAssignFromCash,
  payCreditCard,
  reconcileAccount,
  requestCategoryDeletion,
  setAssignedFunds,
  setTarget,
  spendCash,
  transfer,
  advanceMonth,
} from '../fixtures/readyToAssignHarness.js';

test.describe('IntentFlow Ready to Assign regression', () => {
  test.describe('Core calculation and assignment logic', () => {
    test('should make on-budget cash available to assign when a budget is created', async () => {
      const state = createBudgetState();

      await test.step('setup and preconditions', () => {
        addAccount(state, { name: 'Checking', balance: 2_000 });
        addAccount(state, { name: 'Investment', balance: 50_000, budgetRole: 'tracking', type: 'investment' });
        addAccount(state, { name: 'Credit Card', balance: -500, budgetRole: 'budget', type: 'credit' });
      });

      await test.step('expected calculations and UI/backend assertions', () => {
        expectStateMatches(state, {
          readyToAssign: 2_000,
          readyToAssignTone: 'positive',
          accounts: {
            Checking: 2_000,
            Investment: 50_000,
            'Credit Card': -500,
          },
          categories: {},
          absentWarnings: ['overassigned'],
        });
        expect(budgetCash(state)).toBe(2_000);
      });
    });

    test('should reduce Ready to Assign to zero when all cash is assigned', async () => {
      const state = createBudgetState({
        readyToAssign: 2_000,
        accounts: [{ name: 'Checking', balance: 2_000 }],
        categories: [
          { name: 'Rent' },
          { name: 'Groceries' },
          { name: 'Utilities' },
          { name: 'Emergency Fund' },
        ],
      });

      await test.step('execution steps', () => {
        assignFunds(state, 'Rent', 1_200);
        assignFunds(state, 'Groceries', 400);
        assignFunds(state, 'Utilities', 200);
        assignFunds(state, 'Emergency Fund', 200);
      });

      await test.step('expected calculations and assertions', () => {
        expectStateMatches(state, {
          readyToAssign: 0,
          readyToAssignTone: 'neutral',
          accounts: { Checking: 2_000 },
          categories: {
            Rent: 1_200,
            Groceries: 400,
            Utilities: 200,
            'Emergency Fund': 200,
          },
          absentWarnings: ['overassigned'],
        });
        expectBudgetEquation(state, 2_000, 2_000, 0);
      });
    });

    test('should move assigned funds from Ready to Assign into a category', () => {
      const state = createBudgetState({
        readyToAssign: 1_500,
        accounts: [{ name: 'Checking', balance: 1_500 }],
        categories: [{ name: 'Groceries' }],
      });

      assignFunds(state, 'Groceries', 300);

      expectStateMatches(state, {
        readyToAssign: 1_200,
        accounts: { Checking: 1_500 },
        categories: { Groceries: 300 },
        assigned: { Groceries: 300 },
      });
      expect(state.transactions.filter((transaction) => transaction.type !== 'assignment')).toHaveLength(0);
    });

    test('should return category money to Ready to Assign when funds are unassigned', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [{ name: 'Groceries', assigned: 500, available: 500 }],
      });

      setAssignedFunds(state, 'Groceries', 300);

      expectStateMatches(state, {
        readyToAssign: 200,
        categories: { Groceries: 300 },
        assigned: { Groceries: 300 },
      });
    });

    test('handles overassignment by showing a negative Ready to Assign warning', () => {
      const state = createBudgetState({
        readyToAssign: 2_000,
        accounts: [{ name: 'Checking', balance: 2_000 }],
        categories: [{ name: 'Rent' }, { name: 'Groceries' }],
      });

      assignFunds(state, 'Rent', 1_500);
      assignFunds(state, 'Groceries', 800);

      expectStateMatches(state, {
        readyToAssign: -300,
        readyToAssignTone: 'negative',
        accounts: { Checking: 2_000 },
        categories: {
          Rent: 1_500,
          Groceries: 800,
        },
        warnings: ['overassigned'],
      });
    });
  });

  test.describe('Income, refunds, and direct category inflows', () => {
    test('should increase Ready to Assign when income is categorized as ready to assign', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Prior Allocations', assigned: 1_000, available: 1_000 }],
      });

      addIncomeToReadyToAssign(state, 'Checking', 3_000, 'Paycheck');

      expectStateMatches(state, {
        readyToAssign: 3_000,
        accounts: { Checking: 4_000 },
        categories: { 'Prior Allocations': 1_000 },
        incomeReport: 3_000,
      });
    });

    test('should leave Ready to Assign unchanged when a refund goes directly to a category', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Clothing', available: 50, assigned: 50 }],
      });

      addCategoryInflow(state, 'Checking', 'Clothing', 25);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 1_025 },
        categories: { Clothing: 75 },
        incomeReport: 0,
        spendingOffsets: 25,
      });
    });

    test('should treat category refunds as spending offsets instead of income', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [{ name: 'Electronics', available: 0, activity: -500 }],
      });

      addCategoryInflow(state, 'Checking', 'Electronics', 200, 'Vendor refund');

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 700 },
        categories: { Electronics: 200 },
        incomeReport: 0,
        spendingOffsets: 200,
      });
    });
  });

  test.describe('Cash overspending and month rollover', () => {
    test('handles same-month cash overspending without changing Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 100, available: 100 }],
      });

      spendCash(state, 'Checking', 'Groceries', 140);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 860 },
        categories: { Groceries: -40 },
        warnings: ['category-overspent', 'cash-overspending'],
      });
    });

    test('should subtract cash overspending from next month Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 860 }],
        categories: [{ name: 'Groceries', available: -40, activity: -140 }],
      });

      advanceMonth(state, MONTH.next);

      expect(state.month).toBe(MONTH.next);
      expectStateMatches(state, {
        readyToAssign: -40,
        categories: { Groceries: 0 },
        warnings: ['overassigned'],
        absentWarnings: ['cash-overspending'],
      });
    });

    test('should carry positive category balances into the next month', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 250 }],
        categories: [{ name: 'Groceries', available: 250, assigned: 250 }],
      });

      advanceMonth(state, MONTH.next);

      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { Groceries: 250 },
      });
    });

    test('should reduce next month Ready to Assign by aggregate overspending once', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 950 }],
        categories: [
          { name: 'Gas', available: -20, activity: -20 },
          { name: 'Dining', available: -30, activity: -30 },
        ],
      });

      advanceMonth(state, MONTH.next);

      expectStateMatches(state, {
        readyToAssign: -50,
        categories: {
          Gas: 0,
          Dining: 0,
        },
        warnings: ['overassigned'],
      });
    });
  });

  test.describe('Credit cards, payments, and account transfers', () => {
    test('should reserve funded credit card spending for payment', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Credit Card', type: 'credit', budgetRole: 'budget', balance: 0 }],
        categories: [
          { name: 'Groceries', assigned: 300, available: 300 },
          { name: 'Credit Card Payment', assigned: 0, available: 0 },
        ],
      });

      chargeCreditCard(state, 'Credit Card', 'Groceries', 75, 'Credit Card Payment');

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { 'Credit Card': -75 },
        categories: {
          Groceries: 225,
          'Credit Card Payment': 75,
        },
      });
    });

    test('handles unfunded credit card spending by increasing debt without payment reserve', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Credit Card', type: 'credit', budgetRole: 'budget', balance: 0 }],
        categories: [
          { name: 'Dining', assigned: 0, available: 0 },
          { name: 'Credit Card Payment', assigned: 0, available: 0 },
        ],
      });

      chargeCreditCard(state, 'Credit Card', 'Dining', 100, 'Credit Card Payment');

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { 'Credit Card': -100 },
        categories: {
          Dining: -100,
          'Credit Card Payment': 0,
        },
        warnings: ['category-overspent', 'credit-overspending'],
      });
    });

    test('should treat credit card payment as a transfer without new spending', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Checking', balance: 2_000 },
          { name: 'Credit Card', type: 'credit', budgetRole: 'budget', balance: -500 },
        ],
        categories: [{ name: 'Credit Card Payment', assigned: 500, available: 500 }],
      });

      payCreditCard(state, 'Checking', 'Credit Card', 'Credit Card Payment', 500);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: {
          Checking: 1_500,
          'Credit Card': 0,
        },
        categories: { 'Credit Card Payment': 0 },
      });
      expect(state.transactions.at(-1).isTransfer).toBe(true);
    });

    test('should leave budget totals unchanged for transfers between on-budget accounts', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Checking', balance: 3_000 },
          { name: 'Savings', balance: 2_000 },
        ],
        categories: [{ name: 'Emergency Fund', assigned: 5_000, available: 5_000 }],
      });

      transfer(state, 'Checking', 'Savings', 1_000);

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: {
          Checking: 2_000,
          Savings: 3_000,
        },
        categories: { 'Emergency Fund': 5_000 },
      });
    });

    test('should increase Ready to Assign when money moves from tracking to budget accounts', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [
          { name: 'Investment', balance: 10_000, budgetRole: 'tracking', type: 'investment' },
          { name: 'Checking', balance: 1_000 },
        ],
      });

      transfer(state, 'Investment', 'Checking', 500);

      expectStateMatches(state, {
        readyToAssign: 500,
        accounts: {
          Investment: 9_500,
          Checking: 1_500,
        },
      });
    });
  });

  test.describe('Future months and stealing from future', () => {
    test('should reduce current Ready to Assign when funding a future month', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Rent' }],
      });

      assignFunds(state, 'Rent', 400, MONTH.next);

      expectStateMatches(state, {
        readyToAssign: 600,
        categories: { Rent: 400 },
        assigned: { Rent: 400 },
      });
      expect(state.transactions.at(-1).month).toBe(MONTH.next);
    });

    test('handles current-month shortfall by reducing future assigned funds', () => {
      const state = createBudgetState({
        readyToAssign: -200,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [{ name: 'Next Month Rent', assigned: 500, available: 500 }],
      });

      setAssignedFunds(state, 'Next Month Rent', 300);

      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { 'Next Month Rent': 300 },
        assigned: { 'Next Month Rent': 300 },
      });
    });
  });

  test.describe('Reconciliation and account corrections', () => {
    test('should increase Ready to Assign after a positive cash reconciliation', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      const adjustment = reconcileAccount(state, 'Checking', 1_150);

      expect(adjustment).toBe(150);
      expectStateMatches(state, {
        readyToAssign: 150,
        accounts: { Checking: 1_150 },
      });
      expect(state.reconciliations).toHaveLength(1);
    });

    test('handles negative reconciliation by allowing Ready to Assign to become negative', () => {
      const state = createBudgetState({
        readyToAssign: 50,
        accounts: [{ name: 'Checking', balance: 1_000 }],
      });

      const adjustment = reconcileAccount(state, 'Checking', 900);

      expect(adjustment).toBe(-100);
      expectStateMatches(state, {
        readyToAssign: -50,
        readyToAssignTone: 'negative',
        accounts: { Checking: 900 },
        warnings: ['overassigned'],
      });
    });
  });

  test.describe('Categories, targets, scheduled transactions, and account independence', () => {
    test('should preserve assigned money when a category is hidden', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 600 }],
        categories: [{ name: 'Vacation', assigned: 600, available: 600 }],
      });

      hideCategory(state, 'Vacation');

      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { Vacation: 600 },
        visibleCategories: [],
        hiddenCategories: ['Vacation'],
      });
    });

    test('handles funded category deletion by requiring reassignment first', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 400 }],
        categories: [{ name: 'Vacation', assigned: 400, available: 400 }],
      });

      const deletion = requestCategoryDeletion(state, 'Vacation');

      expect(deletion).toEqual({
        blocked: true,
        promptForReassignment: true,
        historicalIntegrityPreserved: true,
      });
      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { Vacation: 400 },
      });
    });

    test('should keep targets advisory until funds are assigned', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries' }],
      });

      setTarget(state, 'Groceries', { monthly: 500 });

      expectStateMatches(state, {
        readyToAssign: 1_000,
        categories: { Groceries: 0 },
      });
      expect(state.categories.Groceries.target.monthly).toBe(500);
    });

    test('should ignore pending scheduled transactions until they post', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 2_000 }],
        categories: [{ name: 'Rent', assigned: 2_000, available: 2_000 }],
      });

      addScheduledTransaction(state, {
        account: 'Checking',
        category: 'Rent',
        amount: -1_000,
        status: 'pending',
      });

      expectStateMatches(state, {
        readyToAssign: 0,
        accounts: { Checking: 2_000 },
        categories: { Rent: 2_000 },
      });
      expect(state.scheduledTransactions).toHaveLength(1);
    });

    test('should keep savings categories independent from physical savings accounts', () => {
      const state = createBudgetState({
        readyToAssign: 2_000,
        accounts: [
          { name: 'Checking', balance: 10_000 },
          { name: 'Savings', balance: 0 },
        ],
        categories: [{ name: 'Emergency Fund', assigned: 8_000, available: 8_000 }],
      });

      expectStateMatches(state, {
        readyToAssign: 2_000,
        accounts: {
          Checking: 10_000,
          Savings: 0,
        },
        categories: { 'Emergency Fund': 8_000 },
        absentWarnings: ['category-overspent', 'overassigned'],
      });
      expectBudgetEquation(state, 10_000, 8_000, 2_000);
    });

    test('should allow category spending from any cash account in the budget', () => {
      const state = createBudgetState({
        readyToAssign: 2_500,
        accounts: [
          { name: 'Checking', balance: 500 },
          { name: 'Savings', balance: 5_000 },
        ],
        categories: [{ name: 'Vacation', assigned: 3_000, available: 3_000 }],
      });

      spendCash(state, 'Checking', 'Vacation', 400);

      expectStateMatches(state, {
        readyToAssign: 2_500,
        accounts: {
          Checking: 100,
          Savings: 5_000,
        },
        categories: { Vacation: 2_600 },
      });
    });
  });

  test.describe('Auto-assign, tracking exclusions, and full-system integrity', () => {
    test('handles underfunded auto-assign overallocating beyond Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Rent', target: { monthly: 800 } },
          { name: 'Groceries', target: { monthly: 400 } },
        ],
      });

      const result = autoAssignUnderfunded(state);

      expect(result.totalAssigned).toBe(1_200);
      expectStateMatches(state, {
        readyToAssign: -200,
        categories: {
          Rent: 800,
          Groceries: 400,
        },
        warnings: ['overassigned'],
      });
    });

    test('should update net worth without Ready to Assign when tracking assets grow', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [
          { name: 'Checking', balance: 1_000 },
          { name: 'Investment', type: 'investment', budgetRole: 'tracking', balance: 50_000 },
        ],
      });

      applyTrackingGain(state, 'Investment', 10_000);

      expectStateMatches(state, {
        readyToAssign: 1_000,
        accounts: {
          Checking: 1_000,
          Investment: 60_000,
        },
      });
      expect(budgetCash(state)).toBe(1_000);
      expect(state.reports.netWorth).toBe(61_000);
    });

    test('should keep accounts categories and Ready to Assign in balance across a full budget flow', () => {
      const state = createBudgetState({
        accounts: [
          { name: 'Checking', balance: 4_000 },
          { name: 'Savings', balance: 6_000 },
        ],
        categories: [
          { name: 'Rent', assigned: 2_000, available: 2_000 },
          { name: 'Emergency', assigned: 5_000, available: 5_000 },
          { name: 'Groceries', assigned: 500, available: 500 },
        ],
      });
      initializeReadyToAssignFromCash(state);

      expectStateMatches(state, {
        readyToAssign: 2_500,
        accounts: {
          Checking: 4_000,
          Savings: 6_000,
        },
        categories: {
          Rent: 2_000,
          Emergency: 5_000,
          Groceries: 500,
        },
        absentWarnings: ['overassigned', 'category-overspent'],
      });
      expectBudgetEquation(state, 10_000, 7_500, 2_500);
    });
  });
});
