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

test('Open-Meteo normalizes upcoming hours, actual metrics and absent chance of rain', async () => {
  const service = createWeatherService({ fetchImpl: async url => {
    assert.match(url, /precipitation_probability/);
    assert.match(url, /wind_speed_unit=mph/);
    return Response.json({
      ...sample,
      current: { ...sample.current, time: '2026-12-21T10:30', apparent_temperature: 58, relative_humidity_2m: 75, wind_speed_10m: 8 },
      hourly: { time: ['2026-12-21T09:00', '2026-12-21T10:00', '2026-12-21T11:00'], temperature_2m: [55, 60, 61], weather_code: [0, 0, 61], precipitation_probability: [0, 15, null] },
      daily: { ...sample.daily, precipitation_probability_max: [90] },
    });
  } });
  const data = await service.getWeather(34, -118);
  assert.equal(data.current.feelsLike, 58);
  assert.equal(data.current.humidity, 75);
  assert.equal(data.current.windMph, 8);
  assert.equal(data.hourly.length, 2);
  assert.equal(data.hourly[0].precipitation, 15);
  assert.equal(data.hourly[1].precipitation, null);
  assert.equal(data.daily[0].precipitation, 90);
});
