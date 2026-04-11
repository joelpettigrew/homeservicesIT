import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { cn } from '../lib/utils';

interface MetricGraphProps {
  title: string;
  data: any[];
  color?: string;
  height?: number;
  timePeriod: string;
  setTimePeriod: (period: string) => void;
  totalValue?: number;
}

export const MetricGraph: React.FC<MetricGraphProps> = ({ 
  title, 
  data, 
  color = 'bg-brand-navy', 
  height = 160,
  timePeriod,
  setTimePeriod,
  totalValue
}) => {
  const periods = ['7d', '30d', '6m', '12m'];
  const strokeColor = color.includes('blue') ? '#272757' : color.includes('brand') ? '#0F0E47' : '#f97316';
  const gradientId = `colorGradient-${title.replace(/[^a-zA-Z0-9]/g, '-')}`;

  return (
    <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6 overflow-hidden">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">{title}</h3>
          {totalValue !== undefined && (
            <div className="text-3xl font-black text-slate-900 tracking-tight mt-1">{totalValue}</div>
          )}
        </div>
        <div className="flex bg-slate-50 p-1 rounded-xl">
          {periods.map((p) => (
            <button
              key={p}
              onClick={() => setTimePeriod(p)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all",
                timePeriod === p ? "bg-white text-slate-900 shadow-sm" : "text-slate-400 hover:text-slate-600"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.3}/>
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <Tooltip 
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-slate-900 text-white px-3 py-2 rounded-xl text-[10px] font-bold shadow-2xl border border-slate-800">
                      <div className="text-slate-400 uppercase tracking-widest mb-1">{payload[0].payload.date}</div>
                      <div className="text-lg">{payload[0].value}</div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <YAxis hide domain={['dataMin', 'dataMax']} />
            <XAxis hide dataKey="date" />
            <Area 
              type="monotone" 
              dataKey="val" 
              stroke={strokeColor} 
              strokeWidth={2}
              fillOpacity={1} 
              fill={`url(#${gradientId})`} 
              animationDuration={1000}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
