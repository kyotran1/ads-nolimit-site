// Phần mềm xây kênh lên web — bài thử đơn vị cho phần thuần TypeScript (không cần emulator):
//   src/lib/keys/products.ts  tên sản phẩm của key, giá trị mặc định khi quản trị đổi ô "Sản phẩm".
// Chạy: cd firebase && npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { keyProductLabel, KEY_DEFAULTS, switchKeyDefaults } from '../../src/lib/keys/products.ts';

describe('products.ts — tên sản phẩm & mặc định khi cấp key', () => {
  test('tên sản phẩm hai ngôn ngữ; giá trị lạ / thiếu = AI Office (key cũ)', () => {
    assert.equal(keyProductLabel('xay-kenh', 'vi'), 'Xây kênh');
    assert.equal(keyProductLabel('xay-kenh', 'en'), 'Channel Builder');
    assert.equal(keyProductLabel('ai-office', 'vi'), 'AI Office');
    assert.equal(keyProductLabel(undefined, 'vi'), 'AI Office');
    assert.equal(keyProductLabel('la', 'en'), 'AI Office');
  });
  test('mặc định: Xây kênh → gói "Xây kênh", 1 máy; AI Office → gói "AI Office", 1 máy', () => {
    assert.deepEqual(KEY_DEFAULTS['xay-kenh'], { plan: 'Xây kênh', maxMachines: 1 });
    assert.deepEqual(KEY_DEFAULTS['ai-office'], { plan: 'AI Office', maxMachines: 1 });
  });
  test('đổi ô Sản phẩm: gói / số máy còn là mặc định (hoặc trống) thì đổi theo; quản trị đã tự gõ thì giữ', () => {
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: 'AI Office', maxMachines: '1' }), { plan: 'Xây kênh', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: '', maxMachines: '' }), { plan: 'Xây kênh', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('ai-office', { plan: 'Xây kênh', maxMachines: '1' }), { plan: 'AI Office', maxMachines: '1' });
    assert.deepEqual(switchKeyDefaults('xay-kenh', { plan: 'Gói Pro riêng', maxMachines: '5' }), { plan: 'Gói Pro riêng', maxMachines: '5' });
  });
});
