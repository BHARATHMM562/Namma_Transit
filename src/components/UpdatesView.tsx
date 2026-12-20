import React, { useState, useEffect, useMemo } from 'react';
import {
  Bell,
  AlertTriangle,
  Calendar,
  RefreshCw,
  Search,
  ShieldCheck,
  MapPin,
  X,
  Train,
  Info,
  Clock,
  CreditCard,
  Building2,
  Zap,
  Radio,
  Newspaper,
  Twitter,
  FileText,
  Activity,
} from 'lucide-react';
import { unifiedUpdatesService } from '../services/updates/unifiedUpdatesService';
import { UPDATE_CATEGORIES } from '../services/updates/types';
import { LINES_CONFIG, getLineColor, getAllLines } from '../config/lines.config';
import { STATIONS } from '../data/gtfsData';
import { settingsService } from '../services/settingsService';
import { UnifiedUpdate, UpdateCategory, UpdateSourceType } from '../types';

interface UpdatesViewProps {
  onSelectStation?: (stationId: string) => void;
}

export const UpdatesView: React.FC<UpdatesViewProps> = ({ onSelectStation }) => {
  const [updates, setUpdates] = useState<UnifiedUpdate[]>(unifiedUpdatesService.get15DayUpdates());
  const [selectedCategory, setSelectedCategory] = useState<UpdateCategory | 'all'>('all');
  const [selectedLineFilter, setSelectedLineFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(settingsService.isDark());
  const [expandedUpdateId, setExpandedUpdateId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = unifiedUpdatesService.subscribe(() => {
      setUpdates(unifiedUpdatesService.get15DayUpdates());
    });
    const unsubSettings = settingsService.subscribe(() => {
      setIsDark(settingsService.isDark());
    });

    return () => {
      unsub();
      unsubSettings();
    };
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await unifiedUpdatesService.fetchAllSources();
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  // Resurfaced items: updates whose effectiveDate window matches TODAY
  const todayUpdates = useMemo(() => {
    return unifiedUpdatesService.getTodayResurfacedUpdates();
  }, [updates]);

  // Filter updates based on category, line, and search query
  const filteredUpdates = useMemo(() => {
    return unifiedUpdatesService.getFilteredUpdates({
      category: selectedCategory,
      lineId: selectedLineFilter,
      searchQuery,
      todayOnly: false,
    });
  }, [updates, selectedCategory, selectedLineFilter, searchQuery]);

  const formatAnnouncementDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (24 * 3600 * 1000));

    if (diffDays === 0) {
      return 'Today • ' + date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
    if (diffDays === 1) {
      return 'Yesterday • ' + date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatEffectiveDate = (effectiveDate: string, effectiveEndDate?: string): string => {
    const nowStr = new Date().toISOString().split('T')[0];
    if (effectiveDate === nowStr) {
      return 'Active Today';
    }
    const d = new Date(effectiveDate);
    const formattedStart = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    if (effectiveEndDate && effectiveEndDate !== effectiveDate) {
      const dEnd = new Date(effectiveEndDate);
      const formattedEnd = dEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      return `${formattedStart} – ${formattedEnd}`;
    }
    return formattedStart;
  };

  // Group chronological updates by announced date
  const groupedUpdates = useMemo(() => {
    const groups: { dateLabel: string; dateKey: string; items: UnifiedUpdate[] }[] = [];
    const dateMap = new Map<string, { dateLabel: string; dateKey: string; items: UnifiedUpdate[] }>();

    for (const update of filteredUpdates) {
      const date = new Date(update.announcedTimestamp);
      const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const dateLabel = formatAnnouncementDate(update.announcedTimestamp);

      if (!dateMap.has(dateKey)) {
        const entry = { dateLabel, dateKey, items: [] };
        dateMap.set(dateKey, entry);
        groups.push(entry);
      }
      dateMap.get(dateKey)!.items.push(update);
    }
    return groups;
  }, [filteredUpdates]);

  const getCategoryIcon = (cat: UpdateCategory) => {
    switch (cat) {
      case 'service_impact':
        return <AlertTriangle className="w-4 h-4 text-amber-400 dark:text-amber-400 stroke-[2.2]" />;
      case 'timings_extensions':
        return <Clock className="w-4 h-4 text-blue-500 dark:text-blue-400 stroke-[2.2]" />;
      case 'infrastructure_expansion':
        return <Train className="w-4 h-4 text-emerald-600 dark:text-emerald-400 stroke-[2.2]" />;
      case 'ticketing_fares':
        return <CreditCard className="w-4 h-4 text-pink-600 dark:text-pink-400 stroke-[2.2]" />;
      case 'station_amenities':
        return <Building2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 stroke-[2.2]" />;
      default:
        return <Info className="w-4 h-4 text-purple-600 dark:text-purple-400 stroke-[2.2]" />;
    }
  };

  const getLineBadgeProps = (lineId?: string) => {
    if (!lineId) return null;
    const cfg = LINES_CONFIG[lineId];
    if (!cfg) return null;

    if (isDark) {
      const color = getLineColor(lineId, true);
      return {
        style: {
          backgroundColor: `${color}25`,
          borderColor: `${color}60`,
          color: color,
        },
        className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border shadow-xs',
        text: cfg.name,
      };
    } else {
      // Light Mode with high contrast solid/pastel badges
      switch (lineId) {
        case 'purple':
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-purple-100 text-purple-900 border border-purple-300 shadow-xs',
            text: cfg.name,
          };
        case 'green':
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-xs',
            text: cfg.name,
          };
        case 'yellow':
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-950 border border-amber-300 shadow-xs',
            text: cfg.name,
          };
        case 'pink':
        case 'pink_underground':
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-pink-100 text-pink-900 border border-pink-300 shadow-xs',
            text: cfg.name,
          };
        case 'blue':
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-cyan-100 text-cyan-900 border border-cyan-300 shadow-xs',
            text: cfg.name,
          };
        default:
          return {
            className: 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-900 border border-slate-300 shadow-xs',
            text: cfg.name,
          };
      }
    }
  };

  const getSourceBadge = (source: { type: UpdateSourceType; name: string }) => {
    switch (source.type) {
      case 'bmrcl_press':
        return (
          <span
            key={source.name}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              isDark
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                : 'bg-indigo-100 text-indigo-900 border-indigo-300 shadow-xs'
            }`}
          >
            <FileText className={`w-3 h-3 ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`} />
            <span>BMRCL Press</span>
          </span>
        );
      case 'bmrcl_twitter':
        return (
          <span
            key={source.name}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              isDark
                ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                : 'bg-sky-100 text-sky-900 border-sky-300 shadow-xs'
            }`}
          >
            <Twitter className={`w-3 h-3 ${isDark ? 'text-sky-400' : 'text-sky-700'}`} />
            <span>BMRCL X/Twitter</span>
          </span>
        );
      case 'gtfs_service_alerts':
        return (
          <span
            key={source.name}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              isDark
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-emerald-100 text-emerald-900 border-emerald-300 shadow-xs'
            }`}
          >
            <Radio className={`w-3 h-3 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
            <span>GTFS Alert</span>
          </span>
        );
      case 'news_media':
        return (
          <span
            key={source.name}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              isDark
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                : 'bg-purple-100 text-purple-900 border-purple-300 shadow-xs'
            }`}
          >
            <Newspaper className={`w-3 h-3 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
            <span>{source.name.includes('Deccan') ? 'Deccan Herald' : source.name.includes('Times') ? 'TOI' : 'Verified News'}</span>
          </span>
        );
      case 'app_detected':
        return (
          <span
            key={source.name}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              isDark
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                : 'bg-cyan-100 text-cyan-900 border-cyan-300 shadow-xs'
            }`}
          >
            <Activity className={`w-3 h-3 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`} />
            <span>Telemetry</span>
          </span>
        );
    }
  };

  const isTodayDate = (dateStr: string) => {
    const todayStr = new Date().toISOString().split('T')[0];
    return dateStr === todayStr;
  };

  return (
    <div id="updates-view" className="w-full pb-28 min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Top Header Strip with Live Sync Indicator */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={`text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5 ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}>
                <span>Network Updates</span>
              </h1>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border shadow-xs ${
                isDark
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                  : 'bg-purple-100 text-purple-900 border-purple-300'
              }`}>
                <ShieldCheck className={`w-3 h-3 ${isDark ? 'text-purple-400' : 'text-purple-700'}`} />
                5 Multi-Sources • 15-Day Rolling
              </span>
            </div>
            <p className={`text-xs sm:text-sm mt-1 font-medium ${
              isDark ? 'text-slate-400' : 'text-slate-600'
            }`}>
              Aggregated from BMRCL Press Releases, X/Twitter, GTFS Alerts, Verified News & Telemetry.
            </p>
          </div>

          <button
            id="btn-refresh-updates"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className={`p-2.5 rounded-2xl border shadow-lg backdrop-blur-xl transition-all cursor-pointer shrink-0 btn-tactile ${
              isDark
                ? 'bg-slate-800/60 hover:bg-slate-700/70 text-slate-300 hover:text-white border-white/10'
                : 'bg-white/90 hover:bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-300/80 shadow-sm'
            }`}
            title="Refresh All Multi-Source Feeds"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-purple-500' : ''}`} />
          </button>
        </div>

        {/* ==================================================================== */}
        {/* IMPORTANCE-BASED RESURFACING: SPOTLIGHT SECTION FOR TODAY'S IMPACTS */}
        {/* ==================================================================== */}
        {todayUpdates.length > 0 && selectedCategory === 'all' && !searchQuery && (
          <div
            id="today-resurfaced-spotlight"
            className={`relative backdrop-blur-2xl rounded-3xl p-5 border space-y-4 overflow-hidden shadow-xl ${
              isDark
                ? 'bg-gradient-to-br from-purple-950/80 via-slate-900/90 to-indigo-950/80 border-purple-500/40 shadow-[0_12px_40px_rgba(168,85,247,0.2)]'
                : 'bg-gradient-to-br from-purple-50/95 via-indigo-50/80 to-purple-100/70 border-purple-300/80 shadow-[0_12px_35px_rgba(168,85,247,0.12)]'
            }`}
          >
            {/* Ambient background glow */}
            <div className="absolute top-0 right-0 w-48 h-48 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />

            <div className={`flex items-center justify-between border-b pb-3 ${
              isDark ? 'border-purple-500/30' : 'border-purple-200'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shadow-inner ${
                  isDark
                    ? 'bg-purple-500/30 text-purple-300 border-purple-400/40'
                    : 'bg-purple-600 text-white border-purple-700 shadow-md'
                }`}>
                  <Zap className="w-4 h-4 fill-current animate-pulse" />
                </div>
                <div>
                  <h2 className={`text-sm font-black uppercase tracking-wider flex items-center gap-2 ${
                    isDark ? 'text-white' : 'text-purple-950'
                  }`}>
                    <span>Active Today • Service Spotlight</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  </h2>
                  <p className={`text-[11px] font-medium ${
                    isDark ? 'text-purple-200/80' : 'text-purple-800/80'
                  }`}>
                    Resurfaced for today ({new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })})
                  </p>
                </div>
              </div>
              <span className={`text-[11px] font-black font-mono px-2 py-0.5 rounded-full border ${
                isDark
                  ? 'bg-purple-500/20 text-purple-300 border-purple-400/30'
                  : 'bg-purple-100 text-purple-900 border-purple-300'
              }`}>
                {todayUpdates.length} Active
              </span>
            </div>

            {/* Spotlight Cards */}
            <div className="space-y-3">
              {todayUpdates.map((item) => {
                const lineBadge = getLineBadgeProps(item.lineId);
                const lineColor = item.lineId ? getLineColor(item.lineId, isDark) : undefined;

                return (
                  <div
                    key={`spotlight_${item.id}`}
                    id={`spotlight-card-${item.id}`}
                    className={`rounded-2xl p-4 border space-y-2.5 relative transition-all ${
                      isDark
                        ? 'bg-slate-950/70 backdrop-blur-md border-purple-500/30 shadow-md hover:border-purple-400/50'
                        : 'bg-white/95 backdrop-blur-md border-purple-200 shadow-sm hover:border-purple-300'
                    }`}
                  >
                    {lineColor && (
                      <div
                        className="absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl shadow-xs"
                        style={{ backgroundColor: lineColor }}
                      />
                    )}

                    <div className={lineColor ? 'pl-2' : ''}>
                      {/* Top Badges & Effective Date Callout */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs border ${
                            isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            EFFECTIVE TODAY
                          </span>

                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                            isDark
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                              : 'bg-purple-100 text-purple-900 border-purple-300'
                          }`}>
                            {item.categoryLabel}
                          </span>

                          {lineBadge && (
                            <span
                              className={lineBadge.className}
                              style={lineBadge.style}
                            >
                              {lineBadge.text}
                            </span>
                          )}
                        </div>

                        <span className={`text-[11px] font-bold ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}>
                          Announced: {new Date(item.announcedTimestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>

                      {/* Title & Description */}
                      <h3 className={`text-sm font-bold mt-1.5 tracking-tight leading-snug ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}>
                        {item.title}
                      </h3>
                      <p className={`text-xs font-normal mt-1 leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}>
                        {item.fullDetail}
                      </p>

                      {/* Schedule Callout */}
                      {item.scheduleText && (
                        <div className={`mt-2 p-2 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                          isDark
                            ? 'bg-purple-950/40 border-purple-500/30 text-purple-200'
                            : 'bg-purple-50 border-purple-200 text-purple-950'
                        }`}>
                          <div className="flex items-center gap-1.5">
                            <Clock className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                            <span>{item.scheduleText}</span>
                          </div>
                          {item.headwayText && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                              isDark
                                ? 'bg-black/40 text-purple-300 border-purple-500/20'
                                : 'bg-purple-200 text-purple-900 border-purple-300'
                            }`}>
                              {item.headwayText}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Sources Attributions */}
                      <div className={`mt-2.5 pt-2 border-t flex items-center gap-1.5 flex-wrap ${
                        isDark ? 'border-white/10' : 'border-slate-200'
                      }`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider ${
                          isDark ? 'text-slate-400' : 'text-slate-600'
                        }`}>
                          Sources:
                        </span>
                        {item.sources.map((s) => getSourceBadge(s))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Search Bar */}
        <div className="space-y-3">
          <div className="relative">
            <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`} />
            <input
              id="input-updates-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements, stations, sources, or keywords..."
              className={`w-full pl-10 pr-9 py-3 backdrop-blur-xl rounded-2xl text-xs outline-none border transition-all ${
                isDark
                  ? 'bg-slate-900/70 text-white placeholder-slate-400 border-white/15 focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/30 shadow-inner'
                  : 'bg-white/95 text-slate-900 placeholder-slate-500 border-slate-300/80 focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 shadow-sm'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Line Corridor Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              onClick={() => setSelectedLineFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 border btn-tactile ${
                selectedLineFilter === 'all'
                  ? isDark
                    ? 'bg-purple-600/30 text-purple-200 border-purple-500/50 shadow-xs'
                    : 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-600/20'
                  : isDark
                  ? 'bg-slate-900/60 text-slate-400 border-white/10 hover:text-slate-200'
                  : 'bg-white/90 text-slate-700 border-slate-300/80 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              All Lines ({updates.length})
            </button>

            {getAllLines(isDark).map((cfg) => {
              const lineId = cfg.id;
              const count = updates.filter((a) => a.lineId === lineId).length;
              const color = cfg.color;
              const isSelected = selectedLineFilter === lineId;
              return (
                <button
                  key={lineId}
                  onClick={() => setSelectedLineFilter(lineId)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 border flex items-center gap-1.5 btn-tactile ${
                    isSelected
                      ? isDark
                        ? 'text-white shadow-xs'
                        : 'text-slate-900 font-extrabold shadow-sm'
                      : isDark
                      ? 'bg-slate-900/60 text-slate-400 border-white/10 hover:text-slate-200'
                      : 'bg-white/90 text-slate-700 border-slate-300/80 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  style={{
                    backgroundColor: isSelected ? `${color}35` : undefined,
                    borderColor: isSelected ? (isDark ? `${color}80` : color) : undefined,
                    color: isSelected ? (isDark ? color : '#0f172a') : undefined,
                  }}
                >
                  <span className="w-2 h-2 rounded-full shadow-xs" style={{ backgroundColor: color }} />
                  <span>{cfg.name}</span>
                  {count > 0 && <span className="text-[10px] opacity-75">({count})</span>}
                </button>
              );
            })}

            <button
              onClick={() => setSelectedLineFilter('network')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 border btn-tactile ${
                selectedLineFilter === 'network'
                  ? isDark
                    ? 'bg-cyan-600/30 text-cyan-200 border-cyan-500/50 shadow-xs'
                    : 'bg-cyan-600 text-white border-cyan-600 shadow-md shadow-cyan-600/20'
                  : isDark
                  ? 'bg-slate-900/60 text-slate-400 border-white/10 hover:text-slate-200'
                  : 'bg-white/90 text-slate-700 border-slate-300/80 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              General Network ({updates.filter((a) => !a.lineId).length})
            </button>
          </div>

          {/* ==================================================================== */}
          {/* DERIVED 5-CATEGORY TAXONOMY FILTER TABS */}
          {/* ==================================================================== */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-[11px]">
            {UPDATE_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              const count =
                cat.id === 'all'
                  ? updates.length
                  : updates.filter((u) => u.category === cat.id).length;

              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0 border flex items-center gap-1.5 btn-tactile ${
                    isSelected
                      ? isDark
                        ? 'bg-white/20 text-white border-white/40 shadow-sm'
                        : 'bg-slate-900 text-white border-slate-900 shadow-md'
                      : isDark
                      ? 'bg-slate-900/60 text-slate-400 border-white/10 hover:text-slate-200'
                      : 'bg-white/90 text-slate-700 border-slate-300/80 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span>{cat.shortLabel}</span>
                  <span className="text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================================================================== */}
        {/* CHRONOLOGICAL 15-DAY ROLLING UPDATES TIMELINE */}
        {/* ==================================================================== */}
        <div className="space-y-6">
          {groupedUpdates.length === 0 ? (
            <div className={`backdrop-blur-lg rounded-3xl p-8 text-center border shadow-xl space-y-2 ${
              isDark
                ? 'bg-slate-900/50 border-white/10'
                : 'bg-white/90 border-slate-200'
            }`}>
              <Bell className="w-8 h-8 text-slate-400 mx-auto" />
              <div className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>No announcements found</div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {searchQuery
                  ? `No verified updates matching "${searchQuery}".`
                  : 'No active circulars match the selected filter within the last 15 days.'}
              </p>
            </div>
          ) : (
            groupedUpdates.map((group) => (
              <div key={group.dateKey} className="space-y-3">
                {/* Date Section Header */}
                <div className={`flex items-center justify-between px-2 pt-2 border-b pb-2 ${
                  isDark ? 'border-white/10' : 'border-slate-200'
                }`}>
                  <div className="flex items-center gap-2">
                    <Calendar className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                    <h2 className={`text-xs font-black uppercase tracking-wider ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}>
                      {group.dateLabel}
                    </h2>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border font-mono ${
                    isDark
                      ? 'bg-purple-500/15 border-purple-500/30 text-purple-300'
                      : 'bg-purple-100 border-purple-300 text-purple-900'
                  }`}>
                    {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {/* Cards for this Date */}
                <div className="space-y-3">
                  {group.items.map((update) => {
                    const lineBadge = getLineBadgeProps(update.lineId);
                    const lineColor = update.lineId ? getLineColor(update.lineId, isDark) : undefined;
                    const isEffectiveToday = isTodayDate(update.effectiveDate);
                    const isExpanded = expandedUpdateId === update.id;

                    return (
                      <div
                        key={update.id}
                        id={`update-card-${update.id}`}
                        className={`relative backdrop-blur-xl rounded-3xl p-4 sm:p-5 border shadow-xl space-y-3 transition-all overflow-hidden ${
                          isDark
                            ? isEffectiveToday
                              ? 'bg-slate-900/60 border-purple-500/40 hover:border-purple-400/60'
                              : 'bg-slate-900/60 border-white/10 hover:border-white/20'
                            : isEffectiveToday
                            ? 'bg-white/95 border-purple-300/80 shadow-[0_8px_30px_rgba(168,85,247,0.1)] hover:border-purple-400'
                            : 'bg-white/95 border-slate-200 shadow-sm hover:border-slate-300'
                        }`}
                      >
                        {/* Left Colored Stripe for Line Announcements */}
                        {lineColor && (
                          <div
                            className="absolute left-0 top-0 bottom-0 w-1.5 shadow-sm"
                            style={{ backgroundColor: lineColor }}
                          />
                        )}

                        <div className={lineColor ? 'pl-1.5' : ''}>
                          {/* Top Row: Category, Effective Date Pill & Announced Time */}
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isEffectiveToday && (
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs border ${
                                  isDark
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                }`}>
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  ACTIVE TODAY
                                </span>
                              )}

                              <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                                isDark
                                  ? 'bg-slate-800 text-slate-300 border-white/15'
                                  : 'bg-slate-100 text-slate-800 border-slate-300 shadow-xs'
                              }`}>
                                {getCategoryIcon(update.category)}
                                <span>{update.categoryLabel}</span>
                              </span>

                              {lineBadge && (
                                <span
                                  className={lineBadge.className}
                                  style={lineBadge.style}
                                >
                                  {lineBadge.text}
                                </span>
                              )}
                            </div>

                            {/* Dual Date Indicators */}
                            <div className={`flex items-center gap-2 text-[11px] font-semibold ${
                              isDark ? 'text-slate-400' : 'text-slate-600'
                            }`}>
                              <span>Announced: {update.announcedTime}</span>
                            </div>
                          </div>

                          {/* Announcement Title & Icon */}
                          <div className="flex items-start gap-3 mt-1.5">
                            <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 border shadow-inner ${
                              isDark
                                ? 'border-purple-500/30 bg-purple-500/20 text-purple-300'
                                : 'border-purple-200 bg-purple-100 text-purple-800 shadow-xs'
                            }`}>
                              {getCategoryIcon(update.category)}
                            </div>

                            <div className="flex-1 min-w-0">
                              <h3 className={`text-sm font-bold tracking-tight leading-snug ${
                                isDark ? 'text-white' : 'text-slate-900'
                              }`}>
                                {update.title}
                              </h3>
                              <p className={`text-xs font-normal mt-1 leading-relaxed ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}>
                                {isExpanded ? update.fullDetail : `${update.fullDetail.slice(0, 160)}${update.fullDetail.length > 160 ? '...' : ''}`}
                              </p>

                              {update.fullDetail.length > 160 && (
                                <button
                                  onClick={() => setExpandedUpdateId(isExpanded ? null : update.id)}
                                  className={`text-[11px] font-bold mt-1 cursor-pointer ${
                                    isDark ? 'text-purple-400 hover:text-purple-300' : 'text-purple-700 hover:text-purple-800'
                                  }`}
                                >
                                  {isExpanded ? 'Show less' : 'Read full detail'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Effective Date & Schedule Pill */}
                          <div className={`mt-2.5 p-2.5 rounded-xl border flex items-center justify-between flex-wrap gap-2 text-xs ${
                            isDark
                              ? 'bg-slate-950/60 border-white/10'
                              : 'bg-slate-50 border-slate-200'
                          }`}>
                            <div className={`flex items-center gap-2 font-medium text-xs ${
                              isDark ? 'text-slate-300' : 'text-slate-700'
                            }`}>
                              <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                              <span>
                                <strong className={isDark ? 'text-white' : 'text-slate-900'}>Effective Date:</strong> {formatEffectiveDate(update.effectiveDate, update.effectiveEndDate)}
                              </span>
                            </div>
                            {update.scheduleText && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${
                                isDark
                                  ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                                  : 'text-amber-900 bg-amber-100 border-amber-300 shadow-xs'
                              }`}>
                                <Clock className={`w-3 h-3 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                                {update.scheduleText}
                              </span>
                            )}
                          </div>

                          {/* Contributing Sources Badge Pills */}
                          <div className={`mt-2.5 pt-2.5 border-t flex items-center justify-between flex-wrap gap-2 ${
                            isDark ? 'border-white/10' : 'border-slate-200'
                          }`}>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`text-[10px] font-bold uppercase tracking-wider ${
                                isDark ? 'text-slate-400' : 'text-slate-600'
                              }`}>
                                Sources:
                              </span>
                              {update.sources.map((s) => getSourceBadge(s))}
                            </div>

                            {/* Sector Station Tags if applicable */}
                            {update.affectedStationIds && update.affectedStationIds.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap">
                                {update.affectedStationIds.map((stnId) => {
                                  const stn = STATIONS[stnId];
                                  if (!stn) return null;
                                  return (
                                    <button
                                      key={stn.id}
                                      onClick={() => onSelectStation && onSelectStation(stn.id)}
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
                                        isDark
                                          ? 'bg-white/5 hover:bg-purple-500/20 text-slate-300 hover:text-purple-200 border-white/10'
                                          : 'bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-900 border-slate-300'
                                      }`}
                                      title={`View ${stn.name} station`}
                                    >
                                      <MapPin className={`w-2.5 h-2.5 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                                      <span>{stn.name}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
