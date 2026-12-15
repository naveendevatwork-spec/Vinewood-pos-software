const fs = require('fs');
const path = require('path');

console.log('====================================================');
console.log('  VINEWOOD POS - CHECKOUT MODAL HOOK INTEGRITY TEST ');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failed++;
  }
}

// 1. Static AST / Code Structure Analysis of CheckoutModal.tsx
const checkoutModalPath = path.join(__dirname, '../client/src/components/pos/CheckoutModal.tsx');
const code = fs.readFileSync(checkoutModalPath, 'utf8');
const lines = code.split('\n');

console.log('--- SECTION 1: Rules of Hooks & Early Return Integrity ---');

let returnLineNumber = -1;
let hooksAfterReturn = [];
let totalHooks = 0;

lines.forEach((line, idx) => {
  const trimmed = line.trim();
  // Check for early return
  if (returnLineNumber === -1 && trimmed.startsWith('if (!isOpen)') && trimmed.includes('return null;')) {
    returnLineNumber = idx + 1;
  }
  // Check for hook calls (handling TypeScript generics like useState<string>(...))
  if (trimmed.match(/\b(useState|useEffect|useContext|useMemo|useCallback|useRef|useCart)\s*[<\(]/)) {
    totalHooks++;
    if (returnLineNumber !== -1) {
      hooksAfterReturn.push({ line: idx + 1, code: trimmed });
    }
  }
});

assert(returnLineNumber > 0, `Early return if (!isOpen) return null exists (found at line ${returnLineNumber})`);
assert(hooksAfterReturn.length === 0, `Zero React hooks declared after early return (found ${hooksAfterReturn.length} violations)`);
assert(totalHooks >= 12, `All essential hooks declared unconditionally (found ${totalHooks} hooks)`);

// 2. useEffect Placement Check
const useEffectIdx = code.indexOf('useEffect(() => {');
const earlyReturnIdx = code.indexOf('if (!isOpen) return null;');

assert(useEffectIdx !== -1, 'useEffect hook present for total and tender synchronization');
assert(useEffectIdx < earlyReturnIdx, 'useEffect is positioned BEFORE if (!isOpen) return null;');

// 3. Payment Methods Verification
console.log('\n--- SECTION 2: Payment Methods & Options Coverage ---');
assert(code.includes("id: 'UPI', label: 'UPI QR'"), 'UPI QR payment option is configured');
assert(code.includes("id: 'CASH', label: 'Cash'"), 'Cash payment option is configured');
assert(code.includes("id: 'CARD', label: 'Card'"), 'Card payment option is configured');
assert(code.includes("id: 'SPLIT', label: 'Split'"), 'Split payment option is configured');

// 4. Calculations & Safety Checks
console.log('\n--- SECTION 3: Financial Calculations & Null Safety ---');
assert(code.includes('const effectiveGrandTotal = Math.max(0, grandTotal - pointsDiscount);'), 'effectiveGrandTotal calculates points discount safely');
assert(code.includes('const cashReceivedNum = Number(cashReceived) || 0;'), 'cashReceivedNum safely parses tender input');
assert(code.includes('const changeDue = Math.max(0, cashReceivedNum - effectiveGrandTotal);'), 'changeDue calculates non-negative change');
assert(code.includes('const splitTotal = (Number(splitCash) || 0) + (Number(splitUpi) || 0) + (Number(splitCard) || 0);'), 'splitTotal safely sums all split tender sources');

// 5. GST Toggle & Details
console.log('\n--- SECTION 4: GST & Itemization Display ---');
assert(code.includes('(cgstAmount + sgstAmount) > 0'), 'GST row renders only when tax amount is positive');
assert(code.includes('Itemized Activities &amp; Services') || code.includes('Itemized Activities & Services'), 'Itemized activities table is present');
assert(code.includes('completePayment(paymentsList,'), 'completePayment handles payment submission');

console.log('\n====================================================');
console.log(`  RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
