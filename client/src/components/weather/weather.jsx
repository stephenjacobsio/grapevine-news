import React, { useEffect, useState } from 'react';
import { getWeather } from '../../services/weather.service';
import './weather.css';

const defaultLocation = { latitude: 34.052235, longitude: -118.243683, name: 'Los Angeles' };

export default function Weather() {
  const [location, setLocation] = useState(defaultLocation);
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(''); setWeather(null);
    getWeather(location.latitude, location.longitude, controller.signal)
      .then(setWeather)
      .catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [location, revision]);

  const locate = () => {
    if (!navigator.geolocation) return setLocationMessage('Location is unavailable in this browser.');
    setLocationMessage('Requesting location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation({ latitude: coords.latitude, longitude: coords.longitude, name: 'Your location' });
      setLocationMessage('');
    }, () => setLocationMessage('Location not available. Showing Los Angeles instead.'), { timeout: 10000 });
  };

  return (
    <section className="weather">
      <div className="weather-heading"><div><p className="eyebrow">Local forecast</p><h2>{location.name}</h2></div></div>
      <button className="text-button" onClick={locate}>Use my location</button>
      {locationMessage && <p className="source-note" role="status">{locationMessage}</p>}
      {error ? <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p> : !weather ? <p className="status">Loading forecast…</p> : (
        <>
          <div className="current-weather"><span className="weather-icon" aria-hidden="true">{weather.current.icon}</span><div><div className="current-temp">{Math.round(weather.current.temperature)}°F</div><div>{weather.current.label}</div></div></div>
          <h3>7-day forecast</h3>
          <ol className="forecast-list">
            {weather.daily.map((day, index) => (
              <li key={day.date}>
                <span>{index === 0 ? 'Today' : new Date(day.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span title={day.label} aria-label={day.label}>{day.icon}</span>
                <span className="temperatures">{Math.round(day.high)}° <small>{Math.round(day.low)}°</small></span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="source-note">Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>
    </section>
  );
}
