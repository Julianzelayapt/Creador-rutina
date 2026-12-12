import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Routine, Workout, Exercise } from '../types';
import { getExerciseCoverImage, optimizeImageUrl, onYTThumbLoad, onYTThumbError } from './exerciseMediaUtils';

interface ClientCalendarViewProps {
  routine: Routine;
  library: Exercise[];
  completedSets: Record<string, boolean>;
  clientWeights: Record<string, string>;
  clientReps: Record<string, string>;
  dayOverrides: Record<string, string>; // { "weekId_dayIndex": workoutId | 'rest' }
  onUpdateDayOverride: (dayKey: string, workoutIdOrRest: string) => void;
  onSelectWorkout: (workoutId: string) => void;
  language: 'es' | 'en' | 'it';
  onLanguageChange: (lang: 'es' | 'en' | 'it') => void;
  activeWeekId: string | null;
  onChangeWeek: (weekId: string) => void;
  onUpdateStartDate?: (newDate: string) => void;
}

const CAL_TRANSLATIONS = {
  es: {
    hello: 'Hola',
    week: 'Semana',
    of: 'de',
    today: 'Hoy',
    rest: 'Día de descanso',
    recovery: 'Recuperación activa',
    recoveryShort: 'Recuperación',
    restDesc: 'Día de recuperación muscular. Si querés entrenar hoy, podés traer una sesión de otro día.',
    moveDay: 'Mover día',
    bringHere: 'Traer sesión',
    moveSessionToday: 'Mover una sesión a hoy',
    programWorkouts: 'Entrenamiento del día',
    moveCalendar: 'Reorganizar semana',
    cancel: 'Cancelar',
    save: 'Guardar',
    currentDay: 'Día actual de esta sesión',
    moveHere: 'Mover acá →',
    exercises: 'ejercicios',
    completed: 'Completado',
    scheduled: 'Programado',
    moveModalDescMove: 'Elegí a qué día de la semana querés mover este entrenamiento. Si el destino ya tiene una sesión, se intercambian automáticamente.',
    moveModalDescBring: 'Elegí qué sesión de la semana querés traer para hacer este día:',
    moveModalTitlePass: 'Mover',
    moveModalTitleTo: 'a otro día',
    moveModalTitleBring: 'Traer sesión al',
    currently: 'Actual:',
    rest_label: 'Descanso',
    trainingSession: 'Sesión de entrenamiento',
    dayPrefix: 'Día',
    days: {
      short: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
      full: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
      month: 'es-ES'
    }
  },
  en: {
    hello: 'Hi',
    week: 'Week',
    of: 'of',
    today: 'Today',
    rest: 'Rest day',
    recovery: 'Active recovery',
    recoveryShort: 'Recovery',
    restDesc: 'Muscle recovery day. If you want to train today, you can move a session from another day.',
    moveDay: 'Move day',
    bringHere: 'Bring session',
    moveSessionToday: 'Move a session to today',
    programWorkouts: 'Today’s workout',
    moveCalendar: 'Reschedule week',
    cancel: 'Cancel',
    save: 'Save',
    currentDay: 'Current day for this session',
    moveHere: 'Move here →',
    exercises: 'exercises',
    completed: 'Completed',
    scheduled: 'Scheduled',
    moveModalDescMove: 'Choose which day of the week to move this workout to. If the target day already has a session, they will swap automatically.',
    moveModalDescBring: 'Choose which session of the week you want to bring to this day:',
    moveModalTitlePass: 'Move',
    moveModalTitleTo: 'to another day',
    moveModalTitleBring: 'Bring a session to',
    currently: 'Current:',
    rest_label: 'Rest',
    trainingSession: 'Training session',
    dayPrefix: 'Day',
    days: {
      short: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
      full: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      month: 'en-US'
    }
  },
  it: {
    hello: 'Ciao',
    week: 'Settimana',
    of: 'di',
    today: 'Oggi',
    rest: 'Giorno di riposo',
    recovery: 'Recupero attivo',
    recoveryShort: 'Recupero',
    restDesc: 'Giorno di recupero muscolare. Se vuoi allenarti oggi, puoi spostare una sessione da un altro giorno.',
    moveDay: 'Sposta giorno',
    bringHere: 'Porta sessione',
    moveSessionToday: 'Sposta una sessione a oggi',
    programWorkouts: 'Allenamento del giorno',
    moveCalendar: 'Riorganizza settimana',
    cancel: 'Annulla',
    save: 'Salva',
    currentDay: 'Giorno attuale di questa sessione',
    moveHere: 'Sposta qui →',
    exercises: 'esercizi',
    completed: 'Completato',
    scheduled: 'Programmato',
    moveModalDescMove: 'Scegli in quale giorno della settimana spostare questo allenamento. Se il giorno ha già una sessione, si scambieranno automaticamente.',
    moveModalDescBring: 'Scegli quale sessione della settimana vuoi portare in questo giorno:',
    moveModalTitlePass: 'Sposta',
    moveModalTitleTo: 'in un altro giorno',
    moveModalTitleBring: 'Porta una sessione a',
    currently: 'Attuale:',
    rest_label: 'Riposo',
    trainingSession: 'Sessione di allenamento',
    dayPrefix: 'Giorno',
    days: {
      short: ['L', 'M', 'M', 'G', 'V', 'S', 'D'],
      full: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
      month: 'it-IT'
    }
  }
};

export const ClientCalendarView: React.FC<ClientCalendarViewProps> = ({
  routine,
  library,
  completedSets,
  dayOverrides,
  onUpdateDayOverride,
  onSelectWorkout,
  language,
  onLanguageChange,
  activeWeekId,
  onChangeWeek,
  onUpdateStartDate
}) => {
  const cal = CAL_TRANSLATIONS[language] || CAL_TRANSLATIONS.es;
  const libraryMap = useMemo(() => new Map(library.map(ex => [ex.id, ex])), [library]);

  // Days of week built dynamically from language
  const DAYS_OF_WEEK = useMemo(() => {
    return cal.days.full.map((fullName, index) => ({
      shortName: cal.days.short[index],
      fullName,
      index
    }));
  }, [cal]);

  // Formateador dinámico para el nombre de la sesión (ej: "Día 1" -> "Day 1" o "Giorno 1")
  const formatWorkoutName = (name?: string): string => {
    if (!name || !name.trim()) return cal.trainingSession;
    const trimmed = name.trim();
    const match = trimmed.match(/^(?:d[ií]a|day|giorno)\s*(\d*)\s*(?:[·\-:]\s*(.*))?$/i);
    if (match) {
      const num = match[1];
      const rest = match[2];
      if (rest) {
        return num ? `${cal.dayPrefix} ${num} · ${rest.trim()}` : rest.trim();
      }
      if (num) {
        return `${cal.dayPrefix} ${num}`;
      }
    }
    return trimmed;
  };

  // 1. Identificar la semana activa
  const currentWeek = useMemo(() => {
    if (activeWeekId) {
      const found = routine.weeks.find(w => w.id === activeWeekId);
      if (found) return found;
    }
    return routine.weeks[0] || null;
  }, [routine.weeks, activeWeekId]);

  const currentWeekIndex = useMemo(() => {
    if (!currentWeek) return 0;
    const idx = routine.weeks.findIndex(w => w.id === currentWeek.id);
    return idx >= 0 ? idx : 0;
  }, [routine.weeks, currentWeek]);

  // 2. Cálculo del lunes base a partir de startDate
  const baseStartDate = useMemo(() => {
    let start: Date;
    if (routine.startDate) {
      const parts = routine.startDate.split('-').map(Number);
      if (parts.length === 3) {
        start = new Date(parts[0], parts[1] - 1, parts[2]);
      } else {
        start = new Date();
      }
    } else {
      start = new Date();
    }
    // Llevar siempre al Lunes de esa semana inicial para que la semana arranque en Lunes
    const day = start.getDay(); // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(start);
    monday.setDate(start.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);
    return monday;
  }, [routine.startDate]);

  // Detección del día actual
  const todayInfo = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const dayOfWeek = (now.getDay() + 6) % 7; // 0=Lunes, 6=Domingo
    return {
      date: now,
      dayOfWeekIndex: dayOfWeek,
      formattedStr: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    };
  }, []);

  // 3. Mapeo de entrenamientos para los 7 días de la semana activa
  const weekDaysData = useMemo(() => {
    if (!currentWeek) return [];

    return DAYS_OF_WEEK.map((d, index) => {
      const dayDate = new Date(baseStartDate);
      dayDate.setDate(baseStartDate.getDate() + (currentWeekIndex * 7) + index);

      const isToday =
        dayDate.getFullYear() === todayInfo.date.getFullYear() &&
        dayDate.getMonth() === todayInfo.date.getMonth() &&
        dayDate.getDate() === todayInfo.date.getDate();

      const dayKey = `${currentWeek.id}_${index}`;
      const overrideVal = dayOverrides[dayKey];

      let assignedWorkout: Workout | null = null;
      let isExplicitRest = false;

      if (overrideVal === 'rest') {
        isExplicitRest = true;
      } else if (overrideVal) {
        assignedWorkout =
          currentWeek.workouts.find(w => w.id === overrideVal) ||
          routine.weeks.flatMap(w => w.workouts).find(w => w.id === overrideVal) ||
          null;
      } else {
        const matchingWorkout = currentWeek.workouts.find(w => w.dayOfWeek === index);
        if (matchingWorkout) {
          assignedWorkout = matchingWorkout;
        } else {
          const unassignedWorkouts = currentWeek.workouts.filter(w => w.dayOfWeek === undefined);
          if (unassignedWorkouts.length > 0) {
            let defaultIndexMap: number[] = [];
            if (unassignedWorkouts.length === 1) defaultIndexMap = [0];
            else if (unassignedWorkouts.length === 2) defaultIndexMap = [1, 3];
            else if (unassignedWorkouts.length === 3) defaultIndexMap = [0, 2, 4];
            else if (unassignedWorkouts.length === 4) defaultIndexMap = [0, 1, 3, 5];
            else if (unassignedWorkouts.length === 5) defaultIndexMap = [0, 1, 2, 3, 4];
            else defaultIndexMap = [0, 1, 2, 3, 4, 5];

            const foundWkPos = defaultIndexMap.indexOf(index);
            if (foundWkPos !== -1 && foundWkPos < unassignedWorkouts.length) {
              assignedWorkout = unassignedWorkouts[foundWkPos];
            }
          }
        }
      }

      // Cálculo de completado
      let isCompleted = false;
      let totalSets = 0;
      let doneSets = 0;

      if (assignedWorkout && assignedWorkout.exercises) {
        assignedWorkout.exercises.forEach(ex => {
          if (ex.sets) {
            totalSets += ex.sets.length;
            doneSets += ex.sets.filter(s => !!(completedSets[s.id] || (ex.libraryExerciseId && completedSets[`${s.id}_${ex.libraryExerciseId}`]))).length;
          }
        });
        isCompleted = totalSets > 0 && doneSets === totalSets;
      }

      return {
        ...d,
        dateObj: dayDate,
        dayNumber: dayDate.getDate(),
        monthShort: dayDate.toLocaleDateString(cal.days.month, { month: 'short' }).toUpperCase(),
        isToday,
        isExplicitRest,
        assignedWorkout,
        isCompleted,
        totalSets,
        doneSets,
        hasWorkout: !!assignedWorkout && !isExplicitRest
      };
    });
  }, [currentWeek, baseStartDate, currentWeekIndex, todayInfo, dayOverrides, routine.weeks, completedSets, DAYS_OF_WEEK, cal]);

  // Día seleccionado actualmente (0 a 6)
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(() => {
    return todayInfo.dayOfWeekIndex;
  });

  // Al cambiar de semana, si la semana contiene el día de hoy, posicionar en hoy
  useEffect(() => {
    if (weekDaysData.length > 0) {
      const todayIndexInWeek = weekDaysData.findIndex(d => d.isToday);
      if (todayIndexInWeek !== -1) {
        setSelectedDayIndex(todayIndexInWeek);
      }
    }
  }, [currentWeekIndex, weekDaysData]);

  // Modal para MOVER DE DÍA la sesión
  const [showMoveModal, setShowMoveModal] = useState<boolean>(false);

  const selectedDayData = (weekDaysData && weekDaysData.length > 0)
    ? (weekDaysData[selectedDayIndex] || weekDaysData[0])
    : null;

  // 4. Progreso global limpio
  const globalProgress = useMemo(() => {
    let totalSets = 0;
    let completed = 0;
    routine.weeks.forEach(w => {
      w.workouts?.forEach(wk => {
        wk.exercises?.forEach(ex => {
          if (ex.sets) {
            totalSets += ex.sets.length;
            completed += ex.sets.filter(s => !!(completedSets[s.id] || (ex.libraryExerciseId && completedSets[`${s.id}_${ex.libraryExerciseId}`]))).length;
          }
        });
      });
    });
    const percent = totalSets > 0 ? Math.round((completed / totalSets) * 100) : 0;
    return { percent };
  }, [routine.weeks, completedSets]);

  // Imagen de portada del entrenamiento (optimizada + prioriza foto del día)
  const workoutCoverInfo = useMemo(() => {
    if (!selectedDayData?.assignedWorkout) return { url: null as string | null, isCustomDayPhoto: false };
    const wk = selectedDayData.assignedWorkout;
    if (wk.image && wk.image.trim()) {
      return { url: optimizeImageUrl(wk.image, 800), isCustomDayPhoto: true };
    }
    if (wk.exercises && wk.exercises.length > 0) {
      const firstLibEx = libraryMap.get(wk.exercises[0].libraryExerciseId);
      if (firstLibEx) {
        const yt = getExerciseCoverImage(firstLibEx, 'hd');
        if (yt) return { url: yt, isCustomDayPhoto: false };
      }
      if (libraryMap.size === 0) {
        return { url: null, isCustomDayPhoto: false };
      }
    }
    return { url: routine.image ? optimizeImageUrl(routine.image, 800) : null, isCustomDayPhoto: false };
  }, [selectedDayData, libraryMap, routine.image]);

  const workoutCoverImage = workoutCoverInfo.url;
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const [isCoverLoaded, setIsCoverLoaded] = useState(false);

  useEffect(() => {
    if (coverImgRef.current?.complete && coverImgRef.current.naturalWidth > 120) {
      setIsCoverLoaded(true);
    } else {
      setIsCoverLoaded(false);
    }
  }, [workoutCoverImage]);

  // Precargar en segundo plano las fotos de todos los días de la semana actual (custom o miniatura YT)
  useEffect(() => {
    if (!currentWeek?.workouts) return;
    currentWeek.workouts.forEach(wk => {
      let preloadUrl = '';
      if (wk.image && wk.image.trim()) {
        preloadUrl = optimizeImageUrl(wk.image, 800);
      } else if (wk.exercises && wk.exercises.length > 0) {
        const firstEx = libraryMap.get(wk.exercises[0].libraryExerciseId);
        if (firstEx) preloadUrl = getExerciseCoverImage(firstEx, 'hd');
      }
      if (preloadUrl) {
        const img = new Image();
        img.src = preloadUrl;
      }
    });
  }, [currentWeek, libraryMap]);

  // Función para mover la sesión a otro día o intercambiarla
  const handleMoveWorkoutToDay = (targetDayIndex: number) => {
    if (!currentWeek) return;

    const sourceDayIndex = selectedDayIndex;
    if (sourceDayIndex === targetDayIndex) {
      setShowMoveModal(false);
      return;
    }

    const sourceDayKey = `${currentWeek.id}_${sourceDayIndex}`;
    const targetDayKey = `${currentWeek.id}_${targetDayIndex}`;

    const sourceWorkout = selectedDayData.assignedWorkout;
    const targetDayData = weekDaysData[targetDayIndex];
    const targetWorkout = targetDayData.assignedWorkout;

    if (sourceWorkout) {
      onUpdateDayOverride(targetDayKey, sourceWorkout.id);
      if (targetWorkout) {
        onUpdateDayOverride(sourceDayKey, targetWorkout.id);
      } else {
        onUpdateDayOverride(sourceDayKey, 'rest');
      }
    } else {
      if (targetWorkout) {
        onUpdateDayOverride(sourceDayKey, targetWorkout.id);
        onUpdateDayOverride(targetDayKey, 'rest');
      }
    }

    setSelectedDayIndex(targetDayIndex);
    setShowMoveModal(false);
  };

  const rawFirstName = routine.clientName ? routine.clientName.trim().split(' ')[0] : 'Atleta';
  const clientFirstName = rawFirstName.charAt(0).toUpperCase() + rawFirstName.slice(1).toLowerCase();

  if (!currentWeek || !selectedDayData) {
    return (
      <div className="min-h-[50vh] bg-white text-zinc-950 dark:bg-[#09090b] dark:text-white p-6 flex flex-col items-center justify-center text-center">
        <p className="text-sm text-zinc-600 dark:text-zinc-400 font-medium tracking-[-0.01em] mb-2">
          {routine.weeks.length === 0 ? 'No hay semanas configuradas en la rutina.' : 'Cargando entrenamiento...'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-950 dark:bg-[#09090b] dark:text-white pb-24 max-w-xl mx-auto relative select-none">

      {/* 1. TOP HEADER: SALUDO + NOMBRE + SELECTOR DE IDIOMA */}
      <div className="pt-6 px-4 pb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
            {selectedDayData.fullName} {selectedDayData.dayNumber} {cal.of} {selectedDayData.monthShort}
          </p>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mt-0.5 leading-tight">
            {cal.hello}, {clientFirstName}
          </h1>
        </div>

        {/* Selector de idioma (ES / EN / IT) */}
        <div className="flex items-center bg-zinc-100 dark:bg-[#14161b] p-1 border border-zinc-200 dark:border-white/[0.06] rounded-full shrink-0">
          {(['es', 'en', 'it'] as const).map(lang => (
            <button
              key={lang}
              onClick={() => onLanguageChange(lang)}
              className={`px-2.5 py-1 text-[11px] uppercase tracking-[-0.01em] transition-all rounded-full min-h-[32px] ${
                language === lang
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-black font-semibold shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white font-medium'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {/* 2. TIRA DE CALENDARIO SEMANAL (L M M J V S D) */}
      <div className="px-4 py-2">
        <div className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-2.5">
          <div className="grid grid-cols-7 gap-1">
            {weekDaysData.map((dayItem, idx) => {
              const isSelected = selectedDayIndex === idx;
              const isToday = dayItem.isToday;
              const isDone = dayItem.isCompleted;
              const hasWk = dayItem.hasWorkout;

              return (
                <button
                  key={idx}
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`flex flex-col items-center py-2.5 px-0.5 rounded-[8px] transition-all relative min-h-[58px] ${
                    isSelected
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-black shadow-md'
                      : isToday
                      ? 'bg-zinc-200/80 text-zinc-950 dark:bg-white/[0.07] dark:text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  {/* Letra del día */}
                  <span className={`text-[10px] font-medium uppercase mb-1.5 ${
                    isSelected ? 'text-zinc-300 dark:text-zinc-600' : isToday ? 'text-zinc-950 dark:text-white' : 'text-zinc-500'
                  }`}>
                    {dayItem.shortName}
                  </span>

                  {/* Número de día o Tilde si completó */}
                  <div className="w-7 h-7 flex items-center justify-center">
                    {isDone ? (
                      <div className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                        <svg className="w-3.5 h-3.5 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    ) : (
                      <span className={`text-sm font-mono ${isSelected ? 'font-bold text-white dark:text-black' : 'font-semibold text-zinc-900 dark:text-zinc-200'}`}>
                        {dayItem.dayNumber}
                      </span>
                    )}
                  </div>

                  {/* Dot debajo */}
                  <div className="h-1 flex items-center justify-center mt-1">
                    {hasWk ? (
                      <div className={`w-1 h-1 rounded-full ${
                        isDone
                          ? 'bg-emerald-400'
                          : isSelected
                          ? 'bg-white dark:bg-black'
                          : isToday
                          ? 'bg-zinc-950 dark:bg-white'
                          : 'bg-zinc-400 dark:bg-zinc-500'
                      }`} />
                    ) : (
                      <div className="w-1 h-1 rounded-full bg-transparent" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. BANNER DE PROGRESO DEL PROGRAMA */}
      <div className="px-4 py-2">
        <div className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tracking-[-0.01em] truncate">
              {routine.name || 'Rutina'}
            </span>
            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 tracking-[-0.01em] shrink-0">
              {cal.week} {currentWeekIndex + 1} {cal.of} {routine.weeks.length}
            </span>
          </div>

          <div className="flex items-center justify-between mt-1.5 mb-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-display font-bold tracking-[-0.03em] text-zinc-950 dark:text-white font-mono">
                {globalProgress.percent}%
              </span>
              <span className="text-xs text-zinc-500 font-medium">
                {cal.completed.toLowerCase()}
              </span>
            </div>

            {/* Selector de semanas anterior / siguiente */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentWeekIndex <= 0}
                onClick={() => {
                  if (currentWeekIndex > 0) {
                    onChangeWeek(routine.weeks[currentWeekIndex - 1].id);
                  }
                }}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                  currentWeekIndex <= 0
                    ? 'text-zinc-400 dark:text-zinc-700 cursor-not-allowed opacity-40 bg-zinc-200/60 dark:bg-white/[0.03]'
                    : 'text-zinc-800 hover:text-white hover:bg-zinc-950 bg-zinc-200/80 dark:text-zinc-200 dark:hover:text-black dark:hover:bg-white dark:bg-white/[0.07] active:scale-95'
                }`}
                title="Semana anterior"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                disabled={currentWeekIndex >= routine.weeks.length - 1}
                onClick={() => {
                  if (currentWeekIndex < routine.weeks.length - 1) {
                    onChangeWeek(routine.weeks[currentWeekIndex + 1].id);
                  }
                }}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                  currentWeekIndex >= routine.weeks.length - 1
                    ? 'text-zinc-400 dark:text-zinc-700 cursor-not-allowed opacity-40 bg-zinc-200/60 dark:bg-white/[0.03]'
                    : 'text-zinc-800 hover:text-white hover:bg-zinc-950 bg-zinc-200/80 dark:text-zinc-200 dark:hover:text-black dark:hover:bg-white dark:bg-white/[0.07] active:scale-95'
                }`}
                title="Semana siguiente"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>

          {/* Barra de progreso minimalista */}
          <div className="w-full bg-zinc-200 dark:bg-white/[0.08] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-zinc-950 dark:bg-white h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.max(globalProgress.percent, 3)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4. TARJETA DEL DÍA */}
      <div className="px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-medium tracking-[-0.01em] text-zinc-600 dark:text-zinc-400">
            {selectedDayData.hasWorkout ? cal.programWorkouts : cal.recoveryShort}
          </h2>

          <button
            onClick={() => setShowMoveModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#14161b] dark:hover:bg-[#1c1f26] border border-zinc-200 dark:border-white/[0.06] text-xs font-medium tracking-[-0.01em] text-zinc-800 dark:text-zinc-300 rounded-full transition-colors min-h-[36px]"
          >
            <svg className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
            </svg>
            <span>{selectedDayData.hasWorkout ? cal.moveDay : cal.bringHere}</span>
          </button>
        </div>

        {/* CASO A: DÍA CON ENTRENAMIENTO */}
        {selectedDayData.hasWorkout && selectedDayData.assignedWorkout ? (
          <div
            onClick={() => onSelectWorkout(selectedDayData.assignedWorkout!.id)}
            className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] overflow-hidden cursor-pointer active:scale-[0.99] transition-all group shadow-md dark:shadow-xl"
          >
            {/* Foto de portada */}
            <div className="relative aspect-[16/10] w-full bg-zinc-200 dark:bg-zinc-950 overflow-hidden">
              {workoutCoverImage ? (
                <>
                  {!isCoverLoaded && (
                    <div className="absolute inset-0 bg-zinc-200 dark:bg-zinc-900 animate-pulse" />
                  )}
                  <img
                    ref={coverImgRef}
                    key={workoutCoverImage}
                    src={workoutCoverImage}
                    alt={selectedDayData.assignedWorkout.name}
                    decoding="async"
                    fetchPriority="high"
                    className={`w-full h-full object-cover group-hover:scale-105 transition-all duration-200 ${isCoverLoaded ? 'opacity-100' : 'opacity-0'}`}
                    onLoad={(e) => {
                      if (!workoutCoverInfo.isCustomDayPhoto) {
                        onYTThumbLoad()(e);
                        if (e.currentTarget.naturalWidth > 120) {
                          setIsCoverLoaded(true);
                        }
                      } else {
                        setIsCoverLoaded(true);
                      }
                    }}
                    onError={(e) => {
                      if (!workoutCoverInfo.isCustomDayPhoto) {
                        const prevSrc = e.currentTarget.src;
                        onYTThumbError()(e);
                        if (e.currentTarget.src === prevSrc) {
                          setIsCoverLoaded(true);
                        }
                      } else {
                        setIsCoverLoaded(true);
                      }
                    }}
                  />
                </>
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-900">
                  <svg className="w-14 h-14 text-zinc-400 dark:text-zinc-700" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43 1.43 1.43 2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43 1.43-1.43zM4.57 5.57l1.43-1.43 1.43 1.43-1.43 1.43-1.43-1.43zm13.86 13.86l-1.43 1.43-1.43-1.43 1.43-1.43 1.43 1.43z" />
                  </svg>
                </div>
              )}

              {/* Degradado para contraste */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />

              {/* Top overlay */}
              <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between z-10">
                {selectedDayData.isCompleted ? (
                  <span className="px-3 py-1 bg-emerald-500 text-white text-[11px] font-medium tracking-[-0.01em] rounded-full shadow-md">
                    {cal.completed}
                  </span>
                ) : (
                  <span className="px-3 py-1 bg-black/55 backdrop-blur-md text-zinc-200 text-[11px] font-medium tracking-[-0.01em] rounded-full border border-white/10">
                    {selectedDayData.isToday ? cal.today : cal.scheduled}
                  </span>
                )}

                {/* Botón de 3 puntos (...) para mover */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMoveModal(true);
                  }}
                  className="w-10 h-10 bg-black/55 hover:bg-black/80 backdrop-blur-md flex items-center justify-center text-white rounded-full border border-white/10 transition-colors"
                  title={cal.moveDay}
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="19" cy="12" r="2" />
                    <circle cx="5" cy="12" r="2" />
                  </svg>
                </button>
              </div>

              {/* Botón circular blanco con flecha a la derecha (→) */}
              <div className="absolute bottom-3.5 right-3.5 z-10">
                <div className="w-11 h-11 bg-white group-hover:bg-zinc-200 text-black flex items-center justify-center rounded-full shadow-xl transition-transform group-hover:scale-105">
                  <svg className="w-5 h-5 stroke-[2.2]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Texto inferior de la carta */}
            <div className="p-4 sm:p-5">
              <h3 className="text-xl sm:text-2xl font-display font-semibold text-zinc-950 dark:text-white tracking-[-0.03em] leading-tight group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors">
                {formatWorkoutName(selectedDayData.assignedWorkout.name)}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 font-normal tracking-[-0.01em] mt-1">
                {selectedDayData.fullName} {selectedDayData.dayNumber} {cal.of} {selectedDayData.monthShort} · {selectedDayData.assignedWorkout.exercises?.length || 0} {cal.exercises}
              </p>
            </div>
          </div>
        ) : (
          /* CASO B: DÍA DE DESCANSO */
          <div className="bg-zinc-50 dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.06] rounded-[10px] p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-[8px] mx-auto bg-zinc-200/70 dark:bg-white/[0.05] flex items-center justify-center text-zinc-800 dark:text-zinc-200">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            </div>

            <div>
              <span className="text-[11px] font-medium tracking-[-0.01em] text-zinc-500 dark:text-zinc-400">
                {cal.recovery}
              </span>
              <h3 className="text-xl font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mt-0.5">
                {cal.rest}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 max-w-xs mx-auto leading-relaxed">
                {cal.restDesc}
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setShowMoveModal(true)}
                className="w-full py-3.5 px-5 bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-black font-semibold text-xs tracking-[-0.01em] rounded-full transition-colors flex items-center justify-center gap-2 min-h-[44px]"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                <span>{cal.moveSessionToday}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. MODAL: MOVER SESIÓN DE DÍA */}
      {showMoveModal && (
        <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#14161b] border border-zinc-200 dark:border-white/[0.08] rounded-t-[10px] sm:rounded-[10px] max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">

            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-white/[0.06]">
              <div>
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tracking-[-0.01em]">
                  {cal.moveCalendar}
                </span>
                <h3 className="text-lg font-display font-semibold tracking-[-0.03em] text-zinc-950 dark:text-white mt-0.5">
                  {selectedDayData.hasWorkout
                    ? `${cal.moveModalTitlePass} ${selectedDayData.assignedWorkout?.name || ''} ${cal.moveModalTitleTo}`
                    : `${cal.moveModalTitleBring} ${selectedDayData.fullName}`}
                </h3>
              </div>
              <button
                onClick={() => setShowMoveModal(false)}
                className="w-10 h-10 bg-zinc-100 hover:bg-zinc-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] flex items-center justify-center text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white rounded-full transition-colors"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {selectedDayData.hasWorkout
                ? cal.moveModalDescMove
                : cal.moveModalDescBring}
            </p>

            {/* Lista de los 7 días para mover */}
            <div className="space-y-2 pt-1">
              {weekDaysData.map((targetDay) => {
                const isCurrent = targetDay.index === selectedDayIndex;
                const targetWkName = targetDay.hasWorkout && targetDay.assignedWorkout
                  ? targetDay.assignedWorkout.name
                  : cal.rest_label;

                return (
                  <button
                    key={targetDay.index}
                    disabled={isCurrent}
                    onClick={() => handleMoveWorkoutToDay(targetDay.index)}
                    className={`w-full p-3.5 rounded-[8px] flex items-center justify-between text-left transition-all min-h-[52px] ${
                      isCurrent
                        ? 'bg-zinc-100 text-zinc-400 dark:bg-white/[0.03] dark:text-zinc-600 cursor-not-allowed'
                        : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-950 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:text-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-display font-semibold text-sm tracking-[-0.02em] ${isCurrent ? 'text-zinc-400 dark:text-zinc-600' : 'text-zinc-950 dark:text-white'}`}>
                          {targetDay.fullName} {targetDay.dayNumber}
                        </span>
                        {targetDay.isToday && (
                          <span className="text-[10px] font-medium text-white bg-zinc-950 dark:text-black dark:bg-white px-2 py-0.5 rounded-full">
                            {cal.today}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-zinc-600 dark:text-zinc-400 block mt-0.5">
                        {isCurrent ? cal.currentDay : `${cal.currently} ${targetWkName}`}
                      </span>
                    </div>

                    {!isCurrent && (
                      <span className="text-xs font-medium text-zinc-950 dark:text-white tracking-[-0.01em] shrink-0">
                        {cal.moveHere}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                onClick={() => setShowMoveModal(false)}
                className="w-full py-3.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:text-zinc-300 font-medium text-xs tracking-[-0.01em] rounded-full transition-colors min-h-[44px]"
              >
                {cal.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
