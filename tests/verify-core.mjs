import assert from 'node:assert/strict';
import {
  toMinorUnits,
  fromMinorUnits,
  formatCurrency,
  addDaysISO,
  getWeekStartISO,
  daysInMonth,
  escapeHtml,
} from '../js/utils.js';
import { SUGGESTED_2027_HOLIDAYS } from '../js/holidays2027.js';

// 1. Exact decimal currency arithmetic (no 0.1 + 0.2 = 0.30000000000000004)
assert.equal(toMinorUnits(0.1) + toMinorUnits(0.2), 30);
assert.equal(fromMinorUnits(toMinorUnits(0.1) + toMinorUnits(0.2)), '0.30');
assert.equal(toMinorUnits('1499.95'), 149995);
assert.ok(formatCurrency(1250, 'INR').includes('1,250'));

// 2. Date utilities
assert.equal(addDaysISO('2027-01-31', 1), '2027-02-01');
assert.equal(addDaysISO('2027-03-01', -1), '2027-02-28'); // 2027 is not a leap year
assert.equal(daysInMonth(2027, 1), 28);
assert.equal(getWeekStartISO('2027-01-01', 'monday'), '2026-12-28'); // Jan 1, 2027 is Friday
assert.equal(getWeekStartISO('2027-01-01', 'sunday'), '2026-12-27');

// 3. XSS escaping
assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

// 4. Suggested 2027 holidays
assert.ok(SUGGESTED_2027_HOLIDAYS.length >= 15);
assert.ok(SUGGESTED_2027_HOLIDAYS.every((h) => h.isSuggested === true && h.date.startsWith('2027-')));

console.log('All core unit tests passed!');
