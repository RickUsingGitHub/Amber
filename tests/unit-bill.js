'use strict';

require('../js/constants.js');
require('../js/bill.js');
const Amber = global.Amber;

let failed = 0;
function assert(cond, message) {
    if (!cond) {
        failed += 1;
        console.error('FAIL:', message);
    } else {
        console.log('ok:', message);
    }
}

const sampleBill = `
Understand your bill
Plan: Amber Core
Billing Period: 31 days (01/07/2026 - 31/07/2026)
CHARGES SUMMARY
Charge Description Amount Rate Cost
Usage 1264.53 kWh 0.1184 $/kWh $149.75
Network Daily Supply Charges 31 days 1.1397 $/Day $35.33
Network Demand Charges $81.59
Amber Monthly Subscription $23.16
GST - 10% $28.98
CHARGES TOTAL $318.81
Understand Your Bill: Charges
USAGE FEES
Usage Totals (excl GST): $149.75
DEMAND CHARGES
Charge Description Dates Amount Price Cost
Network - Peak Demand 01 Jul - 31 Jul 6.67 kW 12.2397 $/kW/Day $81.59
Demand Totals (excl GST): $81.59
NETWORK DAILY SUPPLY CHARGES
Charge Description Dates Days Price $/day Cost
Network - Daily 01 Jul - 31 Jul 31 0.7103 $22.02
Metering Charge 01 Jul - 31 Jul 31 0.4294 $13.31
Daily Supply Totals (excl GST): $35.33
AMBER FEES
Charge Description Dates Days Price $/day Cost
Amber Monthly Subscription 01 Jul - 31 Jul 31 0.7471 $23.16
Amber Fee Totals (excl GST): $23.16
GST - 10% $28.98
CHARGES TOTAL $318.81
`;

assert(Amber.inferBillDays(sampleBill) === 31, 'billing period 31 days');
assert(Amber.billRatesAreExGst(sampleBill) === true, 'detailed totals are ex GST');
assert(Math.abs(Amber.parseConnectionDollarsPerDay(sampleBill) - 1.1397) < 1e-6, 'connection is network daily + metering');
assert(Math.abs(Amber.parseSubscriptionDollarsPerDay(sampleBill, 31) - 0.7471) < 1e-6, 'subscription $/day from Amber fees row');
assert(Math.abs(Amber.parseDemandDollarsPerKwDay(sampleBill, 31) - (12.2397 / 31)) < 1e-6, 'demand price is period $/kW, convert to $/kW/day');

const parsed = Amber.parseAmberBillText(sampleBill);
assert(parsed.ok, 'parser finds rates');
assert(parsed.found.indexOf('daily connection') !== -1, 'found daily connection');
assert(parsed.found.indexOf('subscription') !== -1, 'found subscription');
assert(parsed.found.indexOf('demand') !== -1, 'found demand');
assert(Math.abs(parsed.connectionCents - 125.367) < 0.01, 'connection 125.367 c/day inc GST');
assert(Math.abs(parsed.subscriptionCents - 82.181) < 0.01, 'subscription 82.181 c/day inc GST');
assert(Math.abs(parsed.demandCents - 43.431) < 0.02, 'demand 43.431 c/kW/day inc GST');

const summaryOnly = `
Billing Period: 30 days
Network Daily Supply Charges 30 days 1.1397 $/Day $34.19
Amber Monthly Subscription $22.41
Usage Totals (excl GST): $10.00
`;
const summaryParsed = Amber.parseAmberBillText(summaryOnly);
assert(Math.abs(summaryParsed.connectionCents - 125.367) < 0.01, 'summary $/Day still converts to inc GST cents');
assert(Math.abs(summaryParsed.subscriptionCents - 82.17) < 0.05, 'subscription from period $ / days');
assert(summaryParsed.demandCents == null, 'demand omitted when the rate row is missing');

// Regression tests: summary-only ex-GST detection, multi-month demand rows, controlled-load & cross-July supply,
// inferBillDays from period/filename.
{
    const summaryNoExcl = `
Billing Period: 31 days (01/08/2026 - 31/08/2026)
Network Daily Supply Charges 31 days 1.1397 $/Day $35.33
Amber Monthly Subscription $23.16
GST - 10% $5.85
CHARGES TOTAL $64.34
`;
    assert(Amber.billRatesAreExGst(summaryNoExcl) === true, 'summary-only bill with GST - 10% and CHARGES TOTAL detected as ex-GST');
    const p = Amber.parseAmberBillText(summaryNoExcl);
    assert(Math.abs(p.connectionCents - 125.367) < 0.01 && Math.abs(p.subscriptionCents - 82.181) < 0.02,
        'summary-only bill converts daily connection & subscription to inc-GST cents');

    const crossFyBill = `
Billing Period: 61 days (01/06/2026 - 31/07/2026)
USAGE FEES
Usage Totals (excl GST): $100.00
DEMAND CHARGES
Network - Peak Demand 01 Jun - 30 Jun 5.00 kW 11.5486 $/kW/Day $57.74
Network - Peak Demand 01 Jul - 31 Jul 6.00 kW 12.2397 $/kW/Day $73.44
Demand Totals (excl GST): $131.18
NETWORK DAILY SUPPLY CHARGES
Network - Daily 01 Jun - 30 Jun 30 0.6500 $19.50
Metering Charge 01 Jun - 30 Jun 30 0.4000 $12.00
Network - Daily 01 Jul - 31 Jul 31 0.7103 $22.02
Metering Charge 01 Jul - 31 Jul 31 0.4294 $13.31
Controlled Load Daily 01 Jul - 31 Jul 31 0.1000 $3.10
Daily Supply Totals (excl GST): $69.93
GST - 10% $30.11
CHARGES TOTAL $331.22
`;
    const crossParsed = Amber.parseAmberBillText(crossFyBill);
    // Latest demand row (01 Jul - 31 Jul = 31 days, NOT 61 bill days): 12.2397 / 31 * 110 = 43.431 c/kW/day
    assert(Math.abs(crossParsed.demandCents - 43.431) < 0.02,
        `multi-month demand rate uses row days (31), not bill days (61): got ${crossParsed.demandCents}`);
    // Latest supply date span (01 Jul - 31 Jul): 0.7103 + 0.4294 + 0.1000 = 1.2397 $/day ex-GST -> 136.367 c/day inc-GST
    assert(Math.abs(crossParsed.connectionCents - (1.2397 * 110)) < 0.02,
        `cross-July + controlled-load daily supply sums latest date span: got ${crossParsed.connectionCents}`);
    assert(crossParsed.check.demandKw === 6 && Math.abs(crossParsed.check.demandCost - 131.18) < 1e-6,
        `multi-month bill check takes max demandKw (6) and summed demandCost ($131.18): got ${crossParsed.check.demandKw} kW / $${crossParsed.check.demandCost}`);

    assert(Amber.inferBillDays('No explicit day count', '20260701-20260731.pdf') === 31, 'inferBillDays falls back to filename period');
    assert(Amber.billRatesAreExGst('Billing Period: 31 days\nGST - 10% -$3.42\nCHARGES TOTAL -$12.50') === true,
        'summary-only bill with negative GST is detected as ex-GST');
}

if (failed) {
    console.error(`\n${failed} assertion(s) failed`);
    process.exit(1);
}
// Negative voucherCredit / otherCost and 100+ day billing period rows
const negBillText = [
    'Billing Period: 105 days',
    '1 Jul 2026 - 13 Oct 2026',
    'NETWORK DAILY SUPPLY CHARGES',
    '1 Jul - 13 Oct 105 1.25 $131.25',
    'AMBER FEES',
    'Amber Monthly Subscription 105 0.72 $75.60',
    'Other Charges -$5.00',
    'Vouchers & Concessions -$75.00',
    'CHARGES TOTAL $126.85'
].join('\n');
const negParsed = Amber.parseBillCheck(negBillText, 'bill.pdf');
assert(negParsed.otherCost === -5, 'parseBillCheck parses negative otherCost (-5)');
assert(negParsed.voucherCredit === -75, 'parseBillCheck parses negative voucherCredit (-75)');
assert(Amber.parseConnectionDollarsPerDay(negBillText) === 1.25, 'parseConnectionDollarsPerDay handles 105-day rows');
assert(Amber.parseSubscriptionDollarsPerDay(negBillText, 105) === 0.72, 'parseSubscriptionDollarsPerDay handles 105-day rows');

console.log('\nAll bill parser tests passed');
