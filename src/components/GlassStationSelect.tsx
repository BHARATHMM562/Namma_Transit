import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Check, X, MapPin, AlertCircle } from 'lucide-react';
import { STATIONS } from '../data/gtfsData';
import { LINES_CONFIG, getLineColor, getAllLines, isStationOperational } from '../config/lines.config';
import { settingsService } from '../services/settingsService';
import { LineId } from '../types';

interface GlassStationSelectProps {
  id: string;
  value: string;
  onChange: (stationId: string) => void;
  label?: string;
  placeholder?: string;
  icon?: React.ReactNode;
  variant?: 'compact' | 'full' | 'bordered';
  className?: string;
  onlyOperational?: boolean;
}

export const GlassStationSelect: React.FC<GlassStationSelectProps> = ({
  id,
  value,
  onChange,
  label,
  placeholder = 'Select station...',
  icon,
  variant = 'full',
  className = '',
  onlyOperational = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLineFilter, setSelectedLineFilter] = useState<string>('all');
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedStation = STATIONS[value];

  // Subscribe to theme changes
  useEffect(() => {
    const unsub = settingsService.subscribe(() => {
      setIsDark(settingsService.isDark());
    });
    return () => unsub();
  }, []);

  // Close on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Filter stations based on query & line
  const filteredStations = Object.values(STATIONS).filter((stn) => {
    // Line filter
    if (selectedLineFilter !== 'all' && !stn.lines.includes(selectedLineFilter as LineId)) {
      return false;
    }

    // Search query
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      stn.name.toLowerCase().includes(q) ||
      stn.kannadaName.toLowerCase().includes(q) ||
      stn.lines.some((l) => l.toLowerCase().includes(q))
    );
  });

  const primaryLineId = selectedStation?.lines[0] || 'purple';
  const primaryLineColor = getLineColor(primaryLineId, isDark);

  return (
    <div className={`relative w-full ${isOpen ? 'z-[60]' : 'z-auto'} ${className}`} ref={dropdownRef}>
      {label && (
        <label
          htmlFor={id}
          className="block text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-1"
        >
          {label}
        </label>
      )}

      {/* Trigger Button styled with Liquid Glass */}
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer select-none group ${
          variant === 'compact'
            ? 'glass-input px-3 py-1.5 rounded-xl text-xs hover:border-purple-400/50'
            : variant === 'bordered'
            ? 'glass-input px-3.5 py-2.5 rounded-2xl text-xs hover:border-purple-400/50'
            : 'bg-transparent text-sm py-0.5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {icon ? (
            icon
          ) : selectedStation ? (
            <span
              className="w-3 h-3 rounded-full shrink-0 shadow-md transition-transform group-hover:scale-110"
              style={{
                backgroundColor: primaryLineColor,
                boxShadow: `0 0 8px ${primaryLineColor}`,
              }}
            />
          ) : (
            <MapPin className="w-4 h-4 text-purple-400 shrink-0" />
          )}

          <div className="truncate flex-1 min-w-0">
            {selectedStation ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-extrabold text-sm text-white dark:text-white truncate">
                  {selectedStation.name}
                </span>
                <span className="text-xs text-slate-400 font-kannada hidden sm:inline truncate">
                  {selectedStation.kannadaName}
                </span>
              </div>
            ) : (
              <span className="text-slate-400 font-medium text-xs sm:text-sm">{placeholder}</span>
            )}
          </div>
        </div>

        <ChevronDown
          className={`w-4 h-4 text-slate-400 group-hover:text-white transition-transform duration-200 shrink-0 ${
            isOpen ? 'rotate-180 text-purple-400' : ''
          }`}
        />
      </button>

      {/* High-Fidelity Liquid Glass Dropdown Popover */}
      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-2 z-[9999] glass-dropdown rounded-3xl p-3 shadow-[0_30px_90px_rgba(0,0,0,0.95)] border border-white/25 overflow-hidden animate-fadeIn relative"
          style={{ minWidth: '300px', maxWidth: '100vw' }}
        >
          {/* Subtle Ambient Refraction Orbs inside Popover */}
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-purple-500/25 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-cyan-500/20 rounded-full blur-2xl pointer-events-none" />

          {/* Search bar inside Dropdown */}
          <div className="relative p-1 shrink-0 z-10">
            <div className={`relative flex items-center rounded-2xl border transition-all ${
              isDark
                ? 'bg-slate-950/80 border-white/15 focus-within:border-purple-400/70 focus-within:shadow-[0_0_16px_rgba(176,0,255,0.3)]'
                : 'bg-slate-100/90 border-slate-300/80 focus-within:border-purple-500/70 focus-within:shadow-[0_0_16px_rgba(176,0,255,0.2)]'
            }`}>
              <Search className={`w-4 h-4 ml-3.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search station name or Kannada..."
                className={`w-full pl-2.5 pr-8 py-2.5 bg-transparent text-xs outline-none font-medium ${
                  isDark ? 'text-white placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`absolute right-3 p-0.5 cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Line Filter Tabs */}
          <div className="flex items-center gap-1.5 px-1 py-2 overflow-x-auto no-scrollbar shrink-0 border-b border-white/10 dark:border-white/10 light:border-slate-200 z-10 relative">
            <button
              type="button"
              onClick={() => setSelectedLineFilter('all')}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
                selectedLineFilter === 'all'
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 border border-purple-400/40'
                  : isDark
                  ? 'bg-slate-950/60 text-slate-300 hover:text-white border border-white/10'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-300/80'
              }`}
            >
              All Lines
            </button>
            {getAllLines(isDark).map((cfg) => {
              const lineId = cfg.id;
              const color = cfg.color;
              const isSelected = selectedLineFilter === lineId;
              const isUpcoming = cfg.status === 'upcoming';
              return (
                <button
                  key={lineId}
                  type="button"
                  onClick={() => setSelectedLineFilter(lineId)}
                  className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0 flex items-center gap-1.5 border ${
                    isSelected
                      ? 'text-white border-white/40 shadow-md'
                      : isUpcoming
                      ? isDark
                        ? 'bg-slate-950/40 text-slate-500 border-white/5 hover:text-slate-300'
                        : 'bg-slate-100 text-slate-400 border-slate-200 hover:text-slate-700'
                      : isDark
                      ? 'bg-slate-950/60 text-slate-300 hover:text-white border border-white/10'
                      : 'bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-300/80'
                  }`}
                  style={{
                    backgroundColor: isSelected ? `${color}45` : undefined,
                    borderColor: isSelected ? color : undefined,
                    color: isSelected ? (isDark ? '#ffffff' : '#0f172a') : undefined,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: color, opacity: isUpcoming ? 0.6 : 1 }}
                  />
                  <span>{cfg.name.replace(' Line', '')}</span>
                  {isUpcoming && <span className="text-[8px] opacity-75">(Upcoming)</span>}
                </button>
              );
            })}
          </div>

          {/* Banner if upcoming line selected */}
          {selectedLineFilter !== 'all' && LINES_CONFIG[selectedLineFilter]?.status === 'upcoming' && (
            <div className="p-2.5 mx-1 my-2 rounded-2xl bg-amber-950/50 border border-amber-500/30 text-[10px] text-amber-200 flex items-start gap-2 z-10 relative">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {LINES_CONFIG[selectedLineFilter].name} is under construction. Stations without active connecting lines cannot be selected for trip planning.
              </span>
            </div>
          )}

          {/* Scrollable Stations List */}
          <div className="overflow-y-auto max-h-60 mt-1 space-y-1 pr-1 divide-y divide-white/5 dark:divide-white/5 light:divide-slate-200 no-scrollbar z-10 relative">
            {filteredStations.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400 dark:text-slate-400 light:text-slate-500">
                No stations matching &quot;{searchQuery}&quot;
              </div>
            ) : (
              filteredStations.map((stn) => {
                const isSelected = stn.id === value;
                const linePrimary = stn.lines[0] || 'purple';
                const dotColor = getLineColor(linePrimary, isDark);
                const isOperational = isStationOperational(stn.id);

                return (
                  <button
                    key={stn.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={!isOperational}
                    disabled={!isOperational}
                    onClick={() => {
                      if (!isOperational) return;
                      onChange(stn.id);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full p-2.5 rounded-2xl flex items-center justify-between text-left transition-all group ${
                      !isOperational
                        ? isDark ? 'opacity-35 cursor-not-allowed bg-slate-950/40' : 'opacity-40 cursor-not-allowed bg-slate-100'
                        : isSelected
                        ? isDark
                          ? 'bg-purple-600/35 border border-purple-500/50 text-white shadow-md cursor-pointer'
                          : 'bg-purple-100 border border-purple-400/60 text-purple-950 shadow-md cursor-pointer'
                        : isDark
                        ? 'hover:bg-white/10 active:scale-[0.99] text-slate-200 cursor-pointer'
                        : 'hover:bg-slate-100 active:scale-[0.99] text-slate-800 cursor-pointer'
                    }`}
                    title={!isOperational ? 'Station not operational (Line under construction)' : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        style={{
                          backgroundColor: dotColor,
                          boxShadow: isOperational ? `0 0 8px ${dotColor}` : 'none',
                          opacity: isOperational ? 1 : 0.4,
                        }}
                      />
                      <div className="truncate min-w-0">
                        <div className={`font-extrabold text-xs flex items-center gap-1.5 truncate ${
                          isDark ? 'text-white group-hover:text-purple-300' : 'text-slate-900 group-hover:text-purple-700'
                        }`}>
                          <span>{stn.name}</span>
                          {!isOperational && (
                            <span className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                              isDark ? 'bg-slate-800 text-slate-400 border-white/10' : 'bg-slate-200 text-slate-600 border-slate-300'
                            }`}>
                              NOT OPERATIONAL
                            </span>
                          )}
                          {isOperational && stn.isInterchange && (
                            <span className={`text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                              isDark ? 'bg-purple-500/25 text-purple-300 border-purple-500/40' : 'bg-purple-100 text-purple-700 border-purple-300'
                            }`}>
                              Interchange
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-400 light:text-slate-500 font-kannada truncate">
                          {stn.kannadaName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <div className="flex items-center gap-1">
                        {stn.lines.map((l) => {
                          const lColor = getLineColor(l, isDark);
                          const lConfig = LINES_CONFIG[l];
                          const isLineOp = lConfig?.status === 'operational';
                          return (
                            <span
                              key={l}
                              className="px-1.5 py-0.5 text-[8px] font-black rounded uppercase tracking-wider text-white border border-white/20"
                              style={{ backgroundColor: lColor, opacity: isLineOp ? 1 : 0.45 }}
                            >
                              {l.slice(0, 3)}
                            </span>
                          );
                        })}
                      </div>

                      {isSelected && isOperational && (
                        <div className="w-4 h-4 rounded-full bg-purple-500 text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
