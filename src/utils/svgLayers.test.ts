import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_EDITABLE_SVG,
  extractSvgColors,
  parseSvgLayersFromString,
  reorderArrayItem,
  replaceSvgColor,
} from './svgLayers';

test('parseSvgLayersFromString extracts top-level group layers', () => {
  const layers = parseSvgLayersFromString(SAMPLE_EDITABLE_SVG);
  assert.equal(layers.length, 4);
  assert.equal(layers[0].id, 'bg-field');
  assert.equal(layers[0].label, 'Background Field');
  assert.equal(layers[0].visible, true);
  assert.equal(layers[3].id, 'typography');
});

test('extractSvgColors and replaceSvgColor work case-insensitively', () => {
  const colors = extractSvgColors(SAMPLE_EDITABLE_SVG);
  assert.ok(colors.some((c) => c.color === '#aa88ff'));
  const updated = replaceSvgColor(SAMPLE_EDITABLE_SVG, '#aa88ff', '#44ffcc');
  assert.ok(updated.includes('#44ffcc'));
  assert.ok(!updated.toLowerCase().includes('#aa88ff'));
});

test('reorderArrayItem moves items without mutating source array', () => {
  const original = ['a', 'b', 'c', 'd'];
  const moved = reorderArrayItem(original, 0, 2);
  assert.deepEqual(original, ['a', 'b', 'c', 'd']);
  assert.deepEqual(moved, ['b', 'c', 'a', 'd']);
});
