import React, { useState } from 'react';
import { Search, X, MapPin, ArrowRight } from 'lucide-react';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, getLineColor, isStationOperational } from '../config/lines.config';
import { settingsService } from '../services/settingsService';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStation: (stationId: string) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose, onSelectStation }) => {
  const [query, setQuery] = useState('');
  const isDark = settingsService.isDark();

  if (!isOpen) return null;

  const q = query.toLowerCase().trim();
  const results = Object.values(STATIONS).filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.kannadaName.includes(query) ||
      s.lines.some((l) => l.toLowerCase().includes(q))
  );

  return (
    <div
      id="search-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-start justify-center p-4 pt-12 animate-in fade-in"
      onClick={onClose}
    >
      <div
        id="search-modal"
        className="w-full max-w-lg bg-slate-900/90 backdrop-blur-2xl rounded-3xl shadow-[0_16px_50px_rgba(0,0,0,0.7)] border border-white/15 overflow-hidden animate-in slide-in-from-top-4 flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-white/10 flex items-center gap-3 bg-slate-800/40">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            id="input-modal-search"
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stations, lines or Kannada names..."
            className="w-full text-base font-bold text-white placeholder:text-slate-500 outline-none bg-transparent clean-input border-none shadow-none focus:outline-none"
            style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
          />
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 text-slate-400 hover:text-white rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-2 divide-y divide-white/5">
          {results.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">
              No stations found matching &quot;{query}&quot;
            </div>
          ) : (
            results.map((station) => {
              const isOperational = isStationOperational(station.id);
              return (
                <button
                  key={station.id}
                  disabled={!isOperational}
                  onClick={() => {
                    if (!isOperational) return;
                    onSelectStation(station.id);
                    onClose();
                  }}
                  className={`w-full px-4 py-3.5 flex items-center justify-between text-left rounded-2xl transition-colors group ${
                    !isOperational
                      ? 'opacity-40 cursor-not-allowed bg-slate-950/20'
                      : 'hover:bg-white/10 cursor-pointer'
                  }`}
                  title={!isOperational ? 'Station not operational (Under construction)' : undefined}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${
                      isOperational
                        ? 'bg-[var(--c-purple)]/25 border border-[var(--c-purple)]/40 text-[var(--c-purple)]'
                        : 'bg-slate-800 border border-white/10 text-slate-400'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white group-hover:text-[var(--c-purple)] flex items-center gap-2">
                        <span>{station.name}</span>
                        {!isOperational && (
                          <span className="text-[9px] font-black uppercase tracking-wider bg-slate-800 text-slate-400 border border-white/10 px-1.5 py-0.2 rounded">
                            Not Operational
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">{station.kannadaName}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {station.lines.map((l) => (
                      <span
                        key={l}
                        className="px-2 py-0.5 rounded text-[10px] font-black text-white uppercase shadow-sm border border-white/20"
                        style={{
                          backgroundColor: getLineColor(l, isDark),
                          opacity: LINES_CONFIG[l]?.status === 'operational' ? 1 : 0.5,
                        }}
                      >
                        {l}
                      </span>
                    ))}
                    {isOperational && (
                      <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-[var(--c-purple)] transition-transform group-hover:translate-x-0.5" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
