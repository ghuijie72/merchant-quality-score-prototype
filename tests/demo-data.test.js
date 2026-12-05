import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const demo = JSON.parse(readFileSync(new URL('../src/data/demo-data.json', import.meta.url), 'utf8'));
const itemCopy = JSON.parse(readFileSync(new URL('../src/data/demo-item-copy.json', import.meta.url), 'utf8'));

test('all views share the same score items and shop metrics', () => {
  assert.deepEqual(demo.plat.items, Object.keys(itemCopy));

  const bdShops = new Map(demo.bd.shops.map(shop => [shop.key, shop]));
  const platformShops = new Map(demo.plat.shops.map(shop => [shop[0], shop]));

  for (const [key, record] of Object.entries(demo.shops)) {
    const merchant = record.shop;
    const bd = bdShops.get(key);
    const platform = platformShops.get(key);
    assert.ok(bd, `missing BD record for ${key}`);
    assert.ok(platform, `missing platform record for ${key}`);

    assert.deepEqual(
      [merchant.ct, merchant.city, merchant.bd, merchant.order, merchant.score, merchant.mkt, merchant.prod, merchant.svc, merchant.crown],
      [platform[1], platform[4], platform[5], platform[8], platform[9], platform[10], platform[11], platform[12], platform[13]],
      `merchant and platform metrics differ for ${key}`
    );
    assert.deepEqual(
      [bd.city, bd.bd, bd.order, bd.score, bd.mkt, bd.prod, bd.svc, bd.crown],
      [merchant.city, merchant.bd, merchant.order, merchant.score, merchant.mkt, merchant.prod, merchant.svc, merchant.crown],
      `BD and merchant metrics differ for ${key}`
    );
  }
});

test('platform country options only include countries with demo shops', () => {
  const countriesWithShops = Object.entries(demo.plat.overview)
    .filter(([, overview]) => overview.n > 0)
    .map(([country]) => country)
    .sort();

  assert.deepEqual(countriesWithShops, ['ALL', 'AU']);
});

test('every score item has complete explanation copy', () => {
  for (const [item, copy] of Object.entries(itemCopy)) {
    assert.ok(copy.metric, `${item} is missing a metric`);
    assert.ok(copy.target, `${item} is missing a target`);
    assert.ok(copy.cause, `${item} is missing a cause`);
    assert.ok(copy.action, `${item} is missing an action`);
    assert.ok(copy.check, `${item} is missing an acceptance check`);
  }
});

test('dish operation labels are specific demo actions', () => {
  assert.deepEqual(
    Object.keys(demo.plat.dcode_cn).sort(),
    [...demo.plat.dcode_keys].sort()
  );
  assert.ok(Object.values(demo.plat.dcode_cn).every(label => !/演示|示例/.test(label)));
});
