import React, { useEffect, useState } from 'react';
import { auth, logout, db, doc, onSnapshot, getDoc, getDocs, query, where, addDoc, updateDoc, getDocFromServer, OperationType, handleFirestoreError, getGeocode } from '../firebase';
import { Cloud, CloudRain, Sun, CloudLightning, Wind, Thermometer, Clock, Loader2 } from 'lucide-react';
import { format, parseISO, addHours, startOfHour, addDays } from 'date-fns';

interface WeatherData {
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    weathercode: number[];
  };
}

interface WeatherForecastProps {
  address: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
}

export const WeatherForecast: React.FC<WeatherForecastProps> = ({ address, date, startTime }) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleHours, setVisibleHours] = useState(6);
  const [unit, setUnit] = useState<'celsius' | 'fahrenheit'>('fahrenheit');
  const containerRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        // Each tile is 72px + 12px gap = 84px
        const count = Math.max(4, Math.min(24, Math.floor(width / 84)));
        setVisibleHours(count);
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const fetchWeather = async () => {
      if (!address || address === 'No address' || typeof address !== 'string') {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const location = await getGeocode(address);
        
        if (!location) {
          throw new Error('Could not find location for weather forecast.');
        }

        const { lat: latitude, lng: longitude } = location;

        const safeDate = date || format(new Date(), 'yyyy-MM-dd');
        const endDate = format(addDays(parseISO(safeDate), 1), 'yyyy-MM-dd');
        const weatherRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&hourly=temperature_2m,precipitation_probability,weathercode&start_date=${safeDate}&end_date=${endDate}&timezone=auto&temperature_unit=${unit}`
        );
        const weatherData = await weatherRes.json();
        setWeather(weatherData);
      } catch (err: any) {
        console.error('Weather fetch error:', err);
        setError(err.message || 'Failed to load weather.');
      } finally {
        setLoading(false);
      }
    };

    if (address && date) {
      fetchWeather();
    }
  }, [address, date, unit]);

  const getWeatherIcon = (code: number) => {
    if (code === 0) return <Sun className="w-5 h-5 text-amber-500" />;
    if (code <= 3) return <Cloud className="w-5 h-5 text-slate-400" />;
    if (code <= 48) return <Cloud className="w-5 h-5 text-slate-500" />;
    if (code <= 67) return <CloudRain className="w-5 h-5 text-brand-navy" />;
    if (code <= 77) return <CloudRain className="w-5 h-5 text-brand-light" />;
    if (code <= 82) return <CloudRain className="w-5 h-5 text-brand-deep" />;
    if (code <= 99) return <CloudLightning className="w-5 h-5 text-purple-500" />;
    return <Sun className="w-5 h-5 text-amber-500" />;
  };

  const getWeatherDesc = (code: number) => {
    if (code === 0) return 'Clear';
    if (code <= 3) return 'Partly Cloudy';
    if (code <= 48) return 'Foggy';
    if (code <= 67) return 'Rain';
    if (code <= 77) return 'Snow';
    if (code <= 82) return 'Showers';
    if (code <= 99) return 'Thunderstorm';
    return 'Clear';
  };

  if (loading) {
    return (
      <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-brand-navy" />
        <span className="text-sm font-medium text-slate-500">Fetching weather for {(address || '').split(',')[0] || 'location'}...</span>
      </div>
    );
  }

  if (!address || address === 'No address' || typeof address !== 'string') {
    return (
      <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-center justify-center gap-2 text-center">
        <Cloud className="w-8 h-8 text-slate-300" />
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Weather Unavailable</p>
        <p className="text-[10px] text-slate-400">Add a business address in Settings to see local weather.</p>
      </div>
    );
  }

  if (error || !weather) {
    return (
      <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-center justify-center gap-2 text-center">
        <CloudRain className="w-8 h-8 text-brand-light" />
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Weather Error</p>
        <p className="text-[10px] text-slate-400">{error || 'Could not load forecast.'}</p>
        <button 
          onClick={() => window.location.reload()}
          className="mt-2 text-[10px] font-black text-brand-navy uppercase tracking-widest hover:underline"
        >
          Retry
        </button>
      </div>
    );
  }

  const safeStartTime = startTime || '08:00';
  const [hours, minutes] = safeStartTime.split(':').map(Number);
  
  const now = new Date();
  const isTodayDate = date === format(now, 'yyyy-MM-dd');
  const currentHour = now.getHours();
  const currentMinutes = now.getMinutes();
  
  let startHour = minutes > 0 ? hours + 1 : hours;
  
  if (isTodayDate) {
    const nextHour = currentMinutes > 0 ? currentHour + 1 : currentHour;
    startHour = Math.max(startHour, nextHour);
  }

  const hourlyData = weather.hourly.time.map((time, index) => ({
    time,
    temp: weather.hourly.temperature_2m[index],
    prob: weather.hourly.precipitation_probability[index],
    code: weather.hourly.weathercode[index]
  })).filter((_, index) => index >= startHour && index < startHour + visibleHours);

  return (
    <div ref={containerRef} className="bg-white p-3 rounded-[2rem] border border-slate-100 shadow-sm space-y-2 overflow-hidden relative">
      <div className="absolute top-0 right-0 w-24 h-24 bg-brand-navy/5 rounded-full translate-x-1/2 -translate-y-1/2 blur-xl opacity-30" />
      
      <div className="flex items-center justify-between relative z-10 px-2">
        <div className="flex items-center gap-2">
          <Sun className="w-4 h-4 text-brand-navy" />
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Weather Forecast</h3>
        </div>
        <button 
          onClick={() => setUnit(unit === 'celsius' ? 'fahrenheit' : 'celsius')}
          className="text-[9px] font-black px-2 py-0.5 bg-brand-navy/10 text-brand-navy rounded-lg hover:bg-brand-navy/20 transition-colors uppercase tracking-widest"
        >
          {unit === 'celsius' ? '°C' : '°F'}
        </button>
      </div>

      <div className="flex justify-between gap-2 overflow-x-auto pb-1 scrollbar-hide relative z-10">
        {hourlyData.map((hour, idx) => (
          <div key={idx} className="flex-1 flex-shrink-0 flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-50 border border-slate-50 min-w-[60px]">
            <span className="text-[8px] font-bold text-slate-400 uppercase">
              {format(parseISO(hour.time), 'ha')}
            </span>
            <div className="scale-75 origin-center">
              {getWeatherIcon(hour.code)}
            </div>
            <span className="text-xs font-black text-slate-900">{Math.round(hour.temp)}°</span>
            <div className="flex items-center gap-0.5">
              <CloudRain className="w-2 h-2 text-brand-light" />
              <span className="text-[8px] font-bold text-brand-navy">{hour.prob}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
