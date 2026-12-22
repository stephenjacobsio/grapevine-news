function weatherLabel(code) {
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
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code <= 48) return '☁️';
  if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '🌧️';
}

async function getWeather(latitude, longitude) {
  const params = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    temperature_unit: 'fahrenheit', timezone: 'auto', forecast_days: '7',
  });
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Weather forecast temporarily unavailable');
  const data = await response.json();
  const { current, daily } = data;
  if (!current || !Array.isArray(daily?.time)) throw new Error('Weather forecast temporarily unavailable');
  return {
    timezone: data.timezone,
    current: { temperature: current.temperature_2m, label: weatherLabel(current.weather_code), icon: weatherIcon(current.weather_code) },
    daily: daily.time.map((date, index) => ({
      date, high: daily.temperature_2m_max[index], low: daily.temperature_2m_min[index],
      label: weatherLabel(daily.weather_code[index]), icon: weatherIcon(daily.weather_code[index]),
    })),
  };
}

module.exports = { getWeather, weatherLabel, weatherIcon };
