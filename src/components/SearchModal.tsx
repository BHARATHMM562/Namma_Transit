import React, { useState } from 'react';
import { Search, X, MapPin, ArrowRight } from 'lucide-react';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, getLineColor, isStationOperational } from '../config/lines.config';
import { useTheme } from '../context/ThemeContext';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectStation: (stationId: string) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose, onSelectStation }) => {
  const [query, setQuery] = useState('');
  const { isDark } = useTheme();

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
        className={`w-full max-w-lg backdrop-blur-2xl rounded-3xl shadow-[0_16px_50px_rgba(0,0,0,0.5)] border overflow-hidden animate-material-in flex flex-col max-h-[80vh] ${
          isDark
            ? 'bg-slate-900/95 border-white/15'
            : 'bg-white/95 border-slate-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`p-4 border-b flex items-center gap-3 ${
          isDark ? 'border-white/10 bg-slate-800/40' : 'border-slate-200 bg-slate-50/80'
        }`}>
          <Search className={`w-5 h-5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
          <input
            id="input-modal-search"
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stations, lines or Kannada names..."
            className={`w-full text-base font-bold outline-none bg-transparent clean-input border-none shadow-none focus:outline-none ${
              isDark ? 'text-white placeholder:text-slate-500' : 'text-slate-900 placeholder:text-slate-400'
            }`}
            style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
          />
          <button
            onClick={onClose}
            aria-label="Close"
            className={`p-2 rounded-full transition-colors cursor-pointer btn-tactile ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results List */}
        <div className={`overflow-y-auto p-2 divide-y ${
          isDark ? 'divide-white/5' : 'divide-slate-100'
        }`}>
          {results.length === 0 ? (
            <div className={`text-center py-8 text-sm font-medium ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}>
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
                  className={`w-full px-4 py-3.5 min-h-[48px] flex items-center justify-between text-left rounded-2xl transition-all group btn-tactile ${
                    !isOperational
                      ? 'opacity-40 cursor-not-allowed'
                      : isDark
                      ? 'hover:bg-white/10 cursor-pointer'
                      : 'hover:bg-purple-50/80 cursor-pointer'
                  }`}
                  title={!isOperational ? 'Station not operational (Under construction)' : undefined}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-inner border ${
                      isOperational
                        ? isDark
                          ? 'bg-purple-500/20 border-purple-500/30 text-purple-300'
                          : 'bg-purple-100 border-purple-300 text-purple-700'
                        : isDark
                        ? 'bg-slate-800 border-white/10 text-slate-400'
                        : 'bg-slate-200 border-slate-300 text-slate-500'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <div className={`text-sm font-bold flex items-center gap-2 ${
                        isDark
                          ? 'text-white group-hover:text-purple-300'
                          : 'text-slate-900 group-hover:text-purple-700'
                      }`}>
                        <span>{station.name}</span>
                        {!isOperational && (
                          <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                            isDark
                              ? 'bg-slate-800 text-slate-400 border-white/10'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}>
                            Not Operational
                          </span>
                        )}
                      </div>
                      <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {station.kannadaName}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {station.lines.map((l) => (
                      <span
                        key={l}
                        className="px-2 py-0.5 rounded text-[10px] font-black text-white uppercase shadow-xs border border-white/20"
                        style={{
                          backgroundColor: getLineColor(l, isDark),
                          opacity: LINES_CONFIG[l]?.status === 'operational' ? 1 : 0.5,
                        }}
                      >
                        {l}
                      </span>
                    ))}
                    {isOperational && (
                      <ArrowRight className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${
                        isDark ? 'text-slate-500 group-hover:text-purple-300' : 'text-slate-400 group-hover:text-purple-600'
                      }`} />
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
