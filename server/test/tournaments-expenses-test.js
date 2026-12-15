const assert = require('assert');
const { getDb, all, get, run } = require('../src/db/database');
const { seedDatabase } = require('../src/db/seed');

async function runTournamentsAndExpensesTests() {
  console.log('\n>>> RUNNING VINEWOOD TOURNAMENTS & EXPENSES VERIFICATION TEST <<<');

  await getDb();
  await seedDatabase(true);

  // Test 1: Tournaments and Prizes
  const tournaments = all('SELECT * FROM tournaments WHERE is_archived = 0');
  assert(tournaments.length >= 2, 'Should have seeded at least 2 tournaments');
  console.log(`  ✓ Tournaments found: ${tournaments.length}`);

  const f1Tourney = tournaments.find(t => t.name.includes('F1 RC'));
  assert(f1Tourney, 'F1 RC tournament must exist');
  assert.strictEqual(f1Tourney.prize_pool, 15000.0, 'F1 Prize pool should be ₹15,000');
  console.log(`  ✓ F1 Grand Prix verified: Prize pool ₹${f1Tourney.prize_pool}`);

  const prizes = all('SELECT * FROM tournament_prizes WHERE tournament_id = ? ORDER BY position ASC', [f1Tourney.id]);
  assert.strictEqual(prizes.length, 3, 'Should have 3 prize tiers');
  assert.strictEqual(prizes[0].prize_amount, 8000.0, '1st place prize should be ₹8,000');
  console.log('  ✓ 1st, 2nd, and 3rd place prize distribution verified');

  const participants = all('SELECT * FROM tournament_participants WHERE tournament_id = ?', [f1Tourney.id]);
  assert(participants.length >= 3, 'Should have registered participants');
  console.log(`  ✓ Registered participants verified: ${participants.length} racers`);

  // Test 2: Expenses and Net Revenue calculation
  const expenses = all('SELECT * FROM expenses WHERE is_archived = 0');
  assert(expenses.length >= 4, 'Should have seeded expenses');
  console.log(`  ✓ Club expenses recorded: ${expenses.length} entries`);

  const rent = expenses.find(e => e.category === 'RENT');
  assert(rent, 'Rent expense must exist');
  assert.strictEqual(rent.amount, 65000.0, 'Rent amount should be ₹65,000');
  console.log('  ✓ Commercial rent expense verified: ₹65,000');

  console.log('\n>>> ALL TOURNAMENTS & EXPENSES TESTS PASSED! <<<\n');
}

runTournamentsAndExpensesTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });
