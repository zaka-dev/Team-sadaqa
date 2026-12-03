import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProductSummaries,
  generateSmartAdvice,
  searchVolunteerSuggestions,
  normalizeSearch,
  getAutoDistribution,
} from './distributionLogic.ts';
import type { ProductItem, Pledge, VolunteerRegistryEntry } from '../types/index.ts';

const mockProducts: ProductItem[] = [
  { id: 'bread', name: 'Pane (senza alcol)', category: 'essential', targetQuantity: 40, unit: 'pz' },
  { id: 'meat', name: 'Affettati Halal', category: 'essential', targetQuantity: 4, unit: 'conf' },
  { id: 'cheese', name: 'Formaggio', category: 'essential', targetQuantity: 6, unit: 'conf' },
  { id: 'juice', name: 'Succo', category: 'other', targetQuantity: 2, unit: 'bt' },
];

const mockPledges: Pledge[] = [
  {
    id: 'p1',
    distributionId: 'wednesday',
    volunteerName: 'Zakariya K.',
    isAnonymous: false,
    createdAt: new Date().toISOString(),
    items: [
      { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 15 },
      { productId: 'meat', productName: 'Affettati Halal', quantity: 2 },
    ],
  },
  {
    id: 'p2',
    distributionId: 'wednesday',
    volunteerName: 'Amina B.',
    isAnonymous: false,
    createdAt: new Date().toISOString(),
    items: [
      { productId: 'bread', productName: 'Pane (senza alcol)', quantity: 25 }, // reaches 40!
      { productId: 'custom-tea', productName: 'Tè alla menta', quantity: 1, isCustom: true },
    ],
  },
  {
    id: 'p3',
    distributionId: 'friday',
    volunteerName: 'Omar M.',
    isAnonymous: false,
    createdAt: new Date().toISOString(),
    items: [{ productId: 'meat', productName: 'Affettati Halal', quantity: 4 }],
  },
];

test('calculateProductSummaries computes sums, remaining and percentages correctly for Wednesday', () => {
  const summaries = calculateProductSummaries(mockProducts, mockPledges, 'wednesday');

  const breadSummary = summaries.find((s) => s.product.id === 'bread');
  assert.ok(breadSummary);
  assert.equal(breadSummary.totalPromised, 40);
  assert.equal(breadSummary.remaining, 0);
  assert.equal(breadSummary.percent, 100);
  assert.equal(breadSummary.isCompleted, true);

  const meatSummary = summaries.find((s) => s.product.id === 'meat');
  assert.ok(meatSummary);
  assert.equal(meatSummary.totalPromised, 2);
  assert.equal(meatSummary.remaining, 2);
  assert.equal(meatSummary.percent, 50);
  assert.equal(meatSummary.isCompleted, false);

  // Check custom product included
  const customTea = summaries.find((s) => s.product.id === 'custom-tea');
  assert.ok(customTea);
  assert.equal(customTea.totalPromised, 1);
  assert.equal(customTea.product.isCustom, true);
});

test('calculateProductSummaries isolates Friday pledges from Wednesday', () => {
  const summariesFriday = calculateProductSummaries(mockProducts, mockPledges, 'friday');
  const meatSummary = summariesFriday.find((s) => s.product.id === 'meat');
  assert.ok(meatSummary);
  assert.equal(meatSummary.totalPromised, 4);
  assert.equal(meatSummary.remaining, 0);
  assert.equal(meatSummary.isCompleted, true);
});

test('generateSmartAdvice identifies deficit in essentials', () => {
  const summaries = calculateProductSummaries(mockProducts, mockPledges, 'wednesday');
  const advice = generateSmartAdvice(summaries);

  assert.ok(advice.badge.length > 0);
  assert.ok(advice.message.includes('Affettati Halal') || advice.message.includes('Formaggio'));
});

test('searchVolunteerSuggestions filters securely and returns formatted initial', () => {
  const registry: VolunteerRegistryEntry[] = [
    { id: 'v1', firstName: 'Zakariya', lastName: 'Khaissar', phone: '+39340000000', createdAt: '' },
    { id: 'v2', firstName: 'Zainab', lastName: 'Alami', phone: '+39340111111', createdAt: '' },
    { id: 'v3', firstName: 'Omar', lastName: 'Mansouri', phone: '+39340222222', createdAt: '' },
  ];

  const results = searchVolunteerSuggestions('zak', registry);
  assert.equal(results.length, 1);
  assert.equal(results[0].displayName, 'Zakariya K.');
  // Ensure private fields (phone) are NOT present in suggestions
  assert.equal((results[0] as any).phone, undefined);

  const resultsZ = searchVolunteerSuggestions('Z', registry);
  assert.equal(resultsZ.length, 2);

  const resultsEmpty = searchVolunteerSuggestions('', registry);
  assert.equal(resultsEmpty.length, 0);
});

test('normalizeSearch handles accents and casing', () => {
  assert.equal(normalizeSearch('Tè Caldo'), 'te caldo');
  assert.equal(normalizeSearch('  PANE  '), 'pane');
});

test('getAutoDistribution resolves Wednesday on Tuesday and Friday on Thursday', () => {
  const tuesday = new Date('2026-11-03T10:00:00'); // Tuesday
  const resTue = getAutoDistribution(tuesday);
  assert.equal(resTue.day, 'wednesday');
  assert.equal(resTue.destination, 'San Babila');

  const thursday = new Date('2026-11-05T14:00:00'); // Thursday
  const resThu = getAutoDistribution(thursday);
  assert.equal(resThu.day, 'friday');
  assert.equal(resThu.destination, 'Centrale / Repubblica');

  const wedAfterHours = new Date('2026-11-04T20:00:00'); // Wednesday 20:00
  const resWedAfter = getAutoDistribution(wedAfterHours);
  assert.equal(resWedAfter.day, 'friday');
});

test('getVolunteerInitials formats names and anonymous volunteers cleanly', async () => {
  const { getVolunteerInitials } = await import('./distributionLogic.ts');
  assert.equal(getVolunteerInitials('Amina B.', false), 'AB');
  assert.equal(getVolunteerInitials('Zakariya', false), 'ZA');
  assert.equal(getVolunteerInitials('Zakariya K.', true), 'VA');
});

test('getEssentialsOverview calculates progress percentage and dynamic CTA subtext', async () => {
  const { getEssentialsOverview } = await import('./distributionLogic.ts');
  const summaries = calculateProductSummaries(mockProducts, mockPledges, 'wednesday');
  const overview = getEssentialsOverview(summaries);
  // Target: 40 bread + 4 meat + 6 cheese = 50. Promised: 40 bread + 2 meat + 0 cheese = 42. Remaining: 8.
  assert.equal(overview.target, 50);
  assert.equal(overview.promised, 42);
  assert.equal(overview.remaining, 8);
  assert.equal(overview.percent, 84);
  assert.equal(overview.allCovered, false);
  assert.equal(overview.ctaSubtext, 'Mancano 8 essenziali');
});

