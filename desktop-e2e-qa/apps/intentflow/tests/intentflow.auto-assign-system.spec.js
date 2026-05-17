import { expect, test } from '../fixtures/intentflowReporting.js';
import {
  applyAutoAssignViewPlaceholder,
  applySummaryViewUnderfundedFirst,
  calculatePropertyMapUnderfundedTotal,
  createBudgetState,
  expectBudgetEquation,
  expectStateMatches,
  money,
  resetFromPersistedSnapshot,
  runPropertyMapQuickAssign,
  simulateBudgetSnapshotReload,
  snapshotBudgetState,
} from '../fixtures/readyToAssignHarness.js';

test.describe('IntentFlow auto-assign system regression', () => {
  test.describe('Smart Assign - PropertyMapView persistent quick action', () => {
    test('handles zero or negative Ready to Assign without changing allocations', () => {
      const state = createBudgetState({
        readyToAssign: 0,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [
          { name: 'Groceries', assigned: 0, available: 0, target_type: 'monthly', target_amount: 500 },
        ],
      });
      const before = snapshotBudgetState(state);

      const result = runPropertyMapQuickAssign(state, 'smart');

      expect(result).toMatchObject({
        exited: true,
        reason: 'no-funds-available',
        allocations: [],
        persisted: false,
        reloadTriggered: false,
      });
      expect(state.apiCalls).toHaveLength(0);
      expect(snapshotBudgetState(state)).toEqual(before);
    });

    test('should fund partially funded monthly targets before lower priority categories', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Category A', assigned: 100, available: 100, target_type: 'monthly', target_amount: 500 },
          { name: 'Category B', assigned: 0, available: 0, target_type: 'monthly', target_amount: 300 },
          { name: 'Unrelated', assigned: 0, available: 0 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'smart');

      expect(result.allocations.map((allocation) => allocation.categoryName)).toEqual(['Category A', 'Category B']);
      expect(result.allocations[0]).toMatchObject({ categoryName: 'Category A', amount: 400, priority: 1 });
      expect(result.updateCategoryCalls).toHaveLength(2);
      expect(result.reloadTriggered).toBe(true);
      expectStateMatches(state, {
        readyToAssign: 300,
        categories: {
          'Category A': 500,
          'Category B': 300,
          Unrelated: 0,
        },
      });
    });

    test('should apply monthly target priority before overspend recovery for targeted categories', () => {
      const state = createBudgetState({
        readyToAssign: 500,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [
          { name: 'A Overspent Target', assigned: 100, available: -200, target_type: 'monthly', target_amount: 500 },
          { name: 'B Monthly Target', assigned: 0, available: 0, target_type: 'monthly', target_amount: 300 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'smart');

      expect(result.allocations[0]).toMatchObject({
        categoryName: 'A Overspent Target',
        amount: 500,
        priority: 2,
      });
      expect(result.allocations).toHaveLength(1);
      expect(result.endingRta).toBe(0);
      expectStateMatches(state, {
        readyToAssign: 0,
        categories: {
          'A Overspent Target': 300,
          'B Monthly Target': 0,
        },
      });
    });

    test('should cap Smart Assign allocations at available Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 300 }],
        categories: [
          { name: 'Rent', assigned: 0, available: 0, target_type: 'monthly', target_amount: 500 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'smart');

      expect(result.allocations).toEqual([
        expect.objectContaining({ categoryName: 'Rent', amount: 300 }),
      ]);
      expect(result.endingRta).toBe(0);
      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { Rent: 300 },
      });
    });

    test('when Smart Assign is cancelled it should leave budget data unchanged', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 300 }],
        categories: [
          { name: 'Rent', assigned: 0, available: 0, target_type: 'monthly', target_amount: 300 },
        ],
      });
      const before = snapshotBudgetState(state);

      const result = runPropertyMapQuickAssign(state, 'smart', { confirm: false });

      expect(result).toMatchObject({
        exited: true,
        reason: 'confirmation-cancelled',
        persisted: false,
        reloadTriggered: false,
      });
      expect(result.allocations).toHaveLength(1);
      expect(state.confirmPrompts).toHaveLength(1);
      expect(state.apiCalls).toHaveLength(0);
      expect(snapshotBudgetState(state)).toEqual(before);
    });

    test('should persist Smart Assign allocations and reload the budget snapshot', () => {
      const state = createBudgetState({
        readyToAssign: 400,
        month: '2026-05',
        accounts: [{ name: 'Checking', balance: 400 }],
        categories: [
          { name: 'Utilities', assigned: 0, available: 0, target_type: 'monthly', target_amount: 250 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'smart');

      expect(result.persisted).toBe(true);
      expect(result.updateCategoryCalls).toEqual([
        expect.objectContaining({
          channel: 'updateCategory',
          categoryName: 'Utilities',
          payload: { assigned: 250, budget_month: '2026-05' },
        }),
      ]);
      expect(state.reloadCount).toBe(1);
      expectStateMatches(state, {
        readyToAssign: 150,
        categories: { Utilities: 250 },
      });
    });
  });

  test.describe('Fund Underfunded - ordering, display mismatch, and persistence boundaries', () => {
    test('should fund underfunded categories in business priority order', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Overspent', assigned: 0, available: -300 },
          { name: 'Monthly', assigned: 100, available: 100, target_type: 'monthly', target_amount: 300 },
          { name: 'Balance Goal', assigned: 0, available: 100, target_type: 'balance', target_amount: 500 },
          { name: 'By Date', assigned: 0, available: 0, target_type: 'by_date', target_amount: 100 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'underfunded');

      expect(result.allocations.map((allocation) => allocation.categoryName)).toEqual([
        'Overspent',
        'Monthly',
        'Balance Goal',
        'By Date',
      ]);
      expect(result.allocations.map((allocation) => allocation.amount)).toEqual([300, 200, 400, 100]);
      expect(result.endingRta).toBe(0);
    });

    test('should restore an overspent category before leaving remaining Ready to Assign', () => {
      const state = createBudgetState({
        readyToAssign: 200,
        accounts: [{ name: 'Checking', balance: 200 }],
        categories: [{ name: 'Overspent', assigned: 0, available: -150 }],
      });

      const result = runPropertyMapQuickAssign(state, 'underfunded');

      expect(result.allocations).toEqual([
        expect.objectContaining({ categoryName: 'Overspent', amount: 150 }),
      ]);
      expectStateMatches(state, {
        readyToAssign: 50,
        categories: { Overspent: 0 },
      });
    });

    test('handles exhausted Ready to Assign by stopping after the urgent category', () => {
      const state = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [
          { name: 'Overspent', available: -300 },
          { name: 'Monthly', assigned: 0, available: 0, target_type: 'monthly', target_amount: 200 },
        ],
      });

      const result = runPropertyMapQuickAssign(state, 'underfunded');

      expect(result.allocations).toEqual([
        expect.objectContaining({ categoryName: 'Overspent', amount: 100 }),
      ]);
      expectStateMatches(state, {
        readyToAssign: 0,
        categories: {
          Overspent: -200,
          Monthly: 0,
        },
      });
    });

    test('should expose the underfunded total mismatch between display and allocation rules', () => {
      const state = createBudgetState({
        readyToAssign: 500,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [
          { name: 'Overspent No Target', available: -150 },
          { name: 'Balance Goal', available: 100, target_type: 'balance', target_amount: 500 },
          { name: 'Monthly Target', assigned: 100, available: 100, target_type: 'monthly', target_amount: 300 },
        ],
      });

      const displayedUnderfunded = calculatePropertyMapUnderfundedTotal(state);
      const result = runPropertyMapQuickAssign(state, 'underfunded');
      const executionTotal = money(result.allocations.reduce((sum, allocation) => sum + allocation.amount, 0));

      expect(displayedUnderfunded).toBe(200);
      expect(result.allocations.map((allocation) => allocation.categoryName)).toEqual([
        'Overspent No Target',
        'Monthly Target',
        'Balance Goal',
      ]);
      expect(executionTotal).toBe(500);
      expect(executionTotal).not.toBe(displayedUnderfunded);
    });

    test('should keep SummaryView underfunded preview non-persistent across refresh', () => {
      const state = createBudgetState({
        readyToAssign: 500,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [
          { name: 'Rent', assigned: 100, available: 100, target_type: 'monthly', target_amount: 300 },
        ],
      });
      const persistedSnapshot = snapshotBudgetState(state);

      const result = applySummaryViewUnderfundedFirst(state);

      expect(result).toMatchObject({
        persisted: false,
        localStateOnly: true,
        updateCategoryCalls: [],
      });
      expect(state.apiCalls).toHaveLength(0);
      expectStateMatches(state, {
        categories: { Rent: 300 },
      });

      resetFromPersistedSnapshot(state, persistedSnapshot);
      expectStateMatches(state, {
        readyToAssign: 500,
        categories: { Rent: 100 },
      });
    });
  });

  test.describe('Average Spending - static field behavior and allocation constraints', () => {
    test('handles zero average spending by leaving categories unfunded', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Groceries', assigned: 0, available: 0, average_spending: 0 }],
      });

      const result = runPropertyMapQuickAssign(state, 'average');

      expect(result).toMatchObject({
        exited: true,
        reason: 'no-categories-need-funding',
        allocations: [],
        persisted: false,
      });
      expect(state.apiCalls).toHaveLength(0);
    });

    test('should treat assigned spending fallback as already funded', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_200 }],
        categories: [{ name: 'Groceries', assigned: 200, available: 200, average_spending: 0 }],
      });

      const result = runPropertyMapQuickAssign(state, 'average');

      expect(result.allocations).toEqual([]);
      expectStateMatches(state, {
        readyToAssign: 1_000,
        categories: { Groceries: 200 },
      });
    });

    test('handles insufficient Ready to Assign by skipping partial average-spending funding', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 300 }],
        categories: [{ name: 'Groceries', assigned: 0, available: 0, average_spending: 500 }],
      });

      const result = runPropertyMapQuickAssign(state, 'average');

      expect(result.allocations).toEqual([]);
      expectStateMatches(state, {
        readyToAssign: 300,
        categories: { Groceries: 0 },
      });
    });

    test('should persist average-spending funding when Ready to Assign exactly matches need', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 300 }],
        categories: [{ name: 'Groceries', assigned: 0, available: 0, average_spending: 300 }],
      });

      const result = runPropertyMapQuickAssign(state, 'average');

      expect(result.allocations).toEqual([
        expect.objectContaining({ categoryName: 'Groceries', amount: 300 }),
      ]);
      expect(result.updateCategoryCalls).toHaveLength(1);
      expectStateMatches(state, {
        readyToAssign: 0,
        categories: { Groceries: 300 },
      });
    });

    test('should ignore transaction-derived averages when the category average field is empty', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Groceries', assigned: 0, available: 0, average_spending: 0 },
          { name: 'Dining', assigned: 0, available: 0, average_spending: 0 },
          { name: 'Gas', assigned: 0, available: 0, average_spending: 0 },
        ],
      });
      const transactionDerivedAverages = {
        Groceries: 450,
        Dining: 150,
        Gas: 120,
      };

      const result = runPropertyMapQuickAssign(state, 'average');

      expect(Object.values(transactionDerivedAverages).reduce((sum, value) => sum + value, 0)).toBe(720);
      expect(result.allocations).toEqual([]);
      expect(state.apiCalls).toHaveLength(0);
      expectStateMatches(state, {
        readyToAssign: 1_000,
        categories: {
          Groceries: 0,
          Dining: 0,
          Gas: 0,
        },
      });
    });
  });

  test.describe('Shared system invariants and surface consistency', () => {
    test('should keep Ready to Assign non-negative across constrained quick actions', () => {
      const smart = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Rent', target_type: 'monthly', target_amount: 500 }],
      });
      const underfunded = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Overspent', available: -500 }],
      });
      const average = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Average', average_spending: 500 }],
      });

      runPropertyMapQuickAssign(smart, 'smart');
      runPropertyMapQuickAssign(underfunded, 'underfunded');
      runPropertyMapQuickAssign(average, 'average');

      expect(smart.readyToAssign).toBeGreaterThanOrEqual(0);
      expect(underfunded.readyToAssign).toBeGreaterThanOrEqual(0);
      expect(average.readyToAssign).toBeGreaterThanOrEqual(0);
    });

    test('should enforce persistence boundaries for each auto-assign surface', () => {
      const smart = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Smart', target_type: 'monthly', target_amount: 100 }],
      });
      const underfunded = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Underfunded', target_type: 'monthly', target_amount: 100 }],
      });
      const average = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Average', average_spending: 100 }],
      });
      const summary = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
        categories: [{ name: 'Summary', target_type: 'monthly', target_amount: 100 }],
      });
      const autoAssignPlaceholder = createBudgetState({
        readyToAssign: 100,
        accounts: [{ name: 'Checking', balance: 100 }],
      });

      expect(runPropertyMapQuickAssign(smart, 'smart').persisted).toBe(true);
      expect(runPropertyMapQuickAssign(underfunded, 'underfunded').persisted).toBe(true);
      expect(runPropertyMapQuickAssign(average, 'average').persisted).toBe(true);
      expect(applySummaryViewUnderfundedFirst(summary).persisted).toBe(false);
      expect(applyAutoAssignViewPlaceholder(autoAssignPlaceholder).persisted).toBe(false);
    });

    test('should recalculate category availability and Ready to Assign after persisted updates', () => {
      const state = createBudgetState({
        readyToAssign: 300,
        accounts: [{ name: 'Checking', balance: 500 }],
        categories: [
          {
            name: 'Utilities',
            assigned: 0,
            available: 0,
            activity: -50,
            previous_available: 25,
            target_type: 'monthly',
            target_amount: 200,
          },
        ],
      });

      runPropertyMapQuickAssign(state, 'smart');
      simulateBudgetSnapshotReload(state);

      expectStateMatches(state, {
        readyToAssign: 225,
        categories: { Utilities: 275 },
      });
      expectBudgetEquation(state, 500, 275, 225);
    });

    test('should document calculation-source differences across auto-assign surfaces', () => {
      const state = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Monthly', assigned: 100, available: 50, activity: -50, target_type: 'monthly', target_amount: 300 },
          { name: 'Average Static', assigned: 0, available: 0, average_spending: 0 },
        ],
      });

      const propertyMapSmart = runPropertyMapQuickAssign(state, 'smart', { confirm: false });
      const summaryState = createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [
          { name: 'Monthly', assigned: 100, available: 50, activity: -50, target_type: 'monthly', target_amount: 300 },
        ],
      });
      const summaryResult = applySummaryViewUnderfundedFirst(summaryState);
      const averageResult = runPropertyMapQuickAssign(createBudgetState({
        readyToAssign: 1_000,
        accounts: [{ name: 'Checking', balance: 1_000 }],
        categories: [{ name: 'Average Static', assigned: 0, available: 0, average_spending: 0 }],
      }), 'average');

      expect(propertyMapSmart.allocations[0]).toMatchObject({ categoryName: 'Monthly', amount: 250 });
      expect(summaryResult.allocations[0]).toMatchObject({ categoryName: 'Monthly', amount: 200 });
      expect(averageResult.allocations).toEqual([]);
    });
  });
});
