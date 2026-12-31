function weatherLabel(code) {
  if (!Number.isFinite(code)) return 'Unavailable';
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorms';
}

function weatherIcon(code) {
  if (!Number.isFinite(code)) return '—';
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code <= 48) return '☁️';
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '🌧️';
}

async function fetchWeather(latitude, longitude, fetchImpl) {
  const params = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', timezone: 'auto', forecast_days: '7',
  });
  const response = await fetchImpl(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Weather forecast temporarily unavailable');
  const data = await response.json();
  const { current, daily, hourly } = data;
  if (!current || !Array.isArray(daily?.time)) throw new Error('Weather forecast temporarily unavailable');
  const hours = (hourly?.time || []).map((time, index) => ({
    time, temperature: hourly.temperature_2m?.[index] ?? null,
    precipitation: hourly.precipitation_probability?.[index] ?? null,
    label: weatherLabel(hourly.weather_code?.[index]), icon: weatherIcon(hourly.weather_code?.[index]),
  })).filter(hour => !current.time || hour.time >= current.time.slice(0, 13) + ':00').slice(0, 12);
  return {
    timezone: data.timezone,
    current: { temperature: current.temperature_2m, label: weatherLabel(current.weather_code), icon: weatherIcon(current.weather_code),
      feelsLike: current.apparent_temperature ?? null, humidity: current.relative_humidity_2m ?? null,
      windMph: current.wind_speed_10m ?? null, precipitation: hours[0]?.precipitation ?? null },
    hourly: hours,
    daily: daily.time.map((date, index) => ({
      date, high: daily.temperature_2m_max[index], low: daily.temperature_2m_min[index],
      precipitation: daily.precipitation_probability_max?.[index] ?? null,
      label: weatherLabel(daily.weather_code[index]), icon: weatherIcon(daily.weather_code[index]),
    })),
  };
}

// A short-lived, bounded cache avoids fetching the same forecast for every visit.
const DEFAULT_COORDINATES = [34.052235, -118.243683];

function createWeatherService({ fetchImpl = globalThis.fetch, forecast = fetchWeather, now = Date.now, ttlMs = 10 * 60 * 1000, staleMs = 2 * 60 * 60 * 1000 } = {}) {
  const cache = new Map();
  const pending = new Map();

  function getWeather(latitude, longitude) {
    // Forecast grids are larger than a few decimal places; normalize to share cache entries.
    const lat = Number(latitude).toFixed(2);
    const lon = Number(longitude).toFixed(2);
    const key = lat + ',' + lon;
    const entry = cache.get(key);
    if (entry && now() - entry.time < ttlMs) return Promise.resolve({ ...entry.data, stale: false });
    if (!pending.has(key)) {
      const request = forecast(lat, lon, fetchImpl).then(data => {
        const time = now();
        const result = { ...data, updatedAt: new Date(time).toISOString() };
        cache.delete(key);
        cache.set(key, { time, data: result });
        if (cache.size > 100) cache.delete(cache.keys().next().value);
        return { ...result, stale: false };
      }).finally(() => pending.delete(key));
      pending.set(key, request);
    }
    const request = pending.get(key);
    if (entry && now() - entry.time < staleMs) {
      // Return a usable forecast immediately; refresh asynchronously.
      request.catch(() => {});
      return Promise.resolve({ ...entry.data, stale: true });
    }
    return request;
  }
  return { getWeather };
}

const service = createWeatherService();
module.exports = { ...service, createWeatherService, weatherLabel, weatherIcon, DEFAULT_COORDINATES };
