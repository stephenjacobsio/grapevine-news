export async function getWeather(latitude, longitude, signal) {
  const response = await fetch(`/api/weather?${new URLSearchParams({ latitude, longitude })}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load weather');
  return data;
}
