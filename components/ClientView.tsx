import React, { useState, useEffect, useRef, useMemo } from 'react';
import emailjs from '@emailjs/browser';
import { Routine, Exercise, ExerciseHistoryEntry, Workout, TrainingSet } from '../types';
import { formatExerciseName, findMuscleGroupById, inferWorkedMusclesForExercise } from '../muscleGroups';
import { MuscleBodyMap } from './MuscleBodyMap';
import { supabase } from '../supabase';
import ProgressiveOverloadTab from './ProgressiveOverloadTab';
import { ClientCalendarView } from './ClientCalendarView';

interface ClientViewProps {
  routine: Routine;
  library: Exercise[];
  isDarkMode?: boolean;
  toggleTheme?: () => void;
}

import {
  isYouTubeShort,
  getYouTubeThumbnail,
  getExerciseCoverImage,
  optimizeImageUrl,
  onYTThumbLoad,
  onYTThumbError,
  getEmbedVideo
} from './exerciseMediaUtils';

export {
  isYouTubeShort,
  getYouTubeThumbnail,
  getExerciseCoverImage,
  onYTThumbLoad,
  onYTThumbError
};

interface RestTimerFloatingProps {
  timerEndTimeRef: React.MutableRefObject<number | null>;
  onStop: () => void;
  onAddSeconds: (secs: number) => void;
  playAlarm: () => void;
}

const RestTimerFloating: React.FC<RestTimerFloatingProps> = ({
  timerEndTimeRef,
  onStop,
  onAddSeconds,
  playAlarm
}) => {
  const calculateRemaining = () => {
    if (!timerEndTimeRef.current) return 0;
    return Math.max(0, Math.ceil((timerEndTimeRef.current - Date.now()) / 1000));
  };

  const [remaining, setRemaining] = useState<number>(calculateRemaining);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem('timer_popup_position');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  const isDraggingRef = React.useRef(false);
  const startDragRef = React.useRef<{ startX: number; startY: number; initX: number; initY: number }>({
    startX: 0,
    startY: 0,
    initX: 0,
    initY: 0
  });
  const timerCardRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const checkTimer = () => {
      if (!timerEndTimeRef.current) return;
      const now = Date.now();
      const rem = Math.ceil((timerEndTimeRef.current - now) / 1000);
      if (rem <= 0) {
        timerEndTimeRef.current = null;
        localStorage.removeItem('active_timer_end');
        setRemaining(0);
        playAlarm();
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('¡Descanso terminado! 💪', {
              body: 'Terminó tu descanso. ¡A darle a la siguiente serie!',
              icon: '/logo.png',
              tag: 'workout-timer'
            });
          } catch (e) {}
        }
        onStop();
      } else {
        setRemaining(rem);
      }
    };

    checkTimer();
    const interval = window.setInterval(checkTimer, 500);
    const handleSync = () => checkTimer();
    document.addEventListener('visibilitychange', handleSync);
    window.addEventListener('focus', handleSync);
    window.addEventListener('pageshow', handleSync);
    window.addEventListener('app:timer-updated', handleSync);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleSync);
      window.removeEventListener('focus', handleSync);
      window.removeEventListener('pageshow', handleSync);
      window.removeEventListener('app:timer-updated', handleSync);
    };
  }, [onStop, playAlarm, timerEndTimeRef]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const el = timerCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    isDraggingRef.current = true;
    startDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initX: rect.left,
      initY: rect.top
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - startDragRef.current.startX;
    const dy = e.clientY - startDragRef.current.startY;
    const el = timerCardRef.current;
    const w = el?.offsetWidth || 280;
    const h = el?.offsetHeight || 60;

    const newX = Math.max(10, Math.min(window.innerWidth - w - 10, startDragRef.current.initX + dx));
    const newY = Math.max(10, Math.min(window.innerHeight - h - 10, startDragRef.current.initY + dy));
    setPosition({ x: newX, y: newY });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    if (position) {
      try {
        localStorage.setItem('timer_popup_position', JSON.stringify(position));
      } catch {}
    }
  };

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const timeFormatted = `${mins}:${secs.toString().padStart(2, '0')}`;

  const containerStyle: React.CSSProperties = position
    ? { left: `${position.x}px`, top: `${position.y}px`, transform: 'none' }
    : {};

  return (
    <div
      ref={timerCardRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={containerStyle}
      className={`fixed z-[250] select-none touch-none animate-in fade-in duration-200 ${
        position ? '' : 'top-4 left-1/2 -translate-x-1/2'
      }`}
    >
      {isMinimized ? (
        <div className="bg-white/95 dark:bg-[#14161b]/95 backdrop-blur-2xl border border-zinc-200 dark:border-white/15 rounded-full text-zinc-950 dark:text-white px-3 py-1.5 shadow-xl flex items-center gap-2 cursor-grab active:cursor-grabbing">
          <span className="w-1.5 h-1.5 bg-emerald-500 dark:bg-emerald-400 rounded-full animate-pulse" />
          <span className="text-base font-display tabular-nums font-mono text-zinc-950 dark:text-white font-bold leading-none">{timeFormatted}</span>
          <button
            onClick={() => setIsMinimized(false)}
            className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
            title="Expandir reloj"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </button>
        </div>
      ) : (
        <div className="bg-white/95 dark:bg-[#14161b]/95 backdrop-blur-2xl border border-zinc-200 dark:border-white/15 rounded-full text-zinc-950 dark:text-white px-3 py-1.5 shadow-xl dark:shadow-[0_12px_32px_rgba(0,0,0,0.85)] flex items-center gap-2.5 cursor-grab active:cursor-grabbing">
          {/* Drag Handle Icon */}
          <div className="text-zinc-400 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white shrink-0 cursor-grab active:cursor-grabbing" title="Arrastrar para mover">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M9 3a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0zm10-18a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0zm0 6a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-2xl sm:text-3xl font-display tabular-nums tracking-[-0.03em] font-mono text-zinc-950 dark:text-white font-bold leading-none">{timeFormatted}</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onAddSeconds(-15)}
              className="px-2 py-1 rounded-full bg-zinc-200 text-zinc-900 hover:bg-zinc-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 text-[11px] font-medium font-mono transition-colors leading-none"
              title="Restar 15 segundos"
            >
              -15s
            </button>
            <button
              onClick={() => onAddSeconds(15)}
              className="px-2 py-1 rounded-full bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 text-[11px] font-medium font-mono transition-colors leading-none"
              title="Sumar 15 segundos"
            >
              +15s
            </button>
            <button
              onClick={() => setIsMinimized(true)}
              className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
              title="Minimizar reloj"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M18 12H6" />
              </svg>
            </button>
            <button
              onClick={onStop}
              className="p-1 rounded-full hover:bg-zinc-200 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
              title="Detener descanso"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const RestTimerBottomBadge: React.FC<{ timerEndTimeRef: React.MutableRefObject<number | null> }> = ({ timerEndTimeRef }) => {
  const calculateRemaining = () => {
    if (!timerEndTimeRef.current) return 0;
    return Math.max(0, Math.ceil((timerEndTimeRef.current - Date.now()) / 1000));
  };

  const [remaining, setRemaining] = useState<number>(calculateRemaining);

  useEffect(() => {
    const update = () => {
      setRemaining(calculateRemaining());
    };
    update();
    const interval = setInterval(update, 500);
    window.addEventListener('app:timer-updated', update);
    return () => {
      clearInterval(interval);
      window.removeEventListener('app:timer-updated', update);
    };
  }, [timerEndTimeRef]);

  if (!timerEndTimeRef.current || remaining <= 0) return null;
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <div className="px-3 py-1.5 rounded-full bg-zinc-200/80 dark:bg-white/10 border border-zinc-300 dark:border-white/10 text-xs font-mono font-medium text-zinc-950 dark:text-white flex items-center gap-1.5">
      <svg className="w-3.5 h-3.5 animate-spin text-emerald-500 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" strokeWidth="3" className="opacity-25" />
        <path strokeLinecap="round" strokeWidth="3" d="M12 2a10 10 0 0110 10" />
      </svg>
      {mins}:{secs.toString().padStart(2, '0')}
    </div>
  );
};

const getRirBadgeStyle = (rirVal: string | undefined, hasLoggedRir: boolean) => {
  if (!hasLoggedRir || !rirVal) {
    return 'bg-zinc-100/70 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.06] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-white/25';
  }
  switch (rirVal.trim()) {
    case '0':
      return 'bg-red-500/15 border-red-500/45 text-red-700 dark:text-red-300';
    case '1':
      return 'bg-orange-500/15 border-orange-500/45 text-orange-700 dark:text-orange-300';
    case '2':
      return 'bg-amber-400/15 border-amber-400/50 text-amber-700 dark:text-amber-300';
    case '3':
      return 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300';
    case '4':
      return 'bg-sky-500/15 border-sky-500/45 text-sky-700 dark:text-sky-300';
    default:
      return 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300';
  }
};

interface SetMetricStepperProps {
  value: string;
  placeholder?: string;
  step: number;
  inputMode?: 'numeric' | 'decimal';
  onChange: (val: string) => void;
  ariaLabel: string;
}

const SetMetricStepper: React.FC<SetMetricStepperProps> = ({
  value,
  placeholder = '0',
  step,
  inputMode = 'decimal',
  onChange,
  ariaLabel
}) => {
  const handleStep = (delta: number) => {
    const raw = value !== '' ? value : placeholder;
    const parsed = parseFloat(String(raw).replace(',', '.'));
    const base = Number.isFinite(parsed) ? parsed : 0;
    const next = Math.max(0, Math.round((base + delta) * 100) / 100);
    onChange(String(next));
  };

  return (
    <div className="flex items-center w-full bg-zinc-50 dark:bg-black/45 border border-zinc-300 dark:border-white/[0.06] rounded-[8px] overflow-hidden focus-within:ring-1 focus-within:ring-zinc-400 dark:focus-within:ring-white/40">
      <button
        type="button"
        onClick={() => handleStep(-step)}
        aria-label={`Restar ${step} a ${ariaLabel}`}
        className="w-5 sm:w-7 h-8 sm:h-9 shrink-0 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white active:bg-zinc-200 dark:active:bg-white/10 text-xs sm:text-sm font-medium transition-colors select-none"
      >
        −
      </button>
      <input
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-w-0 flex-1 w-full bg-transparent py-1 sm:py-1.5 px-0 text-center font-bold text-[13px] sm:text-sm tabular-nums text-zinc-950 dark:text-white focus:outline-none font-mono"
      />
      <button
        type="button"
        onClick={() => handleStep(step)}
        aria-label={`Sumar ${step} a ${ariaLabel}`}
        className="w-5 sm:w-7 h-8 sm:h-9 shrink-0 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white active:bg-zinc-200 dark:active:bg-white/10 text-xs sm:text-sm font-medium transition-colors select-none"
      >
        +
      </button>
    </div>
  );
};

const ClientView: React.FC<ClientViewProps> = ({ routine: initialRoutine, library, isDarkMode, toggleTheme }) => {
  const libraryMap = useMemo(() => new Map(library.map(ex => [ex.id, ex])), [library]);
  const routine = {
    ...initialRoutine,
    enabledMetrics: initialRoutine.enabledMetrics || { reps: true, kg: true, rir: true, rmPercentage: false, rest: true, tempo: false }
  };

  // Safe load of saved progress (supports both clientProgress and legacy clientState)
  const getSavedData = () => {
    const saved = localStorage.getItem(`routine_progress_${routine.id}`);
    let localData = null;
    if (saved) {
      try {
        localData = JSON.parse(saved);
      } catch (e) {
        console.error('Error parsing saved progress:', e);
      }
    }
    const remoteData = routine.clientProgress || (routine as any).clientState || null;
    let normalizedRemote: any = null;
    if (remoteData) {
      const completedSets = remoteData.completedSets || (typeof remoteData === 'object' && !remoteData.completedSets ? remoteData : {});
      normalizedRemote = {
        completedSets: completedSets || {},
        clientWeights: remoteData.clientWeights || {},
        clientReps: remoteData.clientReps || {},
        clientRir: remoteData.clientRir || {},
        clientCardioMinutes: remoteData.clientCardioMinutes || {},
        clientCardioIntensity: remoteData.clientCardioIntensity || {},
        feelings: remoteData.feelings || {},
        activeWeekId: remoteData.activeWeekId || null,
        activeWorkoutId: remoteData.activeWorkoutId || null,
        activeExerciseId: remoteData.activeExerciseId || null,
        activeViewMode: remoteData.activeViewMode || null,
        language: remoteData.language || 'es',
        weeklySnapshots: remoteData.weeklySnapshots || {},
        exerciseHistory: remoteData.exerciseHistory || {},
        dayOverrides: remoteData.dayOverrides || {},
        exerciseOverrides: remoteData.exerciseOverrides || {},
        lastActiveDate: remoteData.lastActiveDate || null,
        lastWorkoutFinished: remoteData.lastWorkoutFinished ?? false,
        lastWorkoutDate: remoteData.lastWorkoutDate || null
      };
    }

    if (localData && normalizedRemote) {
      return {
        ...normalizedRemote,
        ...localData,
        completedSets: { ...(normalizedRemote.completedSets || {}), ...(localData.completedSets || {}) },
        clientWeights: { ...(normalizedRemote.clientWeights || {}), ...(localData.clientWeights || {}) },
        clientReps: { ...(normalizedRemote.clientReps || {}), ...(localData.clientReps || {}) },
        clientRir: { ...(normalizedRemote.clientRir || {}), ...(localData.clientRir || {}) },
        clientCardioMinutes: { ...(normalizedRemote.clientCardioMinutes || {}), ...(localData.clientCardioMinutes || {}) },
        clientCardioIntensity: { ...(normalizedRemote.clientCardioIntensity || {}), ...(localData.clientCardioIntensity || {}) },
        feelings: { ...(normalizedRemote.feelings || {}), ...(localData.feelings || {}) },
        weeklySnapshots: { ...(normalizedRemote.weeklySnapshots || {}), ...(localData.weeklySnapshots || {}) },
        exerciseHistory: { ...(normalizedRemote.exerciseHistory || {}), ...(localData.exerciseHistory || {}) },
        dayOverrides: { ...(normalizedRemote.dayOverrides || {}), ...(localData.dayOverrides || {}) },
        exerciseOverrides: { ...(normalizedRemote.exerciseOverrides || {}), ...(localData.exerciseOverrides || {}) },
        lastActiveDate: localData.lastActiveDate || normalizedRemote.lastActiveDate || null,
        lastWorkoutFinished: localData.lastWorkoutFinished ?? normalizedRemote.lastWorkoutFinished ?? false,
        lastWorkoutDate: localData.lastWorkoutDate || normalizedRemote.lastWorkoutDate || null
      };
    }
    return localData || normalizedRemote || null;
  };

  const savedData = getSavedData();

  const todayDateStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const savedActiveDate = savedData?.lastActiveDate || null;
  const isDifferentDay = Boolean(savedActiveDate && savedActiveDate !== todayDateStr);
  const wasWorkoutFinished = Boolean(savedData?.lastWorkoutFinished);
  const [lastWorkoutFinished, setLastWorkoutFinished] = useState<boolean>(wasWorkoutFinished);

  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>(savedData?.completedSets || {});
  const [clientWeights, setClientWeights] = useState<Record<string, string>>(savedData?.clientWeights || {});
  const [clientReps, setClientReps] = useState<Record<string, string>>(savedData?.clientReps || {});
  const [clientRir, setClientRir] = useState<Record<string, string>>(savedData?.clientRir || {});
  const [clientCardioMinutes, setClientCardioMinutes] = useState<Record<string, string>>(savedData?.clientCardioMinutes || {});
  const [clientCardioIntensity, setClientCardioIntensity] = useState<Record<string, string>>(savedData?.clientCardioIntensity || {});
  const [feelings, setFeelings] = useState<Record<string, string>>(savedData?.feelings || {});
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('active_timer_end');
      if (saved) {
        const parsed = parseInt(saved, 10);
        return parsed > Date.now();
      }
    } catch {}
    return false;
  });
  const [language, setLanguage] = useState<'es' | 'en' | 'it'>(savedData?.language || 'es');
  const [weeklySnapshots, setWeeklySnapshots] = useState<Record<string, Record<string, number>>>(savedData?.weeklySnapshots || routine.clientProgress?.weeklySnapshots || {});
  const [exerciseHistory, setExerciseHistory] = useState<Record<string, ExerciseHistoryEntry[]>>(() => {
    return savedData?.exerciseHistory || routine.clientProgress?.exerciseHistory || {};
  });
  const [dayOverrides, setDayOverrides] = useState<Record<string, string>>(savedData?.dayOverrides || routine.clientProgress?.dayOverrides || {});

  const [displayMode, setDisplayMode] = useState<'calendar' | 'classic'>(() => {
    try {
      return (localStorage.getItem(`client_display_mode_${routine.id}`) as 'calendar' | 'classic') || 'calendar';
    } catch {
      return 'calendar';
    }
  });

  const toggleDisplayMode = (mode: 'calendar' | 'classic') => {
    setDisplayMode(mode);
    try {
      localStorage.setItem(`client_display_mode_${routine.id}`, mode);
    } catch (e) {
      console.error(e);
    }
  };

  // Sincronización reactiva cuando llegan datos frescos de Supabase
  useEffect(() => {
    const remoteData = routine.clientProgress || (routine as any).clientState;
    if (!remoteData) return;
    const remoteSets = remoteData.completedSets || (typeof remoteData === 'object' && !remoteData.completedSets ? remoteData : {});
    if (remoteSets && Object.keys(remoteSets).length > 0) {
      setCompletedSets(prev => ({
        ...remoteSets,
        ...prev
      }));
    }
    if (remoteData.dayOverrides && Object.keys(remoteData.dayOverrides).length > 0) {
      setDayOverrides(prev => ({ ...remoteData.dayOverrides, ...prev }));
    }
    if (remoteData.clientWeights && Object.keys(remoteData.clientWeights).length > 0) {
      setClientWeights(prev => ({ ...remoteData.clientWeights, ...prev }));
    }
    if (remoteData.clientReps && Object.keys(remoteData.clientReps).length > 0) {
      setClientReps(prev => ({ ...remoteData.clientReps, ...prev }));
    }
    if (remoteData.clientRir && Object.keys(remoteData.clientRir).length > 0) {
      setClientRir(prev => ({ ...remoteData.clientRir, ...prev }));
    }
    if (remoteData.clientCardioMinutes && Object.keys(remoteData.clientCardioMinutes).length > 0) {
      setClientCardioMinutes(prev => ({ ...remoteData.clientCardioMinutes, ...prev }));
    }
    if (remoteData.clientCardioIntensity && Object.keys(remoteData.clientCardioIntensity).length > 0) {
      setClientCardioIntensity(prev => ({ ...remoteData.clientCardioIntensity, ...prev }));
    }
    if (remoteData.feelings && Object.keys(remoteData.feelings).length > 0) {
      setFeelings(prev => ({ ...remoteData.feelings, ...prev }));
    }
    if (remoteData.weeklySnapshots && Object.keys(remoteData.weeklySnapshots).length > 0) {
      setWeeklySnapshots(prev => ({ ...remoteData.weeklySnapshots, ...prev }));
    }
    if (remoteData.exerciseOverrides && Object.keys(remoteData.exerciseOverrides).length > 0) {
      setExerciseOverrides(prev => ({ ...remoteData.exerciseOverrides, ...prev }));
    }
  }, [routine.id, routine.clientProgress]);

  // Tab & View Navigation
  const [activeTab, setActiveTab] = useState<'training' | 'overload'>('training');
  const [playingVideos, setPlayingVideos] = useState<Record<string, boolean>>({});

  // Navigation inside 'training': si cambió el día o se terminó el entrenamiento, arrancar siempre en dashboard
  const [viewMode, setViewMode] = useState<'dashboard' | 'preview' | 'active'>(() => {
    if (isDifferentDay || wasWorkoutFinished) return 'dashboard';
    return (savedData?.activeViewMode as 'dashboard' | 'preview' | 'active') || 'dashboard';
  });

  // Helper para determinar automáticamente la semana correspondiente a la fecha actual según startDate
  const getAutoWeekId = () => {
    if (routine.startDate && routine.weeks && routine.weeks.length > 0) {
      const parts = routine.startDate.split('-').map(Number);
      if (parts.length === 3) {
        const start = new Date(parts[0], parts[1] - 1, parts[2]);
        const day = start.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const startMonday = new Date(start);
        startMonday.setDate(start.getDate() + diffToMonday);
        startMonday.setHours(0, 0, 0, 0);

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        const diffTime = now.getTime() - startMonday.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        const autoWeekIndex = Math.floor(diffDays / 7);

        if (autoWeekIndex >= 0 && autoWeekIndex < routine.weeks.length) {
          return routine.weeks[autoWeekIndex].id;
        } else if (autoWeekIndex >= routine.weeks.length) {
          return routine.weeks[routine.weeks.length - 1].id;
        }
      }
    }
    return savedData?.activeWeekId || routine.weeks[0]?.id || null;
  };

  // Helper para determinar el entrenamiento de hoy según el día de la semana y calendario
  const getTodayWorkoutId = (targetWeekId: string | null): string | null => {
    const week = routine.weeks.find(w => w.id === targetWeekId) || routine.weeks[0];
    if (!week || !week.workouts || week.workouts.length === 0) return null;

    const now = new Date();
    const todayIndex = (now.getDay() + 6) % 7; // 0 = Lunes, 6 = Domingo

    // 1. Revisar overrides para el día de hoy
    const dayKey = `${week.id}_${todayIndex}`;
    const override = (dayOverrides || {})[dayKey] || (savedData?.dayOverrides || {})[dayKey];
    if (override && override !== 'rest') {
      const found = week.workouts.find(w => w.id === override);
      if (found) return found.id;
    }

    // 2. Buscar por dayOfWeek exacto
    const matchingWorkout = week.workouts.find(w => w.dayOfWeek === todayIndex);
    if (matchingWorkout) return matchingWorkout.id;

    // 3. Fallback inteligente por posición en la semana
    const unassigned = week.workouts.filter(w => w.dayOfWeek === undefined);
    if (unassigned.length > 0) {
      let defaultMap: number[] = [0];
      if (unassigned.length === 2) defaultMap = [1, 3];
      else if (unassigned.length === 3) defaultMap = [0, 2, 4];
      else if (unassigned.length === 4) defaultMap = [0, 1, 3, 5];
      else if (unassigned.length >= 5) defaultMap = [0, 1, 2, 3, 4];

      const pos = defaultMap.indexOf(todayIndex);
      if (pos !== -1 && pos < unassigned.length) {
        return unassigned[pos].id;
      }
      return unassigned[0].id;
    }

    return week.workouts[0]?.id || null;
  };

  const autoWeekId = getAutoWeekId();
  const [activeWeekId, setActiveWeekId] = useState<string | null>(autoWeekId);
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(() => {
    if (isDifferentDay || wasWorkoutFinished || !savedData?.activeWorkoutId) {
      return getTodayWorkoutId(autoWeekId);
    }
    return savedData.activeWorkoutId;
  });
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(savedData?.activeExerciseId || null);

  // Find active items
  const currentWeek = routine.weeks.find(w => w.id === activeWeekId);
  const currentWorkout = currentWeek?.workouts.find(wk => wk.id === activeWorkoutId);
  const currentWorkoutIndex = currentWeek?.workouts.findIndex(wk => wk.id === activeWorkoutId) ?? 0;

  const [selectedSupersetTab, setSelectedSupersetTab] = useState<Record<string, string>>({});

  // Agrupación de ejercicios para Modo Activo: agrupa superseries/triseries continuas o por groupId en rondas
  const groupedWorkoutItems = useMemo(() => {
    if (!currentWorkout?.exercises) return [];
    type GroupItem = 
      | { type: 'single'; entry: (typeof currentWorkout.exercises)[0]; originalIndex: number }
      | { type: 'superset'; groupId: string; label: string; members: typeof currentWorkout.exercises; startIndex: number };

    const items: GroupItem[] = [];
    const seenGroupIds = new Set<string>();

    currentWorkout.exercises.forEach((entry, idx) => {
      if (entry.supersetGroupId) {
        if (!seenGroupIds.has(entry.supersetGroupId)) {
          seenGroupIds.add(entry.supersetGroupId);
          const members = currentWorkout.exercises
            .filter(e => e.supersetGroupId === entry.supersetGroupId)
            .sort((a, b) => (a.supersetOrder || 0) - (b.supersetOrder || 0));
          if (members.length >= 2) {
            items.push({
              type: 'superset',
              groupId: entry.supersetGroupId,
              label: entry.supersetLabel || 'A',
              members,
              startIndex: idx
            });
          } else {
            items.push({
              type: 'single',
              entry,
              originalIndex: idx
            });
          }
        }
      } else {
        items.push({
          type: 'single',
          entry,
          originalIndex: idx
        });
      }
    });

    return items;
  }, [currentWorkout?.exercises]);

  // Modals & UI States
  const [showFinishModal, setShowFinishModal] = useState<boolean>(false);
  const [showFeedbackScreen, setShowFeedbackScreen] = useState<boolean>(false);
  const [historyExerciseId, setHistoryExerciseId] = useState<string | null>(null);
  const [rirPickerTarget, setRirPickerTarget] = useState<{
    setKey: string;
    plannedRir: string;
    currentRir: string;
    exerciseName: string;
    onSelectComplete?: () => void;
  } | null>(null);
  const [collapsedExercises, setCollapsedExercises] = useState<Record<string, boolean>>({});
  const [showViewModeModal, setShowViewModeModal] = useState<boolean>(false);
  const [pendingScrollExerciseId, setPendingScrollExerciseId] = useState<string | null>(null);
  const [workoutViewMode, setWorkoutViewMode] = useState<'full' | 'compact'>(() => {
    try {
      const saved = localStorage.getItem('client_workout_view_mode');
      return saved === 'compact' ? 'compact' : 'full';
    } catch {
      return 'full';
    }
  });

  const handleWorkoutViewModeChange = (mode: 'full' | 'compact') => {
    setWorkoutViewMode(mode);
    try {
      localStorage.setItem('client_workout_view_mode', mode);
    } catch {}
  };

  const openWorkoutModePrompt = (workoutId?: string, scrollExerciseId?: string) => {
    if (workoutId) {
      setActiveWorkoutId(workoutId);
    }
    setPendingScrollExerciseId(scrollExerciseId || null);
    setShowViewModeModal(true);
  };

  const confirmWorkoutViewMode = (mode: 'full' | 'compact') => {
    initAudio();
    handleWorkoutViewModeChange(mode);
    setLastWorkoutFinished(false);
    setShowViewModeModal(false);
    setViewMode('active');
    const targetId = pendingScrollExerciseId;
    setPendingScrollExerciseId(null);
    if (targetId) {
      setActiveExerciseId(targetId);
      setTimeout(() => {
        const el = document.getElementById(`exercise-${targetId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } else {
      const firstItem = groupedWorkoutItems[0];
      const firstId = firstItem ? (firstItem.type === 'superset' ? firstItem.members[0].id : firstItem.entry.id) : null;
      if (firstId) setActiveExerciseId(firstId);
    }
  };

  // Wake Lock: mantener la pantalla encendida mientras el usuario entrena
  const wakeLockRef = useRef<any>(null);
  useEffect(() => {
    let cancelled = false;

    const requestWakeLock = async () => {
      if (viewMode !== 'active' || document.visibilityState !== 'visible') return;
      if (!('wakeLock' in navigator) || wakeLockRef.current) return;
      try {
        const sentinel = await (navigator as any).wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener?.('release', () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
        });
      } catch {
        // Silencioso si el navegador bloquea Wake Lock (p. ej. batería baja)
      }
    };

    const releaseWakeLock = () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };

    if (viewMode === 'active') {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && viewMode === 'active') {
        requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
    };
  }, [viewMode]);
  
  // Ejercicios sustitutos / alternativas seleccionadas por el alumno (persistente para este ejercicio/entrenamiento)
  const [exerciseOverrides, setExerciseOverrides] = useState<Record<string, string>>(() => {
    try {
      const fromSaved = savedData?.exerciseOverrides;
      const rawLocal = localStorage.getItem(`routine_overrides_${routine.id}`);
      const rawSession = sessionStorage.getItem(`routine_overrides_${routine.id}`);
      const parsedLocal = rawLocal ? JSON.parse(rawLocal) : {};
      const parsedSession = rawSession ? JSON.parse(rawSession) : {};
      return {
        ...(parsedLocal || {}),
        ...(parsedSession || {}),
        ...(fromSaved || {})
      };
    } catch {
      return {};
    }
  });

  const clearExerciseOverrides = () => {
    setExerciseOverrides({});
    try {
      sessionStorage.removeItem(`routine_overrides_${routine.id}`);
      localStorage.removeItem(`routine_overrides_${routine.id}`);
    } catch (e) {
      console.error('Error clearing overrides:', e);
    }
  };

  const [altModalExerciseEntry, setAltModalExerciseEntry] = useState<{
    entryId: string;
    originalExercise: Exercise;
    currentExercise: Exercise;
    alternatives: Exercise[];
  } | null>(null);

  const handleChooseAlternative = (entryId: string, alternativeId: string | null) => {
    setExerciseOverrides(prev => {
      const updated = { ...prev };
      if (!alternativeId) {
        delete updated[entryId];
      } else {
        updated[entryId] = alternativeId;
      }
      try {
        localStorage.setItem(`routine_overrides_${routine.id}`, JSON.stringify(updated));
        sessionStorage.setItem(`routine_overrides_${routine.id}`, JSON.stringify(updated));
      } catch (e) {
        console.error('Error saving overrides:', e);
      }
      return updated;
    });
    setAltModalExerciseEntry(null);
    isDirtyRef.current = true;
    setSyncStatus('syncing');
  };

  const [rating, setRating] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState<string>('');
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'error' | null>(null);

  const isDirtyRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerEndTimeRef = useRef<number | null>(null);

  // Translations
  const t = (key: string) => {
    const translations: Record<string, Record<string, string>> = {
      es: {
        training: 'Entrenamiento',
        overload: 'Sobrecarga Progresiva',
        weeks: 'Semanas',
        week: 'Semana',
        workouts: 'Días',
        day: 'Día',
        completed: 'Completado',
        startWorkout: 'Iniciar Entrenamiento',
        keepTraining: 'Seguir Entrenando',
        finishAnyway: 'Terminar de Todos Modos',
        finishWorkout: 'Terminar',
        finishTitle: '¿Terminar este entrenamiento?',
        finishDesc: 'Aún te quedan series por registrar. Si terminás ahora, se guardará todo lo que hiciste hoy.',
        viewHistory: 'Historial',
        exercisesCount: 'ejercicios',
        totalSets: 'SERIES TOTALES',
        tip: 'Tips del Coach',
        addNote: 'Añadir nota para este ejercicio...',
        set: 'SERIE',
        reps: 'REPS',
        kg: 'KG',
        rir: 'RIR',
        rm: '% RM',
        tempo: 'TEMPO',
        rest: 'DESCANSO',
        ok: 'OK',
        pause: 'Descanso',
        dayCompleted: '¡Entrenamiento Terminado!',
        howWasWorkout: '¿Cómo sentiste el entrenamiento de hoy?',
        comments: 'Comentarios para tu coach',
        sendSummary: 'Enviar Resumen',
        keepEditing: 'Volver a la rutina',
        closeSession: 'Cerrar Sesión',
        feedbackSent: '¡Feedback Enviado con Éxito!',
        feedbackDesc: 'Tu coach recibirá tu reporte detallado. ¡Gran trabajo hoy!',
        loading: 'Guardando...',
        syncing: 'Sincronizando...',
        synced: 'Guardado en la nube',
        syncError: 'Error al sincronizar',
        warmup: 'Calentamiento',
        warmupBadge: 'Calentamiento',
        workingBadge: 'Efectivas',
        noWorkouts: 'No hay días cargados en esta semana.',
        coachMode: 'Coach Mode',
        setsLogged: 'series registradas',
        of: 'de',
        back: 'Volver',
        exercisesTapToTrain: 'Ejercicios (toca para entrenar)',
        exercisePrefix: 'EJERCICIO',
        busyMachine: '¿Máquina ocupada?',
        busyShort: '¿Ocupada?',
        substituteActive: 'Sustituto activo',
        substitute: 'Sustituto',
        replaces: 'Reemplaza a',
        changeAlt: 'Cambiar alt',
        busyModalTitle: '¿Máquina o banco ocupado?',
        busyModalSubtitle: 'Mismo patrón, ángulo y enfoque muscular aprobado por tu coach.',
        originalPlannedExercise: 'Ejercicio planificado originalmente',
        restoreOriginal: 'Restablecer original',
        noAlternatives: 'No hay sustitutos configurados para este ejercicio.',
        inUse: 'En uso',
        useThis: 'Usar este',
        forClient: 'Para',
        noExercises: 'Sin ejercicios',
        series: 'series',
        watchVideo: 'Ver video instructivo',
        coachTipTitle: 'Tip del coach:',
        noRecord: 'Sin registro',
        ratingRequired: 'Por favor selecciona una puntuación con las estrellas.',
        lastSession: 'Último peso',
        bestRecord: 'Récord personal',
        chooseViewModeTitle: '¿Cómo querés entrenar?',
        chooseViewModeSubtitle: 'Elegí el formato de vista para esta sesión.',
        viewModeFull: 'Vista Completa',
        viewModeFullDesc: 'Con videos, tips del coach, historial y notas.',
        viewModeCompact: 'Vista Compacta',
        viewModeCompactDesc: 'Acceso rápido por ejercicio, videos y series directo al grano.',
        cancel: 'Cancelar',
        coachTarget: 'Objetivo del coach:',
        rir0Label: 'Al fallo',
        rir0Desc: 'Nada en recámara, no salía una más',
        rir1Label: 'Muy duro',
        rir1Desc: 'Quedaba 1 rep en recámara',
        rir2Label: 'Duro',
        rir2Desc: 'Quedaban 2 reps en recámara',
        rir3Label: 'Controlado',
        rir3Desc: 'Quedaban 3 reps en recámara',
        rir4Label: 'Liviano',
        rir4Desc: '4 o más reps en recámara',
        restoreTarget: 'Restaurar objetivo',
        tapToLogRir: 'Tocar para registrar RIR real',
        superset: 'Superserie',
        triset: 'Tri-serie',
        circuit: 'Circuito',
        transition: 'Transición',
        roundRest: 'Ronda',
        roundLabel: 'Ronda',
        roundComplete: 'Completa',
        circuitExercises: 'Ejercicios del circuito',
        tapForTips: 'Toca para ver tips',
        warmupEntry: 'Entrada en calor',
        beforeRounds: 'Antes de iniciar rondas',
        approxSingular: 'aproximación',
        approxPlural: 'aproximaciones',
        endOfRound: 'Fin de ronda',
        addNoteFor: 'Añadir nota para',
        thisExercise: 'este ejercicio',
        cardioTime: 'TIEMPO (MIN)',
        cardioIntensity: 'INTENSIDAD',
        intensityLow: 'Baja (Z1)',
        intensityMod: 'Moderada (Z2)',
        intensityHigh: 'Alta (Z4)',
        repsAria: 'repeticiones',
        kgAria: 'kilos'
      },
      en: {
        training: 'Training',
        overload: 'Progressive Overload',
        weeks: 'Weeks',
        week: 'Week',
        workouts: 'Workouts',
        day: 'Day',
        completed: 'Completed',
        startWorkout: 'Start Workout',
        keepTraining: 'Keep Training',
        finishAnyway: 'Finish Anyway',
        finishWorkout: 'Finish',
        finishTitle: 'Finish this workout?',
        finishDesc: "You've still got sets to go. Finishing ends the workout and saves what you've logged so far.",
        viewHistory: 'History',
        exercisesCount: 'exercises',
        totalSets: 'TOTAL SETS',
        tip: "Coach's Tip",
        addNote: 'Add a note for this exercise...',
        set: 'SET',
        reps: 'REPS',
        kg: 'KG',
        rir: 'RIR',
        rm: '% RM',
        tempo: 'TEMPO',
        rest: 'REST',
        ok: 'OK',
        pause: 'Rest',
        dayCompleted: 'Workout Completed!',
        howWasWorkout: 'How was your workout today?',
        comments: 'Comments for your coach',
        sendSummary: 'Send Summary',
        keepEditing: 'Back to routine',
        closeSession: 'Close Session',
        feedbackSent: 'Feedback Sent!',
        feedbackDesc: 'Your coach will receive your progress report. Great job today!',
        loading: 'Saving...',
        syncing: 'Syncing...',
        synced: 'Saved to cloud',
        syncError: 'Error syncing',
        warmup: 'Warmup',
        warmupBadge: 'Warmup',
        workingBadge: 'Working',
        noWorkouts: 'No workouts in this week.',
        coachMode: 'Coach Mode',
        setsLogged: 'sets logged',
        of: 'of',
        back: 'Back',
        exercisesTapToTrain: 'Exercises (tap to train)',
        exercisePrefix: 'EXERCISE',
        busyMachine: 'Machine busy?',
        busyShort: 'Busy?',
        substituteActive: 'Substitute active',
        substitute: 'Substitute',
        replaces: 'Replaces',
        changeAlt: 'Change alt',
        busyModalTitle: 'Machine or bench busy?',
        busyModalSubtitle: 'Same pattern, angle and muscle focus approved by your coach.',
        originalPlannedExercise: 'Originally planned exercise',
        restoreOriginal: 'Reset to original',
        noAlternatives: 'No substitutes configured for this exercise.',
        inUse: 'In use',
        useThis: 'Use this',
        forClient: 'For',
        noExercises: 'No exercises',
        series: 'sets',
        watchVideo: 'Watch instructional video',
        coachTipTitle: "Coach's tip:",
        noRecord: 'No logs yet',
        ratingRequired: 'Please select a rating with the stars.',
        lastSession: 'Last weight',
        bestRecord: 'Personal best',
        chooseViewModeTitle: 'How do you want to train?',
        chooseViewModeSubtitle: 'Choose the layout for this workout.',
        viewModeFull: 'Full View',
        viewModeFullDesc: 'Includes videos, coach tips, history and notes.',
        viewModeCompact: 'Compact View',
        viewModeCompactDesc: 'Quick exercise jump bar, videos and sets.',
        cancel: 'Cancel',
        coachTarget: "Coach's target:",
        rir0Label: 'To failure',
        rir0Desc: 'Nothing left in the tank',
        rir1Label: 'Very hard',
        rir1Desc: '1 rep left in reserve',
        rir2Label: 'Hard',
        rir2Desc: '2 reps left in reserve',
        rir3Label: 'Controlled',
        rir3Desc: '3 reps left in reserve',
        rir4Label: 'Light',
        rir4Desc: '4 or more reps left in reserve',
        restoreTarget: 'Restore target',
        tapToLogRir: 'Tap to log actual RIR',
        superset: 'Superset',
        triset: 'Tri-set',
        circuit: 'Circuit',
        transition: 'Transition',
        roundRest: 'Round',
        roundLabel: 'Round',
        roundComplete: 'Complete',
        circuitExercises: 'Circuit exercises',
        tapForTips: 'Tap to view tips',
        warmupEntry: 'Warm-up',
        beforeRounds: 'Before starting rounds',
        approxSingular: 'warm-up set',
        approxPlural: 'warm-up sets',
        endOfRound: 'End of round',
        addNoteFor: 'Add note for',
        thisExercise: 'this exercise',
        cardioTime: 'TIME (MIN)',
        cardioIntensity: 'INTENSITY',
        intensityLow: 'Low (Z1)',
        intensityMod: 'Moderate (Z2)',
        intensityHigh: 'High (Z4)',
        repsAria: 'reps',
        kgAria: 'kg'
      },
      it: {
        training: 'Allenamento',
        overload: 'Sovraccarico Progressivo',
        weeks: 'Settimane',
        week: 'Settimana',
        workouts: 'Allenamenti',
        day: 'Giorno',
        completed: 'Completato',
        startWorkout: 'Inizia Allenamento',
        keepTraining: 'Continua ad allenarti',
        finishAnyway: 'Termina comunque',
        finishWorkout: 'Termina',
        finishTitle: 'Terminare questo allenamento?',
        finishDesc: 'Hai ancora serie da completare. Terminare adesso salverà tutto quanto registrato.',
        viewHistory: 'Cronologia',
        exercisesCount: 'esercizi',
        totalSets: 'SERIE TOTALI',
        tip: 'Consigli del Coach',
        addNote: 'Aggiungi una nota...',
        set: 'SERIE',
        reps: 'RIPS',
        kg: 'KG',
        rir: 'RIR',
        rm: '% RM',
        tempo: 'TEMPO',
        rest: 'REC',
        ok: 'OK',
        pause: 'Pausa',
        dayCompleted: 'Allenamento Terminato!',
        howWasWorkout: "Com'è andato l'allenamento di oggi?",
        comments: 'Commenti per il tuo coach',
        sendSummary: 'Invia Riepilogo',
        keepEditing: 'Torna alla scheda',
        closeSession: 'Chiudi Sessione',
        feedbackSent: 'Feedback Inviato!',
        feedbackDesc: 'Il tuo coach riceverà il tuo report dettagliato. Ottimo lavoro!',
        loading: 'Salvataggio...',
        syncing: 'Sincronizzazione...',
        synced: 'Salvato nel cloud',
        syncError: 'Errore cloud',
        warmup: 'Riscaldamento',
        warmupBadge: 'Riscaldamento',
        workingBadge: 'Allenanti',
        noWorkouts: 'Nessun allenamento in questa settimana.',
        coachMode: 'Coach Mode',
        setsLogged: 'serie registrate',
        of: 'di',
        back: 'Indietro',
        exercisesTapToTrain: 'Esercizi (tocca per allenarti)',
        exercisePrefix: 'ESERCIZIO',
        busyMachine: 'Attrezzo occupato?',
        busyShort: 'Occupato?',
        substituteActive: 'Sostituto attivo',
        substitute: 'Sostituto',
        replaces: 'Sostituisce',
        changeAlt: 'Cambia alt',
        busyModalTitle: 'Attrezzo o panca occupata?',
        busyModalSubtitle: 'Stesso schema, angolo e focus muscolare approvato dal tuo coach.',
        originalPlannedExercise: 'Esercizio originariamente pianificato',
        restoreOriginal: 'Ripristina originale',
        noAlternatives: 'Nessun sostituto configurato per questo esercizio.',
        inUse: 'In uso',
        useThis: 'Usa questo',
        forClient: 'Per',
        noExercises: 'Senza esercizi',
        series: 'serie',
        watchVideo: 'Guarda video istruttivo',
        coachTipTitle: 'Consiglio del coach:',
        noRecord: 'Nessuna registrazione',
        ratingRequired: 'Seleziona una valutazione con le stelle.',
        lastSession: 'Ultimo peso',
        bestRecord: 'Record personale',
        chooseViewModeTitle: 'Come vuoi allenarti?',
        chooseViewModeSubtitle: 'Scegli il formato di visualizzazione per questa sessione.',
        viewModeFull: 'Vista Completa',
        viewModeFullDesc: 'Con video, consigli del coach, cronologia e note.',
        viewModeCompact: 'Vista Compatta',
        viewModeCompactDesc: 'Accesso rapido per esercizio, video e serie.',
        cancel: 'Annulla',
        coachTarget: 'Obiettivo del coach:',
        rir0Label: 'A cedimento',
        rir0Desc: 'Zero ripetizioni in riserva',
        rir1Label: 'Molto duro',
        rir1Desc: '1 ripetizione in riserva',
        rir2Label: 'Duro',
        rir2Desc: '2 ripetizioni in riserva',
        rir3Label: 'Controllato',
        rir3Desc: '3 ripetizioni in riserva',
        rir4Label: 'Leggero',
        rir4Desc: '4 o più ripetizioni in riserva',
        restoreTarget: 'Ripristina obiettivo',
        tapToLogRir: 'Tocca per registrare il RIR reale',
        superset: 'Superserie',
        triset: 'Tri-serie',
        circuit: 'Circuito',
        transition: 'Transizione',
        roundRest: 'Round',
        roundLabel: 'Round',
        roundComplete: 'Completato',
        circuitExercises: 'Esercizi del circuito',
        tapForTips: 'Tocca per vedere i consigli',
        warmupEntry: 'Riscaldamento',
        beforeRounds: 'Prima di iniziare i round',
        approxSingular: 'avvicinamento',
        approxPlural: 'avvicinamenti',
        endOfRound: 'Fine round',
        addNoteFor: 'Aggiungi nota per',
        thisExercise: 'questo esercizio',
        cardioTime: 'TEMPO (MIN)',
        cardioIntensity: 'INTENSITÀ',
        intensityLow: 'Bassa (Z1)',
        intensityMod: 'Moderata (Z2)',
        intensityHigh: 'Alta (Z4)',
        repsAria: 'ripetizioni',
        kgAria: 'kg'
      }
    };
    return translations[language]?.[key] || translations['es']?.[key] || key;
  };

  // Keep activeWeekId valid
  useEffect(() => {
    if (!activeWeekId || !routine.weeks.some(w => w.id === activeWeekId)) {
      if (routine.weeks.length > 0) {
        setActiveWeekId(routine.weeks[0].id);
      }
    }
  }, [routine.weeks, activeWeekId]);

  // Asegurar que si viewMode es preview o active pero no hay un currentWorkout válido, no quede la pantalla negra
  useEffect(() => {
    if ((viewMode === 'preview' || viewMode === 'active') && !currentWorkout) {
      if (currentWeek?.workouts && currentWeek.workouts.length > 0) {
        setActiveWorkoutId(currentWeek.workouts[0].id);
      } else {
        setViewMode('dashboard');
      }
    }
  }, [viewMode, currentWorkout, currentWeek]);

  // Genera un audio WAV con campana nítida (ducking compatible con Spotify en OS móviles)
  const getAlarmAudioUrl = () => {
    try {
      if (typeof window === 'undefined') return null;
      if ((window as any).__cachedAlarmUrl) return (window as any).__cachedAlarmUrl;
      const sampleRate = 44100;
      const duration = 1.8;
      const numSamples = Math.floor(sampleRate * duration);
      const buffer = new ArrayBuffer(44 + numSamples * 2);
      const view = new DataView(buffer);

      const writeString = (offset: number, str: string) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
      };
      writeString(0, 'RIFF');
      view.setUint32(4, 36 + numSamples * 2, true);
      writeString(8, 'WAVE');
      writeString(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeString(36, 'data');
      view.setUint32(40, numSamples * 2, true);

      // Tres campanas deportivas marcadas (A5 880Hz, C#6 1108Hz, E6 1318Hz)
      const notes = [
        { start: 0.0, freq: 880, dur: 0.35 },
        { start: 0.25, freq: 1108, dur: 0.35 },
        { start: 0.5, freq: 1318.5, dur: 1.1 }
      ];

      for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate;
        let sample = 0;
        for (const note of notes) {
          if (t >= note.start && t < note.start + note.dur) {
            const noteT = t - note.start;
            const env = Math.exp(-noteT * 5.0);
            const wave = Math.sin(2 * Math.PI * note.freq * noteT) * 0.7 +
                         Math.sin(2 * Math.PI * (note.freq * 2) * noteT) * 0.3;
            sample += wave * env;
          }
        }
        sample = Math.max(-1, Math.min(1, sample * 0.95));
        view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
      }

      const blob = new Blob([buffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      (window as any).__cachedAlarmUrl = url;
      return url;
    } catch (e) {
      console.warn('WAV alarm gen error:', e);
      return null;
    }
  };

  // Audio initialization for countdown and timer alert
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    // Precargar audio url para tenerlo listo
    getAlarmAudioUrl();
  };

  const playAlarm = () => {
    try {
      // 1. Audio element HTML5 (solicita canal de media al OS para ducking de Spotify)
      const audioUrl = getAlarmAudioUrl();
      if (audioUrl) {
        const audio = new Audio(audioUrl);
        audio.volume = 1.0;
        audio.play().catch(e => console.log('Audio element play note:', e));
      }

      // 2. Web Audio Oscillator para redundancia
      initAudio();
      const ctx = audioContextRef.current;
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        const now = ctx.currentTime;
        const playNote = (freq: number, startTime: number, duration: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, startTime);
          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.8, startTime + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startTime);
          osc.stop(startTime + duration);
        };

        playNote(880, now, 0.25);
        playNote(1108, now + 0.25, 0.25);
        playNote(1318.5, now + 0.5, 0.9);
      }

      // 3. Vibración fuerte en dispositivos móviles
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([400, 200, 400, 200, 600]);
      }
    } catch (e) {
      console.error('Audio playback error:', e);
    }
  };

  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    try {
      workerRef.current = new Worker(new URL('../timer.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current.onmessage = (e) => {
        const { action } = e.data;
        if (action === 'COMPLETE') {
          stopTimer();
          playAlarm();
        }
      };
    } catch (e) {
      console.error('Timer worker error:', e);
    }
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  // Registro rápido del último peso/reps ingresado por cada libraryExerciseId (para autocompletar al cambiar de ejercicio o en sesiones futuras)
  const [exerciseLastLogs, setExerciseLastLogs] = useState<
    Record<string, { lastWeight?: string; lastReps?: string; weightsByIdx?: Record<number, string>; repsByIdx?: Record<number, string> }>
  >(() => {
    try {
      const raw = localStorage.getItem(`exercise_last_logs_${routine.id}`);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });

  const quickLogSaveTimerRef = useRef<number | null>(null);
  const recordExerciseLog = (
    libraryExerciseId: string | undefined,
    setIndex: number | undefined,
    weightVal?: string,
    repsVal?: string
  ) => {
    if (!libraryExerciseId) return;
    if ((weightVal === undefined || weightVal === '') && (repsVal === undefined || repsVal === '')) return;
    setExerciseLastLogs(prev => {
      const current = prev[libraryExerciseId] || {};
      const nextEntry = {
        ...current,
        ...(weightVal !== undefined && weightVal !== '' ? { lastWeight: weightVal } : {}),
        ...(repsVal !== undefined && repsVal !== '' ? { lastReps: repsVal } : {}),
        weightsByIdx: {
          ...(current.weightsByIdx || {}),
          ...(weightVal !== undefined && weightVal !== '' && setIndex !== undefined ? { [setIndex]: weightVal } : {})
        },
        repsByIdx: {
          ...(current.repsByIdx || {}),
          ...(repsVal !== undefined && repsVal !== '' && setIndex !== undefined ? { [setIndex]: repsVal } : {})
        }
      };
      const updated = { ...prev, [libraryExerciseId]: nextEntry };
      if (quickLogSaveTimerRef.current) window.clearTimeout(quickLogSaveTimerRef.current);
      quickLogSaveTimerRef.current = window.setTimeout(() => {
        try {
          localStorage.setItem(`exercise_last_logs_${routine.id}`, JSON.stringify(updated));
        } catch {}
      }, 300);
      return updated;
    });
  };

  // Helper para autocompletar pesos y reps previos o históricos (incluye sustitutos/alternativas)
  const getAutoFilledWeightAndReps = (
    setKey: string,
    set: any,
    libraryExerciseId?: string,
    isReplaced = false,
    setIndex = 0
  ) => {
    const rawW = clientWeights[setKey] !== undefined
      ? clientWeights[setKey]
      : (!isReplaced ? clientWeights[set.id] : undefined);

    const rawR = clientReps[setKey] !== undefined
      ? clientReps[setKey]
      : (!isReplaced ? clientReps[set.id] : undefined);

    const hasExplicitW = rawW !== undefined;
    const hasExplicitR = rawR !== undefined;

    if (hasExplicitW && hasExplicitR) {
      return {
        weight: rawW,
        reps: rawR
      };
    }

    let autoW = isReplaced ? '' : (set.kg || '');
    let autoR = set.reps || '';

    if (libraryExerciseId) {
      // 1. Buscar en el registro rápido local del ejercicio (cubre cambios de ejercicio incluso antes de finalizar la sesión)
      const quickLog = exerciseLastLogs[libraryExerciseId];
      const quickW = quickLog?.weightsByIdx?.[setIndex];
      const quickR = quickLog?.repsByIdx?.[setIndex];

      // 2. Buscar en el historial consolidado por ejercicio
      const historyList = exerciseHistory[libraryExerciseId];
      const lastHistory = historyList && historyList.length > 0 ? historyList[historyList.length - 1] : null;

      // 3. Buscar en cualquier semana/día de la rutina (incluyendo ejercicios donde se eligió como sustituto)
      let fallbackW = '';
      let fallbackR = '';
      if ((!hasExplicitW && !quickW && !lastHistory?.maxKg) || (!hasExplicitR && !quickR && !lastHistory?.reps)) {
        for (const w of routine.weeks) {
          for (const wk of w.workouts) {
            for (const exEntry of wk.exercises) {
              const effectiveExId = exerciseOverrides[exEntry.id] || exEntry.libraryExerciseId;
              const matchesDirect = exEntry.libraryExerciseId === libraryExerciseId && !exerciseOverrides[exEntry.id];
              const matchesOverride = effectiveExId === libraryExerciseId;
              if (matchesDirect || matchesOverride) {
                exEntry.sets.forEach((s, idx) => {
                  const altKey = `${s.id}_${libraryExerciseId}`;
                  const sKey = `${w.id}_${wk.id}_${exEntry.id}_${s.id}`;
                  const wL = clientWeights[altKey] || (!matchesOverride || matchesDirect ? (clientWeights[sKey] ?? clientWeights[s.id]) : '');
                  const rL = clientReps[altKey] || (!matchesOverride || matchesDirect ? (clientReps[sKey] ?? clientReps[s.id]) : '');
                  if (idx === setIndex && (wL || rL)) {
                    fallbackW = wL || fallbackW;
                    fallbackR = rL || fallbackR;
                  }
                });
              }
            }
          }
        }
      }

      if (!hasExplicitW) {
        if (quickW) {
          autoW = quickW;
        } else if (lastHistory?.maxKg) {
          autoW = String(lastHistory.maxKg);
        } else if (fallbackW) {
          autoW = fallbackW;
        }
      }

      if (!hasExplicitR) {
        if (quickR) {
          autoR = quickR;
        } else if (lastHistory?.reps) {
          autoR = String(lastHistory.reps);
        } else if (fallbackR) {
          autoR = fallbackR;
        }
      }
    }

    return {
      weight: hasExplicitW ? rawW : autoW,
      reps: hasExplicitR ? rawR : autoR
    };
  };

  // Funciones de control del cronómetro con reloj real
  const startTimer = (seconds: number) => {
    initAudio();
    if ('Notification' in window && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch (e) {}
    }
    const endTime = Date.now() + seconds * 1000;
    timerEndTimeRef.current = endTime;
    localStorage.setItem('active_timer_end', String(endTime));
    setIsTimerRunning(true);
    workerRef.current?.postMessage({ action: 'START', payload: seconds });
    window.dispatchEvent(new CustomEvent('app:timer-updated'));
  };

  const addTimerSeconds = (secondsToAdd: number) => {
    const base = timerEndTimeRef.current && timerEndTimeRef.current > Date.now()
      ? timerEndTimeRef.current
      : Date.now();
    const newEndTime = base + secondsToAdd * 1000;
    const remainingSec = Math.ceil((newEndTime - Date.now()) / 1000);
    if (remainingSec <= 0) {
      stopTimer();
      return;
    }
    timerEndTimeRef.current = newEndTime;
    localStorage.setItem('active_timer_end', String(newEndTime));
    workerRef.current?.postMessage({ action: 'START', payload: remainingSec });
    window.dispatchEvent(new CustomEvent('app:timer-updated'));
  };

  const stopTimer = () => {
    timerEndTimeRef.current = null;
    localStorage.removeItem('active_timer_end');
    setIsTimerRunning(false);
    workerRef.current?.postMessage({ action: 'STOP' });
    window.dispatchEvent(new CustomEvent('app:timer-updated'));
  };

  // Save progress helper (local + Supabase)
  const saveProgress = async (syncToCloud = false) => {
    let newSnapshots = weeklySnapshots;
    let newExerciseHistory = { ...exerciseHistory };

    // Solo recalcular snapshots pesados cuando sincroniza a la nube (debounced), evitando congelar el hilo táctil
    if (syncToCloud) {
      const parseRepsScore = (repsStr?: string): number => {
        if (!repsStr) return 0;
        const matches = String(repsStr).match(/\d+(?:[.,]\d+)?/g);
        if (!matches || matches.length === 0) return 0;
        return Math.max(...matches.map(m => parseFloat(m.replace(',', '.')) || 0));
      };

      const getCanonicalWeekKey = (name?: string): string => {
        const trimmed = (name || '').trim();
        const m = trimmed.match(/^(?:semana|week|settimana)\s*(\d+)/i);
        return m ? `week_num_${m[1]}` : trimmed.toLowerCase();
      };

      const isBetterSet = (kgA: number, repsA: string, kgB: number, repsB?: string): boolean => {
        if (kgA > kgB) return true;
        if (kgA < kgB) return false;
        return parseRepsScore(repsA) > parseRepsScore(repsB);
      };

      const currentWeekSnapshot: Record<string, number> = {};
      const weekBestPerExercise: Record<string, {
        maxKg: number;
        reps: string;
        workoutName: string;
        fromActiveWorkout: boolean;
      }> = {};

      const week = routine.weeks.find(w => w.id === activeWeekId);
      if (week) {
        week.workouts.forEach(workout => {
          workout.exercises.forEach(entry => {
            const effectiveExId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
            const isReplaced = effectiveExId !== entry.libraryExerciseId;
            entry.sets.forEach(set => {
              const setKey = isReplaced ? `${set.id}_${effectiveExId}` : set.id;
              const completed = completedSets[setKey] !== undefined ? completedSets[setKey] : completedSets[set.id];
              if (completed) {
                const weightVal = clientWeights[setKey] !== undefined ? clientWeights[setKey] : clientWeights[set.id];
                const repsVal = clientReps[setKey] !== undefined ? clientReps[setKey] : (clientReps[set.id] !== undefined ? clientReps[set.id] : set.reps);
                const kg = parseFloat(String(weightVal !== undefined ? weightVal : (isReplaced ? '' : set.kg)).replace(',', '.'));
                const repsStr = String(repsVal || set.reps || '');
                if (!isNaN(kg)) {
                  const prevBest = weekBestPerExercise[effectiveExId];
                  if (!prevBest || isBetterSet(kg, repsStr, prevBest.maxKg, prevBest.reps)) {
                    weekBestPerExercise[effectiveExId] = {
                      maxKg: kg,
                      reps: repsStr,
                      workoutName: workout.name || 'Día',
                      fromActiveWorkout: workout.id === activeWorkoutId
                    };
                  } else if (
                    kg === prevBest.maxKg &&
                    parseRepsScore(repsStr) === parseRepsScore(prevBest.reps) &&
                    workout.id === activeWorkoutId
                  ) {
                    prevBest.fromActiveWorkout = true;
                  }
                }
              }
            });
          });
        });

        const currentWeekKey = getCanonicalWeekKey(week.name || 'Semana');

        Object.entries(weekBestPerExercise).forEach(([effectiveExId, best]) => {
          currentWeekSnapshot[effectiveExId] = best.maxKg;

          if (best.maxKg > 0) {
            const rawLogs = newExerciseHistory[effectiveExId] ? [...newExerciseHistory[effectiveExId]] : [];

            // Consolidar registros previos de la misma semana en uno solo (el mejor)
            let existingWeekBest: ExerciseHistoryEntry | null = null;
            const otherWeeksLogs: ExerciseHistoryEntry[] = [];

            rawLogs.forEach(log => {
              if (log.weekName && getCanonicalWeekKey(log.weekName) === currentWeekKey) {
                if (!existingWeekBest || isBetterSet(log.maxKg, log.reps || '', existingWeekBest.maxKg, existingWeekBest.reps)) {
                  existingWeekBest = log;
                }
              } else {
                otherWeeksLogs.push(log);
              }
            });

            let finalWeekEntry: ExerciseHistoryEntry;
            if (!existingWeekBest) {
              finalWeekEntry = {
                date: todayDateStr,
                maxKg: best.maxKg,
                reps: best.reps,
                weekName: week.name || 'Semana',
                workoutName: best.workoutName
              };
            } else if (isBetterSet(best.maxKg, best.reps, existingWeekBest.maxKg, existingWeekBest.reps)) {
              finalWeekEntry = {
                date: best.fromActiveWorkout ? todayDateStr : existingWeekBest.date,
                maxKg: best.maxKg,
                reps: best.reps,
                weekName: week.name || 'Semana',
                workoutName: best.workoutName
              };
            } else {
              // Mantener la mejor marca y fecha ya guardada de esta semana
              finalWeekEntry = existingWeekBest;
            }

            const mergedLogs = [...otherWeeksLogs, finalWeekEntry];
            mergedLogs.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
            newExerciseHistory[effectiveExId] = mergedLogs;
          }
        });
      }

      newSnapshots = {
        ...weeklySnapshots,
        ...(activeWeekId && Object.keys(currentWeekSnapshot).length > 0 ? { [activeWeekId]: currentWeekSnapshot } : {})
      };

      if (activeWeekId && Object.keys(currentWeekSnapshot).length > 0) {
        setWeeklySnapshots(newSnapshots);
        setExerciseHistory(newExerciseHistory);
      }
    }

    const progressData = {
      completedSets,
      clientWeights,
      clientReps,
      clientRir,
      clientCardioMinutes,
      clientCardioIntensity,
      feelings,
      activeWeekId,
      activeWorkoutId,
      activeExerciseId,
      activeViewMode: viewMode,
      language,
      weeklySnapshots: newSnapshots,
      exerciseHistory: newExerciseHistory,
      dayOverrides,
      exerciseOverrides,
      lastActiveDate: todayDateStr,
      lastWorkoutFinished,
      lastWorkoutDate: lastWorkoutFinished ? todayDateStr : (savedData?.lastWorkoutDate || null)
    };

    try {
      localStorage.setItem(`routine_progress_${routine.id}`, JSON.stringify(progressData));
      // Sincronizar el caché pesado completo solo en segundo plano (debounced)
      if (syncToCloud) {
        const fullCacheKey = `full_routine_cache_${routine.id}`;
        const cached = localStorage.getItem(fullCacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          parsed.clientProgress = progressData;
          localStorage.setItem(fullCacheKey, JSON.stringify(parsed));
        }
      }
    } catch (e) {
      console.error('Local progress storage error:', e);
    }

    if (syncToCloud) {
      try {
        const { error } = await supabase
          .from('routines')
          .update({ data: { ...routine, clientProgress: progressData } })
          .eq('id', routine.id);

        if (error) {
          console.warn('Supabase update returned error, attempting upsert fallback:', error);
          const { error: upsertErr } = await supabase
            .from('routines')
            .upsert({
              id: routine.id,
              name: routine.name,
              client_name: routine.clientName,
              data: { ...routine, clientProgress: progressData }
            });
          if (upsertErr) {
            console.error('Supabase upsert failed:', upsertErr);
            setSyncStatus('error');
            return;
          }
        }
        setSyncStatus('synced');
      } catch (err) {
        console.error('Error synchronizing progress to Supabase:', err);
        setSyncStatus('error');
      }
    }
  };

  // Debounced local save (250ms) so typing weights/reps never stalls the UI thread
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      saveProgress(false);
    }, 250);
    return () => window.clearTimeout(timeoutId);
  }, [completedSets, clientWeights, clientReps, clientRir, clientCardioMinutes, clientCardioIntensity, feelings, activeWeekId, activeWorkoutId, activeExerciseId, viewMode, language, dayOverrides, exerciseOverrides, lastWorkoutFinished]);

  // Debounced cloud sync (1.5 sec)
  useEffect(() => {
    if (!isDirtyRef.current) return;
    const timeoutId = setTimeout(() => {
      saveProgress(true);
    }, 1500);
    return () => clearTimeout(timeoutId);
  }, [completedSets, clientWeights, clientReps, clientRir, clientCardioMinutes, clientCardioIntensity, feelings, activeWeekId, activeWorkoutId, activeExerciseId, viewMode, language, dayOverrides, exerciseOverrides, lastWorkoutFinished]);

  // Set toggle and rest trigger
  const handleSetToggle = (
    setKey: string,
    restTime: string,
    baseSetId?: string,
    libraryExerciseId?: string,
    autoWeight?: string,
    autoReps?: string,
    setIndex?: number
  ) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    initAudio();

    const currentVal = completedSets[setKey] !== undefined
      ? completedSets[setKey]
      : (baseSetId && completedSets[baseSetId] !== undefined ? completedSets[baseSetId] : false);
    const isNowCompleted = !currentVal;

    const newCompleted = {
      ...completedSets,
      [setKey]: isNowCompleted,
      ...(baseSetId && setKey === baseSetId ? { [baseSetId]: isNowCompleted } : {})
    };
    setCompletedSets(newCompleted);

    // Si se marca como completada una serie autocompletada sin edición manual, persistir ese peso/reps para historial
    let nextWeights = clientWeights;
    let nextReps = clientReps;
    if (isNowCompleted) {
      try {
        if (currentWorkout?.id) {
          const startKey = `workout_session_start_${routine.id}_${currentWorkout.id}`;
          if (!localStorage.getItem(startKey)) {
            localStorage.setItem(startKey, String(Date.now()));
          }
        }
      } catch {}
      if ((clientWeights[setKey] === undefined || clientWeights[setKey] === '') && autoWeight !== undefined && autoWeight !== '') {
        nextWeights = { ...clientWeights, [setKey]: autoWeight };
        setClientWeights(nextWeights);
      }
      if ((clientReps[setKey] === undefined || clientReps[setKey] === '') && autoReps !== undefined && autoReps !== '') {
        nextReps = { ...clientReps, [setKey]: autoReps };
        setClientReps(nextReps);
      }
      const resolvedW = nextWeights[setKey] ?? autoWeight;
      const resolvedR = nextReps[setKey] ?? autoReps;
      recordExerciseLog(libraryExerciseId, setIndex, resolvedW, resolvedR);
    }

    // Guardado local síncrono inmediato ultra-rápido para respuesta táctil instantánea (< 1ms)
    try {
      const currentSaved = localStorage.getItem(`routine_progress_${routine.id}`);
      const parsed = currentSaved ? JSON.parse(currentSaved) : {};
      parsed.completedSets = newCompleted;
      parsed.clientWeights = nextWeights;
      parsed.clientReps = nextReps;
      localStorage.setItem(`routine_progress_${routine.id}`, JSON.stringify(parsed));
    } catch (e) {
      console.error('Error in instant local set toggle save:', e);
    }

    if (isNowCompleted && routine.enabledMetrics.rest) {
      let seconds = 0;
      if (restTime.includes(':')) {
        const parts = restTime.split(':');
        seconds = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
      } else {
        seconds = parseInt(restTime, 10) || 0;
      }
      if (seconds > 0) {
        startTimer(seconds);
      }
    } else {
      stopTimer();
    }
  };

  const handleRepsChange = (setId: string, value: string, libraryExerciseId?: string, setIndex?: number) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setClientReps(prev => ({ ...prev, [setId]: value }));
    recordExerciseLog(libraryExerciseId, setIndex, undefined, value);
  };

  const handleWeightsChange = (setId: string, value: string, libraryExerciseId?: string, setIndex?: number) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setClientWeights(prev => ({ ...prev, [setId]: value }));
    recordExerciseLog(libraryExerciseId, setIndex, value, undefined);
  };

  const handleRirChange = (setId: string, value: string | null) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setClientRir(prev => {
      const next = { ...prev };
      if (value === null) {
        delete next[setId];
      } else {
        next[setId] = value;
      }
      return next;
    });
  };

  const handleCardioMinutesChange = (setId: string, value: string) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setClientCardioMinutes(prev => ({ ...prev, [setId]: value }));
  };

  const handleCardioIntensityChange = (setId: string, value: string) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setClientCardioIntensity(prev => ({ ...prev, [setId]: value }));
  };

  const handleFeelingsChange = (exerciseId: string, value: string) => {
    isDirtyRef.current = true;
    setSyncStatus('syncing');
    setFeelings(prev => ({ ...prev, [exerciseId]: value }));
  };

  const renderSubSetRows = (set: TrainingSet, setKey: string) => {
    const groups = [
      { prefix: 'ds', items: set.dropsets || [], label: 'DS', accentClass: 'text-orange-600 dark:text-orange-400', rowClass: 'bg-orange-50/60 dark:bg-orange-500/[0.06] border-orange-200/70 dark:border-orange-500/20' },
      { prefix: 'rp', items: set.restPauses || [], label: 'RP', accentClass: 'text-violet-600 dark:text-violet-400', rowClass: 'bg-violet-50/60 dark:bg-violet-500/[0.06] border-violet-200/70 dark:border-violet-500/20' }
    ];
    return groups.map(group =>
      group.items.map((sub, idx) => {
        const subKey = `${setKey}_${group.prefix}_${sub.id || idx}`;
        const subWeight = clientWeights[subKey] !== undefined ? clientWeights[subKey] : (sub.kg ?? '');
        const subReps = clientReps[subKey] !== undefined ? clientReps[subKey] : (sub.reps ?? '');
        return (
          <div
            key={subKey}
            className={`ml-5 flex items-center gap-1.5 px-2 py-1 rounded-[8px] border ${group.rowClass}`}
          >
            <span className={`w-8 shrink-0 text-[10px] font-bold uppercase tracking-wider ${group.accentClass}`}>
              {group.label} {idx + 1}
            </span>
            {routine.enabledMetrics.reps && (
              <div className="flex-1 min-w-0">
                <SetMetricStepper
                  value={subReps}
                  placeholder={sub.reps}
                  step={1}
                  inputMode="numeric"
                  ariaLabel={`${group.label} ${idx + 1} ${t('repsAria')}`}
                  onChange={(val) => handleRepsChange(subKey, val)}
                />
              </div>
            )}
            {routine.enabledMetrics.kg && (
              <div className="flex-1 min-w-0">
                <SetMetricStepper
                  value={subWeight}
                  placeholder={sub.kg}
                  step={2.5}
                  inputMode="decimal"
                  ariaLabel={`${group.label} ${idx + 1} ${t('kgAria')}`}
                  onChange={(val) => handleWeightsChange(subKey, val)}
                />
              </div>
            )}
          </div>
        );
      })
    );
  };

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Formateadores dinámicos según idioma
  const formatWorkoutTitle = (name: string, index: number) => {
    if (!name || !name.trim()) return `${t('day')} ${index + 1}`;
    const trimmed = name.trim();
    // Si el nombre fue escrito como "Día 1 · Chest Day" o similar, extrae solo "Chest Day"
    const match = trimmed.match(/^(?:d[ií]a|day|giorno)\s*\d*\s*(?:[·\-:]\s*(.*))?$/i);
    if (match && match[1]) {
      return match[1].trim();
    }
    return trimmed;
  };

  const formatWeekTitle = (name: string, index: number) => {
    if (!name) return `${t('week')} ${index + 1}`;
    const trimmed = name.trim();
    const match = trimmed.match(/^(?:semana|week|settimana)\s*(\d+)\s*(?:[·\-:]\s*(.*))?$/i);
    if (match) {
      const num = match[1];
      const rest = match[2];
      return rest ? `${t('week')} ${num} · ${rest}` : `${t('week')} ${num}`;
    }
    return trimmed;
  };

  const getExerciseRecord = (exerciseId: string) => {
    const logs = exerciseHistory[exerciseId];
    if (!logs || logs.length === 0) {
      let fallbackMax = 0;
      if (routine.weeks && weeklySnapshots) {
        routine.weeks.forEach(w => {
          const kg = weeklySnapshots[w.id]?.[exerciseId];
          if (kg && kg > fallbackMax) fallbackMax = kg;
        });
      }
      if (fallbackMax > 0) {
        return { lastKg: fallbackMax, bestKg: fallbackMax, lastReps: '', lastDate: '' };
      }
      return null;
    }
    const last = logs[logs.length - 1];
    let best = logs[0];
    logs.forEach(l => {
      if (l.maxKg > best.maxKg) best = l;
    });
    return {
      lastKg: last.maxKg,
      lastReps: last.reps,
      lastDate: last.date,
      bestKg: best.maxKg,
      bestReps: best.reps
    };
  };

  const renderYouTubePlayer = (
    videoKey: string,
    videoUrl: string | undefined,
    embed: { src: string; thumbnail?: string | null },
    title: string
  ) => {
    const isPlaying = !!playingVideos[videoKey];
    if (!isPlaying && embed.thumbnail) {
      return (
        <button
          type="button"
          onClick={() => setPlayingVideos(prev => ({ ...prev, [videoKey]: true }))}
          aria-label={`Reproducir ${title}`}
          className="relative w-full h-full group cursor-pointer bg-black flex items-center justify-center overflow-hidden"
        >
          <img
            src={embed.thumbnail}
            alt={title}
            loading="lazy"
            decoding="async"
            onLoad={onYTThumbLoad()}
            onError={onYTThumbError()}
            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-300"
          />
          <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors" />
          <div className="relative z-10 w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white/95 bg-black/35 backdrop-blur-sm flex items-center justify-center text-white shadow-xl group-hover:scale-110 group-hover:bg-black/50 transition-all">
            <svg className="w-6 h-6 sm:w-7 sm:h-7 ml-0.5 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </button>
      );
    }

    const activeEmbed = isPlaying ? getEmbedVideo(videoUrl, true) : null;
    return (
      <div className="relative w-full h-full overflow-hidden">
        <iframe
          src={activeEmbed?.src || embed.src}
          title={title}
          loading="lazy"
          className="absolute left-0 -top-[54px] w-full h-[calc(100%+108px)] border-0 pointer-events-auto"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    );
  };

  const currentWorkoutDisplayTitle = currentWorkout
    ? formatWorkoutTitle(currentWorkout.name, currentWorkoutIndex)
    : '';

  // Calcula la duración estimada del entrenamiento sumando:
  // - 1.5 minutos (90 seg) por cada serie de trabajo (tiempo de ejecución)
  // - El tiempo de descanso configurado para cada serie
  const calculateWorkoutDuration = (wk?: Workout): string => {
    if (!wk || !wk.exercises || wk.exercises.length === 0) return '0 min';

    let totalSeconds = 0;
    wk.exercises.forEach(entry => {
      (entry.sets || []).forEach(set => {
        // 1 minuto y medio (90 seg) de ejecución por serie
        totalSeconds += 90;

        // Tiempo de descanso configurado entre series
        const restStr = (set.rest || '').trim();
        let restSec = 0;
        if (restStr.includes(':')) {
          const parts = restStr.split(':');
          restSec = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
        } else if (restStr) {
          restSec = parseInt(restStr, 10) || 0;
        }
        totalSeconds += restSec > 0 ? restSec : 90;
      });
    });

    const totalMinutes = Math.round(totalSeconds / 60);
    if (totalMinutes < 5) return '5-10 min';

    const lower = Math.max(5, Math.floor(totalMinutes / 5) * 5);
    const upper = lower + 10;
    return `${lower}-${upper} min`;
  };

  // Compute total stats across the routine (memoized)
  const { totalWorkouts, totalSetsInRoutine, totalCompletedSetsInRoutine, completionPercent } = useMemo(() => {
    const workoutsCount = routine.weeks.reduce((acc, w) => acc + (w.workouts?.length || 0), 0);
    let totalSets = 0;
    let completedCount = 0;
    routine.weeks.forEach(w => {
      w.workouts?.forEach(wk => {
        wk.exercises?.forEach(ex => {
          ex.sets?.forEach(s => {
            totalSets++;
            const isDone = !!(completedSets[s.id] || (ex.libraryExerciseId && completedSets[`${s.id}_${ex.libraryExerciseId}`]));
            if (isDone) completedCount++;
          });
        });
      });
    });
    const pct = totalSets > 0 ? Math.round((completedCount / totalSets) * 100) : 0;
    return {
      totalWorkouts: workoutsCount,
      totalSetsInRoutine: totalSets,
      totalCompletedSetsInRoutine: completedCount,
      completionPercent: pct
    };
  }, [routine.weeks, completedSets]);

  // Active workout stats (memoized)
  const { activeWorkoutTotalSets, activeWorkoutLoggedSets } = useMemo(() => {
    if (!currentWorkout) {
      return { activeWorkoutTotalSets: 0, activeWorkoutLoggedSets: 0 };
    }
    const total = currentWorkout.exercises.reduce((acc, ex) => acc + (ex.sets?.length || 0), 0);
    const logged = currentWorkout.exercises.reduce((acc, ex) => {
      const activeLibId = exerciseOverrides[ex.id] || ex.libraryExerciseId;
      const isReplaced = activeLibId !== ex.libraryExerciseId;
      return acc + ex.sets.filter(s => {
        const setKey = isReplaced ? `${s.id}_${activeLibId}` : s.id;
        return !!(completedSets[setKey] ?? (completedSets[s.id] ?? (ex.libraryExerciseId ? completedSets[`${s.id}_${ex.libraryExerciseId}`] : false)));
      }).length;
    }, 0);
    return { activeWorkoutTotalSets: total, activeWorkoutLoggedSets: logged };
  }, [currentWorkout, completedSets, exerciseOverrides]);

  // Handle Finish button click
  const handleFinishClick = () => {
    initAudio();
    if (activeWorkoutLoggedSets < activeWorkoutTotalSets) {
      setShowFinishModal(true);
    } else {
      setShowFeedbackScreen(true);
    }
  };

  // Final Feedback Submission
  const handleSubmitFeedback = async () => {
    if (rating === 0) {
      alert(t('ratingRequired'));
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);

    // Asegurar que todas las series del entrenamiento queden registradas como completadas al terminar la sesión
    const updatedSets = { ...completedSets };
    if (currentWorkout) {
      currentWorkout.exercises.forEach(entry => {
        const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
        entry.sets.forEach(s => {
          updatedSets[s.id] = true;
          if (activeLibId) updatedSets[`${s.id}_${activeLibId}`] = true;
        });
      });
      setCompletedSets(updatedSets);
    }

    setLastWorkoutFinished(true);
    setViewMode('dashboard');
    setSyncStatus('syncing');
    await saveProgress(true);

    const summary = currentWorkout?.exercises.map(entry => {
      const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
      const isReplaced = activeLibId !== entry.libraryExerciseId;
      const originalEx = libraryMap.get(entry.libraryExerciseId);
      const libEx = libraryMap.get(activeLibId) || originalEx;
      const exerciseSets = entry.sets.map((set, idx) => {
        const setKey = isReplaced ? `${set.id}_${activeLibId}` : set.id;
        const kg = clientWeights[setKey] !== undefined ? clientWeights[setKey] : (isReplaced ? '' : set.kg);
        const reps = clientReps[setKey] !== undefined ? clientReps[setKey] : set.reps;
        const customRir = clientRir[setKey];
        const rirText = customRir !== undefined
          ? (set.rir && customRir !== set.rir ? ` · RIR ${customRir} (obj: ${set.rir})` : ` · RIR ${customRir}`)
          : '';
        return `Set ${idx + 1}: ${reps} reps @ ${kg || '0'}kg${rirText}`;
      }).join('\n');
      const note = feelings[entry.id] ? `\nNota: ${feelings[entry.id]}` : '';
      const exHeader = isReplaced && originalEx
        ? `--- ${formatExerciseName(libEx?.name || 'Ejercicio')} (Sustituto de: ${formatExerciseName(originalEx.name)}) ---`
        : `--- ${formatExerciseName(libEx?.name || 'Ejercicio')} ---`;
      return `${exHeader}\n${exerciseSets}${note}`;
    }).join('\n\n');

    const fullMessage = `
Rutina: ${routine.name}
Cliente: ${routine.clientName}
Enfoque: ${currentWorkout?.name}
Puntuación: ${rating}/5 estrellas

DETALLES:
${summary}

COMENTARIOS:
${feedbackText || 'Sin comentarios.'}
    `;

    const serviceId = 'service_2e0ckic';
    const templateId = 'template_0r9pqlp';
    const publicKey = 'Y5DaMTsCcNIrtI7Ld';
    const targetEmail = 'sortinofitnes@gmail.com';

    emailjs.init(publicKey);

    try {
      await emailjs.send(serviceId, templateId, {
        routine_name: routine.name,
        client_name: routine.clientName,
        workout_name: currentWorkout?.name,
        summary: fullMessage,
        to_email: targetEmail
      }, publicKey);
      setIsSubmitted(true);
    } catch (error: any) {
      console.error('Error emailjs:', error);
      alert(`⚠️ Error EmailJS: ${error?.text || error?.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resumen de la sesión para la pantalla de finalización + feedback
  const workoutCompletionStats = useMemo(() => {
    if (!currentWorkout) {
      return {
        durationLabel: '0 min',
        totalVolumeKg: 0,
        completedTotal: 0,
        completedWorking: 0,
        records: [] as { id: string; name: string; weight: number }[],
        musclesWorked: [] as string[],
        primaryMuscleIds: [] as string[],
        secondaryMuscleIds: [] as string[]
      };
    }

    let durationLabel = calculateWorkoutDuration(currentWorkout);
    try {
      const startRaw = localStorage.getItem(`workout_session_start_${routine.id}_${currentWorkout.id}`);
      if (startRaw) {
        const elapsedMin = Math.round((Date.now() - Number(startRaw)) / 60000);
        if (elapsedMin >= 2 && elapsedMin <= 300) {
          if (elapsedMin >= 60) {
            const hrs = Math.floor(elapsedMin / 60);
            const mins = elapsedMin % 60;
            durationLabel = mins > 0 ? `${hrs} h ${mins} min` : `${hrs} h`;
          } else {
            durationLabel = `${elapsedMin} min`;
          }
        }
      }
    } catch {}

    let totalVolumeKg = 0;
    let completedTotal = 0;
    let completedWorking = 0;
    const records: { id: string; name: string; weight: number }[] = [];
    const seenPrIds = new Set<string>();
    const muscleSet = new Set<string>();
    const primaryMuscleSet = new Set<string>();
    const secondaryMuscleSet = new Set<string>();

    currentWorkout.exercises.forEach(entry => {
      const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
      const isReplaced = activeLibId !== entry.libraryExerciseId;
      const libEx = libraryMap.get(activeLibId) || libraryMap.get(entry.libraryExerciseId);
      let exerciseHasCompletedSet = false;
      let todayMaxKg = 0;

      (entry.sets || []).forEach((s, sIdx) => {
        const setKey = isReplaced ? `${s.id}_${activeLibId}` : s.id;
        const isDone = !!(completedSets[setKey] ?? (completedSets[s.id] ?? (entry.libraryExerciseId ? completedSets[`${s.id}_${entry.libraryExerciseId}`] : false)));
        if (!isDone) return;

        exerciseHasCompletedSet = true;
        completedTotal++;
        if (s.type !== 'warmup') completedWorking++;

        const autoFilled = getAutoFilledWeightAndReps(setKey, s, activeLibId, isReplaced, sIdx);
        const kgNum = parseFloat(String(autoFilled.weight || '').replace(',', '.'));
        const repsNum = parseFloat(String(autoFilled.reps || '').replace(',', '.'));
        if (Number.isFinite(kgNum) && kgNum > 0 && Number.isFinite(repsNum) && repsNum > 0) {
          totalVolumeKg += Math.round(kgNum * repsNum);
        }
        if (s.type !== 'warmup' && Number.isFinite(kgNum) && kgNum > todayMaxKg) {
          todayMaxKg = kgNum;
        }
      });

      if (exerciseHasCompletedSet) {
        const inferred = inferWorkedMusclesForExercise(libEx?.name, libEx?.muscleGroup);
        inferred.primary.forEach(m => {
          primaryMuscleSet.add(m);
          const info = findMuscleGroupById(m);
          muscleSet.add(info?.name || m);
        });
        inferred.secondary.forEach(m => secondaryMuscleSet.add(m));
        if (inferred.primary.length === 0 && libEx?.muscleGroup) {
          const info = findMuscleGroupById(libEx.muscleGroup);
          muscleSet.add(info?.name || libEx.muscleGroup);
        }
      }

      if (todayMaxKg > 0 && activeLibId && !seenPrIds.has(activeLibId)) {
        const prevLogs = (exerciseHistory[activeLibId] || []).filter(h => h.weekId !== activeWeekId);
        const prevBestKg = prevLogs.reduce((max, h) => Math.max(max, h.maxKg || 0), 0);
        if (prevBestKg > 0 && todayMaxKg > prevBestKg) {
          seenPrIds.add(activeLibId);
          records.push({
            id: activeLibId,
            name: formatExerciseName(libEx?.name || 'Ejercicio'),
            weight: todayMaxKg
          });
        }
      }
    });

    if (primaryMuscleSet.size === 0) {
      currentWorkout.exercises.forEach(entry => {
        const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
        const libEx = libraryMap.get(activeLibId) || libraryMap.get(entry.libraryExerciseId);
        const inferred = inferWorkedMusclesForExercise(libEx?.name, libEx?.muscleGroup);
        inferred.primary.forEach(m => {
          primaryMuscleSet.add(m);
          const info = findMuscleGroupById(m);
          muscleSet.add(info?.name || m);
        });
        inferred.secondary.forEach(m => secondaryMuscleSet.add(m));
      });
    }

    return {
      durationLabel,
      totalVolumeKg,
      completedTotal,
      completedWorking,
      records,
      musclesWorked: Array.from(muscleSet),
      primaryMuscleIds: Array.from(primaryMuscleSet),
      secondaryMuscleIds: Array.from(secondaryMuscleSet)
    };
  }, [currentWorkout, completedSets, clientWeights, clientReps, exerciseOverrides, exerciseHistory, activeWeekId, libraryMap, routine.id]);

  // ----------------------------------------------------
  // 1. FINAL FEEDBACK SCREEN
  // ----------------------------------------------------
  if (showFeedbackScreen) {
    return (
      <div className="min-h-screen bg-white text-zinc-950 dark:bg-[#09090b] dark:text-white flex flex-col justify-center px-4 py-6 sm:py-10 animate-in fade-in duration-300">
        <div className="max-w-md mx-auto w-full bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-[12px] p-5 sm:p-7 text-center shadow-2xl">
          {!isSubmitted ? (
            <>
              <div className="w-12 h-12 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25 flex items-center justify-center mx-auto mb-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M8 21h8M12 17v4M7 4h10l-1 7a4 4 0 01-8 0L7 4zM5 6h2M17 6h2" />
                </svg>
              </div>
              <h2 className="text-xl sm:text-2xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mb-1">{t('dayCompleted')}</h2>
              <p className="text-zinc-600 dark:text-zinc-300 text-xs sm:text-sm mb-4">{t('howWasWorkout')}</p>

              {/* Resumen de métricas del entrenamiento */}
              <div className="grid grid-cols-2 gap-2 text-left mb-3">
                <div className="bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] px-3 py-2.5">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {language === 'es' ? 'Duración' : language === 'it' ? 'Durata' : 'Duration'}
                  </div>
                  <div className="text-sm sm:text-base font-bold font-mono text-zinc-950 dark:text-white mt-0.5">
                    {workoutCompletionStats.durationLabel}
                  </div>
                </div>
                <div className="bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] px-3 py-2.5">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {language === 'es' ? 'Volumen' : language === 'it' ? 'Volume' : 'Volume'}
                  </div>
                  <div className="text-sm sm:text-base font-bold font-mono text-zinc-950 dark:text-white mt-0.5">
                    {workoutCompletionStats.totalVolumeKg.toLocaleString()} kg
                  </div>
                </div>
                <div className="bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] px-3 py-2.5">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {language === 'es' ? 'Series' : language === 'it' ? 'Serie' : 'Sets'}
                  </div>
                  <div className="text-sm sm:text-base font-bold font-mono text-zinc-950 dark:text-white mt-0.5">
                    {workoutCompletionStats.completedTotal} <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">· {workoutCompletionStats.completedWorking} {language === 'es' ? 'trabajo' : language === 'it' ? 'effettive' : 'work'}</span>
                  </div>
                </div>
                <div className="bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] px-3 py-2.5">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {language === 'es' ? 'Récords' : language === 'it' ? 'Record' : 'Records'}
                  </div>
                  <div className="text-sm sm:text-base font-bold font-mono text-zinc-950 dark:text-white mt-0.5">
                    {workoutCompletionStats.records.length}
                  </div>
                </div>
              </div>

              {/* Nuevos récords (compacto) */}
              {workoutCompletionStats.records.length > 0 && (
                <div className="text-left bg-blue-500/[0.07] border border-blue-500/20 rounded-[10px] px-3 py-2 mb-3 space-y-1">
                  {workoutCompletionStats.records.slice(0, 3).map(pr => (
                    <div key={pr.id} className="flex items-center justify-between gap-2 text-xs text-blue-700 dark:text-blue-300">
                      <span className="truncate font-medium">🏆 {pr.name}</span>
                      <span className="font-mono font-bold shrink-0">{pr.weight} kg</span>
                    </div>
                  ))}
                  {workoutCompletionStats.records.length > 3 && (
                    <div className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                      +{workoutCompletionStats.records.length - 3} {language === 'es' ? 'récords más' : language === 'it' ? 'altri record' : 'more records'}
                    </div>
                  )}
                </div>
              )}

              {/* Mapa anatómico + grupos musculares trabajados */}
              {(workoutCompletionStats.primaryMuscleIds.length > 0 || workoutCompletionStats.musclesWorked.length > 0) && (
                <div className="bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-3 mb-4 text-left">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                    {language === 'es' ? 'Lo que acabas de entrenar' : language === 'it' ? 'Cosa hai appena allenato' : 'What you just trained'}
                  </div>
                  {workoutCompletionStats.primaryMuscleIds.length > 0 && (
                    <MuscleBodyMap
                      primaryMuscles={workoutCompletionStats.primaryMuscleIds}
                      secondaryMuscles={workoutCompletionStats.secondaryMuscleIds}
                      className="py-1 mb-2.5"
                    />
                  )}
                  {workoutCompletionStats.musclesWorked.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {workoutCompletionStats.musclesWorked.map(muscle => (
                        <span
                          key={muscle}
                          className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-zinc-200/70 dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-200"
                        >
                          {muscle}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Stars */}
              <div className="flex justify-center gap-2 sm:gap-3 mb-5 pt-2 border-t border-zinc-200 dark:border-white/[0.06]">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    onClick={() => setRating(star)}
                    className="p-1.5 min-w-[44px] min-h-[44px] flex items-center justify-center transition-transform active:scale-90 hover:scale-110"
                  >
                    <svg
                      className={`w-9 h-9 ${rating >= star ? 'text-yellow-400 fill-yellow-400' : 'text-zinc-300 dark:text-zinc-600 fill-transparent'}`}
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1.0 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                    </svg>
                  </button>
                ))}
              </div>

              <div className="space-y-4 text-left">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block ml-1">{t('comments')}</label>
                <textarea
                  placeholder={
                    language === 'es'
                      ? 'Contanos qué tal las cargas, sensaciones...'
                      : language === 'it'
                      ? 'Raccontaci com’è andata con i carichi, sensazioni...'
                      : 'Leave any comments for your coach...'
                  }
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  className="w-full bg-white dark:bg-black/40 border border-zinc-300 dark:border-white/[0.06] rounded-[10px] p-4 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-zinc-500 dark:focus:border-white/30 resize-none h-32"
                />

                <button
                  onClick={handleSubmitFeedback}
                  disabled={isSubmitting}
                  className="w-full py-4 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 font-display font-semibold tracking-[-0.01em] rounded-full shadow-lg active:scale-[0.98] transition-all text-sm min-h-[48px]"
                >
                  {isSubmitting ? t('loading') : t('sendSummary')}
                </button>

                <button
                  onClick={() => setShowFeedbackScreen(false)}
                  className="w-full py-3 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white text-xs font-medium transition-colors min-h-[44px]"
                >
                  {t('keepEditing')}
                </button>

                <button
                  onClick={() => {
                    if (currentWorkout) {
                      const updatedSets = { ...completedSets };
                      currentWorkout.exercises.forEach(entry => {
                        const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                        entry.sets.forEach(s => {
                          updatedSets[s.id] = true;
                          if (activeLibId) updatedSets[`${s.id}_${activeLibId}`] = true;
                        });
                      });
                      setCompletedSets(updatedSets);
                    }
                    setLastWorkoutFinished(true);
                    setViewMode('dashboard');
                    setShowFeedbackScreen(false);
                    saveProgress(true);
                  }}
                  className="w-full py-2.5 text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-zinc-300 text-xs font-medium transition-colors min-h-[44px]"
                >
                  {language === 'es' ? 'Terminar e ir al calendario sin enviar' : language === 'it' ? 'Termina e vai al calendario senza inviare' : 'Finish & return to calendar without sending'}
                </button>
              </div>
            </>
          ) : (
            <div className="py-6">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto mb-6">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mb-3">{t('feedbackSent')}</h2>
              <p className="text-zinc-600 dark:text-zinc-300 text-sm leading-relaxed mb-8">{t('feedbackDesc')}</p>
              <button
                onClick={() => {
                  if (currentWorkout) {
                    const updatedSets = { ...completedSets };
                    currentWorkout.exercises.forEach(entry => {
                      const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                      entry.sets.forEach(s => {
                        updatedSets[s.id] = true;
                        if (activeLibId) updatedSets[`${s.id}_${activeLibId}`] = true;
                      });
                    });
                    setCompletedSets(updatedSets);
                  }
                  setLastWorkoutFinished(true);
                  setShowFeedbackScreen(false);
                  setIsSubmitted(false);
                  setViewMode('dashboard');
                  saveProgress(true);
                }}
                className="w-full py-4 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200 font-display font-semibold tracking-[-0.01em] rounded-full shadow-lg active:scale-[0.98] transition-all text-sm min-h-[48px]"
              >
                {t('closeSession')}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ----------------------------------------------------
  // MAIN CONTAINER (Aesthetic: Fitpros / iOS Clean Light & Dark)
  // ----------------------------------------------------
  return (
    <div className="min-h-screen bg-white text-zinc-950 dark:bg-[#09090b] dark:text-white selection:bg-zinc-200 dark:selection:bg-zinc-800 pb-36 transition-colors duration-200">

      {/* Floating Rest Timer */}
      {isTimerRunning && (
        <RestTimerFloating
          timerEndTimeRef={timerEndTimeRef}
          onStop={stopTimer}
          onAddSeconds={addTimerSeconds}
          playAlarm={playAlarm}
        />
      )}

      {/* RIR Picker Modal */}
      {rirPickerTarget && (
        <div
          className="fixed inset-0 z-[265] bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setRirPickerTarget(null)}
        >
          <div
            className="bg-white dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-[16px] max-w-sm w-full p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-base text-zinc-950 dark:text-white truncate">
                  {rirPickerTarget.exerciseName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('coachTarget')} <strong className="text-zinc-900 dark:text-white font-mono">RIR {rirPickerTarget.plannedRir || '-'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRirPickerTarget(null)}
                className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 flex items-center justify-center"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-1.5">
              {[
                { val: '0', label: t('rir0Label'), desc: t('rir0Desc'), dot: 'bg-red-500' },
                { val: '1', label: t('rir1Label'), desc: t('rir1Desc'), dot: 'bg-orange-500' },
                { val: '2', label: t('rir2Label'), desc: t('rir2Desc'), dot: 'bg-amber-400' },
                { val: '3', label: t('rir3Label'), desc: t('rir3Desc'), dot: 'bg-emerald-500' },
                { val: '4', label: t('rir4Label'), desc: t('rir4Desc'), dot: 'bg-sky-500' },
              ].map((opt) => {
                const isSelected = rirPickerTarget.currentRir === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      handleRirChange(rirPickerTarget.setKey, opt.val);
                      rirPickerTarget.onSelectComplete?.();
                      setRirPickerTarget(null);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] border text-left transition-all ${
                      isSelected
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white'
                        : 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-900 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.06] dark:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                      <div>
                        <div className="text-xs font-medium leading-tight">{opt.label}</div>
                        <div className={`text-[11px] leading-tight mt-0.5 ${isSelected ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'}`}>
                          {opt.desc}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-sm">{opt.val}</span>
                  </button>
                );
              })}
            </div>

            {clientRir[rirPickerTarget.setKey] !== undefined && (
              <button
                type="button"
                onClick={() => {
                  handleRirChange(rirPickerTarget.setKey, null);
                  setRirPickerTarget(null);
                }}
                className="w-full py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
              >
                {t('restoreTarget')} ({rirPickerTarget.plannedRir || '-'})
              </button>
            )}
          </div>
        </div>
      )}

      {/* View Mode Selection Modal (Completa vs Compacta) */}
      {showViewModeModal && (
        <div
          className="fixed inset-0 z-[265] bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => {
            setShowViewModeModal(false);
            setPendingScrollExerciseId(null);
          }}
        >
          <div
            className="bg-white dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-[16px] max-w-sm w-full p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-display font-semibold text-lg text-zinc-950 dark:text-white tracking-[-0.02em]">
                {t('chooseViewModeTitle')}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t('chooseViewModeSubtitle')}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => confirmWorkoutViewMode('full')}
                className="w-full p-3.5 rounded-[12px] border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 hover:bg-zinc-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-left transition-all flex items-center justify-between gap-3"
              >
                <div className="font-display font-semibold text-sm text-zinc-950 dark:text-white">
                  {t('viewModeFull')}
                </div>
                <svg className="w-4 h-4 text-zinc-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => confirmWorkoutViewMode('compact')}
                className="w-full p-3.5 rounded-[12px] border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 hover:bg-zinc-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-left transition-all flex items-center justify-between gap-3"
              >
                <div className="font-display font-semibold text-sm text-zinc-950 dark:text-white">
                  {t('viewModeCompact')}
                </div>
                <svg className="w-4 h-4 text-zinc-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowViewModeModal(false);
                setPendingScrollExerciseId(null);
              }}
              className="w-full py-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}

      {/* History Modal for a specific exercise */}
      {historyExerciseId && (
        <div className="fixed inset-0 z-[250] bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-[10px] max-w-md w-full p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold tracking-[-0.03em] text-xl text-zinc-950 dark:text-white">
                {formatExerciseName(libraryMap.get(historyExerciseId)?.name || 'Historial')}
              </h3>
              <button
                onClick={() => setHistoryExerciseId(null)}
                className="w-10 h-10 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] flex items-center justify-center transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {routine.weeks.map((week, wIdx) => {
                // Buscar snapshot guardado
                let maxInWeek = weeklySnapshots[week.id]?.[historyExerciseId];

                // Si no hay snapshot para la semana actual o si hay pesos en vivo, computarlo en tiempo real
                if (week.id === activeWeekId || maxInWeek === undefined) {
                  let liveMax = 0;
                  week.workouts.forEach(workout => {
                    workout.exercises.forEach(entry => {
                      const effExId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                      if (effExId === historyExerciseId || entry.libraryExerciseId === historyExerciseId) {
                        entry.sets.forEach(set => {
                          const setKey = `${set.id}_${historyExerciseId}`;
                          const isDone = completedSets[setKey] !== undefined ? completedSets[setKey] : completedSets[set.id];
                          if (isDone) {
                            const weightVal = clientWeights[setKey] !== undefined ? clientWeights[setKey] : (clientWeights[set.id] !== undefined ? clientWeights[set.id] : set.kg);
                            const kg = parseFloat(weightVal);
                            if (!isNaN(kg) && kg > liveMax) {
                              liveMax = kg;
                            }
                          }
                        });
                      }
                    });
                  });
                  if (liveMax > 0) {
                    maxInWeek = maxInWeek ? Math.max(maxInWeek, liveMax) : liveMax;
                  }
                }

                return (
                  <div key={week.id} className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-white/[0.04] rounded-[10px] border border-zinc-200 dark:border-white/[0.06]">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{formatWeekTitle(week.name, wIdx)}</span>
                    <span className="text-sm font-bold text-zinc-950 dark:text-white font-mono">
                      {maxInWeek ? `${maxInWeek} kg (${t('avgKg')})` : t('noRecord')}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Ejercicios Alternativos / Máquina Ocupada */}
      {altModalExerciseEntry && (
        <div className="fixed inset-0 z-[260] bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#14161b] rounded-[10px] max-w-lg w-full shadow-2xl border border-zinc-200 dark:border-white/[0.08] animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh] overflow-hidden">

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-white/[0.06]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[8px] bg-zinc-100 dark:bg-white/[0.07] flex items-center justify-center">
                  <svg className="w-4 h-4 text-zinc-950 dark:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-display font-semibold text-base text-zinc-950 dark:text-white tracking-[-0.02em] leading-tight">
                    {t('busyModalTitle')}
                  </h3>
                  <span className="text-xs text-zinc-600 dark:text-zinc-300 font-medium">
                    {formatExerciseName(altModalExerciseEntry.originalExercise.name)}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setAltModalExerciseEntry(null)}
                className="w-10 h-10 rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Restore original button */}
            {altModalExerciseEntry.currentExercise.id !== altModalExerciseEntry.originalExercise.id && (
              <div className="px-5 pt-3 flex justify-end">
                <button
                  onClick={() => handleChooseAlternative(altModalExerciseEntry.entryId, null)}
                  className="text-xs text-zinc-700 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white font-medium tracking-[-0.01em] flex items-center gap-1.5"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  {t('restoreOriginal')} — {formatExerciseName(altModalExerciseEntry.originalExercise.name)}
                </button>
              </div>
            )}

            {/* Lista de alternativas */}
            <div className="overflow-y-auto flex-1">
              {altModalExerciseEntry.alternatives.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-zinc-600 dark:text-zinc-200 font-medium">{t('noAlternatives')}</p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                  {altModalExerciseEntry.alternatives.map((alt) => {
                    const isCurrentlySelected = altModalExerciseEntry.currentExercise.id === alt.id;
                    const altCover = getExerciseCoverImage(alt);

                    return (
                      <div
                        key={alt.id}
                        className={`flex items-center justify-between p-3.5 gap-3 transition-all ${
                          isCurrentlySelected ? 'bg-zinc-100 dark:bg-white/[0.06]' : 'hover:bg-zinc-50 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-16 h-16 sm:w-20 sm:h-20 aspect-square rounded-[8px] overflow-hidden shrink-0 bg-zinc-200 dark:bg-zinc-950 shadow-sm">
                            {altCover ? (
                              <img
                                src={altCover}
                                alt={formatExerciseName(alt.name)}
                                loading="lazy"
                                decoding="async"
                                onLoad={onYTThumbLoad()}
                                onError={onYTThumbError()}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-zinc-200 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 font-bold text-xs">
                                {(alt.name || 'EX').substring(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 py-1">
                            <h4 className="font-display font-semibold text-sm sm:text-base text-zinc-950 dark:text-white tracking-[-0.02em] truncate leading-tight">
                              {formatExerciseName(alt.name)}
                            </h4>
                            {alt.muscleGroup && (
                              <span className="text-xs text-zinc-600 dark:text-zinc-300 block mt-0.5">
                                {alt.muscleGroup}
                              </span>
                            )}
                            {isCurrentlySelected && (
                              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mt-1 block">
                                {t('inUse')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center shrink-0 pr-1">
                          <button
                            onClick={() => handleChooseAlternative(altModalExerciseEntry.entryId, alt.id)}
                            disabled={isCurrentlySelected}
                            className={`px-4 py-2 text-xs font-medium tracking-[-0.01em] rounded-full transition-all min-h-[38px] ${
                              isCurrentlySelected
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-default'
                                : 'bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200'
                            }`}
                          >
                            {isCurrentlySelected ? t('inUse') : t('useThis')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Finish Workout Confirmation Modal */}
      {showFinishModal && (
        <div className="fixed inset-0 z-[220] bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-[10px] max-w-md w-full p-6 shadow-2xl animate-in slide-in-from-bottom-10 duration-200 text-center">
            <h3 className="text-2xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mb-2">{t('finishTitle')}</h3>
            <p className="text-zinc-600 dark:text-zinc-300 text-sm leading-relaxed mb-8">{t('finishDesc')}</p>
            <div className="space-y-3">
              <button
                onClick={() => setShowFinishModal(false)}
                className="w-full py-4 bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-black font-semibold text-sm tracking-[-0.01em] rounded-full active:scale-[0.98] transition-all shadow-md min-h-[48px]"
              >
                {t('keepTraining')}
              </button>
              <button
                onClick={() => {
                  setShowFinishModal(false);
                  if (currentWorkout) {
                    const updatedSets = { ...completedSets };
                    currentWorkout.exercises.forEach(entry => {
                      const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                      entry.sets.forEach(s => {
                        updatedSets[s.id] = true;
                        if (activeLibId) updatedSets[`${s.id}_${activeLibId}`] = true;
                      });
                    });
                    setCompletedSets(updatedSets);
                  }
                  setLastWorkoutFinished(true);
                  setViewMode('dashboard');
                  setShowFeedbackScreen(true);
                  saveProgress(true);
                }}
                className="w-full py-4 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-zinc-950 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:border-white/[0.08] dark:text-white font-medium text-sm tracking-[-0.01em] rounded-full active:scale-[0.98] transition-all min-h-[48px]"
              >
                {t('finishAnyway')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Navigation (Segmented iOS Pill Switcher + Theme Toggle sin superposición) */}
      {viewMode !== 'active' && (
        <div className="max-w-xl mx-auto px-4 pt-4 pb-1 flex items-center gap-2">
          <div className="inline-flex flex-1 bg-zinc-100 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] p-1 rounded-full">
            <button
              onClick={() => {
                setActiveTab('training');
                if (!currentWorkout) setViewMode('dashboard');
              }}
              className={`flex-1 py-2.5 px-4 text-xs tracking-[-0.01em] rounded-full transition-all min-h-[40px] ${
                activeTab === 'training'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-black font-semibold shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white font-medium'
              }`}
            >
              {t('training')}
            </button>
            <button
              onClick={() => setActiveTab('overload')}
              className={`flex-1 py-2.5 px-4 text-xs tracking-[-0.01em] rounded-full transition-all min-h-[40px] ${
                activeTab === 'overload'
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-black font-semibold shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white font-medium'
              }`}
            >
              {t('overload')}
            </button>
          </div>
          {toggleTheme && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={isDarkMode ? 'Modo claro' : 'Modo oscuro'}
              className="w-11 h-11 shrink-0 rounded-full bg-zinc-100 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] text-zinc-950 dark:text-yellow-400 hover:bg-zinc-200 dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors shadow-sm"
            >
              {isDarkMode ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>
          )}
        </div>
      )}

      {activeTab === 'overload' ? (
        <div className="max-w-xl mx-auto px-4 py-4">
          <ProgressiveOverloadTab
            routine={routine}
            library={library}
            weeklySnapshots={weeklySnapshots}
            exerciseHistory={exerciseHistory}
            language={language}
          />
        </div>
      ) : (
        <>
          {/* ========================================================================= */}
          {/* SUBVIEW 1: CALENDAR DASHBOARD (TIRA SEMANAL + ENTRENAMIENTO DEL DÍA)      */}
          {/* ========================================================================= */}
          {(viewMode === 'dashboard' || !currentWorkout) && (
            <ClientCalendarView
              routine={routine}
              library={library}
              completedSets={completedSets}
              clientWeights={clientWeights}
              clientReps={clientReps}
              dayOverrides={dayOverrides}
              onUpdateDayOverride={(dayKey, workoutIdOrRest) => {
                setDayOverrides(prev => {
                  const next = { ...prev, [dayKey]: workoutIdOrRest };
                  isDirtyRef.current = true;
                  setSyncStatus('syncing');
                  return next;
                });
              }}
              onSelectWorkout={(wkId) => {
                openWorkoutModePrompt(wkId);
              }}
              language={language}
              onLanguageChange={(lang) => {
                isDirtyRef.current = true;
                setLanguage(lang);
              }}
              activeWeekId={activeWeekId}
              onChangeWeek={(wId) => {
                setActiveWeekId(wId);
                isDirtyRef.current = true;
              }}
              onUpdateStartDate={(newDate) => {
                routine.startDate = newDate;
                isDirtyRef.current = true;
                saveProgress(true);
              }}
            />
          )}
          {false && (
            <div className="max-w-xl mx-auto px-4 space-y-5 animate-in fade-in duration-300">
              {/* Botón para alternar a Vista Calendario */}
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => toggleDisplayMode('calendar')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition-all shadow-md shadow-blue-500/20"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span>Vista Calendario</span>
                </button>
              </div>

              {/* Routine Cover & Header */}
              <div className="relative rounded-xl overflow-hidden bg-zinc-900 border border-white/10 aspect-[16/9] flex flex-col justify-end p-5 shadow-lg">
                {routine.image && (
                  <img
                    src={routine.image}
                    alt={routine.name}
                    style={{ objectPosition: `center ${routine.imagePosition || '50%'}` }}
                    className="absolute inset-0 w-full h-full object-cover opacity-60"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"></div>

                {/* Language Switcher Pill */}
                <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-2">
                  {toggleTheme && (
                    <button
                      onClick={toggleTheme}
                      className="px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg bg-black/60 backdrop-blur-md text-yellow-400 border border-white/10 hover:bg-black/80 transition-all flex items-center gap-1"
                      title={isDarkMode ? "Modo claro" : "Modo oscuro"}
                    >
                      {isDarkMode ? '☀️ Claro' : '🌙 Oscuro'}
                    </button>
                  )}
                  <div className="flex gap-1 bg-black/60 backdrop-blur-md p-1 rounded-lg border border-white/10">
                  {(['es', 'en', 'it'] as const).map(lang => (
                    <button
                      key={lang}
                      onClick={() => { isDirtyRef.current = true; setLanguage(lang); }}
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md transition-all ${
                        language === lang ? 'bg-white text-black shadow-sm' : 'text-slate-800 dark:text-zinc-300 hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                  </div>
                </div>

                <div className="relative z-10">
                  <h1 className="text-3xl sm:text-5xl font-display tracking-wide text-white uppercase leading-none drop-shadow-lg">{routine.name}</h1>
                  {routine.description && (
                    <p className="text-zinc-300 text-xs sm:text-sm mt-2 line-clamp-2 max-w-lg">{routine.description}</p>
                  )}
                </div>
              </div>

              {/* Stats Card: Weeks | Workouts | Completed % */}
              <div className="bg-[#181b22] border-0 rounded-none p-4 flex items-center justify-between shadow-md">
                <div className="flex-1 text-center border-r border-white/5">
                  <span className="text-2xl font-display font-black text-white leading-none block">{routine.weeks.length}</span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-zinc-300 mt-1 block uppercase tracking-wider">
                    {t('weeks')}
                  </span>
                </div>
                <div className="flex-1 text-center border-r border-white/5">
                  <span className="text-2xl font-display font-black text-white leading-none block">{totalWorkouts}</span>
                  <span className="text-[11px] font-bold text-slate-800 dark:text-zinc-300 mt-1 block uppercase tracking-wider">
                    {t('workouts')}
                  </span>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center">
                  <div className="relative w-10 h-10 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-zinc-800"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-yellow-400 transition-all duration-500 ease-out"
                        strokeDasharray={`${completionPercent}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className="absolute text-[10px] font-bold">{completionPercent}%</span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-800 dark:text-zinc-300 mt-1">
                    {totalCompletedSetsInRoutine}/{totalSetsInRoutine} {t('completed')}
                  </span>
                </div>
              </div>

              {/* Selector de Semana tipo Dropbox / Menú desplegable estético */}
              <div className="relative">
                <label className="text-[10px] font-black text-slate-800 dark:text-zinc-300 uppercase tracking-widest ml-1 mb-2 block">
                  {t('weeks')}
                </label>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-800 dark:text-zinc-300 pointer-events-none flex items-center gap-2">
                    <svg className="w-4 h-4 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <select
                    value={activeWeekId || ''}
                    onChange={(e) => {
                      setActiveWeekId(e.target.value);
                    }}
                    className="w-full bg-[#181b22] hover:bg-[#20242e] text-white pl-11 pr-10 py-3.5 rounded-none font-bold uppercase text-xs tracking-wider border-0 focus:ring-1 focus:ring-yellow-400 outline-none transition-all appearance-none cursor-pointer shadow-md"
                  >
                    {routine.weeks.map((week, idx) => (
                      <option key={week.id} value={week.id} className="bg-[#181b22] text-white py-2">
                        {formatWeekTitle(week.name, idx)}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-800 dark:text-zinc-300">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Workouts / Focus List for Selected Week */}
              {/* Workouts / Focus List for Selected Week */}
              <div className="space-y-3">
                {currentWeek?.workouts && currentWeek.workouts.length > 0 ? (
                  currentWeek.workouts.map((workout, idx) => {
                    const displayTitle = formatWorkoutTitle(workout.name, idx);
                    const firstEx = workout.exercises[0] ? libraryMap.get(workout.exercises[0].libraryExerciseId) : undefined;
                    const dayCover = workout.image ? optimizeImageUrl(workout.image, 400) : getExerciseCoverImage(firstEx);
                    const isDayCoverShort = !workout.image && isYouTubeShort(firstEx?.videoUrl);
                    const totalWorkoutSets = workout.exercises.reduce((acc, e) => acc + (e.sets?.length || 0), 0);

                    return (
                      <div
                        key={workout.id}
                        onClick={() => {
                          setActiveWorkoutId(workout.id);
                          setViewMode('preview');
                        }}
                        className="bg-[#181b22] hover:bg-[#20242e] border-0 rounded-none overflow-hidden flex items-stretch justify-between cursor-pointer active:scale-[0.99] transition-all shadow-md group"
                      >
                        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 pr-2">
                          {/* Day Cover Photo 1:1 Cuadrado flush a la izquierda */}
                          <div className="w-24 sm:w-28 h-24 sm:h-28 aspect-square rounded-none overflow-hidden shrink-0 bg-zinc-950 relative">
                            {dayCover ? (
                              <img
                                key={dayCover}
                                src={dayCover}
                                alt={displayTitle}
                                loading="lazy"
                                decoding="async"
                                onLoad={!workout.image ? onYTThumbLoad() : undefined}
                                onError={!workout.image ? onYTThumbError() : undefined}
                                className="w-full h-full object-cover rounded-none group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-zinc-900">
                                <svg className="w-7 h-7 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43 1.43 1.43 2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43 1.43-1.43zM4.57 5.57l1.43-1.43 1.43 1.43-1.43 1.43-1.43-1.43zm13.86 13.86l-1.43 1.43-1.43-1.43 1.43-1.43 1.43 1.43z" />
                                </svg>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 py-2">
                            <h3 className="font-display font-black text-lg sm:text-xl text-white tracking-tight uppercase truncate group-hover:text-yellow-400 transition-colors leading-tight">
                              {displayTitle}
                            </h3>
                            <p className="text-slate-800 dark:text-zinc-300 text-xs font-semibold truncate mt-1.5 flex items-center gap-1.5">
                              <svg className="w-3.5 h-3.5 shrink-0 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <circle cx="12" cy="12" r="10" strokeWidth="2"/>
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2"/>
                              </svg>
                              <span className="tracking-wide text-zinc-300 font-mono">{calculateWorkoutDuration(workout)}</span>
                            </p>
                          </div>
                        </div>

                        {/* Chevron right */}
                        <div className="text-slate-900 dark:text-zinc-200 group-hover:text-yellow-400 transition-colors shrink-0 pr-4 flex items-center">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                          </svg>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-8 text-center text-slate-900 dark:text-zinc-200 bg-[#181b22] rounded-none border-0 text-sm">
                    {t('noWorkouts')}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SUBVIEW 2: WORKOUT PREVIEW (iOS Minimalist Dark)                          */}
          {/* ========================================================================= */}
          {viewMode === 'preview' && currentWorkout && (
            <div className="max-w-xl mx-auto px-4 space-y-4 animate-in slide-in-from-right-4 duration-300">

              {/* Top Bar with Back Arrow */}
              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={() => setViewMode('dashboard')}
                  className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white text-xs font-medium tracking-[-0.01em] px-3 py-2 -ml-2 rounded-full hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors min-h-[44px]"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                  </svg>
                  {t('back')}
                </button>
              </div>

              {/* Day Cover Photo if available */}
              {currentWorkout.image && (
                <div className="relative rounded-[10px] overflow-hidden bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/[0.06] aspect-[21/9] sm:aspect-[16/7] flex flex-col justify-end p-4 shadow-lg">
                  <img
                    key={currentWorkout.image}
                    src={optimizeImageUrl(currentWorkout.image, 900)}
                    alt={currentWorkoutDisplayTitle}
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                </div>
              )}

              {/* Title & Workout Metadata */}
              <div>
                <h1 className="text-3xl sm:text-4xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white leading-tight">
                  {currentWorkoutDisplayTitle}
                </h1>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 font-normal tracking-[-0.01em] mt-2 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5 shrink-0 text-zinc-500 dark:text-zinc-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10" strokeWidth="2"/>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2"/>
                    </svg>
                    <span className="font-mono">{calculateWorkoutDuration(currentWorkout)}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentWorkout.exercises.length} {t('exercisesCount')}</span>
                </p>
                {currentWorkout.warmup && currentWorkout.warmup.trim() !== '' && (
                  <div className="mt-3 px-4 py-3 bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] flex items-start gap-2.5">
                    <span className="text-xs font-medium text-zinc-950 dark:text-zinc-300 shrink-0">
                      {t('warmup')}:
                    </span>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 font-normal leading-relaxed">{currentWorkout.warmup}</p>
                  </div>
                )}
              </div>

              {/* Start Workout Button (Inverted Pill CTA) */}
              <div>
                <button
                  onClick={() => openWorkoutModePrompt()}
                  className="w-full py-4 px-6 bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-black font-display font-semibold text-base tracking-[-0.02em] rounded-full active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg dark:shadow-white/10 min-h-[52px]"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  {t('startWorkout')}
                </button>
              </div>

              {/* Exercises Preview List */}
              <div className="space-y-2.5 pt-1">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 tracking-[-0.01em] block ml-1">
                  {t('exercisesTapToTrain')}
                </span>
                {currentWorkout.exercises.map((entry, idx) => {
                  const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                  const originalEx = libraryMap.get(entry.libraryExerciseId);
                  const libEx = libraryMap.get(activeLibId) || originalEx;
                  const isReplaced = activeLibId !== entry.libraryExerciseId;
                  const coverImg = getExerciseCoverImage(libEx);
                  const hasAlternatives = originalEx?.alternativeExerciseIds && originalEx.alternativeExerciseIds.length > 0;
                  const hasTip = Boolean(entry.customTip || libEx?.tip);

                  const groupMembers = entry.supersetGroupId 
                    ? currentWorkout.exercises.filter(e => e.supersetGroupId === entry.supersetGroupId) 
                    : [];
                  const hasSuperset = Boolean(entry.supersetGroupId);
                  const isLastInGroup = hasSuperset && entry.supersetOrder === groupMembers.length;
                  const firstSetReps = entry.sets[0]?.reps;

                  return (
                    <div key={entry.id || idx} className="space-y-1.5">
                      <div className="bg-zinc-50 hover:bg-zinc-100 dark:bg-[#14161b] dark:hover:bg-[#1c1f26] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] overflow-hidden flex items-center justify-between p-2.5 transition-all group shadow-sm dark:shadow-md">
                        {/* Left & Center */}
                        <div
                          onClick={() => openWorkoutModePrompt(undefined, entry.id)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-[8px] bg-zinc-200 dark:bg-zinc-950 overflow-hidden shrink-0 relative">
                            {coverImg ? (
                              <img
                                src={coverImg}
                                alt={formatExerciseName(libEx?.name)}
                                loading="lazy"
                                decoding="async"
                                onLoad={onYTThumbLoad()}
                                onError={onYTThumbError()}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-zinc-200 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 font-bold text-xs">
                                {(libEx?.name || 'EX').substring(0, 2).toUpperCase()}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 pr-2">
                            {(hasSuperset || isReplaced) && (
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5 text-[11px] font-medium">
                                {hasSuperset && (
                                  <span className="text-amber-600 dark:text-yellow-400">
                                    {groupMembers.length === 3 ? 'Tri-serie' : groupMembers.length > 3 ? 'Circuito' : 'Superserie'}
                                  </span>
                                )}
                                {isReplaced && (
                                  <span className="text-amber-600 dark:text-amber-300">
                                    {t('substitute')}
                                  </span>
                                )}
                              </div>
                            )}
                            <h4 className="font-display font-semibold text-base text-zinc-950 dark:text-white tracking-[-0.02em] leading-snug truncate group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors">
                              {formatExerciseName(libEx?.name || 'Ejercicio')}
                            </h4>

                            <div className="text-xs text-zinc-600 dark:text-zinc-300 font-normal mt-1 font-mono space-y-0.5">
                              <div>{entry.sets.length} {t('series')}</div>
                              {firstSetReps && <div className="text-zinc-900 dark:text-zinc-100 font-semibold">{firstSetReps} reps</div>}
                            </div>
                          </div>
                        </div>

                        {/* Right Column: Actions */}
                        <div className="flex items-center gap-1 shrink-0 pl-2">
                          {hasAlternatives && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!originalEx) return;
                                const alts = (originalEx.alternativeExerciseIds || [])
                                  .map(altId => libraryMap.get(altId))
                                  .filter((l): l is Exercise => Boolean(l));

                                setAltModalExerciseEntry({
                                  entryId: entry.id,
                                  originalExercise: originalEx,
                                  currentExercise: libEx || originalEx,
                                  alternatives: alts
                                });
                              }}
                              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                                isReplaced
                                  ? 'text-amber-600 dark:text-amber-300 bg-amber-500/15'
                                  : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-white/[0.06]'
                              }`}
                              title={t('busyMachine')}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                            </button>
                          )}

                          {hasTip && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                alert(`💡 ${t('coachTipTitle')}\n\n${entry.customTip || libEx?.tip}`);
                              }}
                              className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200 dark:hover:bg-white/[0.06] transition-colors"
                              title={t('tip')}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openWorkoutModePrompt(undefined, entry.id)}
                            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors"
                            title={t('startWorkout')}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {isLastInGroup && (
                        <div className="px-3.5 py-2.5 bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] text-xs text-zinc-600 dark:text-zinc-300 flex items-center justify-between">
                          <span className="text-amber-600 dark:text-yellow-400 font-medium">
                            ⚡ {groupMembers.length === 3 ? t('triset') : groupMembers.length > 3 ? t('circuit') : t('superset')} ({groupMembers.length} {t('exercisesCount')})
                          </span>
                          <span className="text-zinc-600 dark:text-zinc-300 font-mono text-[11px]">
                            {t('transition')}: <strong className="text-zinc-950 dark:text-white">{entry.supersetRest || '0:00'}</strong> · {t('pause')}: <strong className="text-zinc-950 dark:text-white">{entry.supersetFinalRest || '2:30'}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SUBVIEW 3: ACTIVE WORKOUT EXECUTION                                       */}
          {/* ========================================================================= */}
          {viewMode === 'active' && currentWorkout && (
            <div className="max-w-xl mx-auto px-4 space-y-5 animate-in fade-in duration-300">

              {/* Workout Header Bar */}
              <div className="flex items-center justify-between pt-2 pb-1 gap-2">
                <button
                  onClick={() => setViewMode('preview')}
                  className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white text-sm font-display font-semibold tracking-[-0.02em] px-3 py-2 -ml-2 rounded-full hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors min-h-[44px]"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
                  </svg>
                  <span className="truncate max-w-[200px]">{currentWorkoutDisplayTitle}</span>
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-medium text-zinc-600 dark:text-zinc-300">
                    {activeWorkoutLoggedSets} / {activeWorkoutTotalSets}
                  </span>
                  {toggleTheme && (
                    <button
                      type="button"
                      onClick={toggleTheme}
                      aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                      title={isDarkMode ? 'Modo claro' : 'Modo oscuro'}
                      className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] text-zinc-950 dark:text-yellow-400 hover:bg-zinc-200 dark:hover:bg-white/[0.1] flex items-center justify-center transition-colors"
                    >
                      {isDarkMode ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                        </svg>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Numbered Exercise Chips Strip (Compact Mode) */}
              {(() => {
                const activeCompactIdxRaw = groupedWorkoutItems.findIndex((item) =>
                  item.type === 'superset'
                    ? item.members.some((m) => m.id === activeExerciseId)
                    : item.entry.id === activeExerciseId
                );
                const activeCompactIdx = activeCompactIdxRaw >= 0 ? activeCompactIdxRaw : 0;
                const itemsToRender = workoutViewMode === 'compact'
                  ? (groupedWorkoutItems[activeCompactIdx] ? [groupedWorkoutItems[activeCompactIdx]] : [])
                  : groupedWorkoutItems;

                return (
                  <>
                    {workoutViewMode === 'compact' && groupedWorkoutItems.length > 0 && (
                      <nav
                        aria-label="Ejercicios del entrenamiento"
                        className="sticky top-2 z-30 flex flex-wrap items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-[14px] bg-white/90 dark:bg-[#14161b]/90 backdrop-blur-xl border border-zinc-200 dark:border-white/[0.08] shadow-md"
                      >
                        {groupedWorkoutItems.map((item, idx) => {
                          const members = item.type === 'superset' ? item.members : [item.entry];
                          let total = 0;
                          let done = 0;
                          members.forEach((m) => {
                            const activeLibId = exerciseOverrides[m.id] || m.libraryExerciseId;
                            const isRep = activeLibId !== m.libraryExerciseId;
                            (m.sets || []).forEach((s) => {
                              total++;
                              const sKey = isRep ? `${s.id}_${activeLibId}` : s.id;
                              const isSetDone = completedSets[sKey] !== undefined
                                ? !!completedSets[sKey]
                                : (completedSets[s.id] !== undefined ? !!completedSets[s.id] : !!completedSets[`${s.id}_${activeLibId}`]);
                              if (isSetDone) done++;
                            });
                          });
                          const allDone = total > 0 && done === total;
                          const partial = done > 0 && done < total;
                          const isSelectedChip = idx === activeCompactIdx;

                          return (
                            <button
                              key={item.type === 'superset' ? `chip-ss-${item.groupId}` : `chip-${item.entry.id}`}
                              type="button"
                              onClick={() => setActiveExerciseId(members[0].id)}
                              className={`h-8 min-w-[34px] px-2.5 rounded-full text-xs font-mono font-bold flex items-center justify-center gap-1 shrink-0 border transition-all ${
                                allDone
                                  ? 'bg-emerald-500 border-emerald-500 text-white'
                                  : isSelectedChip
                                  ? 'bg-zinc-950 border-zinc-950 text-white dark:bg-white dark:border-white dark:text-black shadow-sm'
                                  : partial
                                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-zinc-100 dark:bg-white/[0.06] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                              } ${isSelectedChip && allDone ? 'ring-2 ring-zinc-950 dark:ring-white ring-offset-1 dark:ring-offset-[#14161b]' : ''}`}
                            >
                              <span>{idx + 1}</span>
                              {item.type === 'superset' && <span className="text-[10px]">⚡</span>}
                            </button>
                          );
                        })}
                      </nav>
                    )}

                    {/* Warmup notice if exists */}
                    {currentWorkout.warmup && currentWorkout.warmup.trim() !== '' && (
                      <div className="px-4 py-3 bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] flex items-start gap-2.5">
                        <span className="text-xs font-medium text-zinc-950 dark:text-zinc-300 shrink-0">
                          {t('warmup')}:
                        </span>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 font-normal leading-relaxed">{currentWorkout.warmup}</p>
                      </div>
                    )}

                    {/* Exercise Cards */}
                    <div className={workoutViewMode === 'compact' ? 'space-y-3' : 'space-y-6'}>
                      {itemsToRender.map((item) => {
                  if (item.type === 'superset') {
                    const activeMemberId = selectedSupersetTab[item.groupId] || item.members[0].id;
                    const activeMember = item.members.find(m => m.id === activeMemberId) || item.members[0];
                    const activeLibId = exerciseOverrides[activeMember.id] || activeMember.libraryExerciseId;
                    const originalEx = libraryMap.get(activeMember.libraryExerciseId);
                    const libEx = libraryMap.get(activeLibId) || originalEx;
                    const isReplaced = activeLibId !== activeMember.libraryExerciseId;
                    const embed = getEmbedVideo(libEx?.videoUrl);
                    const tipText = activeMember.customTip || libEx?.tip;
                    const hasAlternatives = originalEx?.alternativeExerciseIds && originalEx.alternativeExerciseIds.length > 0;
                    const hasAnyWarmups = item.members.some(m => (m.sets || []).some(s => s.type === 'warmup'));
                    const maxWorkingRounds = Math.max(...item.members.map(m => (m.sets || []).filter(s => s.type !== 'warmup').length), 1);
                    const rounds = Array.from({ length: maxWorkingRounds }, (_, rIdx) => rIdx);

                    return (
                      <div
                        key={`superset-${item.groupId}`}
                        className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-4 sm:p-5 shadow-sm dark:shadow-lg space-y-5"
                      >
                        {/* Anchor invisibles para scrollIntoView si se navega directo a un ejercicio */}
                        {item.members.map(m => (
                          <div key={m.id} id={`exercise-${m.id}`} className="scroll-mt-6" />
                        ))}

                        {/* 1. Header de la Superserie / Triserie */}
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-medium tracking-[-0.01em] bg-zinc-950 text-white dark:bg-white dark:text-black px-3 py-1 rounded-full flex items-center gap-1.5 shadow-sm">
                                <span>⚡</span>
                                <span>{item.members.length === 2 ? t('superset') : item.members.length === 3 ? t('triset') : t('circuit')}</span>
                                <span className="text-zinc-300 dark:text-zinc-600 font-medium">· {item.members.length}</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                              <span>{t('transition')} <strong className="text-zinc-950 dark:text-white font-mono">{item.members[0]?.supersetRest || '0:00'}</strong></span>
                              <span aria-hidden="true">·</span>
                              <span>{t('roundRest')} <strong className="text-zinc-950 dark:text-white font-mono">{item.members[0]?.supersetFinalRest || '2:30'}</strong></span>
                            </div>
                          </div>

                          {/* Selector de pestañas para ver detalles / video de cada ejercicio */}
                          <div className="mt-4 pt-3.5 border-t border-zinc-200 dark:border-white/[0.06]">
                            <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2.5 flex items-center justify-between">
                              <span>{t('circuitExercises')}</span>
                              <span className="text-zinc-500 dark:text-zinc-200 text-[11px]">{t('tapForTips')}</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {item.members.map((member) => {
                                const mLibId = exerciseOverrides[member.id] || member.libraryExerciseId;
                                const mOrig = libraryMap.get(member.libraryExerciseId);
                                const mEx = libraryMap.get(mLibId) || mOrig;
                                const mReplaced = mLibId !== member.libraryExerciseId;
                                const isSelected = activeMemberId === member.id;

                                return (
                                  <button
                                    key={member.id}
                                    type="button"
                                    onClick={() => setSelectedSupersetTab(prev => ({ ...prev, [item.groupId]: member.id }))}
                                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-[8px] text-left transition-all border min-h-[44px] ${
                                      isSelected
                                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-black dark:border-white shadow-sm'
                                        : 'bg-white border-zinc-200 text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 dark:bg-black/30 dark:border-white/[0.06] dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <span className="font-display font-semibold text-xs tracking-[-0.01em] block truncate">
                                        {formatExerciseName(mEx?.name || 'Ejercicio')}
                                      </span>
                                      {mReplaced && (
                                        <span className={`text-[10px] font-medium block mt-0.5 ${isSelected ? 'text-amber-300 dark:text-amber-700' : 'text-amber-600 dark:text-amber-400'}`}>
                                          {t('substituteActive')}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* 2. Detalle / Video del Ejercicio seleccionado en la Superserie */}
                        <div className="bg-white dark:bg-black/30 p-3.5 sm:p-4 rounded-[10px] border border-zinc-200 dark:border-white/[0.06] space-y-3.5">
                          <div className="flex flex-col gap-2.5">
                            <h4 className="font-display font-semibold text-lg sm:text-xl text-zinc-950 dark:text-white tracking-[-0.03em] leading-snug break-words">
                              {formatExerciseName(libEx?.name)}
                            </h4>

                            <div className="flex items-center gap-1.5 flex-wrap max-w-full">
                              {hasAlternatives && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!originalEx) return;
                                    const alts = (originalEx.alternativeExerciseIds || [])
                                      .map(altId => libraryMap.get(altId))
                                      .filter((l): l is Exercise => Boolean(l));

                                    setAltModalExerciseEntry({
                                      entryId: activeMember.id,
                                      originalExercise: originalEx,
                                      currentExercise: libEx || originalEx,
                                      alternatives: alts
                                    });
                                  }}
                                  className={`flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-all min-h-[32px] shrink-0 ${
                                    isReplaced
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                      : 'bg-zinc-100 text-zinc-700 hover:text-zinc-950 border-zinc-200 hover:bg-zinc-200 dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:text-white dark:border-white/[0.08] dark:hover:bg-white/[0.1]'
                                  }`}
                                  title={t('busyMachine')}
                                >
                                  <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                                  </svg>
                                  <span>{isReplaced ? t('changeAlt') : t('busyShort')}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setHistoryExerciseId(libEx?.id || activeMember.libraryExerciseId)}
                                className="flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 bg-zinc-100 hover:bg-zinc-200 border-zinc-200 dark:text-zinc-300 dark:hover:text-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] px-2.5 py-1 rounded-full border dark:border-white/[0.08] transition-colors min-h-[32px] shrink-0"
                              >
                                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>{t('viewHistory')}</span>
                              </button>
                            </div>
                          </div>

                          {/* Video */}
                          {embed && (
                            <div className="relative w-full aspect-video rounded-[10px] overflow-hidden bg-black border border-zinc-200 dark:border-white/[0.06] shadow-lg">
                              {embed.type === 'youtube' ? (
                                renderYouTubePlayer(
                                  `${activeMember.id}_${libEx?.id || ''}`,
                                  libEx?.videoUrl,
                                  embed,
                                  formatExerciseName(libEx?.name) || 'Video'
                                )
                              ) : embed.type === 'vimeo' ? (
                                <iframe
                                  src={embed.src}
                                  title={formatExerciseName(libEx?.name) || 'Video'}
                                  loading="lazy"
                                  className="w-full h-full border-0"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                />
                              ) : embed.type === 'direct' ? (
                                <video src={embed.src} controls playsInline loop className="w-full h-full object-contain" />
                              ) : (
                                <a
                                  href={embed.src}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full h-full flex flex-col items-center justify-center text-zinc-200 hover:text-white p-4 text-center transition-colors"
                                >
                                  <svg className="w-10 h-10 mb-2 text-zinc-300" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M8 5v14l11-7z" />
                                  </svg>
                                  <span className="text-xs font-medium">{t('watchVideo')}</span>
                                </a>
                              )}
                            </div>
                          )}

                          {/* Coach Tip si tiene */}
                          {tipText && (
                            <div className="p-3 bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
                              <span className="text-sm">💡</span>
                              <div>
                                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 block">{t('tip')}</span>
                                <p className="mt-0.5 text-zinc-900 dark:text-zinc-200 leading-relaxed">{tipText}</p>
                              </div>
                            </div>
                          )}

                          {/* Notas del ejercicio activo */}
                          <div>
                            <textarea
                              placeholder={`${t('addNoteFor')} ${formatExerciseName(libEx?.name) || t('thisExercise')}...`}
                              value={feelings[activeMember.id] || ''}
                              onChange={(e) => handleFeelingsChange(activeMember.id, e.target.value)}
                              className="w-full bg-zinc-50 dark:bg-black/40 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-3 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-white/30 resize-none h-16"
                            />
                          </div>
                        </div>

                        {/* 3. APROXIMACIONES / ENTRADA EN CALOR (Si algún ejercicio de la superserie tiene series warmup) */}
                        {hasAnyWarmups && (
                          <div className="bg-blue-50 dark:bg-blue-500/[0.05] border border-blue-200 dark:border-blue-500/20 rounded-[10px] overflow-hidden space-y-3 p-3.5 sm:p-4">
                            <div className="flex items-center justify-between pb-2.5 border-b border-blue-200 dark:border-blue-500/15">
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />
                                <span className="text-xs font-display font-semibold tracking-[-0.01em] text-blue-700 dark:text-blue-300">
                                  {t('warmupEntry')}
                                </span>
                              </div>
                              <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                                {t('beforeRounds')}
                              </span>
                            </div>

                            {item.members.map((member) => {
                              const memberWarmups = (member.sets || []).filter(s => s.type === 'warmup');
                              if (memberWarmups.length === 0) return null;

                              const mLibId = exerciseOverrides[member.id] || member.libraryExerciseId;
                              const mOrig = libraryMap.get(member.libraryExerciseId);
                              const mEx = libraryMap.get(mLibId) || mOrig;
                              const mReplaced = mLibId !== member.libraryExerciseId;

                              return (
                                <div key={`warmup-${member.id}`} className="space-y-2">
                                  <div className="flex items-center gap-2 pt-1 px-1">
                                    <span className="font-display font-semibold text-xs text-zinc-950 dark:text-white tracking-[-0.01em] truncate">
                                      {formatExerciseName(mEx?.name)}
                                    </span>
                                    <span className="text-[10px] font-medium text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 px-2.5 py-0.5 rounded-full ml-auto shrink-0">
                                      {memberWarmups.length} {memberWarmups.length === 1 ? t('approxSingular') : t('approxPlural')}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1.5 px-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-300 uppercase tracking-wider">
                                    <div className="w-4 sm:w-5 shrink-0 text-center font-mono">#</div>
                                    {routine.enabledMetrics.reps && <div className="flex-1 min-w-0 text-center">{t('reps')}</div>}
                                    {routine.enabledMetrics.kg && <div className="flex-[1.15] min-w-0 text-center">{t('kg')}</div>}
                                    {routine.enabledMetrics.rir && <div className="w-9 sm:w-10 shrink-0 text-center">{t('rir')}</div>}
                                    <div className="w-9 sm:w-10 shrink-0 text-center">{t('ok')}</div>
                                  </div>

                                  {memberWarmups.map((set, wIdx) => {
                                    const setKey = mReplaced ? `${set.id}_${mLibId}` : set.id;
                                    const isDone = completedSets[setKey] !== undefined ? !!completedSets[setKey] : (completedSets[set.id] !== undefined ? !!completedSets[set.id] : !!completedSets[`${set.id}_${mLibId}`]);
                                    const autoFilled = getAutoFilledWeightAndReps(setKey, set, mLibId, mReplaced, wIdx);
                                    const currentWeight = autoFilled.weight;
                                    const currentReps = autoFilled.reps;

                                    return (
                                      <div
                                        key={set.id}
                                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[8px] border transition-all ${
                                          isDone ? 'bg-emerald-500/15 border-emerald-500/35' : 'bg-white dark:bg-black/30 border-blue-200 dark:border-blue-500/15'
                                        }`}
                                      >
                                        <div className="w-4 sm:w-5 shrink-0 text-center font-medium text-[11px] font-mono text-blue-600 dark:text-blue-400">
                                          {wIdx + 1}
                                        </div>

                                        {routine.enabledMetrics.reps && (
                                          <div className="flex-1 min-w-0">
                                            <input
                                              type="text"
                                              value={currentReps}
                                              onChange={(e) => handleRepsChange(setKey, e.target.value, mLibId, wIdx)}
                                              placeholder={set.reps || '10'}
                                              className="w-full bg-zinc-50 dark:bg-black/45 border border-zinc-300 dark:border-white/[0.06] rounded-[8px] py-1.5 px-1 text-center font-bold text-[13px] sm:text-sm tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-400 font-mono"
                                            />
                                          </div>
                                        )}

                                        {routine.enabledMetrics.kg && (
                                          <div className="flex-[1.15] min-w-0">
                                            <input
                                              type="text"
                                              value={currentWeight}
                                              onChange={(e) => handleWeightsChange(setKey, e.target.value, mLibId, wIdx)}
                                              placeholder={mReplaced ? '0' : set.kg}
                                              className="w-full bg-zinc-50 dark:bg-black/45 border border-zinc-300 dark:border-white/[0.06] rounded-[8px] py-1.5 px-1 text-center font-bold text-[13px] sm:text-sm tabular-nums text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-400 font-mono"
                                            />
                                          </div>
                                        )}

                                        {routine.enabledMetrics.rir && (
                                          <div className="w-9 sm:w-10 shrink-0 text-center text-xs font-medium text-zinc-600 dark:text-zinc-300 font-mono">
                                            {set.rir || '-'}
                                          </div>
                                        )}

                                        <div className="w-9 sm:w-10 shrink-0 flex justify-center">
                                          <button
                                            type="button"
                                            onClick={() => handleSetToggle(setKey, set.rest || '1:30', set.id, mLibId, currentWeight, currentReps, wIdx)}
                                            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                                              isDone
                                                ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                                                : 'border-blue-400/50 bg-blue-500/10 text-transparent hover:border-blue-500'
                                            }`}
                                          >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                            </svg>
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* 4. TABLA DE TRACKING ORGANIZADA POR RONDAS (Solo series efectivas) */}
                        <div className="space-y-4 pt-1">
                          {rounds.map((roundIdx) => {
                            const isRoundFullyCompleted = item.members.every(member => {
                              const memberWorkingSets = (member.sets || []).filter(s => s.type !== 'warmup');
                              const s = memberWorkingSets[roundIdx];
                              if (!s) return true;
                              const aId = exerciseOverrides[member.id] || member.libraryExerciseId;
                              const sKey = aId !== member.libraryExerciseId ? `${s.id}_${aId}` : s.id;
                              return completedSets[sKey] !== undefined ? !!completedSets[sKey] : (completedSets[s.id] !== undefined ? !!completedSets[s.id] : !!completedSets[`${s.id}_${aId}`]);
                            });

                            return (
                              <div
                                key={`round-${roundIdx}`}
                                className={`border rounded-[10px] overflow-hidden transition-all ${
                                  isRoundFullyCompleted
                                    ? 'bg-emerald-500/[0.08] border-emerald-500/30'
                                    : 'bg-white dark:bg-black/25 border-zinc-200 dark:border-white/[0.06]'
                                }`}
                              >
                                {/* Header de la Ronda */}
                                <div className={`py-2.5 px-3.5 flex items-center justify-between border-b ${
                                  isRoundFullyCompleted
                                    ? 'bg-emerald-500/10 border-emerald-500/20'
                                    : 'bg-zinc-50 dark:bg-white/[0.03] border-zinc-200 dark:border-white/[0.06]'
                                }`}>
                                  <div className="flex items-center gap-2">
                                    <span className={`w-2 h-2 rounded-full ${isRoundFullyCompleted ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-zinc-900 dark:bg-white/70'}`} />
                                    <span className="text-xs font-display font-semibold tracking-[-0.01em] text-zinc-950 dark:text-white">
                                      {t('roundLabel')} {roundIdx + 1} <span className="text-zinc-500 dark:text-zinc-200 font-normal">{t('of')} {maxWorkingRounds}</span>
                                    </span>
                                  </div>

                                  {isRoundFullyCompleted && (
                                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                      ✓ {t('roundComplete')}
                                    </span>
                                  )}
                                </div>

                                {/* Ejercicios de esta ronda */}
                                <div className="p-3 space-y-3">
                                  {/* Encabezado de columnas */}
                                  <div className="flex items-center gap-1.5 px-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-300 uppercase tracking-wider">
                                    <div className="w-4 sm:w-5 shrink-0 text-center font-mono">#</div>
                                    {routine.enabledMetrics.reps && <div className="flex-1 min-w-0 text-center">{t('reps')}</div>}
                                    {routine.enabledMetrics.kg && <div className="flex-[1.15] min-w-0 text-center">{t('kg')}</div>}
                                    {routine.enabledMetrics.rir && <div className="w-9 sm:w-10 shrink-0 text-center">{t('rir')}</div>}
                                    <div className="w-9 sm:w-10 shrink-0 text-center">{t('ok')}</div>
                                  </div>

                                  {item.members.map((member, mIdx) => {
                                    const memberWorkingSets = (member.sets || []).filter(s => s.type !== 'warmup');
                                    const set = memberWorkingSets[roundIdx];
                                    if (!set) return null;

                                    const mLibId = exerciseOverrides[member.id] || member.libraryExerciseId;
                                    const mOrig = libraryMap.get(member.libraryExerciseId);
                                    const mEx = libraryMap.get(mLibId) || mOrig;
                                    const mReplaced = mLibId !== member.libraryExerciseId;
                                    const setKey = mReplaced ? `${set.id}_${mLibId}` : set.id;
                                    const isDone = completedSets[setKey] !== undefined ? !!completedSets[setKey] : (completedSets[set.id] !== undefined ? !!completedSets[set.id] : !!completedSets[`${set.id}_${mLibId}`]);
                                    const memberWarmupsCount = (member.sets || []).filter(s => s.type === 'warmup').length;
                                    const setIdxInEntry = memberWarmupsCount + roundIdx;
                                    const autoFilled = getAutoFilledWeightAndReps(setKey, set, mLibId, mReplaced, setIdxInEntry);
                                    const currentWeight = autoFilled.weight;
                                    const currentReps = autoFilled.reps;
                                    const isWarmupSet = false;
                                    // Determinar si este ejercicio es efectivamente el último con serie en esta ronda
                                    const isLastInRound = !item.members.slice(mIdx + 1).some(nextMember => {
                                      const nextWorkingSets = (nextMember.sets || []).filter(s => s.type !== 'warmup');
                                      return !!nextWorkingSets[roundIdx];
                                    });

                                    const groupSupersetRest = member.supersetRest || item.members.find(m => m.supersetRest)?.supersetRest || '0:00';
                                    const groupFinalRest = member.supersetFinalRest || item.members.find(m => m.supersetFinalRest)?.supersetFinalRest || '2:30';
                                    const effectiveRest = isLastInRound
                                      ? groupFinalRest
                                      : (groupSupersetRest && groupSupersetRest !== '0:00' ? groupSupersetRest : (set.rest && set.rest !== '2:00' && set.rest !== '0:00' ? set.rest : '0:00'));

                                    return (
                                      <div key={set.id} className="space-y-1.5">
                                        {/* Título del ejercicio en la ronda */}
                                        <div className="flex items-center justify-between gap-2 pt-1 px-1">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="font-display font-semibold text-xs text-zinc-950 dark:text-white tracking-[-0.01em] truncate">
                                              {formatExerciseName(mEx?.name)}
                                            </span>
                                          </div>
                                          {isWarmupSet && (
                                            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                              {t('warmupBadge')}
                                            </span>
                                          )}
                                        </div>

                                        {/* Fila de la serie */}
                                        <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[8px] border transition-all ${
                                          isDone
                                            ? 'bg-emerald-500/15 border-emerald-500/35'
                                            : isWarmupSet ? 'bg-blue-50 dark:bg-blue-500/[0.06] border-blue-200 dark:border-blue-500/15' : 'bg-zinc-50 dark:bg-white/[0.03] border-zinc-200 dark:border-white/[0.05]'
                                        }`}>
                                          <div className="w-4 sm:w-5 shrink-0 text-center font-medium text-xs font-mono text-zinc-600 dark:text-zinc-300">
                                            {roundIdx + 1}
                                          </div>

                                          {routine.enabledMetrics.reps && (
                                            <div className="flex-1 min-w-0">
                                              <SetMetricStepper
                                                value={currentReps}
                                                placeholder={set.reps || '10'}
                                                step={1}
                                                inputMode="numeric"
                                                ariaLabel={t('repsAria')}
                                                onChange={(val) => handleRepsChange(setKey, val, mLibId, setIdxInEntry)}
                                              />
                                            </div>
                                          )}

                                          {routine.enabledMetrics.kg && (
                                            <div className="flex-[1.15] min-w-0">
                                              <SetMetricStepper
                                                value={currentWeight}
                                                placeholder={mReplaced ? '0' : set.kg}
                                                step={2.5}
                                                inputMode="decimal"
                                                ariaLabel={t('kgAria')}
                                                onChange={(val) => handleWeightsChange(setKey, val, mLibId, setIdxInEntry)}
                                              />
                                            </div>
                                          )}

                                          {routine.enabledMetrics.rir && (() => {
                                            const hasLoggedRir = clientRir[setKey] !== undefined;
                                            const actualRir = hasLoggedRir ? clientRir[setKey] : (set.rir || '-');
                                            return (
                                              <div className="w-9 sm:w-10 shrink-0 flex justify-center">
                                                <button
                                                  type="button"
                                                  onClick={() => setRirPickerTarget({
                                                    setKey,
                                                    plannedRir: set.rir || '-',
                                                    currentRir: hasLoggedRir ? clientRir[setKey] : (set.rir || ''),
                                                    exerciseName: formatExerciseName(mEx?.name || 'Ejercicio'),
                                                    onSelectComplete: () => {
                                                      if (!isDone) {
                                                        handleSetToggle(setKey, effectiveRest, set.id, mLibId, currentWeight, currentReps, setIdxInEntry);
                                                        if (!isLastInRound) {
                                                          const nextMember = item.members.slice(mIdx + 1).find(nm => {
                                                            const nw = (nm.sets || []).filter(s => s.type !== 'warmup');
                                                            return !!nw[roundIdx];
                                                          });
                                                          if (nextMember) {
                                                            setSelectedSupersetTab(prev => ({ ...prev, [item.groupId]: nextMember.id }));
                                                          }
                                                        }
                                                      }
                                                    }
                                                  })}
                                                  className={`w-9 h-8 sm:h-9 flex items-center justify-center rounded-[8px] text-xs font-semibold font-mono border transition-colors ${getRirBadgeStyle(actualRir, hasLoggedRir)}`}
                                                  title={t('tapToLogRir')}
                                                >
                                                  {actualRir}
                                                </button>
                                              </div>
                                            );
                                          })()}

                                          <div className="w-9 sm:w-10 shrink-0 flex justify-center">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                handleSetToggle(setKey, effectiveRest, set.id, mLibId, currentWeight, currentReps, setIdxInEntry);
                                                // Cambiar la pestaña de la superserie hacia el siguiente ejercicio de la ronda para mostrar sus datos
                                                if (!isLastInRound) {
                                                  const nextMember = item.members.slice(mIdx + 1).find(nm => {
                                                    const nw = (nm.sets || []).filter(s => s.type !== 'warmup');
                                                    return !!nw[roundIdx];
                                                  });
                                                  if (nextMember) {
                                                    setSelectedSupersetTab(prev => ({ ...prev, [item.groupId]: nextMember.id }));
                                                  }
                                                }
                                              }}
                                              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                                                isDone
                                                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                                                  : 'border-zinc-300 bg-white dark:border-white/20 dark:bg-white/[0.04] text-transparent hover:border-zinc-500 dark:hover:border-white/50'
                                              }`}
                                            >
                                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                              </svg>
                                            </button>
                                          </div>
                                        </div>

                                        {/* Dropsets & Rest-Pauses */}
                                        {renderSubSetRows(set, setKey)}

                                        {/* Transición entre ejercicios de la misma ronda */}
                                        {!isLastInRound && (
                                          <div className="py-1.5 px-3 rounded-[8px] bg-zinc-100 dark:bg-white/[0.03] text-[11px] text-zinc-600 dark:text-zinc-300 flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                            <span>{t('transition')} <strong className="text-zinc-950 dark:text-white font-mono">{member.supersetRest || '0:00'}</strong></span>
                                          </div>
                                        )}

                                        {/* Fin de ronda en el último ejercicio */}
                                        {isLastInRound && (
                                          <div className="mt-1 py-2 px-3 rounded-[8px] bg-zinc-100 dark:bg-white/[0.05] text-xs text-zinc-700 dark:text-zinc-200 flex items-center justify-between">
                                            <span className="font-medium">{t('endOfRound')} {roundIdx + 1}</span>
                                            <span className="text-zinc-600 dark:text-zinc-300">{t('pause')} <strong className="text-zinc-950 dark:text-white font-mono">{member.supersetFinalRest || '2:30'}</strong></span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  // Ejercicio regular individual
                  const entry = item.entry;
                  const eIdx = item.originalIndex;
                  const activeLibId = exerciseOverrides[entry.id] || entry.libraryExerciseId;
                  const originalEx = libraryMap.get(entry.libraryExerciseId);
                  const libEx = libraryMap.get(activeLibId) || originalEx;
                  const isReplaced = activeLibId !== entry.libraryExerciseId;
                  const isCollapsed = !!collapsedExercises[entry.id];
                  const embed = getEmbedVideo(libEx?.videoUrl);
                  const tipText = entry.customTip || libEx?.tip;
                  const hasAlternatives = originalEx?.alternativeExerciseIds && originalEx.alternativeExerciseIds.length > 0;
                  const hasSuperset = false;
                  const groupMembers: typeof currentWorkout.exercises = [];
                  const isLastInGroup = false;

                  return (
                    <div
                      id={`exercise-${entry.id}`}
                      key={entry.id || eIdx}
                      className={`bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] shadow-sm dark:shadow-lg transition-all scroll-mt-16 ${
                        workoutViewMode === 'compact' ? 'p-2.5 sm:p-3.5' : 'p-3 sm:p-4'
                      }`}
                    >
                      {/* Exercise Header */}
                      <div className="mb-4">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <h3 className="text-xl sm:text-2xl font-display font-semibold text-zinc-950 dark:text-white tracking-[-0.03em] leading-snug break-words">
                              {formatExerciseName(libEx?.name || 'Ejercicio')}
                            </h3>
                            {isReplaced && originalEx && (
                              <span className="text-xs text-zinc-600 dark:text-zinc-300 block mt-1">
                                {t('replaces')}: <strong className="text-zinc-900 dark:text-zinc-200">{formatExerciseName(originalEx.name)}</strong>
                              </span>
                            )}
                          </div>

                          <button
                            onClick={() => setCollapsedExercises(prev => ({ ...prev, [entry.id]: !prev[entry.id] }))}
                            aria-label={isCollapsed ? 'Expandir ejercicio' : 'Cerrar ejercicio'}
                            title={isCollapsed ? 'Expandir' : 'Contraer'}
                            className="w-8 h-8 shrink-0 mt-0.5 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white rounded-full bg-white hover:bg-zinc-100 border border-zinc-200 dark:border-transparent dark:bg-white/[0.05] dark:hover:bg-white/[0.1] transition-colors"
                          >
                            <svg
                              className={`w-4 h-4 transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`}
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 15l7-7 7 7" />
                            </svg>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap mt-2.5 max-w-full">
                          {isReplaced && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-300 mr-1">
                              {t('substituteActive')}
                            </span>
                          )}

                          {hasAlternatives && (
                            <button
                              onClick={() => {
                                if (!originalEx) return;
                                const alts = (originalEx.alternativeExerciseIds || [])
                                  .map(altId => libraryMap.get(altId))
                                  .filter((l): l is Exercise => Boolean(l));

                                setAltModalExerciseEntry({
                                  entryId: entry.id,
                                  originalExercise: originalEx,
                                  currentExercise: libEx || originalEx,
                                  alternatives: alts
                                });
                              }}
                              className={`flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-all min-h-[32px] shrink-0 ${
                                isReplaced
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                  : 'bg-white text-zinc-700 hover:text-zinc-950 border-zinc-200 hover:bg-zinc-100 dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:text-white dark:border-white/[0.08] dark:hover:bg-white/[0.1]'
                              }`}
                              title={t('busyMachine')}
                            >
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                              </svg>
                              <span>{isReplaced ? t('changeAlt') : t('busyShort')}</span>
                            </button>
                          )}

                          <button
                            onClick={() => setHistoryExerciseId(libEx?.id || entry.libraryExerciseId)}
                            className="flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-950 bg-white hover:bg-zinc-100 border-zinc-200 dark:text-zinc-300 dark:hover:text-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] px-2.5 py-1 rounded-full border dark:border-white/[0.08] transition-colors min-h-[32px] shrink-0"
                          >
                            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>{t('viewHistory')}</span>
                          </button>
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className={workoutViewMode === 'compact' ? 'space-y-2.5' : 'space-y-4'}>
                          {/* EMBEDDED VIDEO PLAYER */}
                          {embed && (
                            <div className="relative w-full aspect-video rounded-[10px] overflow-hidden bg-black border border-zinc-200 dark:border-white/[0.06] shadow-lg">
                              {embed.type === 'youtube' ? (
                                renderYouTubePlayer(
                                  `${entry.id}_${libEx?.id || ''}`,
                                  libEx?.videoUrl,
                                  embed,
                                  formatExerciseName(libEx?.name) || 'Video'
                                )
                              ) : embed.type === 'vimeo' ? (
                                <iframe
                                  src={embed.src}
                                  title={formatExerciseName(libEx?.name) || 'Video'}
                                  loading="lazy"
                                  className="w-full h-full border-0"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                />
                              ) : embed.type === 'direct' ? (
                                <video
                                  src={embed.src}
                                  controls
                                  playsInline
                                  loop
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <a
                                  href={embed.src}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-full h-full flex flex-col items-center justify-center text-zinc-200 hover:text-white p-4 text-center transition-colors"
                                >
                                  <svg className="w-10 h-10 mb-2 text-zinc-300" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M8 5v14l11-7z" />
                                  </svg>
                                  <span className="text-xs font-medium">{t('watchVideo')}</span>
                                </a>
                              )}
                            </div>
                          )}

                          {/* Coach Tip Box */}
                          {tipText && (
                            <div className="p-3.5 bg-white dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] flex items-start gap-2.5">
                              <span className="text-sm">💡</span>
                              <div className="min-w-0">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                                  {t('tip')}
                                </span>
                                <p className="text-xs text-zinc-800 dark:text-zinc-200 mt-0.5 leading-relaxed font-normal">
                                  {tipText}
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Referencia de Peso Histórico */}
                          {(() => {
                            const record = getExerciseRecord(activeLibId);
                            if (!record) return null;
                            return (
                              <div className="px-3.5 py-2.5 bg-white dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] flex items-center justify-between text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{t('lastSession')}:</span>
                                  <span className="font-mono font-bold text-zinc-950 dark:text-white text-xs">{record.lastKg} kg</span>
                                  {record.lastReps && <span className="text-zinc-600 dark:text-zinc-300 font-mono text-[11px]">× {record.lastReps} reps</span>}
                                  {record.lastDate && <span className="text-zinc-500 dark:text-zinc-400 text-[10px]">({record.lastDate})</span>}
                                </div>
                                {record.bestKg > record.lastKg && (
                                  <div className="hidden sm:flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-[11px]">
                                    <span>{t('bestRecord')}:</span>
                                    <span className="font-mono font-bold text-zinc-950 dark:text-white">{record.bestKg} kg</span>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Sets List */}
                          <div className="space-y-4 pt-2">
                            {((libEx?.muscleGroup || '').toLowerCase() === 'cardio' || (libEx?.name || '').toLowerCase().includes('cardio') || (libEx?.name || '').toLowerCase().includes('eliptica') || (libEx?.name || '').toLowerCase().includes('elíptica')) ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-300 uppercase tracking-wider">
                                  <div className="col-span-1 text-center font-mono">#</div>
                                  <div className="col-span-4 text-center">{t('cardioTime')}</div>
                                  <div className="col-span-4 text-center">{t('cardioIntensity')}</div>
                                  <div className="col-span-3 text-center">{t('ok')}</div>
                                </div>
                                {entry.sets.map((set, idx) => {
                                  const isReplaced = activeLibId !== entry.libraryExerciseId;
                                  const setKey = isReplaced ? `${set.id}_${activeLibId}` : set.id;
                                  const isDone = completedSets[setKey] !== undefined ? !!completedSets[setKey] : (completedSets[set.id] !== undefined ? !!completedSets[set.id] : !!completedSets[`${set.id}_${activeLibId}`]);
                                  const minutesVal = clientCardioMinutes[setKey] !== undefined ? clientCardioMinutes[setKey] : (clientCardioMinutes[set.id] !== undefined ? clientCardioMinutes[set.id] : (set.cardioMinutes || set.reps || '20'));
                                  const intensityVal = clientCardioIntensity[setKey] !== undefined ? clientCardioIntensity[setKey] : (clientCardioIntensity[set.id] !== undefined ? clientCardioIntensity[set.id] : (set.cardioIntensity || 'Moderada'));

                                  return (
                                    <div
                                      key={set.id}
                                      className={`grid grid-cols-12 gap-2 items-center p-2.5 rounded-[10px] border transition-all ${
                                        isDone ? 'bg-emerald-500/15 border-emerald-500/35' : 'bg-white dark:bg-white/[0.03] border-zinc-200 dark:border-white/[0.05]'
                                      }`}
                                    >
                                      <div className="col-span-1 text-center font-medium text-xs font-mono text-zinc-600 dark:text-zinc-300">
                                        {idx + 1}
                                      </div>
                                      <div className="col-span-4">
                                        <div className="flex items-center justify-center bg-zinc-50 dark:bg-black/40 rounded-[8px] px-2 py-2 border border-zinc-300 dark:border-white/[0.06]">
                                          <input
                                            type="text"
                                            value={minutesVal}
                                            onChange={(e) => handleCardioMinutesChange(setKey, e.target.value)}
                                            placeholder="20"
                                            className="w-12 bg-transparent text-center font-bold text-sm text-zinc-950 dark:text-white focus:outline-none font-mono"
                                          />
                                          <span className="text-[10px] font-normal text-zinc-500 dark:text-zinc-400 ml-1">min</span>
                                        </div>
                                      </div>
                                      <div className="col-span-4">
                                        <select
                                          value={intensityVal}
                                          onChange={(e) => handleCardioIntensityChange(setKey, e.target.value)}
                                          className="w-full bg-zinc-50 dark:bg-black/40 rounded-[8px] border border-zinc-300 dark:border-white/[0.06] text-center font-medium text-xs text-zinc-950 dark:text-white py-2.5 px-1 focus:outline-none cursor-pointer appearance-none"
                                        >
                                          <option value="Baja">{t('intensityLow')}</option>
                                          <option value="Moderada">{t('intensityMod')}</option>
                                          <option value="Alta">{t('intensityHigh')}</option>
                                          <option value="HIIT">HIIT</option>
                                        </select>
                                      </div>
                                      <div className="col-span-3 flex justify-center">
                                        <button
                                          onClick={() => handleSetToggle(setKey, '0:00', set.id)}
                                          className={`w-11 h-11 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                                            isDone
                                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                                              : 'border-zinc-300 bg-white dark:border-white/20 dark:bg-white/[0.04] text-transparent hover:border-zinc-500 dark:hover:border-white/50'
                                          }`}
                                        >
                                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                          </svg>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                            <>
                            {/* Table Header */}
                            <div className="flex items-center gap-1.5 px-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-300 uppercase tracking-wider">
                              <div className="w-4 sm:w-5 shrink-0 text-center font-mono">#</div>
                              {routine.enabledMetrics.reps && <div className="flex-1 min-w-0 text-center">{t('reps')}</div>}
                              {routine.enabledMetrics.kg && <div className="flex-[1.15] min-w-0 text-center">{t('kg')}</div>}
                              {routine.enabledMetrics.rir && <div className="w-9 sm:w-10 shrink-0 text-center">{t('rir')}</div>}
                              <div className="w-9 sm:w-10 shrink-0 text-center">{t('ok')}</div>
                            </div>

                            {(() => {
                              const warmupSets = entry.sets.filter(s => s.type === 'warmup');
                              const workingSets = entry.sets.filter(s => s.type !== 'warmup');
                              const effectiveLibId = activeLibId || entry.libraryExerciseId;

                              const renderSetRow = (set: TrainingSet, displayIdx: number, isWarmupSet: boolean, setIdx: number) => {
                                const setKey = isReplaced ? `${set.id}_${activeLibId}` : set.id;
                                const isDone = completedSets[setKey] !== undefined ? !!completedSets[setKey] : (completedSets[set.id] !== undefined ? !!completedSets[set.id] : !!completedSets[`${set.id}_${activeLibId}`]);
                                const autoFilled = getAutoFilledWeightAndReps(setKey, set, effectiveLibId, isReplaced, setIdx);
                                const currentWeight = autoFilled.weight;
                                const currentReps = autoFilled.reps;

                                return (
                                  <React.Fragment key={set.id}>
                                    <div
                                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[8px] border transition-all ${
                                        isDone
                                          ? 'bg-emerald-500/15 border-emerald-500/35'
                                          : isWarmupSet ? 'bg-blue-50 dark:bg-blue-500/[0.06] border-blue-200 dark:border-blue-500/15' : 'bg-white dark:bg-white/[0.03] border-zinc-200 dark:border-white/[0.05]'
                                      }`}
                                    >
                                      {/* Set Index / Type */}
                                      <div className="w-4 sm:w-5 shrink-0 text-center font-medium text-xs font-mono flex items-center justify-center">
                                        <span className={isWarmupSet ? 'text-blue-600 dark:text-blue-400 font-medium' : 'text-zinc-600 dark:text-zinc-300 font-medium'}>
                                          {displayIdx}
                                        </span>
                                      </div>

                                      {/* Reps Input */}
                                      {routine.enabledMetrics.reps && (
                                        <div className="flex-1 min-w-0">
                                          <SetMetricStepper
                                            value={currentReps}
                                            placeholder={set.reps}
                                            step={1}
                                            inputMode="numeric"
                                            ariaLabel={t('repsAria')}
                                            onChange={(val) => handleRepsChange(setKey, val, effectiveLibId, setIdx)}
                                          />
                                        </div>
                                      )}

                                      {/* Kg Input */}
                                      {routine.enabledMetrics.kg && (
                                        <div className="flex-[1.15] min-w-0">
                                          <SetMetricStepper
                                            value={currentWeight}
                                            placeholder={isReplaced ? '0' : set.kg}
                                            step={2.5}
                                            inputMode="decimal"
                                            ariaLabel={t('kgAria')}
                                            onChange={(val) => handleWeightsChange(setKey, val, effectiveLibId, setIdx)}
                                          />
                                        </div>
                                      )}

                                      {/* RIR badge if enabled (clickable to log actual RIR) */}
                                      {routine.enabledMetrics.rir && (() => {
                                        const hasLoggedRir = clientRir[setKey] !== undefined;
                                        const actualRir = hasLoggedRir ? clientRir[setKey] : (set.rir || '-');
                                        return (
                                          <div className="w-9 sm:w-10 shrink-0 flex justify-center">
                                            <button
                                              type="button"
                                              onClick={() => setRirPickerTarget({
                                                setKey,
                                                plannedRir: set.rir || '-',
                                                currentRir: hasLoggedRir ? clientRir[setKey] : (set.rir || ''),
                                                exerciseName: formatExerciseName(libEx?.name || 'Ejercicio'),
                                                onSelectComplete: () => {
                                                  if (!isDone) {
                                                    const effectiveRest = hasSuperset
                                                      ? (isLastInGroup ? (entry.supersetFinalRest || '2:30') : (entry.supersetRest || '0:00'))
                                                      : set.rest;
                                                    handleSetToggle(setKey, effectiveRest, set.id, effectiveLibId, currentWeight, currentReps, setIdx);
                                                    if (hasSuperset && !isLastInGroup) {
                                                      const nextExercise = groupMembers.find(m => m.supersetOrder === (entry.supersetOrder || 1) + 1);
                                                      if (nextExercise) {
                                                        setTimeout(() => {
                                                          const nextEl = document.getElementById(`exercise-${nextExercise.id}`);
                                                          if (nextEl) nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                        }, 180);
                                                      }
                                                    }
                                                  }
                                                }
                                              })}
                                              className={`w-9 h-8 sm:h-9 flex items-center justify-center rounded-[8px] text-xs font-semibold font-mono border transition-colors ${getRirBadgeStyle(actualRir, hasLoggedRir)}`}
                                              title={t('tapToLogRir')}
                                            >
                                              {actualRir}
                                            </button>
                                          </div>
                                        );
                                      })()}

                                      {/* Checkbox (Circular Tactile Button) */}
                                      <div className="w-9 sm:w-10 shrink-0 flex justify-center">
                                        <button
                                          onClick={() => {
                                            const effectiveRest = hasSuperset
                                              ? (isLastInGroup ? (entry.supersetFinalRest || '2:30') : (entry.supersetRest || '0:00'))
                                              : set.rest;
                                            handleSetToggle(setKey, effectiveRest, set.id, effectiveLibId, currentWeight, currentReps, setIdx);
                                            if (hasSuperset && !isLastInGroup) {
                                              const nextExercise = groupMembers.find(m => m.supersetOrder === (entry.supersetOrder || 1) + 1);
                                              if (nextExercise) {
                                                setTimeout(() => {
                                                  const nextEl = document.getElementById(`exercise-${nextExercise.id}`);
                                                  if (nextEl) nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                }, 180);
                                              }
                                            }
                                          }}
                                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                                            isDone
                                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-500/30'
                                              : 'border-zinc-300 bg-white dark:border-white/20 dark:bg-white/[0.04] text-transparent hover:border-zinc-500 dark:hover:border-white/50'
                                          }`}
                                        >
                                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                          </svg>
                                        </button>
                                      </div>
                                    </div>

                                    {/* DropSets & Rest-Pauses if any */}
                                    {renderSubSetRows(set, setKey)}
                                  </React.Fragment>
                                );
                              };

                              return (
                                <>
                                  {warmupSets.length > 0 && (
                                    <div className="space-y-1.5">
                                      <div className="flex items-center gap-2 px-1">
                                        <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                          {t('warmupBadge')}
                                        </span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {warmupSets.map((set, wIdx) => renderSetRow(set, wIdx + 1, true, wIdx))}
                                      </div>
                                    </div>
                                  )}

                                  {workingSets.length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                      <div className="flex items-center gap-2 px-1">
                                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                          {t('workingBadge')}
                                        </span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {workingSets.map((set, wkIdx) => renderSetRow(set, wkIdx + 1, false, warmupSets.length + wkIdx))}
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                            </>
                            )}
                          </div>

                          {/* Exercise Notes */}
                          <div className="pt-1">
                            <textarea
                              placeholder={t('addNote')}
                              value={feelings[entry.id] || ''}
                              onChange={(e) => handleFeelingsChange(entry.id, e.target.value)}
                              className="w-full bg-white dark:bg-black/35 border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-2.5 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-white/30 resize-none h-14"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
                  </>
                );
              })()}

              {/* Floating Bottom Bar (iOS Pill Dock) */}
              <div className="fixed bottom-5 left-1/2 -translate-x-1/2 w-[92%] max-w-md bg-white/95 dark:bg-[#14161b]/95 backdrop-blur-2xl border border-zinc-200 dark:border-white/10 rounded-full p-2 flex items-center justify-between shadow-2xl z-40">
                <div className="pl-4">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 font-mono">
                    {activeWorkoutLoggedSets} / {activeWorkoutTotalSets} {t('setsLogged')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {isTimerRunning && (
                    <RestTimerBottomBadge timerEndTimeRef={timerEndTimeRef} />
                  )}

                  <button
                    onClick={handleFinishClick}
                    className="py-3 px-6 bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-black font-display font-semibold text-sm tracking-[-0.02em] rounded-full shadow-lg dark:shadow-white/10 active:scale-95 transition-all flex items-center gap-2 min-h-[44px]"
                  >
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z" />
                    </svg>
                    {t('finishWorkout')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ClientView;
