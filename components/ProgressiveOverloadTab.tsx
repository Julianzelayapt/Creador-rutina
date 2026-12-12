import React, { useState, useEffect, useMemo } from 'react';
import { Routine, Exercise, ExerciseHistoryEntry } from '../types';
import { formatExerciseName } from '../muscleGroups';
import { getExerciseCoverImage, isYouTubeShort, onYTThumbLoad, onYTThumbError } from './exerciseMediaUtils';

interface ProgressiveOverloadTabProps {
  routine: Routine;
  library: Exercise[];
  weeklySnapshots: Record<string, Record<string, number>>;
  exerciseHistory?: Record<string, ExerciseHistoryEntry[]>;
  language: 'es' | 'en' | 'it';
}

const ProgressiveOverloadTab: React.FC<ProgressiveOverloadTabProps> = ({ routine, library, weeklySnapshots, exerciseHistory, language }) => {
  const t = (key: string) => {
    const translations: Record<string, Record<string, string>> = {
      es: {
        week: 'Semana',
        avgKg: 'MÁX KG',
        delta: 'Δ KG',
        change: '% CAMBIO',
        progress: 'PROGRESO',
        noData: 'Completá las series con peso para ver el progreso histórico',
        selectExercise: 'Seleccionar Ejercicio de esta Rutina',
        weeklyProgress: 'Progreso por semana',
        noExercisesInRoutine: 'Esta rutina no tiene ejercicios asignados aún.',
      },
      en: {
        week: 'Week',
        avgKg: 'MAX KG',
        delta: 'Δ KG',
        change: '% CHANGE',
        progress: 'PROGRESS',
        noData: 'Complete sets with weight to view progress history',
        selectExercise: 'Select Exercise in this Routine',
        weeklyProgress: 'Weekly progress',
        noExercisesInRoutine: 'This routine does not have any exercises assigned yet.',
      },
      it: {
        week: 'Settimana',
        avgKg: 'MAX KG',
        delta: 'Δ KG',
        change: '% VARIAZIONE',
        progress: 'PROGRESSO',
        noData: 'Completa le serie con peso per vedere i progressi',
        selectExercise: 'Seleziona Esercizio di questa Scheda',
        weeklyProgress: 'Progresso settimanale',
        noExercisesInRoutine: 'Questa scheda non ha ancora esercizi assegnati.',
      }
    };
    return translations[language][key] || key;
  };

  const libraryMap = useMemo(() => new Map(library.map(ex => [ex.id, ex])), [library]);

  // Extraer ÚNICAMENTE los ejercicios que están presentes en ESTA rutina específica (no toda la base del builder)
  const uniqueExerciseIds = useMemo(() => {
    const ids = new Set<string>();
    routine.weeks?.forEach(week => {
      week.workouts?.forEach(workout => {
        workout.exercises?.forEach(entry => {
          if (entry.libraryExerciseId) {
            ids.add(entry.libraryExerciseId);
          }
          // Incluir sustituto si fue activado en esta rutina
          const override = routine.clientProgress?.exerciseOverrides?.[entry.id];
          if (override) {
            ids.add(override);
          }
        });
      });
    });

    // También incluir ejercicios que tengan registros históricos aunque no estén en las semanas activas
    if (exerciseHistory) {
      Object.keys(exerciseHistory).forEach(id => {
        if (exerciseHistory[id] && exerciseHistory[id].length > 0) {
          ids.add(id);
        }
      });
    }

    // Filtrar estrictamente solo ejercicios que existen en la biblioteca y pertenecen a esta rutina
    return Array.from(ids).filter(id => {
      const ex = libraryMap.get(id);
      return !!ex && !!ex.name;
    });
  }, [routine, libraryMap, exerciseHistory]);

  const [selectedExId, setSelectedExId] = useState<string>(uniqueExerciseIds[0] || '');

  useEffect(() => {
    if (!uniqueExerciseIds.includes(selectedExId)) {
      setSelectedExId(uniqueExerciseIds[0] || '');
    }
  }, [uniqueExerciseIds, selectedExId]);

  const getTranslatedWeekName = (name: string, fallbackIdx?: number) => {
    if (!name) return `${t('week')} ${(fallbackIdx ?? 0) + 1}`;
    const trimmed = name.trim();
    const match = trimmed.match(/^(?:semana|week|settimana)\s*(\d+)\s*(?:[·\-:]\s*(.*))?$/i);
    if (match) {
      const num = match[1];
      const rest = match[2];
      return rest ? `${t('week')} ${num} · ${rest}` : `${t('week')} ${num}`;
    }
    return trimmed;
  };

  if (uniqueExerciseIds.length === 0) {
    return (
      <div className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] p-8 text-center rounded-[10px] shadow-sm dark:shadow-lg max-w-md mx-auto my-6">
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400 tracking-[-0.01em]">
          {t('noExercisesInRoutine')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-300">

      {/* Selector de Ejercicio Minimalista */}
      <div className="relative group max-w-md mx-auto">
        <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 uppercase tracking-wider ml-1 mb-2 block">
          {t('selectExercise')}
        </label>
        <div className="relative">
          <select
            value={selectedExId}
            onChange={(e) => setSelectedExId(e.target.value)}
            className="w-full bg-zinc-50 hover:bg-zinc-100 dark:bg-[#14161b] dark:hover:bg-[#1c1f26] border border-zinc-200 dark:border-white/[0.06] px-4 py-3.5 rounded-[10px] font-semibold tracking-[-0.02em] text-sm text-zinc-950 dark:text-white appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-white/30 transition-all shadow-sm dark:shadow-md min-h-[44px]"
          >
            {uniqueExerciseIds.map(exId => {
              const libEx = libraryMap.get(exId);
              return (
                <option key={exId} value={exId} className="bg-white text-zinc-950 dark:bg-zinc-900 dark:text-white font-medium">
                  {formatExerciseName(libEx?.name) || '...'}
                </option>
              );
            })}
          </select>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-500 dark:text-zinc-400">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
      </div>

      {selectedExId && (() => {
        const exId = selectedExId;
        const libEx = libraryMap.get(exId);
        if (!libEx) return null;

        const parseRepsScore = (repsStr?: string): number => {
          if (!repsStr) return 0;
          const matches = String(repsStr).match(/\d+(?:[.,]\d+)?/g);
          if (!matches || matches.length === 0) return 0;
          return Math.max(...matches.map(m => parseFloat(m.replace(',', '.')) || 0));
        };

        const extractWeekNumber = (name?: string): number | null => {
          if (!name) return null;
          const m = name.trim().match(/^(?:semana|week|settimana)\s*(\d+)/i);
          return m ? parseInt(m[1], 10) : null;
        };

        const getISOWeekKey = (dateStr: string): string => {
          const d = new Date(`${dateStr}T12:00:00`);
          if (isNaN(d.getTime())) return dateStr;
          const dayNum = d.getUTCDay() || 7;
          d.setUTCDate(d.getUTCDate() + 4 - dayNum);
          const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
          const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
          return `iso_${d.getUTCFullYear()}_${weekNo}`;
        };

        const getCanonicalWeekKey = (weekName?: string, dateStr?: string, fallbackIdx?: number): string => {
          const num = extractWeekNumber(weekName);
          if (num !== null) return `week_num_${num}`;
          if (weekName && weekName.trim()) return `week_name_${weekName.trim().toLowerCase()}`;
          if (dateStr) return getISOWeekKey(dateStr);
          return `week_idx_${fallbackIdx ?? 0}`;
        };

        const isBetterPerformance = (
          candidateKg: number,
          candidateReps: string | undefined,
          currentKg: number,
          currentReps: string | undefined
        ): boolean => {
          if (candidateKg > currentKg) return true;
          if (candidateKg < currentKg) return false;
          return parseRepsScore(candidateReps) > parseRepsScore(currentReps);
        };

        interface WeeklyBestRow {
          id: string;
          weekKey: string;
          weekNumber: number | null;
          routineOrder: number;
          label: string;
          date?: string;
          avgKg: number;
          reps?: string;
        }

        const routineOrderMap = new Map<string, number>();
        routine.weeks.forEach((week, wIdx) => {
          const key = getCanonicalWeekKey(week.name, undefined, wIdx);
          if (!routineOrderMap.has(key)) {
            routineOrderMap.set(key, wIdx);
          }
        });

        const groupedByWeek = new Map<string, WeeklyBestRow>();

        // 1. Procesar historial guardado, eligiendo únicamente la mejor marca (mayor kg; a igual kg, más reps) por semana
        const historyLogs = exerciseHistory?.[exId] || [];
        historyLogs.forEach((log, idx) => {
          if (!log || typeof log.maxKg !== 'number' || log.maxKg <= 0) return;
          const weekKey = getCanonicalWeekKey(log.weekName, log.date, idx);
          const weekNumber = extractWeekNumber(log.weekName);
          const label = log.weekName
            ? getTranslatedWeekName(log.weekName)
            : (log.date || `${t('week')} ${idx + 1}`);
          const routineOrder = routineOrderMap.get(weekKey) ?? Number.MAX_SAFE_INTEGER;

          const existing = groupedByWeek.get(weekKey);
          if (!existing || isBetterPerformance(log.maxKg, log.reps, existing.avgKg, existing.reps)) {
            groupedByWeek.set(weekKey, {
              id: `best_${weekKey}`,
              weekKey,
              weekNumber: weekNumber ?? existing?.weekNumber ?? null,
              routineOrder: Math.min(routineOrder, existing?.routineOrder ?? Number.MAX_SAFE_INTEGER),
              label: log.weekName ? label : (existing?.label || label),
              date: log.date || existing?.date,
              avgKg: log.maxKg,
              reps: log.reps || existing?.reps
            });
          }
        });

        // 2. Fusionar weeklySnapshots (para semanas sin registro en exerciseHistory o si superan al snapshot histórico)
        routine.weeks.forEach((week, wIdx) => {
          const snapKg = weeklySnapshots[week.id]?.[exId];
          if (snapKg !== undefined && snapKg > 0) {
            const weekKey = getCanonicalWeekKey(week.name, undefined, wIdx);
            const weekLabel = getTranslatedWeekName(week.name, wIdx);
            const weekNumber = extractWeekNumber(week.name);
            const existing = groupedByWeek.get(weekKey);

            if (!existing) {
              groupedByWeek.set(weekKey, {
                id: `week_${week.id}`,
                weekKey,
                weekNumber,
                routineOrder: wIdx,
                label: weekLabel,
                avgKg: snapKg,
                date: undefined
              });
            } else if (snapKg > existing.avgKg) {
              groupedByWeek.set(weekKey, {
                ...existing,
                avgKg: snapKg,
                routineOrder: Math.min(wIdx, existing.routineOrder)
              });
            }
          }
        });

        // 3. Ordenar cronológicamente por número de semana / orden de rutina / fecha
        const rows = Array.from(groupedByWeek.values()).sort((a, b) => {
          if (a.weekNumber !== null && b.weekNumber !== null && a.weekNumber !== b.weekNumber) {
            return a.weekNumber - b.weekNumber;
          }
          if (a.routineOrder !== b.routineOrder) {
            return a.routineOrder - b.routineOrder;
          }
          if (a.date && b.date) {
            return new Date(a.date).getTime() - new Date(b.date).getTime();
          }
          return 0;
        });

        let previousAvg = 0;
        const hasData = rows.length > 0;

        // Datos para el gráfico de línea semanal
        const chartW = 360;
        const chartH = 155;
        const padLeft = 36;
        const padRight = 18;
        const padTop = 30;
        const padBottom = 18;
        const plotW = chartW - padLeft - padRight;
        const plotH = chartH - padTop - padBottom;
        const weights = rows.map(r => r.avgKg);
        const rawMin = weights.length ? Math.min(...weights) : 0;
        const rawMax = weights.length ? Math.max(...weights) : 0;
        const span = rawMax - rawMin;
        const yMin = span === 0 ? Math.max(0, rawMin - 5) : Math.max(0, Math.floor((rawMin - span * 0.2) * 2) / 2);
        const yMax = span === 0 ? rawMax + 5 : Math.ceil((rawMax + span * 0.2) * 2) / 2;
        const yRange = Math.max(1, yMax - yMin);
        const yMid = Number(((yMin + yMax) / 2).toFixed(1));

        const chartPoints = rows.map((row, idx) => {
          const x = rows.length === 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (rows.length - 1)) * plotW;
          const y = padTop + (1 - (row.avgKg - yMin) / yRange) * plotH;
          const shortLabel = row.weekNumber !== null
            ? `S${row.weekNumber}`
            : row.label.split('·')[0].trim().slice(0, 7);
          return { x, y, kg: row.avgKg, shortLabel };
        });

        const linePath = chartPoints
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ');
        const areaPath = chartPoints.length > 1
          ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
          : '';

        return (
          <div key={exId} className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-4 sm:p-5 shadow-sm dark:shadow-lg space-y-4">

            {/* Header: Thumbnail 1:1 redondeado al lado del texto del ejercicio */}
            <div className="flex items-center gap-3.5 pb-3.5 border-b border-zinc-200 dark:border-white/[0.06]">
              <div className="w-16 sm:w-20 aspect-square rounded-[8px] overflow-hidden shrink-0 bg-zinc-200 dark:bg-zinc-950 shadow-sm dark:shadow-md">
                {getExerciseCoverImage(libEx) ? (
                  <img
                    src={getExerciseCoverImage(libEx)}
                    alt={formatExerciseName(libEx.name)}
                    onLoad={onYTThumbLoad()}
                    onError={onYTThumbError()}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="font-bold text-xs text-zinc-500 dark:text-zinc-400">
                      {(libEx.name || 'EX').substring(0, 2).toUpperCase()}
                    </span>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <h3 className="font-display font-semibold text-lg sm:text-xl text-zinc-950 dark:text-white tracking-[-0.03em] leading-tight truncate">
                  {formatExerciseName(libEx.name)}
                </h3>
                <p className="text-xs font-normal text-zinc-600 dark:text-zinc-400 tracking-[-0.01em] mt-1">
                  {t('weeklyProgress')}
                </p>
              </div>
            </div>

            {/* Gráfico de Línea Semanal */}
            {hasData && (
              <div className="bg-white dark:bg-black/30 border border-zinc-200 dark:border-white/[0.05] rounded-[10px] p-3">
                <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto overflow-visible select-none">
                  <defs>
                    <linearGradient id={`overload-grad-${exId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Líneas guía horizontales + etiquetas de carga a la izquierda */}
                  {[
                    { val: yMax, y: padTop },
                    { val: yMid, y: padTop + plotH / 2 },
                    { val: yMin, y: padTop + plotH }
                  ].map((tick, tIdx) => (
                    <g key={tIdx}>
                      <line
                        x1={padLeft}
                        y1={tick.y}
                        x2={chartW - padRight}
                        y2={tick.y}
                        stroke="currentColor"
                        strokeDasharray="3 3"
                        className="text-zinc-200 dark:text-white/10"
                      />
                      <text
                        x={padLeft - 6}
                        y={tick.y + 3}
                        textAnchor="end"
                        className="fill-zinc-500 dark:fill-zinc-400 text-[9px] font-mono"
                      >
                        {tick.val}
                      </text>
                    </g>
                  ))}

                  {/* Semanas arriba del gráfico */}
                  {chartPoints.map((pt, i) => (
                    <text
                      key={`wk-${i}`}
                      x={pt.x}
                      y={12}
                      textAnchor="middle"
                      className="fill-zinc-500 dark:fill-zinc-400 text-[9px] font-mono font-medium"
                    >
                      {pt.shortLabel}
                    </text>
                  ))}

                  {/* Área y línea */}
                  {areaPath && (
                    <path d={areaPath} fill={`url(#overload-grad-${exId})`} />
                  )}
                  {chartPoints.length > 1 && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Puntos y etiquetas de kg */}
                  {chartPoints.map((pt, i) => (
                    <g key={`pt-${i}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        className="fill-emerald-500 stroke-white dark:stroke-[#14161b]"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 8}
                        textAnchor="middle"
                        className="fill-zinc-900 dark:fill-white text-[10px] font-mono font-bold"
                      >
                        {pt.kg}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            )}

            {/* Tabla de Sobrecarga Progresiva */}
            <div className="overflow-x-auto">
              <table className="w-full text-center">
                <thead>
                  <tr className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider border-b border-zinc-200 dark:border-white/[0.06]">
                    <th className="py-2.5 text-left pl-2">{t('week')}</th>
                    <th className="py-2.5">{t('avgKg')}</th>
                    <th className="py-2.5">{t('delta')}</th>
                    <th className="py-2.5">{t('change')}</th>
                    <th className="py-2.5 text-right pr-2">{t('progress')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-white/5">
                  {rows.map((row) => {
                      const avgKg = row.avgKg;

                      const delta = previousAvg > 0 ? Number((avgKg - previousAvg).toFixed(1)) : null;
                      const percentChange = previousAvg > 0 ? Number(((delta! / previousAvg) * 100).toFixed(1)) : null;

                      previousAvg = avgKg;

                      const radius = 12;
                      const circumference = 2 * Math.PI * radius;
                      let strokeDashoffset = circumference;
                      let colorClass = 'text-zinc-400';

                      if (percentChange !== null) {
                        const fillPercentage = percentChange === 0
                          ? 100
                          : Math.min(Math.max(Math.abs(percentChange), 0), 100);
                        strokeDashoffset = circumference - (fillPercentage / 100) * circumference;
                        colorClass = percentChange > 0 ? 'text-emerald-400' : percentChange < 0 ? 'text-rose-400' : 'text-yellow-400';
                      }

                      return (
                        <tr key={row.id} className="hover:bg-zinc-100/70 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 text-left pl-2 font-medium text-xs text-zinc-800 dark:text-zinc-200">
                            <div>{row.label}</div>
                            {row.date && (() => {
                              const parts = row.date.split('-');
                              let formattedDate = row.date;
                              if (parts.length === 3) {
                                const [yr, mo, da] = parts;
                                const d = new Date(parseInt(yr, 10), parseInt(mo, 10) - 1, parseInt(da, 10));
                                if (!isNaN(d.getTime())) {
                                  const day = d.getDate();
                                  const month = d.toLocaleDateString(language === 'es' ? 'es-ES' : language === 'it' ? 'it-IT' : 'en-US', { month: 'short' });
                                  const shortYear = yr.slice(-2);
                                  formattedDate = `${day} ${month} ${shortYear}`;
                                }
                              }
                              return (
                                <div className="mt-1 space-y-0.5">
                                  <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 font-medium">
                                    {formattedDate}
                                  </div>
                                  {row.reps && (
                                    <div className="text-xs font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                      {row.reps} reps
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 font-bold text-sm text-zinc-950 dark:text-white font-mono">
                            {avgKg} <span className="text-[10px] font-normal text-zinc-500 dark:text-zinc-400">kg</span>
                          </td>
                        <td className="py-3.5">
                          {delta !== null ? (
                            <span className={`inline-block font-mono font-bold text-xs px-2 py-0.5 rounded-lg ${
                              delta > 0
                                ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                                : delta < 0
                                ? 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                                : 'bg-yellow-500/15 text-yellow-700 dark:bg-yellow-400/10 dark:text-yellow-400'
                            }`}>
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-600">—</span>
                          )}
                        </td>
                        <td className="py-3.5 font-mono text-xs font-semibold">
                          {percentChange !== null ? (
                            <span className={percentChange > 0 ? 'text-emerald-600 dark:text-emerald-400' : percentChange < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-yellow-600 dark:text-yellow-400'}>
                              {percentChange > 0 ? `+${percentChange}%` : `${percentChange}%`}
                            </span>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-600">—</span>
                          )}
                        </td>
                        <td className="py-3.5 text-right pr-2">
                          {delta !== null ? (
                            <div className="flex justify-end ml-auto">
                              <div className="relative w-8 h-8 flex items-center justify-center">
                                <svg className="w-full h-full transform -rotate-90">
                                  <circle
                                    cx="16"
                                    cy="16"
                                    r={radius}
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    fill="transparent"
                                    className="text-zinc-200 dark:text-zinc-800"
                                  />
                                  <circle
                                    cx="16"
                                    cy="16"
                                    r={radius}
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    fill="transparent"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeDashoffset}
                                    className={`${colorClass} transition-all duration-700 ease-out`}
                                    strokeLinecap="round"
                                  />
                                </svg>
                                <div className="absolute inset-0 flex items-center justify-center">
                                  {percentChange! > 0 ? (
                                    <svg className="w-3 h-3 text-emerald-500 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 10l7-7m0 0l7 7m-7-7v18" />
                                    </svg>
                                  ) : percentChange! < 0 ? (
                                    <svg className="w-3 h-3 text-rose-500 dark:text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                                    </svg>
                                  ) : (
                                    <span className="text-[11px] font-black text-yellow-600 dark:text-yellow-400 leading-none">=</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-600 font-bold">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {!hasData && (
                <div className="text-center py-6">
                  <p className="text-zinc-500 dark:text-zinc-400 text-xs font-medium">{t('noData')}</p>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default ProgressiveOverloadTab;
