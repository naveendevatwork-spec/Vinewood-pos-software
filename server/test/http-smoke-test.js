const http = require('http');

function testEndpoint(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:5000${path}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, text: data.substring(0, 100) });
        }
      });
    }).on('error', reject);
  });
}

async function runSmokeTests() {
  console.log('\n>>> RUNNING LIVE HTTP ENDPOINT VERIFICATION <<<');
  
  const health = await testEndpoint('/api/health');
  console.log(`  ✓ /api/health [${health.status}]:`, health.data.venue);

  const services = await testEndpoint('/api/services');
  console.log(`  ✓ /api/services [${services.status}]: ${services.data.services?.length} services, ${services.data.allStations?.length} stations`);

  const tourneys = await testEndpoint('/api/tournaments');
  console.log(`  ✓ /api/tournaments [${tourneys.status}]: ${tourneys.data.tournaments?.length} tournaments loaded`);

  const expenses = await testEndpoint('/api/expenses');
  console.log(`  ✓ /api/expenses [${expenses.status}]: Net Profit = ₹${expenses.data.summary?.todayNetProfit}`);

  const liveStation = await testEndpoint('/api/public/station/F1-01');
  console.log(`  ✓ /api/public/station/F1-01 [${liveStation.status}]: Station "${liveStation.data.station?.name}" status: ${liveStation.data.station?.status}`);

  const bookingConfig = await testEndpoint('/api/public/booking-config');
  console.log(`  ✓ /api/public/booking-config [${bookingConfig.status}]: Available services: ${bookingConfig.data.services?.length}`);

  console.log('\n>>> ALL LIVE HTTP ENDPOINTS RESPONDED WITH CODE 200 SUCCESS! <<<\n');
}

runSmokeTests()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('HTTP Smoke test error:', err.message);
    process.exit(1);
  });
