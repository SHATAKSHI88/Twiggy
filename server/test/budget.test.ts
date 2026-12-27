import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetMention } from '../services/budget-mentions.js';

test('reads a spending limit typed in chat, not times or distances', () => {
  assert.equal(budgetMention('a dessert under 150'), 150);
  assert.equal(budgetMention('something spicy under ₹300 that arrives in 30 minutes'), 300);
  assert.equal(budgetMention('dinner for two, budget Rs 1,200'), 1200);
  assert.equal(budgetMention('500 se kam mein kuch'), 500);
  assert.equal(budgetMention('something within 30 minutes'), null);
  assert.equal(budgetMention('250 tak kuch meetha'), 250);
  assert.equal(budgetMention('make it two'), null);
});
