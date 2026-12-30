import React, { useEffect, useState } from 'react';
import { getWeather } from '../../services/weather.service';
import { readStored, storeValue } from '../../utils/preferences.mjs';
import './weather.css';

const defaultLocation = { latitude: 34.052235, longitude: -118.243683, name: 'Los Angeles' };
const displayTemperature = value => Number.isFinite(value) ? Math.round(value) + '°' : '—';
const STORAGE_KEY = 'grapevine-default-weather';
const MAX_CACHE_AGE = 2 * 60 * 60 * 1000;

function previousForecast() {
  const saved = readStored(STORAGE_KEY, null);
  return saved?.data && Date.now() - saved.time < MAX_CACHE_AGE && saved.data.daily?.length ? saved.data : null;
}

export default function Weather() {
  const [location, setLocation] = useState(defaultLocation);
  const [weather, setWeather] = useState(previousForecast);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(true);
  const [locationMessage, setLocationMessage] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setRefreshing(true);
    // Preserve existing data while refreshing. Replace it only when the location changes.
    getWeather(location.latitude, location.longitude, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setWeather(data);
        setRefreshing(false);
        // Only cache the public default forecast in browser storage, not device coordinates.
        if (location === defaultLocation && !data.stale) {
          storeValue(STORAGE_KEY, { time: Date.parse(data.updatedAt) || Date.now(), data });
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError') { setError(err.message); setRefreshing(false); }
      });
    return () => controller.abort();
  }, [location, revision]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') setRevision(n => n + 1);
    }, weather?.stale ? 30000 : 10 * 60 * 1000);
    return () => clearInterval(timer);
  }, [weather?.stale]);

  const locate = () => {
    if (!navigator.geolocation) return setLocationMessage('Location is unavailable in this browser.');
    setLocationMessage('Requesting location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setWeather(null); setRefreshing(true); setError('');
      setLocation({ latitude: coords.latitude, longitude: coords.longitude, name: 'Your location' });
      setLocationMessage('');
    }, () => setLocationMessage('Location not available. Keeping the current forecast.'), { timeout: 10000 });
  };

  const updated = weather?.updatedAt && new Date(weather.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <section className="weather" aria-busy={refreshing}>
      <div className="weather-heading"><div><p className="eyebrow">Local forecast</p><h2>{location.name}</h2></div></div>
      {!__PUBLIC_DEMO__ && <button className="text-button" onClick={locate}>Use my location</button>}
      {locationMessage && <p className="source-note" role="status">{locationMessage}</p>}
      {weather ? (
        <>
          <div className="current-weather"><span className="weather-icon" aria-hidden="true">{weather.current.icon}</span><div><div className="current-temp">{Math.round(weather.current.temperature)}°F</div><div>{__PUBLIC_DEMO__ ? "Next forecast: " : ""}{weather.current.label}</div></div></div>
          <h3>7-day forecast</h3>
          <ol className="forecast-list">
            {weather.daily.map((day, index) => (
              <li key={day.date}>
                <span>{index === 0 && new Date().toLocaleDateString('en-CA', { timeZone: weather.timezone }) === day.date ? 'Today' : new Date(day.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span title={day.label} aria-label={day.label}>{day.icon}</span>
                <span className="temperatures">{displayTemperature(day.high)} <small>{displayTemperature(day.low)}</small></span>
              </li>
            ))}
          </ol>
          <p className="source-note" role="status">{refreshing ? 'Refreshing forecast…' : error || weather.stale ? 'Showing last available forecast.' : updated ? `Updated ${updated}` : ''}{(error || weather.stale) && <button className="text-button" onClick={() => setRevision(n => n + 1)}>Retry</button>}</p>
        </>
      ) : error ? <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p> : <p className="status">Loading forecast…</p>}
      <p className="source-note">Weather data by {__PUBLIC_DEMO__ ? <a href="https://www.weather.gov/" target="_blank" rel="noreferrer">National Weather Service</a> : <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>}.</p>
    </section>
  );
}
