const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWeatherService } = require('../services/weather');

const sample = {
  timezone: 'America/Los_Angeles',
  current: { temperature_2m: 60, weather_code: 0 },
  daily: { time: ['2026-12-21'], temperature_2m_max: [68], temperature_2m_min: [48], weather_code: [0] }
};
test('weather cache coalesces requests and reuses nearby forecast for ten minutes', async () => {
  let requests = 0;
  let now = 0;
  const service = createWeatherService({ fetchImpl: async () => { requests++; return { ok: true, json: async () => sample }; }, now: () => now, ttlMs: 1000, staleMs: 10000 });
  const first = await Promise.all([service.getWeather(34.052, -118.242), service.getWeather(34.051, -118.241)]);
  assert.equal(requests, 1);
  assert.equal(first[0].current.temperature, 60);
  now = 500;
  assert.equal((await service.getWeather(34.052, -118.242)).stale, false);
  assert.equal(requests, 1);
  now = 1500;
  assert.equal((await service.getWeather(34.052, -118.242)).stale, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 2);
  assert.equal((await service.getWeather(34.052, -118.242)).stale, false);
});
test('weather can return recent stale data on upstream failure', async () => {
  let now = 0;
  let fail = false;
  const service = createWeatherService({ fetchImpl: async () => { if (fail) throw Error('offline'); return { ok: true, json: async () => sample }; }, now: () => now, ttlMs: 1000, staleMs: 10000 });
  await service.getWeather(34, -118);
  now = 2000; fail = true;
  assert.equal((await service.getWeather(34, -118)).stale, true);
  await new Promise(resolve => setImmediate(resolve));
  now = 11000;
  await assert.rejects(service.getWeather(34, -118), /offline/);
});
