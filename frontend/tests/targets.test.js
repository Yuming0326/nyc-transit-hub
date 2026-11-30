import assert from 'node:assert/strict';
import test from 'node:test';
import { detailLabel, detailPath, targetDigest, targetKey } from '../src/services/targets.js';

test('saved-item IDs match the backend SHA-256 rule for [mode, type, id]', async () => {
  assert.equal(await targetDigest({ mode: 'bus', type: 'stop', id: 'MTA_401234' }), '7a5e386928c9b0d48ff16f77d04168bf3d857aca12ffe777d57d958c78e56fd9');
});

test('targets map to their catalog detail endpoints and display names', () => {
  assert.equal(targetKey({ mode: 'bus', type: 'route', id: 'MTA NYCT_M15' }), 'bus:route:MTA NYCT_M15');
  assert.equal(detailPath({ mode: 'bus', type: 'route', id: 'MTA NYCT_M15' }), '/bus/routes/MTA%20NYCT_M15');
  assert.equal(detailPath({ mode: 'bus', type: 'stop', id: 'MTA_1' }), '/bus/stops/MTA_1');
  assert.equal(detailPath({ mode: 'subway', type: 'station', id: 'R20' }), '/stations/R20');
  assert.equal(detailPath({ mode: 'subway', type: 'route', id: 'R' }), '/subway/routes/R');
  assert.equal(detailLabel({ mode: 'bus', type: 'route' }, { route: { short_name: 'M15', name: 'East Side' } }), 'M15 · East Side');
  assert.equal(detailLabel({ mode: 'bus', type: 'stop' }, { stop: { name: '1 Av/E 14 St' } }), '1 Av/E 14 St');
  assert.equal(detailLabel({ mode: 'subway', type: 'station' }, {}), undefined);
});
