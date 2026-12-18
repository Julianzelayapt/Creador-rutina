
import React, { useState, useEffect, useMemo } from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Routine, Exercise, Week, Workout, ExerciseEntry, TrainingSet, ExerciseHistoryEntry } from '../types';
import { 
  DEFAULT_MUSCLE_GROUPS, 
  findMuscleGroupById, 
  SUPPORTED_LANGUAGES,
  matchesSearchQuery,
  formatExerciseName
} from '../muscleGroups';

const getYouTubeThumbnail = (url: string | undefined): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  const ytMatch = trimmed.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?(?:.*&)?v=|shorts\/))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    return `https://img.youtube.com/vi/${ytMatch[1]}/mqdefault.jpg`;
  }
  return null;
};

interface RoutineBuilderProps {
  routine: Routine;
  library: Exercise[];
  onSave: (routine: Routine) => Promise<string>;
  onNewMesocycle?: (routine: Routine) => Promise<void> | void;
  onAddToLibrary: (exercise: Exercise) => void;
  onRemoveFromLibrary: (id: string) => void;
  onEditLibrary: (exercise: Exercise) => void;
  onGoToClient: () => void;
  isDarkMode?: boolean;
  toggleTheme?: () => void;
}

const RoutineBuilder: React.FC<RoutineBuilderProps> = ({ routine, library, onSave, onNewMesocycle, onAddToLibrary, onRemoveFromLibrary, onEditLibrary, onGoToClient, isDarkMode, toggleTheme }) => {
  const [currentRoutine, setCurrentRoutine] = useState<Routine>(() => ({
    ...routine,
    enabledMetrics: routine.enabledMetrics || { reps: true, kg: true, rir: true, rmPercentage: false, rest: true, tempo: false }
  }));
  const [showLibraryForm, setShowLibraryForm] = useState(false);
  const [newExercise, setNewExercise] = useState<{
    id?: string;
    name: string;
    videoUrl: string;
    muscleImage: string;
    muscleGroup: string;
    alternativeExerciseIds: string[];
    language: 'es' | 'en' | 'it';
    tip: string;
  }>({
    name: '',
    videoUrl: '',
    muscleImage: '',
    muscleGroup: 'pecho',
    alternativeExerciseIds: [],
    language: 'es',
    tip: ''
  });
  const [shareLinks, setShareLinks] = useState<{ client: string, builder: string } | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryMuscleFilter, setLibraryMuscleFilter] = useState('');
  const [libraryLangFilter, setLibraryLangFilter] = useState('');
  const [showImageModal, setShowImageModal] = useState(false);
  const [setMenuTarget, setSetMenuTarget] = useState<{
    weekId: string;
    workoutId: string;
    entryId: string;
    setId: string;
    label: string;
  } | null>(null);

  // Navegación por ID
  const [activeWeekId, setActiveWeekId] = useState<string | null>(routine.weeks?.[0]?.id || null);
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);


  // Modal personalizado para nombre de enfoque (reemplaza window.prompt)
  const [showEnfoqueModal, setShowEnfoqueModal] = useState(false);
  const [enfoqueModalInput, setEnfoqueModalInput] = useState('');
  const [enfoqueModalWeekId, setEnfoqueModalWeekId] = useState<string | null>(null);
  const [enfoqueModalDefault, setEnfoqueModalDefault] = useState('');
  const [openSupersetMenuId, setOpenSupersetMenuId] = useState<string | null>(null);

  // Modal Nuevo Mesociclo
  const [showMesocycleModal, setShowMesocycleModal] = useState(false);
  const [mesocycleName, setMesocycleName] = useState('');
  const [mesocycleStartDate, setMesocycleStartDate] = useState('');
  const [mesocycleMode, setMesocycleMode] = useState<'copy_last_week' | 'empty'>('copy_last_week');
  const [isCreatingMesocycle, setIsCreatingMesocycle] = useState(false);

  // Sincronizar el estado local únicamente cuando cambia el ID de la rutina recibida por prop
  useEffect(() => {
    setCurrentRoutine({
      ...routine,
      enabledMetrics: routine.enabledMetrics || { reps: true, kg: true, rir: true, rmPercentage: false, rest: true, tempo: false }
    });
    setActiveWeekId(routine.weeks?.[0]?.id || null);
    setActiveWorkoutId(routine.weeks?.[0]?.workouts?.[0]?.id || null);
  }, [routine.id]);

  // Evitar guardar en el primer render y dar un debounce suave para no saturar la red ni la UI
  const isFirstRender = React.useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (!currentRoutine.id) return;
    const timer = setTimeout(() => {
      onSave(currentRoutine);
    }, 1000);
    return () => clearTimeout(timer);
  }, [currentRoutine]);

  // Asegurar que activeWeekId sea válido y no quede en null si hay semanas disponibles
  useEffect(() => {
    if (!activeWeekId || !currentRoutine.weeks.some(w => w.id === activeWeekId)) {
      if (currentRoutine.weeks.length > 0) {
        setActiveWeekId(currentRoutine.weeks[0].id);
      }
    }
  }, [currentRoutine.weeks, activeWeekId]);

  // Asegurar selección al cambiar semana o cargar
  useEffect(() => {
    if (activeWeekId) {
      const week = currentRoutine.weeks.find(w => w.id === activeWeekId);
      if (week && Array.isArray(week.workouts) && week.workouts.length > 0) {
        // Si no hay workout seleccionado o el seleccionado no pertenece a esta semana
        if (!activeWorkoutId || !week.workouts.some(wk => wk.id === activeWorkoutId)) {
          setActiveWorkoutId(week.workouts[0].id);
        }
      } else {
        setActiveWorkoutId(null);
      }
    }
  }, [activeWeekId, currentRoutine.weeks, activeWorkoutId]);

  const onDragEnd = (result: any) => {
    if (!result.destination) return;
    if (result.source.index === result.destination.index) return;
    if (!activeWeekId || !activeWorkoutId) return;

    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === activeWeekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === activeWorkoutId) {
                const newExercises = Array.from(wk.exercises);
                const [reorderedExercise] = newExercises.splice(result.source.index, 1);
                newExercises.splice(result.destination.index, 0, reorderedExercise);
                return { ...wk, exercises: newExercises };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const [isSaving, setIsSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const handleSave = async () => {
    if (currentRoutine.weeks.length === 0) {
      const confirmEmpty = window.confirm('La rutina no tiene semanas ni ejercicios. ¿Quieres guardarla vacía para generar el link de todas formas?');
      if (!confirmEmpty) return;
    }
    setIsSaving(true);
    try {
      const routineId = await onSave(currentRoutine);
      const cleanPath = window.location.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
      const baseUrl = `${window.location.origin}${cleanPath}/`;
      setShareLinks({
        client: `${baseUrl}#routine/${routineId}`,
        builder: `${baseUrl}#builder/${routineId}`
      });
      setSavedMessage('¡Rutina guardada exitosamente en la nube y lista para compartir! 🚀');
      setTimeout(() => setSavedMessage(null), 4000);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      alert(`⚠️ Error al guardar: ${e?.message || e}`);
    } finally {
      setIsSaving(false);
    }
  };

  const generateRoutineId = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };

  const openMesocycleModal = () => {
    const baseName = (currentRoutine.name || 'Rutina').trim();
    const mesoMatch = baseName.match(/^(.*?)(?:\s*[·\-]\s*|\s+)Mesociclo\s*(\d+)$/i);
    const nextName = mesoMatch
      ? `${mesoMatch[1].trim()} · Mesociclo ${parseInt(mesoMatch[2], 10) + 1}`
      : `${baseName} · Mesociclo 2`;

    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    setMesocycleName(nextName);
    setMesocycleStartDate(today);
    setMesocycleMode(currentRoutine.weeks.length > 0 ? 'copy_last_week' : 'empty');
    setShowMesocycleModal(true);
  };

  const handleCreateMesocycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mesocycleName.trim()) {
      alert('Por favor, ingresa un nombre para el nuevo mesociclo.');
      return;
    }

    setIsCreatingMesocycle(true);
    try {
      // 1. Consolidar exerciseHistory previo + cualquier peso cargado en clientWeights
      const rawHistory = currentRoutine.clientProgress?.exerciseHistory || {};
      const consolidatedHistory: Record<string, ExerciseHistoryEntry[]> = {};
      Object.entries(rawHistory).forEach(([exId, entries]) => {
        if (Array.isArray(entries) && entries.length > 0) {
          consolidatedHistory[exId] = entries.map(entry => ({ ...entry }));
        }
      });

      const prevWeights = currentRoutine.clientProgress?.clientWeights || {};
      const prevReps = currentRoutine.clientProgress?.clientReps || {};
      const prevOverrides = currentRoutine.clientProgress?.exerciseOverrides || {};
      const fallbackDate = currentRoutine.clientProgress?.lastWorkoutDate || currentRoutine.startDate || mesocycleStartDate;

      currentRoutine.weeks.forEach((week) => {
        week.workouts.forEach((workout) => {
          workout.exercises.forEach((exEntry) => {
            const effectiveExId = prevOverrides[exEntry.id] || exEntry.libraryExerciseId;
            if (!effectiveExId) return;

            let bestKg = 0;
            let bestReps = '';
            exEntry.sets.forEach((s) => {
              const sKey = `${week.id}_${workout.id}_${exEntry.id}_${s.id}`;
              const altKey = `${s.id}_${effectiveExId}`;
              const rawW = prevWeights[sKey] ?? prevWeights[altKey] ?? prevWeights[s.id];
              const rawR = prevReps[sKey] ?? prevReps[altKey] ?? prevReps[s.id] ?? s.reps;
              const numW = parseFloat(String(rawW || '').replace(',', '.'));
              if (!isNaN(numW) && numW > bestKg) {
                bestKg = numW;
                bestReps = String(rawR || '');
              }
            });

            if (bestKg > 0) {
              const existing = consolidatedHistory[effectiveExId] || [];
              const alreadyHasSame = existing.some(
                (entry) => entry.maxKg === bestKg && entry.weekName === week.name
              );
              if (!alreadyHasSame) {
                consolidatedHistory[effectiveExId] = [
                  ...existing,
                  {
                    date: fallbackDate,
                    maxKg: bestKg,
                    reps: bestReps,
                    weekName: week.name,
                    workoutName: workout.name
                  }
                ];
              }
            }
          });
        });
      });

      // 2. Preparar semanas iniciales del nuevo mesociclo
      let initialWeeks: Week[];
      const sourceWeek = currentRoutine.weeks[currentRoutine.weeks.length - 1];
      if (mesocycleMode === 'copy_last_week' && sourceWeek) {
        const groupIdMap = new Map<string, string>();
        const getNewGroupId = (oldGroupId?: string) => {
          if (!oldGroupId) return undefined;
          if (!groupIdMap.has(oldGroupId)) {
            groupIdMap.set(oldGroupId, `ss_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`);
          }
          return groupIdMap.get(oldGroupId);
        };

        initialWeeks = [
          {
            ...sourceWeek,
            id: Math.random().toString(36).substr(2, 9),
            name: 'Week 1',
            workouts: sourceWeek.workouts.map((workout) => ({
              ...workout,
              id: Math.random().toString(36).substr(2, 9),
              exercises: workout.exercises.map((exercise) => {
                const effectiveExId = prevOverrides[exercise.id] || exercise.libraryExerciseId;
                const histList = consolidatedHistory[effectiveExId];
                const lastHistKg = histList && histList.length > 0 ? String(histList[histList.length - 1].maxKg) : '';

                return {
                  ...exercise,
                  id: Math.random().toString(36).substr(2, 9),
                  supersetGroupId: getNewGroupId(exercise.supersetGroupId),
                  sets: exercise.sets.map((set) => {
                    const sKey = `${sourceWeek.id}_${workout.id}_${exercise.id}_${set.id}`;
                    const altKey = `${set.id}_${effectiveExId}`;
                    const loggedW = prevWeights[sKey] ?? prevWeights[altKey] ?? prevWeights[set.id];
                    const resolvedKg =
                      loggedW !== undefined && String(loggedW).trim() !== ''
                        ? String(loggedW)
                        : (lastHistKg || set.kg);

                    return {
                      ...set,
                      id: Math.random().toString(36).substr(2, 9),
                      kg: resolvedKg
                    };
                  })
                };
              })
            }))
          }
        ];
      } else {
        initialWeeks = [
          {
            id: Math.random().toString(36).substr(2, 9),
            name: 'Week 1',
            workouts: []
          }
        ];
      }

      const newRoutineId = generateRoutineId();
      const newRoutine: Routine = {
        ...currentRoutine,
        id: newRoutineId,
        name: mesocycleName.trim(),
        startDate: mesocycleStartDate,
        weeks: initialWeeks,
        clientProgress: {
          completedSets: {},
          clientWeights: {},
          clientReps: {},
          feelings: {},
          activeWeekId: initialWeeks[0]?.id || null,
          activeWorkoutId: initialWeeks[0]?.workouts?.[0]?.id || null,
          activeViewMode: 'dashboard',
          language: currentRoutine.clientProgress?.language || 'es',
          weeklySnapshots: {},
          exerciseHistory: consolidatedHistory
        }
      };

      if (onNewMesocycle) {
        await onNewMesocycle(newRoutine);
      } else {
        await onSave(newRoutine);
      }

      const cleanPath = window.location.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
      const baseUrl = `${window.location.origin}${cleanPath}/`;
      setShareLinks({
        client: `${baseUrl}#routine/${newRoutineId}`,
        builder: `${baseUrl}#builder/${newRoutineId}`
      });
      setShowMesocycleModal(false);
      setSavedMessage('¡Nuevo mesociclo creado con el historial de pesos conservado! 🚀');
      setTimeout(() => setSavedMessage(null), 5000);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      alert(`⚠️ Error al crear mesociclo: ${err?.message || err}`);
    } finally {
      setIsCreatingMesocycle(false);
    }
  };

  // Función auxiliar para renumerar correlativamente las semanas ("Week 1", "Week 2", etc.)
  // manteniendo cualquier subtítulo si lo tenía (ej: "Week 1 · Carga")
  const renumberWeeks = (weeks: Week[]): Week[] => {
    return weeks.map((w, index) => {
      const match = w.name.match(/^(?:Week|Semana|Settimana)\s*\d*\s*(?:[·\-:]\s*(.*))?$/i);
      if (match) {
        const subtitle = match[1]?.trim();
        return {
          ...w,
          name: subtitle ? `Week ${index + 1} · ${subtitle}` : `Week ${index + 1}`
        };
      }
      return w;
    });
  };

  const addWeek = () => {
    const newId = Math.random().toString(36).substr(2, 9);
    const newWeeks = renumberWeeks([
      ...currentRoutine.weeks,
      {
        id: newId,
        name: `Week ${currentRoutine.weeks.length + 1}`,
        workouts: []
      }
    ]);
    setCurrentRoutine({ ...currentRoutine, weeks: newWeeks });
    setActiveWeekId(newId);
  };

  const deleteWeek = (weekId: string) => {
    if (confirm('¿Estás seguro de borrar toda la semana y sus entrenamientos?')) {
      const filtered = currentRoutine.weeks.filter(w => w.id !== weekId);
      const newWeeks = renumberWeeks(filtered);
      setCurrentRoutine({ ...currentRoutine, weeks: newWeeks });
      if (activeWeekId === weekId) {
        setActiveWeekId(newWeeks[0]?.id || null);
      }
    }
  };

  const duplicateWeek = (weekId: string) => {
    const weekToDuplicate = currentRoutine.weeks.find(w => w.id === weekId);
    if (!weekToDuplicate) return;

    // Mapear cada groupId de superserie a un nuevo groupId único para la nueva semana
    const groupIdMap = new Map<string, string>();
    const getNewGroupId = (oldGroupId?: string) => {
      if (!oldGroupId) return undefined;
      if (!groupIdMap.has(oldGroupId)) {
        groupIdMap.set(oldGroupId, `ss_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`);
      }
      return groupIdMap.get(oldGroupId);
    };

    const newWeek: Week = {
      ...weekToDuplicate,
      id: Math.random().toString(36).substr(2, 9),
      name: `Week ${currentRoutine.weeks.length + 1}`,
      workouts: weekToDuplicate.workouts.map(workout => ({
        ...workout,
        id: Math.random().toString(36).substr(2, 9),
        exercises: workout.exercises.map(exercise => ({
          ...exercise,
          id: Math.random().toString(36).substr(2, 9),
          supersetGroupId: getNewGroupId(exercise.supersetGroupId),
          sets: exercise.sets.map(set => ({
            ...set,
            id: Math.random().toString(36).substr(2, 9)
          }))
        }))
      }))
    };

    const newWeeks = renumberWeeks([...currentRoutine.weeks, newWeek]);
    setCurrentRoutine({
      ...currentRoutine,
      weeks: newWeeks
    });
    setActiveWeekId(newWeek.id);
    if (newWeek.workouts && newWeek.workouts.length > 0) {
      setActiveWorkoutId(newWeek.workouts[0].id);
    }
  };

  const addWorkout = (weekId: string) => {
    const week = currentRoutine.weeks.find(w => w.id === weekId);
    const dayNumber = (week?.workouts?.length || 0) + 1;
    const defaultName = `Día ${dayNumber}`;
    // Abre el modal para asignar título al día
    setEnfoqueModalWeekId(weekId);
    setEnfoqueModalDefault(defaultName);
    setEnfoqueModalInput(''); // Vacío para que el placeholder sea visible y el usuario escriba directamente
    setShowEnfoqueModal(true);
  };

  const confirmAddEnfoque = () => {
    if (!enfoqueModalWeekId) return;
    const workoutName = enfoqueModalInput.trim() || enfoqueModalDefault;
    const newWorkoutId = Math.random().toString(36).substr(2, 9);
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === enfoqueModalWeekId) {
          const newWorkout: Workout = {
            id: newWorkoutId,
            name: workoutName,
            warmup: '',
            exercises: []
          };
          return { ...w, workouts: [...w.workouts, newWorkout] };
        }
        return w;
      })
    });
    setActiveWorkoutId(newWorkoutId);
    setShowEnfoqueModal(false);
    setEnfoqueModalWeekId(null);
    setEnfoqueModalInput('');
  };

  const deleteWorkout = (weekId: string, workoutId: string) => {
    if (confirm('¿Borrar este día de entrenamiento?')) {
      setCurrentRoutine({
        ...currentRoutine,
        weeks: currentRoutine.weeks.map(w => {
          if (w.id === weekId) {
            return { ...w, workouts: w.workouts.filter(wk => wk.id !== workoutId) };
          }
          return w;
        })
      });
      setActiveWorkoutId(null);
    }
  };

  const addExerciseToWorkout = (weekId: string, workoutId: string, exerciseId: string) => {
    const historyList = currentRoutine.clientProgress?.exerciseHistory?.[exerciseId];
    const lastHistory = historyList && historyList.length > 0 ? historyList[historyList.length - 1] : null;
    const prefilledKg = lastHistory?.maxKg ? String(lastHistory.maxKg) : '0';
    const prefilledReps = lastHistory?.reps && lastHistory.reps.trim() !== '' ? lastHistory.reps : '10';

    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                const newEntry: ExerciseEntry = {
                  id: Math.random().toString(36).substr(2, 9),
                  libraryExerciseId: exerciseId,
                  sets: [{ id: Math.random().toString(36).substr(2, 9), reps: prefilledReps, kg: prefilledKg, rir: '2', rmPercentage: '-', rest: '2:00', type: 'working' }]
                };
                return { ...wk, exercises: [...wk.exercises, newEntry] };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const deleteExercise = (weekId: string, workoutId: string, entryId: string) => {
    setCurrentRoutine(prev => ({
      ...prev,
      weeks: prev.weeks.map(w => {
        if (w.id !== weekId) return w;
        return {
          ...w,
          workouts: w.workouts.map(wk => {
            if (wk.id !== workoutId) return wk;
            const target = wk.exercises.find(e => e.id === entryId);
            const remaining = wk.exercises.filter(e => e.id !== entryId);
            if (target?.supersetGroupId) {
              const groupId = target.supersetGroupId;
              const remainingInGroup = remaining.filter(e => e.supersetGroupId === groupId);
              if (remainingInGroup.length < 2) {
                // Disolver el grupo si solo quedó 1 ejercicio
                return {
                  ...wk,
                  exercises: remaining.map(e => {
                    if (e.supersetGroupId === groupId) {
                      const copy = { ...e };
                      delete copy.supersetGroupId;
                      delete copy.supersetLabel;
                      delete copy.supersetOrder;
                      delete copy.supersetRest;
                      delete copy.supersetFinalRest;
                      return copy;
                    }
                    return e;
                  })
                };
              }
            }
            return { ...wk, exercises: remaining };
          })
        };
      })
    }));
  };

  const addSet = (weekId: string, workoutId: string, entryId: string) => {
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                return {
                  ...wk,
                  exercises: wk.exercises.map(ex => {
                    if (ex.id === entryId) {
                      const lastSet = ex.sets[ex.sets.length - 1];
                      return {
                        ...ex,
                        sets: [...ex.sets, {
                          id: Math.random().toString(36).substr(2, 9),
                          reps: lastSet?.reps || '10',
                          kg: lastSet?.kg || '0',
                          rir: lastSet?.rir || '2',
                          rmPercentage: lastSet?.rmPercentage || '-',
                          rest: lastSet?.rest || '2:00',
                          type: 'working'
                        }]
                      };
                    }
                    return ex;
                  })
                };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const deleteSet = (weekId: string, workoutId: string, entryId: string, setId: string) => {
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                return {
                  ...wk,
                  exercises: wk.exercises.map(ex => {
                    if (ex.id === entryId) {
                      return { ...ex, sets: ex.sets.filter(s => s.id !== setId) };
                    }
                    return ex;
                  })
                };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const updateSet = (weekId: string, workoutId: string, entryId: string, setId: string, field: keyof TrainingSet, value: string) => {
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                return {
                  ...wk,
                  exercises: wk.exercises.map(ex => {
                    if (ex.id === entryId) {
                      return { ...ex, sets: ex.sets.map(s => s.id === setId ? { ...s, [field]: value } : s) };
                    }
                    return ex;
                  })
                };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const groupInSuperset = (
    weekId: string,
    workoutId: string,
    startIndex: number,
    count: number,
    supersetRest: string = '0:00',
    supersetFinalRest: string = '2:30'
  ) => {
    setCurrentRoutine(prev => ({
      ...prev,
      weeks: prev.weeks.map(w => {
        if (w.id !== weekId) return w;
        return {
          ...w,
          workouts: w.workouts.map(wk => {
            if (wk.id !== workoutId) return wk;
            const existingLabels = new Set(
              wk.exercises.map(e => e.supersetLabel).filter(Boolean)
            );
            const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            let nextLabel = 'A';
            for (const l of letters) {
              if (!existingLabels.has(l)) {
                nextLabel = l;
                break;
              }
            }
            const groupId = `ss_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
            const updatedExercises = wk.exercises.map((ex, idx) => {
              if (idx >= startIndex && idx < startIndex + count) {
                const order = idx - startIndex + 1;
                return {
                  ...ex,
                  supersetGroupId: groupId,
                  supersetLabel: nextLabel,
                  supersetOrder: order,
                  supersetRest,
                  supersetFinalRest
                };
              }
              return ex;
            });
            return { ...wk, exercises: updatedExercises };
          })
        };
      })
    }));
  };

  const removeFromSuperset = (weekId: string, workoutId: string, entryId: string) => {
    setCurrentRoutine(prev => ({
      ...prev,
      weeks: prev.weeks.map(w => {
        if (w.id !== weekId) return w;
        return {
          ...w,
          workouts: w.workouts.map(wk => {
            if (wk.id !== workoutId) return wk;
            const target = wk.exercises.find(e => e.id === entryId);
            if (!target || !target.supersetGroupId) return wk;
            const groupId = target.supersetGroupId;

            const remainingInGroup = wk.exercises.filter(e => e.supersetGroupId === groupId && e.id !== entryId);
            const dissolveGroup = remainingInGroup.length < 2;

            const updatedExercises = wk.exercises.map(ex => {
              if (ex.id === entryId) {
                const copy = { ...ex };
                delete copy.supersetGroupId;
                delete copy.supersetLabel;
                delete copy.supersetOrder;
                delete copy.supersetRest;
                delete copy.supersetFinalRest;
                return copy;
              }
              if (ex.supersetGroupId === groupId) {
                if (dissolveGroup) {
                  const copy = { ...ex };
                  delete copy.supersetGroupId;
                  delete copy.supersetLabel;
                  delete copy.supersetOrder;
                  delete copy.supersetRest;
                  delete copy.supersetFinalRest;
                  return copy;
                }
                const newOrder = remainingInGroup.findIndex(m => m.id === ex.id) + 1;
                return { ...ex, supersetOrder: newOrder };
              }
              return ex;
            });

            return { ...wk, exercises: updatedExercises };
          })
        };
      })
    }));
  };

  const updateSupersetGroupTimes = (
    weekId: string,
    workoutId: string,
    groupId: string,
    fields: { supersetRest?: string; supersetFinalRest?: string }
  ) => {
    setCurrentRoutine(prev => ({
      ...prev,
      weeks: prev.weeks.map(w => {
        if (w.id !== weekId) return w;
        return {
          ...w,
          workouts: w.workouts.map(wk => {
            if (wk.id !== workoutId) return wk;
            const updatedExercises = wk.exercises.map(ex => {
              if (ex.supersetGroupId === groupId) {
                return {
                  ...ex,
                  ...(fields.supersetRest !== undefined ? { supersetRest: fields.supersetRest } : {}),
                  ...(fields.supersetFinalRest !== undefined ? { supersetFinalRest: fields.supersetFinalRest } : {})
                };
              }
              return ex;
            });
            return { ...wk, exercises: updatedExercises };
          })
        };
      })
    }));
  };

  const updateExerciseSuperset = (weekId: string, workoutId: string, entryId: string, fields: Partial<ExerciseEntry>) => {
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                return {
                  ...wk,
                  exercises: wk.exercises.map(ex => {
                    if (ex.id === entryId) {
                      return { ...ex, ...fields };
                    }
                    return ex;
                  })
                };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const updateExerciseCustomTip = (weekId: string, workoutId: string, entryId: string, tip: string) => {
    setCurrentRoutine({
      ...currentRoutine,
      weeks: currentRoutine.weeks.map(w => {
        if (w.id === weekId) {
          return {
            ...w,
            workouts: w.workouts.map(wk => {
              if (wk.id === workoutId) {
                return {
                  ...wk,
                  exercises: wk.exercises.map(ex => {
                    if (ex.id === entryId) {
                      return { ...ex, customTip: tip };
                    }
                    return ex;
                  })
                };
              }
              return wk;
            })
          };
        }
        return w;
      })
    });
  };

  const mutateSet = (
    weekId: string,
    workoutId: string,
    entryId: string,
    setId: string,
    updater: (s: TrainingSet) => TrainingSet
  ) => {
    setCurrentRoutine(prev => ({
      ...prev,
      weeks: prev.weeks.map(w => w.id !== weekId ? w : {
        ...w,
        workouts: w.workouts.map(wk => wk.id !== workoutId ? wk : {
          ...wk,
          exercises: wk.exercises.map(ex => ex.id !== entryId ? ex : {
            ...ex,
            sets: ex.sets.map(s => s.id === setId ? updater(s) : s)
          })
        })
      })
    }));
  };

  const addSubSet = (
    kind: 'dropsets' | 'restPauses',
    weekId: string,
    workoutId: string,
    entryId: string,
    setId: string
  ) => {
    mutateSet(weekId, workoutId, entryId, setId, s => {
      const defaultReps = kind === 'dropsets' ? (s.reps || '10') : '5';
      const newItem = { id: Math.random().toString(36).substr(2, 9), reps: defaultReps, kg: s.kg || '0' };
      return { ...s, [kind]: [...(s[kind] || []), newItem] };
    });
  };

  const updateSubSet = (
    kind: 'dropsets' | 'restPauses',
    weekId: string,
    workoutId: string,
    entryId: string,
    setId: string,
    subId: string,
    field: 'reps' | 'kg',
    value: string
  ) => {
    mutateSet(weekId, workoutId, entryId, setId, s => ({
      ...s,
      [kind]: s[kind]?.map(item => item.id === subId ? { ...item, [field]: value } : item)
    }));
  };

  const deleteSubSet = (
    kind: 'dropsets' | 'restPauses',
    weekId: string,
    workoutId: string,
    entryId: string,
    setId: string,
    subId: string
  ) => {
    mutateSet(weekId, workoutId, entryId, setId, s => ({
      ...s,
      [kind]: s[kind]?.filter(item => item.id !== subId)
    }));
  };

  const currentWeek = currentRoutine.weeks.find(w => w.id === activeWeekId);
  const currentWorkout = currentWeek?.workouts.find(wk => wk.id === activeWorkoutId);

  const metricOrder = ['reps', 'kg', 'rir', 'rmPercentage', 'tempo', 'rest'] as const;

  return (
    <div className="flex min-h-screen bg-slate-100 dark:bg-black transition-colors relative">
      {/* Toast Notificación de Guardado */}
      {savedMessage && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 bg-green-500 text-white font-black text-xs lg:text-sm px-8 py-4 rounded-[10px] shadow-2xl z-[200] flex items-center gap-3 animate-in slide-in-from-top-6 duration-300">
          <svg className="w-6 h-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
          <span>{savedMessage}</span>
        </div>
      )}

      {/* Overlay Móvil */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden backdrop-blur-sm"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar Biblioteca */}
      <div className={`w-96 bg-white dark:bg-darkCard border-r border-slate-200 dark:border-slate-800 flex flex-col fixed h-full z-30 transition-transform duration-300 lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0 bg-slate-50/50 dark:bg-black/20">
          {/* Header Row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight uppercase">
                Biblioteca
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-700 dark:text-yellow-400 font-black">
                {library.length}
              </span>
            </div>
            <button
              onClick={() => {
                setNewExercise({
                  name: '',
                  videoUrl: '',
                  muscleImage: '',
                  muscleGroup: 'pecho',
                  alternativeExerciseIds: [],
                  language: (libraryLangFilter as 'es' | 'en' | 'it') || 'es',
                  tip: ''
                });
                setShowLibraryForm(true);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-yellow-400 text-black font-black text-xs uppercase tracking-wider rounded-xl hover:bg-yellow-500 shadow-sm transition-all active:scale-95"
              title="Añadir nuevo ejercicio a la biblioteca"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <span>Nuevo</span>
            </button>
          </div>

          {/* Buscador Inteligente */}
          <div className="relative">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-900 border-2 border-transparent focus-within:border-yellow-500 rounded-xl transition-all">
              <svg className="w-4 h-4 text-slate-800 dark:text-zinc-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                placeholder="Buscar por nombre, técnica..."
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                className="w-full bg-transparent outline-none text-xs font-bold text-slate-800 dark:text-white placeholder:text-slate-800 dark:text-zinc-300"
              />
              {libraryQuery && (
                <button
                  type="button"
                  onClick={() => setLibraryQuery('')}
                  className="text-slate-800 dark:text-zinc-300 hover:text-slate-700 dark:hover:text-white text-xs font-bold px-1"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Segmentación por Idioma */}
          <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-900/90 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setLibraryLangFilter('')}
              className={`flex-1 py-1 px-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all text-center ${
                !libraryLangFilter
                  ? 'bg-yellow-400 text-black shadow-sm font-black'
                  : 'text-slate-600 dark:text-slate-800 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todos ({library.length})
            </button>
            {SUPPORTED_LANGUAGES.map(lang => {
              const count = library.filter(e => (e.language || 'es') === lang.code).length;
              const isSelected = libraryLangFilter === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLibraryLangFilter(isSelected ? '' : lang.code)}
                  className={`flex-1 py-1 px-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 ${
                    isSelected
                      ? 'bg-yellow-400 text-black shadow-sm font-black'
                      : 'text-slate-600 dark:text-slate-800 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title={`Filtrar ejercicios en ${lang.name}`}
                >
                  <span>{lang.flag}</span>
                  <span>{lang.code.toUpperCase()}</span>
                  <span className="opacity-70 text-[9px]">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Segmentación por Grupo Muscular (Menú Desplegable) */}
          <div className="relative">
            <select
              value={libraryMuscleFilter}
              onChange={(e) => setLibraryMuscleFilter(e.target.value)}
              className="w-full bg-slate-100 dark:bg-slate-900 border-2 border-transparent focus:border-yellow-500 text-slate-800 dark:text-white text-xs font-bold px-3 py-2 rounded-xl outline-none cursor-pointer appearance-none transition-all pr-8"
            >
              <option value="">
                🏋️ Todos los grupos musculares
              </option>
              <optgroup label="── Tren Superior ──">
                {DEFAULT_MUSCLE_GROUPS.filter(g => g.category === 'tren_superior').map(g => {
                  const count = library.filter(e => (e.muscleGroup || '').toLowerCase() === g.id.toLowerCase() && (!libraryLangFilter || (e.language || 'es') === libraryLangFilter)).length;
                  return (
                    <option key={g.id} value={g.id}>
                      {g.name} ({count})
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label="── Tren Inferior ──">
                {DEFAULT_MUSCLE_GROUPS.filter(g => g.category === 'tren_inferior').map(g => {
                  const count = library.filter(e => (e.muscleGroup || '').toLowerCase() === g.id.toLowerCase() && (!libraryLangFilter || (e.language || 'es') === libraryLangFilter)).length;
                  return (
                    <option key={g.id} value={g.id}>
                      {g.name} ({count})
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label="── Core y Otros ──">
                {DEFAULT_MUSCLE_GROUPS.filter(g => g.category === 'core' || g.category === 'cardio' || g.category === 'otro').map(g => {
                  const count = library.filter(e => (e.muscleGroup || '').toLowerCase() === g.id.toLowerCase() && (!libraryLangFilter || (e.language || 'es') === libraryLangFilter)).length;
                  return (
                    <option key={g.id} value={g.id}>
                      {g.name} ({count})
                    </option>
                  );
                })}
              </optgroup>
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-800 dark:text-zinc-300">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        {/* Listado de Ejercicios Filtrados */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {(() => {
            const filtered = library.filter(ex => {
              if (libraryLangFilter && (ex.language || 'es') !== libraryLangFilter) return false;
              if (libraryMuscleFilter && (ex.muscleGroup || '').toLowerCase() !== libraryMuscleFilter.toLowerCase()) return false;
              if (libraryQuery.trim()) {
                const combined = `${formatExerciseName(ex.name)} ${ex.muscleGroup || ''} ${ex.tip || ''}`;
                return matchesSearchQuery(combined, libraryQuery);
              }
              return true;
            });

            if (filtered.length === 0) {
              return (
                <div className="p-8 text-center space-y-3">
                  <div className="text-3xl">🔍</div>
                  <p className="text-xs font-bold text-slate-900 dark:text-zinc-200 dark:text-slate-800 dark:text-zinc-300 uppercase tracking-wider">
                    No se encontraron ejercicios
                  </p>
                  {(libraryQuery || libraryMuscleFilter || libraryLangFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLibraryQuery('');
                        setLibraryMuscleFilter('');
                        setLibraryLangFilter('');
                      }}
                      className="text-xs text-yellow-600 dark:text-yellow-400 underline font-bold"
                    >
                      Restablecer todos los filtros
                    </button>
                  )}
                </div>
              );
            }

            return filtered.map(ex => {
              return (
                <div
                  key={ex.id}
                  className="p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-yellow-50 dark:hover:bg-slate-800 rounded-[10px] border border-slate-200 dark:border-slate-800 hover:border-yellow-500/50 transition-all cursor-pointer group relative flex justify-between items-center text-slate-800 dark:text-slate-100 shadow-sm"
                  onClick={() => {
                    if (!activeWeekId || !activeWorkoutId) {
                      alert('Primero selecciona una semana y un día en el constructor');
                      return;
                    }
                    addExerciseToWorkout(activeWeekId, activeWorkoutId, ex.id);
                  }}
                  title="Haz clic para añadir al día activo"
                >
                  <div className="flex items-center gap-3 overflow-hidden min-w-0 pr-2">
                    {getYouTubeThumbnail(ex.videoUrl) ? (
                      <img
                        src={getYouTubeThumbnail(ex.videoUrl)!}
                        alt={ex.name}
                        loading="lazy"
                        decoding="async"
                        onLoad={(e) => {
                          if (e.currentTarget.naturalWidth <= 120) {
                            e.currentTarget.style.display = 'none';
                          }
                        }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        className="w-14 aspect-video rounded-lg object-cover shrink-0 bg-zinc-900 border border-slate-200 dark:border-white/10"
                      />
                    ) : (
                      <div className="w-14 aspect-video rounded-lg shrink-0 bg-zinc-900 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-900 dark:text-zinc-200 font-black text-xs">
                        {(ex.name || 'EX').substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate group-hover:text-yellow-600 dark:group-hover:text-yellow-400">
                        {formatExerciseName(ex.name)}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {/* Language Tag */}
                        <span className="text-[9px] bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider">
                          {(ex.language || 'es').toUpperCase()}
                        </span>

                        {/* Muscle Tag */}
                        {ex.muscleGroup && (
                          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-900 dark:text-zinc-200 dark:text-slate-800 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-900 px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-zinc-800">
                            {ex.muscleGroup}
                          </span>
                        )}

                        {/* Substitutes Badge */}
                        {ex.alternativeExerciseIds && ex.alternativeExerciseIds.length > 0 && (
                          <span className="text-[9px] bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold px-1.5 py-0.5 rounded-md">
                            🔀 {ex.alternativeExerciseIds.length} alt
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const group = ex.muscleGroup || 'pecho';
                        setNewExercise({
                          id: ex.id,
                          name: ex.name,
                          videoUrl: ex.videoUrl || '',
                          muscleImage: '',
                          muscleGroup: group,
                          alternativeExerciseIds: ex.alternativeExerciseIds || [],
                          language: ex.language || 'es',
                          tip: ex.tip || ''
                        });
                        setShowLibraryForm(true);
                      }}
                      className="p-1.5 text-slate-800 dark:text-zinc-300 hover:text-yellow-400 hover:bg-yellow-400/10 rounded-lg transition-colors"
                      title="Modificar ejercicio"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onRemoveFromLibrary(ex.id); }}
                      className="p-1.5 text-slate-800 dark:text-zinc-300 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                      title="Eliminar de la biblioteca"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </div>

      {/* Main Builder Area */}
      <div className="flex-1 lg:ml-96 p-4 lg:p-8 pt-20 lg:pt-8">
        <div className="max-w-4xl mx-auto pb-32">

          {/* Mobile Header Toggle */}
          <div className="lg:hidden mb-6 flex items-center justify-between">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-3 bg-white dark:bg-slate-800 rounded-xl shadow-md text-slate-950 dark:text-white dark:text-white"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <h1 className="text-lg font-black uppercase tracking-tighter dark:text-white">Constructor</h1>
            <div className="w-10"></div> {/* Spacer */}
          </div>

          {shareLinks && (
            <div className="mb-10 space-y-4 animate-in zoom-in duration-300">
              {/* Client Link */}
              <div className="p-8 bg-green-500 text-white rounded-[10px] shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-black uppercase tracking-widest">Link Cliente (Solo Ver)</h3>
                  <button onClick={async () => { await onSave(currentRoutine); window.location.hash = `routine/${currentRoutine.id}`; onGoToClient(); }} className="px-6 py-3 bg-white text-green-600 rounded-[10px] font-black uppercase text-xs">Ir</button>
                </div>
                <div className="bg-white/10 p-4 rounded-[10px] flex items-center justify-between gap-4">
                  <p className="text-xs font-bold truncate">{shareLinks.client}</p>
                  <button onClick={() => { navigator.clipboard.writeText(shareLinks.client); alert('Copiado'); }} className="shrink-0 px-4 py-2 bg-white/20 rounded-xl text-[10px] font-black uppercase">Copiar</button>
                </div>
              </div>

              {/* Builder Link */}
              <div className="p-8 bg-slate-800 text-white rounded-[10px] shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-black uppercase tracking-widest">Link Coach (Editar)</h3>
                </div>
                <div className="bg-white/10 p-4 rounded-[10px] flex items-center justify-between gap-4">
                  <p className="text-xs font-bold truncate">{shareLinks.builder}</p>
                  <button onClick={() => { navigator.clipboard.writeText(shareLinks.builder); alert('Copiado'); }} className="shrink-0 px-4 py-2 bg-white/20 rounded-xl text-[10px] font-black uppercase">Copiar</button>
                </div>
              </div>
            </div>
          )}

          {/* Routine Header (Editables: Nombre, Alumno, Descripción) */}
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 mb-10 bg-white dark:bg-darkCard p-6 lg:p-10 rounded-[10px] shadow-xl border border-slate-100 dark:border-slate-800 transition-all focus-within:ring-2 focus-within:ring-yellow-500/20">
            <div className="flex items-center gap-8 w-full lg:flex-1">
              <div
                onClick={() => setShowImageModal(true)}
                className="relative group/img cursor-pointer"
                title="Hacé clic para reposicionar o cambiar la imagen de portada"
              >
                <img
                  src={currentRoutine.image}
                  style={{ objectPosition: `center ${currentRoutine.imagePosition || '50%'}` }}
                  className="w-20 h-20 lg:w-24 lg:h-24 rounded-[10px] object-cover shadow-lg border-2 border-slate-100 dark:border-slate-800"
                  alt=""
                />
                <div className="absolute inset-0 bg-black/50 rounded-[10px] flex flex-col items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity text-white text-[10px] font-bold uppercase tracking-wider text-center p-1">
                  <svg className="w-6 h-6 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                  Ajustar
                </div>
              </div>
              
              <div className="flex-1 space-y-3">
                <input
                  className="w-full bg-transparent text-2xl lg:text-3xl font-black text-slate-950 dark:text-white focus:outline-none uppercase tracking-tighter"
                  value={currentRoutine.name}
                  onChange={e => setCurrentRoutine({ ...currentRoutine, name: e.target.value })}
                  placeholder="NOMBRE DE LA RUTINA"
                />
                <div className="flex items-center gap-3">
                  <span className="text-yellow-600 font-black text-[10px] uppercase tracking-widest bg-yellow-500/10 px-3 py-1 rounded-lg">PARA</span>
                  <input
                    className="flex-1 bg-transparent text-yellow-600 font-black text-xs lg:text-sm uppercase tracking-widest focus:outline-none border-b border-transparent focus:border-yellow-500/30 pb-0.5"
                    value={currentRoutine.clientName}
                    onChange={e => setCurrentRoutine({ ...currentRoutine, clientName: e.target.value })}
                    placeholder="NOMBRE DEL ASESORADO"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 flex items-center gap-3">
                    <span className="text-blue-500 font-black text-[10px] uppercase tracking-widest bg-blue-500/10 px-3 py-1 rounded-lg">OBJETIVO</span>
                    <input
                      className="flex-1 bg-transparent text-blue-500 font-black text-xs lg:text-sm uppercase tracking-widest focus:outline-none border-b border-transparent focus:border-blue-500/30 pb-0.5"
                      value={currentRoutine.objective || ''}
                      onChange={e => setCurrentRoutine({ ...currentRoutine, objective: e.target.value })}
                      placeholder="EJ. HIPERTROFIA"
                    />
                  </div>
                  <div className="flex-1 flex items-center gap-3">
                    <span className="text-purple-500 font-black text-[10px] uppercase tracking-widest bg-purple-500/10 px-3 py-1 rounded-lg">SPLIT</span>
                    <input
                      className="flex-1 bg-transparent text-purple-500 font-black text-xs lg:text-sm uppercase tracking-widest focus:outline-none border-b border-transparent focus:border-purple-500/30 pb-0.5"
                      value={currentRoutine.split || ''}
                      onChange={e => setCurrentRoutine({ ...currentRoutine, split: e.target.value })}
                      placeholder="EJ. PUSH PULL LEGS"
                    />
                  </div>
                  <div className="flex-1 flex items-center gap-3">
                    <span className="text-emerald-500 font-black text-[10px] uppercase tracking-widest bg-emerald-500/10 px-3 py-1 rounded-lg">INICIO</span>
                    <input
                      type="date"
                      className="flex-1 bg-transparent text-emerald-500 font-black text-xs lg:text-sm uppercase tracking-widest focus:outline-none border-b border-transparent focus:border-emerald-500/30 pb-0.5 font-mono"
                      value={currentRoutine.startDate || ''}
                      onChange={e => setCurrentRoutine({ ...currentRoutine, startDate: e.target.value })}
                    />
                  </div>
                </div>
                <textarea
                  className="w-full bg-transparent text-slate-900 dark:text-zinc-200 dark:text-slate-800 dark:text-zinc-300 font-medium text-xs lg:text-sm focus:outline-none border-l-2 border-slate-100 dark:border-slate-800 pl-4 py-1 h-auto resize-none overflow-hidden"
                  rows={2}
                  value={currentRoutine.description || ''}
                  onChange={e => {
                    setCurrentRoutine({ ...currentRoutine, description: e.target.value });
                    e.target.style.height = 'auto';
                    e.target.style.height = e.target.scrollHeight + 'px';
                  }}
                  placeholder="Descripción de la rutina (objetivos, duración, frecuencia...)"
                />
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto">
              {toggleTheme && (
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="px-6 py-5 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-yellow-400 rounded-[10px] font-bold text-xs uppercase tracking-wider hover:scale-105 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2"
                  title={isDarkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
                >
                  {isDarkMode ? '☀️ Claro' : '🌙 Oscuro'}
                </button>
              )}
              <button
                type="button"
                onClick={openMesocycleModal}
                className="px-6 py-5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 rounded-[10px] font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                title="Crear una nueva rutina para este alumno conservando sus registros de pesos"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Nuevo Mesociclo
              </button>
              <button 
                onClick={handleSave} 
                disabled={isSaving}
                className="flex-1 lg:flex-none px-10 py-5 bg-yellow-400 text-black rounded-[10px] font-black text-xs lg:text-sm uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-2xl shadow-yellow-500/20 active:shadow-inner flex items-center justify-center gap-3 disabled:opacity-50 cursor-pointer"
              >
                <svg className={`w-5 h-5 ${isSaving ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {isSaving ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 12a8 8 0 018-8v8H4z" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                  )}
                </svg>
                {isSaving ? 'GUARDANDO EN LA NUBE...' : 'GUARDAR CAMBIOS'}
              </button>
            </div>
          </div>

          {/* Metric Selector */}
          <div className="mb-12 flex flex-wrap gap-2 items-center bg-slate-200/50 dark:bg-slate-900 p-3 rounded-[10px] w-fit border border-slate-200 dark:border-slate-800">
            <span className="text-[10px] font-black text-slate-900 dark:text-slate-200 uppercase px-3 tracking-tighter">Métricas:</span>
            {metricOrder.map(metric => (
              <button
                key={metric}
                onClick={() => setCurrentRoutine({
                  ...currentRoutine,
                  enabledMetrics: { ...currentRoutine.enabledMetrics, [metric]: !currentRoutine.enabledMetrics[metric] }
                })}
                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${currentRoutine.enabledMetrics[metric] ? 'bg-yellow-400 text-black shadow-md' : 'text-slate-950 dark:text-white hover:text-slate-950 dark:text-white dark:hover:text-slate-200'}`}
              >
                {metric === 'rmPercentage' ? '% RM' : metric === 'rest' ? 'Descanso' : metric}
              </button>
            ))}
          </div>

          {/* TABS DE SEMANAS (AHORA DROPBOX) */}
          <div className="flex flex-col md:flex-row gap-4 mb-8">
            <div className="relative group flex-1">
              <label className="text-[10px] font-black text-slate-950 dark:text-slate-200 uppercase tracking-widest ml-4 mb-2 block">Seleccionar Semana</label>
              <select
                value={activeWeekId || ''}
                onChange={(e) => setActiveWeekId(e.target.value)}
                className="w-full bg-white dark:bg-darkCard px-8 py-5 rounded-[10px] font-black uppercase text-sm tracking-widest border border-slate-100 dark:border-slate-800 shadow-xl appearance-none cursor-pointer focus:border-yellow-600 transition-all outline-none text-slate-950 dark:text-white"
              >
                {currentRoutine.weeks.map((week, index) => {
                  const match = week.name.match(/^(?:Week|Semana|Settimana)\s*\d*\s*(?:[·\-:]\s*(.*))?$/i);
                  const displayLabel = match
                    ? (match[1]?.trim() ? `WEEK ${index + 1} · ${match[1].trim()}` : `WEEK ${index + 1}`)
                    : (week.name || `WEEK ${index + 1}`);
                  return (
                    <option key={week.id} value={week.id}>{displayLabel}</option>
                  );
                })}
              </select>
              <div className="absolute right-6 bottom-5 pointer-events-none text-yellow-600">
                <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5z" /></svg>
              </div>
            </div>
            <button
              onClick={addWeek}
              className="px-8 py-5 bg-white dark:bg-slate-800 text-slate-950 dark:text-white border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[10px] hover:border-yellow-600 hover:text-yellow-600 transition-all font-black uppercase text-[10px] tracking-widest h-[66px] flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4" /></svg>
              NUEVA SEMANA
            </button>
          </div>

          {currentWeek ? (
            <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-300">
              {/* Header Semana con Borrar */}
              <div className="flex items-center justify-between">
                <input
                  className="bg-transparent text-4xl font-black text-slate-900 dark:text-white focus:outline-none uppercase tracking-tighter"
                  value={currentWeek.name}
                  onChange={e => setCurrentRoutine({
                    ...currentRoutine,
                    weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? { ...w, name: e.target.value } : w)
                  })}
                />
                <button
                  onClick={() => deleteWeek(currentWeek.id)}
                  className="p-4 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-[10px] transition-all flex items-center gap-2 font-black text-[10px] uppercase"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  Borrar Semana
                </button>
                <button
                  onClick={() => duplicateWeek(currentWeek.id)}
                  className="p-4 text-yellow-600 hover:bg-yellow-500 dark:hover:bg-blue-900/10 rounded-[10px] transition-all flex items-center gap-2 font-black text-[10px] uppercase"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                  Duplicar Semana
                </button>
              </div>

              {/* TABS DE DÍAS (SELECTOR + BOTÓN AGREGAR DÍA) */}
              <div className="space-y-4 mb-10">
                <div className="flex flex-col md:flex-row gap-4 items-stretch">
                  <div className="relative group flex-1">
                    <label className="text-[10px] font-black text-slate-950 dark:text-slate-200 uppercase tracking-widest ml-4 mb-2 block">Seleccionar Día</label>
                    <select
                      value={activeWorkoutId || ''}
                      onChange={(e) => setActiveWorkoutId(e.target.value)}
                      className="w-full bg-slate-100 dark:bg-slate-900/50 px-8 py-5 rounded-[10px] font-black uppercase text-xs tracking-widest border border-transparent focus:border-yellow-600 transition-all outline-none text-slate-950 dark:text-white appearance-none cursor-pointer shadow-inner"
                    >
                      {currentWeek.workouts.map((workout, idx) => {
                        const dayNames = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
                        const dayPrefix = workout.dayOfWeek !== undefined ? `[${dayNames[workout.dayOfWeek]}] ` : '';
                        const hasPrefix = /^d[ií]a\s*\d+/i.test(workout.name.trim());
                        const baseLabel = hasPrefix ? workout.name : `Día ${idx + 1} · ${workout.name}`;
                        const label = `${dayPrefix}${baseLabel}`;
                        return (
                          <option key={workout.id} value={workout.id}>{label}</option>
                        );
                      })}
                    </select>
                    <div className="absolute right-6 bottom-5 pointer-events-none text-yellow-600">
                      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5z" /></svg>
                    </div>
                  </div>
                  <button
                    onClick={() => addWorkout(currentWeek.id)}
                    className="px-8 py-5 border-2 border-dashed border-slate-300 dark:border-slate-800 text-slate-950 dark:text-white rounded-[10px] font-black text-[10px] uppercase hover:border-yellow-600 hover:text-yellow-600 transition-all flex items-center justify-center gap-2 h-[66px] shrink-0"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4" /></svg>
                    + AGREGAR DÍA
                  </button>
                </div>
              </div>

              {currentWorkout ? (
                <div className="bg-white dark:bg-darkCard rounded-[10px] border-2 border-slate-100 dark:border-slate-800 p-10 shadow-sm animate-in zoom-in-95 duration-200">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
                    <div className="flex-1 w-full">
                      <label className="text-[10px] font-bold text-slate-800 dark:text-zinc-300 uppercase tracking-wider block mb-1.5 ml-1">
                        Título del Día (hacé clic para editar, ej: CHEST DAY, PUSH, TRACCIÓN, PIERNAS)
                      </label>
                      <div className="flex items-center gap-3 bg-slate-100 dark:bg-black/50 border border-slate-200 dark:border-white/10 rounded-[10px] px-5 py-3 focus-within:border-yellow-500 transition-all shadow-inner">
                        <svg className="w-5 h-5 text-slate-800 dark:text-zinc-300 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                        <input
                          className="bg-transparent font-bold text-xl sm:text-2xl text-slate-800 dark:text-white focus:outline-none uppercase w-full tracking-tight"
                          value={currentWorkout.name}
                          onChange={e => setCurrentRoutine({
                            ...currentRoutine,
                            weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? { ...w, workouts: w.workouts.map(wk => wk.id === currentWorkout.id ? { ...wk, name: e.target.value } : wk) } : w)
                          })}
                          placeholder="Ej: CHEST DAY, PUSH, TRACCIÓN, PIERNAS..."
                        />
                      </div>
                    </div>

                    {/* Asignación de Día de la Semana */}
                    <div className="w-full sm:w-auto">
                      <label className="text-[10px] font-bold text-slate-800 dark:text-zinc-300 uppercase tracking-wider block mb-1.5 ml-1">
                        Día asignado
                      </label>
                      <select
                        value={currentWorkout.dayOfWeek !== undefined ? currentWorkout.dayOfWeek : ''}
                        onChange={e => {
                          const val = e.target.value === '' ? undefined : parseInt(e.target.value, 10);
                          setCurrentRoutine({
                            ...currentRoutine,
                            weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? {
                              ...w,
                              workouts: w.workouts.map(wk => wk.id === currentWorkout.id ? { ...wk, dayOfWeek: val } : wk)
                            } : w)
                          });
                        }}
                        className="w-full sm:w-auto bg-white dark:bg-zinc-900 border-2 border-yellow-400 text-slate-900 dark:text-white rounded-[10px] px-5 py-3.5 text-sm font-black uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-yellow-400 transition-all cursor-pointer shadow-md"
                      >
                        <option value="" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Automático</option>
                        <option value="0" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Lunes</option>
                        <option value="1" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Martes</option>
                        <option value="2" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Miércoles</option>
                        <option value="3" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Jueves</option>
                        <option value="4" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Viernes</option>
                        <option value="5" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Sábado</option>
                        <option value="6" className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-white font-bold">Domingo</option>
                      </select>
                    </div>

                    <button
                      onClick={() => deleteWorkout(currentWeek.id, currentWorkout.id)}
                      className="p-3 text-red-400 hover:text-red-600 transition-all flex items-center gap-2 font-black text-[10px] uppercase shrink-0 self-end sm:self-center"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      Borrar Día
                    </button>
                  </div>

                  {/* Foto de portada del Día (ej: Cloudinary) */}
                  <div className="mb-6 bg-slate-50 dark:bg-black/40 p-4 rounded-[10px] border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[10px] font-bold text-slate-900 dark:text-zinc-200 dark:text-slate-800 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                        <span>📸</span> Foto del Día / Enfoque (URL Cloudinary, ej: foto tuya haciendo pecho)
                      </label>
                      {currentWorkout.image && (
                        <button
                          type="button"
                          onClick={() => setCurrentRoutine({
                            ...currentRoutine,
                            weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? {
                              ...w,
                              workouts: w.workouts.map(wk => wk.id === currentWorkout.id ? { ...wk, image: '' } : wk)
                            } : w)
                          })}
                          className="text-[10px] text-red-400 hover:text-red-300 font-bold underline"
                        >
                          Quitar foto
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {currentWorkout.image ? (
                        <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-yellow-500/40 bg-zinc-900 shadow-md">
                          <img
                            src={currentWorkout.image}
                            alt={currentWorkout.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.opacity = '0.3';
                            }}
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-xl shrink-0 bg-zinc-200 dark:bg-zinc-800/60 border border-dashed border-zinc-400 dark:border-zinc-700 flex items-center justify-center text-slate-900 dark:text-zinc-200">
                          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43 1.43 1.43 2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43 1.43-1.43zM4.57 5.57l1.43-1.43 1.43 1.43-1.43 1.43-1.43-1.43zm13.86 13.86l-1.43 1.43-1.43-1.43 1.43-1.43 1.43 1.43z" />
                          </svg>
                        </div>
                      )}
                      <input
                        type="url"
                        placeholder="Pegá la URL de Cloudinary (ej: https://res.cloudinary.com/.../pecho.jpg)"
                        value={currentWorkout.image || ''}
                        onChange={e => setCurrentRoutine({
                          ...currentRoutine,
                          weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? {
                            ...w,
                            workouts: w.workouts.map(wk => wk.id === currentWorkout.id ? { ...wk, image: e.target.value.trim() } : wk)
                          } : w)
                        })}
                        className="flex-1 px-4 py-2.5 text-xs sm:text-sm rounded-xl bg-white dark:bg-black/60 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white focus:border-yellow-500 outline-none font-medium transition-colors"
                      />
                    </div>
                  </div>

                  <div className="mb-10 p-6 bg-orange-50/30 dark:bg-orange-500/10 rounded-[10px] border-2 border-dashed border-orange-200/50 dark:border-orange-500/40 transition-all focus-within:border-orange-500">
                    <textarea
                      placeholder="Instrucciones del enfoque (calentamiento, foco, etc.)..."
                      className="w-full bg-transparent p-2 rounded-[10px] text-sm font-black outline-none h-20 text-slate-700 dark:text-white placeholder:text-slate-800 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-white"
                      value={currentWorkout.warmup || ''}
onChange={(e) => setCurrentRoutine({
                        ...currentRoutine,
                        weeks: currentRoutine.weeks.map(w => w.id === currentWeek.id ? { ...w, workouts: w.workouts.map(wk => wk.id === currentWorkout.id ? { ...wk, warmup: e.target.value } : wk) } : w)
                      })}
                    />
                  </div>

                  <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="exercises-list">
                      {(provided) => {
                        return (
                          <div 
                            className="space-y-8"
                            {...provided.droppableProps}
                            ref={provided.innerRef}
                          >
                            {currentWorkout.exercises.map((entry, index) => {
                              const libEx = library.find(l => l.id === entry.libraryExerciseId);
                              const exImg = getYouTubeThumbnail(libEx?.videoUrl) || '';
                              const groupMembers = entry.supersetGroupId
                                ? currentWorkout.exercises.filter(e => e.supersetGroupId === entry.supersetGroupId)
                                : [];
                              const hasSuperset = Boolean(entry.supersetGroupId);
                              const isLastInGroup = hasSuperset && entry.supersetOrder === groupMembers.length;

                              return (
                                <React.Fragment key={entry.id}>
                                  <Draggable draggableId={entry.id} index={index}>
                                  {(provided) => {
                                    return (
                                      <div 
                                        className={`relative group/ex p-6 rounded-none bg-[#181b22] border-0 shadow-lg ${
                                          hasSuperset ? 'border-l-4 border-yellow-400' : ''
                                        }`}
                                        ref={provided.innerRef}
                                        {...provided.draggableProps}
                                      >
                                        <div className="absolute left-3 top-6 opacity-0 group-hover/ex:opacity-100 transition-opacity">
                                          <div {...provided.dragHandleProps} className="p-2 text-white hover:text-yellow-400 cursor-grab active:cursor-grabbing">
                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 8h16M4 16h16" /></svg>
                                          </div>
                                        </div>

                                        <div className="space-y-6 ml-6">
                                          <div key={entry.id}>
                                            {/* Header de Superserie si pertenece a un grupo */}
                                            {hasSuperset && (
                                              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/5">
                                                <div className="flex items-center gap-2">
                                                  <span className="text-[10px] font-black uppercase tracking-widest bg-yellow-400 text-black px-2.5 py-0.5 font-mono">
                                                    SUPER-SERIE {entry.supersetLabel}
                                                  </span>
                                                  <span className="text-[11px] font-bold text-yellow-400">
                                                    Ejercicio {entry.supersetOrder} de {groupMembers.length}
                                                  </span>
                                                </div>
                                                <button
                                                  type="button"
                                                  onClick={() => removeFromSuperset(currentWeek.id, currentWorkout.id, entry.id)}
                                                  className="text-[10px] text-slate-800 dark:text-zinc-300 hover:text-red-400 font-bold uppercase tracking-wider transition-colors"
                                                  title="Desvincular de la superserie"
                                                >
                                                  Desvincular
                                                </button>
                                              </div>
                                            )}

                                            <div className="flex justify-between items-center mb-4">
                                              <div className="flex items-center gap-3">
                                                {/* Miniatura 1:1 Cuadrada del Ejercicio */}
                                                <div className="w-16 h-16 aspect-square rounded-none bg-zinc-950 overflow-hidden shrink-0 flex items-center justify-center shadow-sm">
                                                  {exImg ? (
                                                    <img
                                                      src={exImg}
                                                      alt={libEx?.name}
                                                      loading="lazy"
                                                      decoding="async"
                                                      onLoad={(e) => {
                                                        if (e.currentTarget.naturalWidth <= 120) {
                                                          e.currentTarget.style.display = 'none';
                                                        }
                                                      }}
                                                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                      className="w-full h-full object-cover"
                                                    />
                                                  ) : (
                                                    <span className="font-black text-xs text-slate-800 dark:text-zinc-300">
                                                      {(libEx?.name || 'EX').substring(0, 2).toUpperCase()}
                                                    </span>
                                                  )}
                                                </div>
                                                <span className="font-display font-black text-lg sm:text-xl text-white uppercase tracking-tight">
                                                  {formatExerciseName(libEx?.name || 'Cargando...')}
                                                </span>
                                              </div>

                                              <div className="flex items-center gap-2">
                                                {/* Botón para agrupar en Superserie / Triserie si no está agrupado */}
                                                {!hasSuperset && (
                                                  <div className="relative">
                                                    <button
                                                      type="button"
                                                      onClick={() => setOpenSupersetMenuId(openSupersetMenuId === entry.id ? null : entry.id)}
                                                      className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:text-yellow-400 flex items-center gap-1.5 transition-colors px-2.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/5"
                                                      title="Agrupar en superserie o triserie"
                                                    >
                                                      <svg className="w-3.5 h-3.5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                                                      </svg>
                                                      + Superserie
                                                    </button>

                                                    {openSupersetMenuId === entry.id && (
                                                      <div className="absolute right-0 top-full mt-1.5 w-60 bg-[#0c0e12] border border-white/15 shadow-2xl z-40 p-2 space-y-1">
                                                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300 px-2 py-1 border-b border-white/5">
                                                          Agrupar desde este ejercicio:
                                                        </div>
                                                        {index + 1 < currentWorkout.exercises.length && (
                                                          <button
                                                            type="button"
                                                            onClick={() => {
                                                              groupInSuperset(currentWeek.id, currentWorkout.id, index, 2);
                                                              setOpenSupersetMenuId(null);
                                                            }}
                                                            className="w-full text-left px-2.5 py-2 text-xs font-bold text-white hover:bg-yellow-400 hover:text-black flex items-center justify-between transition-colors"
                                                          >
                                                            <span>Superserie (2 ejerc.)</span>
                                                            <span className="text-[10px] opacity-75 font-mono">2 ejercicios</span>
                                                          </button>
                                                        )}
                                                        {index + 2 < currentWorkout.exercises.length && (
                                                          <button
                                                            type="button"
                                                            onClick={() => {
                                                              groupInSuperset(currentWeek.id, currentWorkout.id, index, 3);
                                                              setOpenSupersetMenuId(null);
                                                            }}
                                                            className="w-full text-left px-2.5 py-2 text-xs font-bold text-white hover:bg-yellow-400 hover:text-black flex items-center justify-between transition-colors"
                                                          >
                                                            <span>Triserie (3 ejerc.)</span>
                                                            <span className="text-[10px] opacity-75 font-mono">3 ejercicios</span>
                                                          </button>
                                                        )}
                                                        {index + 1 >= currentWorkout.exercises.length && (
                                                          <div className="text-[11px] text-slate-800 dark:text-zinc-300 px-2 py-2">
                                                            Agregá más ejercicios abajo para poder armar la superserie.
                                                          </div>
                                                        )}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}

                                                <button 
                                                  onClick={() => deleteExercise(currentWeek.id, currentWorkout.id, entry.id)} 
                                                  className="text-slate-800 dark:text-zinc-300 hover:text-red-400 p-2 transition-all"
                                                >
                                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                              </div>
                                            </div>

                                              <div className="mb-4 bg-slate-50 dark:bg-slate-900 p-4 rounded-[10px] border border-slate-100 dark:border-slate-800/85 focus-within:border-yellow-500/50 transition-all">
                                                <div className="flex items-center gap-2 mb-1.5">
                                                  <span className="text-[9px] font-black text-slate-800 dark:text-zinc-300 dark:text-slate-900 dark:text-zinc-200 uppercase tracking-widest">
                                                    Instrucción personalizada para el alumno
                                                  </span>
                                                </div>
                                                <textarea
                                                  placeholder={libEx?.tip ? `Tip por defecto: ${libEx.tip}` : "Escribe una instrucción personalizada (ej. rest-pause de 10 seg, al fallo...)"}
                                                  className="w-full bg-transparent text-xs font-semibold outline-none text-slate-800 dark:text-white placeholder:text-slate-800 dark:text-zinc-300 dark:placeholder:text-slate-600 h-14 resize-none"
                                                  value={entry.customTip || ''}
                                                  onChange={e => updateExerciseCustomTip(currentWeek.id, currentWorkout.id, entry.id, e.target.value)}
                                                />
                                              </div>

                                              <div className="overflow-x-auto mb-6 -mx-4 px-4 lg:mx-0 lg:px-0 w-[100vw] lg:w-full">
                                                {((libEx?.muscleGroup || '').toLowerCase() === 'cardio' || (libEx?.name || '').toLowerCase().includes('cardio') || (libEx?.name || '').toLowerCase().includes('eliptica') || (libEx?.name || '').toLowerCase().includes('elíptica')) ? (
                                                  <div className="space-y-3 p-3 bg-zinc-900/60 border border-yellow-400/20 rounded-xl">
                                                    <div className="flex items-center gap-2 mb-1">
                                                      <span className="text-[10px] font-black uppercase tracking-wider text-yellow-400 bg-yellow-400/10 px-2 py-0.5 rounded">
                                                        Cardio
                                                      </span>
                                                      <span className="text-xs text-slate-800 dark:text-zinc-300 font-medium">Configurá el tiempo y la intensidad objetivo</span>
                                                    </div>
                                                    <table className="w-full text-center table-auto">
                                                      <thead>
                                                        <tr className="text-[9px] font-black text-slate-300 uppercase tracking-widest border-b border-white/5">
                                                          <th className="py-2 text-left pl-2">SERIE</th>
                                                          <th className="py-2">MINUTOS</th>
                                                          <th className="py-2">INTENSIDAD</th>
                                                          <th className="w-10"></th>
                                                        </tr>
                                                      </thead>
                                                      <tbody>
                                                        {entry.sets.map((set, idx) => (
                                                          <tr key={set.id} className="border-b border-white/5">
                                                            <td className="py-2.5 text-left pl-2 font-mono font-bold text-xs text-zinc-300">
                                                              {idx + 1}
                                                            </td>
                                                            <td className="py-2 px-1">
                                                              <input
                                                                type="text"
                                                                value={set.cardioMinutes || set.reps || ''}
                                                                onChange={e => {
                                                                  updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'cardioMinutes' as any, e.target.value);
                                                                  updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'reps', e.target.value);
                                                                }}
                                                                placeholder="ej. 20"
                                                                className="w-20 py-2.5 text-center bg-black rounded-xl font-bold text-white border-2 border-transparent focus:border-yellow-500 outline-none font-mono text-sm"
                                                              />
                                                            </td>
                                                            <td className="py-2 px-1">
                                                              <div className="flex items-center justify-center gap-1.5">
                                                                <select
                                                                  value={set.cardioIntensity || 'Moderada'}
                                                                  onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'cardioIntensity' as any, e.target.value)}
                                                                  className="py-2.5 px-3 bg-black rounded-xl font-bold text-white border-2 border-transparent focus:border-yellow-500 outline-none text-xs cursor-pointer appearance-none"
                                                                >
                                                                  <option value="Baja">Baja (Zona 1)</option>
                                                                  <option value="Moderada">Moderada (Zona 2)</option>
                                                                  <option value="Alta">Alta (Zona 4)</option>
                                                                  <option value="HIIT">HIIT (Intervalos)</option>
                                                                </select>
                                                              </div>
                                                            </td>
                                                            <td className="py-2">
                                                              <button onClick={() => deleteSet(currentWeek.id, currentWorkout.id, entry.id, set.id)} className="text-slate-900 dark:text-zinc-200 hover:text-red-400 transition-all p-1">
                                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                                              </button>
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                ) : (
                                                <table className="w-full text-center table-auto min-w-max">
                                                  <thead>
                                                    <tr className="text-[9px] font-black text-slate-950 dark:text-slate-200 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                                                      <th className="py-2 px-1">TIPO</th>
                                                      {currentRoutine.enabledMetrics.reps && <th className="py-2">REPS</th>}
                                                      {currentRoutine.enabledMetrics.kg && <th className="py-2">KG</th>}
                                                      {currentRoutine.enabledMetrics.rir && <th className="py-2">RIR</th>}
                                                      {currentRoutine.enabledMetrics.rmPercentage && <th className="py-2">% RM</th>}
                                                      {currentRoutine.enabledMetrics.tempo && <th className="py-2">TEMPO</th>}
                                                      {currentRoutine.enabledMetrics.rest && (
                                                        <th className="py-2">DESC.</th>
                                                      )}
                                                      <th className="w-10"></th>
                                                    </tr>
                                                  </thead>
                                                  <tbody>
                                                    {entry.sets.map((set, idx) => {
                                                      const isWarmup = set.type === 'warmup';
                                                      const warmupCount = entry.sets.filter(s => s.type === 'warmup').length;
                                                      const warmupIndex = entry.sets.slice(0, idx + 1).filter(s => s.type === 'warmup').length;
                                                      const workingIndex = entry.sets.slice(0, idx + 1).filter(s => s.type !== 'warmup').length;
                                                      const displayLabel = isWarmup 
                                                        ? (warmupCount > 1 ? `W${warmupIndex}` : 'W') 
                                                        : `${workingIndex}`;
                                                      return (
                                                      <React.Fragment key={set.id}>
                                                        <tr>
                                                          <td className="px-1">
                                                            <button
                                                              type="button"
                                                              onClick={() => setSetMenuTarget({
                                                                weekId: currentWeek.id,
                                                                workoutId: currentWorkout.id,
                                                                entryId: entry.id,
                                                                setId: set.id,
                                                                label: displayLabel
                                                              })}
                                                              className={`px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider transition-all border ${
                                                                isWarmup
                                                                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                                                  : 'bg-slate-100 dark:bg-black text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10 hover:border-yellow-500'
                                                              }`}
                                                              title="Opciones de serie (Warm-up, Drop Set, Rest-Pause)"
                                                            >
                                                              {displayLabel}
                                                            </button>
                                                          </td>
                                                          {currentRoutine.enabledMetrics.reps && (
                                                            <td><input className="w-14 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none" value={set.reps} onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'reps', e.target.value)} /></td>
                                                          )}
                                                          {currentRoutine.enabledMetrics.kg && (
                                                            <td><input className="w-14 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none" value={set.kg} onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'kg', e.target.value)} /></td>
                                                          )}
                                                          {currentRoutine.enabledMetrics.rir && (
                                                            <td><input className="w-14 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none" value={set.rir} onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'rir', e.target.value)} /></td>
                                                          )}
                                                          {currentRoutine.enabledMetrics.rmPercentage && (
                                                            <td><input className="w-14 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none" value={set.rmPercentage} onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'rmPercentage', e.target.value)} /></td>
                                                          )}
                                                          {currentRoutine.enabledMetrics.tempo && (
                                                            <td><input className="w-16 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none placeholder:font-normal placeholder:text-slate-300 dark:placeholder:text-slate-700" value={set.tempo || ''} placeholder="ej: 3-1-1" onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'tempo', e.target.value)} /></td>
                                                          )}
                                                          {currentRoutine.enabledMetrics.rest && (
                                                            <td>
                                                              <input className="w-14 py-3 text-center bg-slate-100 dark:bg-black rounded-xl font-bold dark:text-white border-2 border-transparent focus:border-yellow-600 outline-none" value={set.rest} onChange={e => updateSet(currentWeek.id, currentWorkout.id, entry.id, set.id, 'rest', e.target.value)} />
                                                            </td>
                                                          )}
                                                          <td>
                                                            <button onClick={() => deleteSet(currentWeek.id, currentWorkout.id, entry.id, set.id)} className="text-slate-200 hover:text-red-500 transition-all">
                                                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
                                                            </button>
                                                          </td>
                                                        </tr>
                                                        {([
                                                          { kind: 'dropsets' as const, items: set.dropsets || [], tag: 'DS', rowClass: 'bg-orange-50/20 dark:bg-orange-900/5', badgeClass: 'text-orange-500', borderClass: 'border-orange-200 dark:border-orange-800' },
                                                          { kind: 'restPauses' as const, items: set.restPauses || [], tag: 'RP', rowClass: 'bg-violet-50/25 dark:bg-violet-900/10', badgeClass: 'text-violet-500', borderClass: 'border-violet-200 dark:border-violet-800' }
                                                        ]).map(group => group.items.map((sub, subIdx) => (
                                                          <tr key={sub.id} className={group.rowClass}>
                                                            <td className="px-1">
                                                              <span className={`text-[9px] font-black uppercase tracking-wider ${group.badgeClass}`}>
                                                                {group.tag} {subIdx + 1}
                                                              </span>
                                                            </td>
                                                            {currentRoutine.enabledMetrics.reps && (
                                                              <td>
                                                                <input
                                                                  className={`w-12 py-2 text-center bg-transparent border-b ${group.borderClass} outline-none text-xs font-bold dark:text-white`}
                                                                  value={sub.reps}
                                                                  onChange={e => updateSubSet(group.kind, currentWeek.id, currentWorkout.id, entry.id, set.id, sub.id, 'reps', e.target.value)}
                                                                />
                                                              </td>
                                                            )}
                                                            {currentRoutine.enabledMetrics.kg && (
                                                              <td>
                                                                <input
                                                                  className={`w-12 py-2 text-center bg-transparent border-b ${group.borderClass} outline-none text-xs font-bold dark:text-white`}
                                                                  value={sub.kg}
                                                                  onChange={e => updateSubSet(group.kind, currentWeek.id, currentWorkout.id, entry.id, set.id, sub.id, 'kg', e.target.value)}
                                                                />
                                                              </td>
                                                            )}
                                                            {currentRoutine.enabledMetrics.rir && <td></td>}
                                                            {currentRoutine.enabledMetrics.rmPercentage && <td></td>}
                                                            {currentRoutine.enabledMetrics.tempo && <td></td>}
                                                            {currentRoutine.enabledMetrics.rest && <td></td>}
                                                            <td>
                                                              <button onClick={() => deleteSubSet(group.kind, currentWeek.id, currentWorkout.id, entry.id, set.id, sub.id)} className="text-slate-950 dark:text-white hover:text-red-500 transition-all">
                                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                                                              </button>
                                                            </td>
                                                          </tr>
                                                        )))}
                                                      </React.Fragment>
                                                    );
                                                    })}
                                                  </tbody>
                                                </table>
                                                )}
                                              </div>
                                              <button
                                                onClick={() => addSet(currentWeek.id, currentWorkout.id, entry.id)}
                                                className="w-full py-4 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-[10px] text-[10px] font-black uppercase tracking-widest text-slate-950 dark:text-white hover:border-yellow-600 hover:text-yellow-600 transition-all active:scale-[0.98]"
                                              >
                                                + Agregar Serie
                                              </button>

                                              {/* Panel de configuración de tiempos para la Superserie / Triserie */}
                                              {isLastInGroup && (
                                                <div className="mt-4 p-4 bg-black/60 border border-yellow-400/30 rounded-none flex flex-wrap items-center justify-between gap-3 text-xs">
                                                  <div className="flex items-center gap-2">
                                                    <span className="text-[11px] font-mono font-black uppercase tracking-wider text-yellow-400">
                                                      ⚡ CONFIGURACIÓN SUPER-SERIE {entry.supersetLabel} ({groupMembers.length} ejercicios)
                                                    </span>
                                                  </div>
                                                  <div className="flex items-center flex-wrap gap-4">
                                                    <div className="flex items-center gap-2">
                                                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-300">
                                                        Transición entre ejerc.:
                                                      </span>
                                                      <input
                                                        type="text"
                                                        value={entry.supersetRest || '0:00'}
                                                        onChange={(e) => updateSupersetGroupTimes(currentWeek.id, currentWorkout.id, entry.supersetGroupId!, { supersetRest: e.target.value })}
                                                        className="w-16 px-2 py-1.5 bg-[#181b22] text-yellow-400 font-mono font-bold text-center border border-white/10 outline-none focus:border-yellow-400 text-xs"
                                                        placeholder="0:00"
                                                        title="Tiempo de transición entre ejercicios del grupo (ej: 0:00 o 0:15)"
                                                      />
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-300">
                                                        Descanso de ronda:
                                                      </span>
                                                      <input
                                                        type="text"
                                                        value={entry.supersetFinalRest || '2:30'}
                                                        onChange={(e) => updateSupersetGroupTimes(currentWeek.id, currentWorkout.id, entry.supersetGroupId!, { supersetFinalRest: e.target.value })}
                                                        className="w-16 px-2 py-1.5 bg-[#181b22] text-yellow-400 font-mono font-bold text-center border border-white/10 outline-none focus:border-yellow-400 text-xs"
                                                        placeholder="2:30"
                                                        title="Descanso al terminar la vuelta completa de los ejercicios (ej: 2:30)"
                                                      />
                                                    </div>
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                          </div>
                                        );
                                      }}
                                    </Draggable>
                                  </React.Fragment>
                                );
                                })}
                                {provided.placeholder}
                          </div>
                        );
                      }}
                    </Droppable>
                  </DragDropContext>

                   <div className="mt-12">
                     <ExerciseSearch library={library} onSelect={(id) => addExerciseToWorkout(currentWeek.id, currentWorkout.id, id)} />
                   </div>
                </div>
              ) : (
                <div className="text-center py-20 bg-white dark:bg-darkCard rounded-[10px] border-2 border-dashed border-slate-100 dark:border-slate-800">
                  <p className="font-black text-slate-950 dark:text-white uppercase tracking-widest text-sm mb-6">No hay días creados en esta semana</p>
                  <button onClick={() => addWorkout(currentWeek.id)} className="px-10 py-5 bg-yellow-400 text-black rounded-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl">+ Empezar Día 1</button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-40">
              <p className="font-black text-slate-950 dark:text-white dark:text-slate-700 uppercase tracking-widest text-2xl mb-10">Tu programa está vacío</p>
              <button onClick={addWeek} className="px-12 py-6 bg-yellow-400 text-black rounded-[10px] font-black uppercase tracking-widest hover:scale-110 transition-all shadow-2xl">Crear Semana 1</button>
            </div>
          )}
        </div>
      </div>



      {/* Modal Opciones de Serie (Warm-up, Drop Set, Rest-Pause) */}
      {setMenuTarget && (() => {
        const targetSet = currentRoutine.weeks
          .find(w => w.id === setMenuTarget.weekId)?.workouts
          .find(wk => wk.id === setMenuTarget.workoutId)?.exercises
          .find(ex => ex.id === setMenuTarget.entryId)?.sets
          .find(s => s.id === setMenuTarget.setId);
        if (!targetSet) return null;
        const isWarmup = targetSet.type === 'warmup';
        return (
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-[210] flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setSetMenuTarget(null)}
          >
            <div
              className="bg-white dark:bg-[#14161b] border border-slate-200 dark:border-white/10 rounded-[16px] max-w-sm w-full p-5 shadow-2xl space-y-3"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-1">
                <div>
                  <h3 className="text-base font-black text-slate-950 dark:text-white tracking-tight">
                    Serie {setMenuTarget.label}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                    {targetSet.kg || '0'} kg × {targetSet.reps || '0'} reps
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSetMenuTarget(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 flex items-center justify-center hover:text-slate-950 dark:hover:text-white"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    updateSet(
                      setMenuTarget.weekId,
                      setMenuTarget.workoutId,
                      setMenuTarget.entryId,
                      setMenuTarget.setId,
                      'type' as any,
                      isWarmup ? 'working' : 'warmup'
                    );
                    setSetMenuTarget(null);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-[12px] border text-left transition-all ${
                    isWarmup
                      ? 'bg-blue-600/10 border-blue-500/40 text-blue-600 dark:text-blue-400'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.08] dark:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-500 flex items-center justify-center text-xs font-black">
                      W
                    </span>
                    <div>
                      <div className="text-xs font-bold leading-tight">Serie de calentamiento (Warm-up)</div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {isWarmup ? 'Activada · Tocar para volver a serie efectiva' : 'Marcar como aproximación / entrada en calor'}
                      </div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isWarmup ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-zinc-300'}`}>
                    {isWarmup ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addSubSet('dropsets', setMenuTarget.weekId, setMenuTarget.workoutId, setMenuTarget.entryId, setMenuTarget.setId);
                    setSetMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-[12px] border bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.08] dark:text-white text-left transition-all"
                >
                  <span className="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-500 flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                    </svg>
                  </span>
                  <div>
                    <div className="text-xs font-bold leading-tight">Serie descendente (Drop Set)</div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">+ Bajada (elegir kg y reps)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addSubSet('restPauses', setMenuTarget.weekId, setMenuTarget.workoutId, setMenuTarget.entryId, setMenuTarget.setId);
                    setSetMenuTarget(null);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-[12px] border bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.08] dark:text-white text-left transition-all"
                >
                  <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-500 flex items-center justify-center">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </span>
                  <div>
                    <div className="text-xs font-bold leading-tight">Ráfaga Rest-Pause</div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">+ Ráfaga (elegir kg y reps)</div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Reposicionar Portada */}
      {showImageModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-[#18181b] border border-white/10 rounded-[10px] max-w-lg w-full p-6 shadow-2xl animate-in zoom-in-95 duration-200 space-y-5">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white tracking-tight">Portada de la Rutina</h3>
                <p className="text-xs text-slate-800 dark:text-zinc-300">Ajustá la posición vertical para centrar el cuerpo o rostro</p>
              </div>
              <button
                onClick={() => setShowImageModal(false)}
                className="p-2 text-slate-800 dark:text-zinc-300 hover:text-white rounded-full bg-white/5"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Vista Previa en Vivo 16:9 exactamente como la ve el alumno */}
            <div className="relative rounded-[10px] overflow-hidden aspect-[16/9] w-full bg-zinc-900 border border-white/10 shadow-lg">
              <img
                src={currentRoutine.image}
                alt="Vista previa"
                style={{ objectPosition: `center ${currentRoutine.imagePosition || '50%'}` }}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent"></div>
              <div className="relative z-10 p-4 flex flex-col justify-end h-full">
                <h4 className="text-3xl font-display tracking-wide text-white uppercase leading-tight drop-shadow-md">{currentRoutine.name || 'Título de Rutina'}</h4>
              </div>
            </div>

            {/* Slider de Posición Vertical */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-semibold">
                <span className="text-zinc-300">Alineación Vertical (Enfoque)</span>
                <span className="text-white font-mono bg-zinc-800 px-2 py-0.5 rounded-md">
                  {currentRoutine.imagePosition || '50%'}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={parseInt((currentRoutine.imagePosition || '50%').replace('%', ''), 10) || 50}
                onChange={e => setCurrentRoutine({ ...currentRoutine, imagePosition: `${e.target.value}%` })}
                className="w-full accent-white h-2 bg-zinc-800 rounded-lg cursor-pointer"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCurrentRoutine({ ...currentRoutine, imagePosition: '20%' })}
                  className="flex-1 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white transition-all"
                >
                  Arriba (20%)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentRoutine({ ...currentRoutine, imagePosition: '50%' })}
                  className="flex-1 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white transition-all"
                >
                  Centro (50%)
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentRoutine({ ...currentRoutine, imagePosition: '80%' })}
                  className="flex-1 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white transition-all"
                >
                  Abajo (80%)
                </button>
              </div>
            </div>

            {/* URL o Cambiar Imagen */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 dark:text-zinc-300">URL de la Imagen</label>
              <input
                type="text"
                value={currentRoutine.image}
                onChange={e => setCurrentRoutine({ ...currentRoutine, image: e.target.value })}
                placeholder="https://images.unsplash.com/..."
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-white/30 font-mono"
              />
            </div>

            <button
              onClick={() => {
                setShowImageModal(false);
                onSave(currentRoutine);
              }}
              className="w-full py-3.5 bg-white text-black font-bold text-sm rounded-xl hover:bg-zinc-200 active:scale-95 transition-all shadow-md"
            >
              Guardar y Cerrar
            </button>
          </div>
        </div>
      )}



      {/* ── Modal: Nombre del Día / Entrenamiento ── */}
      {showMesocycleModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <form
            onSubmit={handleCreateMesocycle}
            className="bg-white dark:bg-darkCard rounded-[10px] w-full max-w-md p-6 lg:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-950 dark:text-white tracking-tight uppercase">
                Nuevo Mesociclo
              </h3>
              <button
                type="button"
                onClick={() => setShowMesocycleModal(false)}
                className="p-2 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-xl transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-3.5 rounded-[10px] bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 font-medium leading-relaxed">
              Se crea una nueva rutina para <strong>{currentRoutine.clientName}</strong> conservando todos los registros históricos de pesos por ejercicio. La rutina anterior no se borra.
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-600 dark:text-zinc-300 uppercase tracking-widest block mb-2">
                Nombre del nuevo mesociclo
              </label>
              <input
                type="text"
                autoFocus
                required
                value={mesocycleName}
                onChange={(e) => setMesocycleName(e.target.value)}
                placeholder="Ej: Hipertrofia · Mesociclo 2"
                className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[10px] text-sm font-bold text-slate-950 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-600 dark:text-zinc-300 uppercase tracking-widest block mb-2">
                Fecha de inicio
              </label>
              <input
                type="date"
                value={mesocycleStartDate}
                onChange={(e) => setMesocycleStartDate(e.target.value)}
                className="w-full px-4 py-3 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[10px] text-sm font-bold text-slate-950 dark:text-white outline-none focus:border-emerald-500 font-mono"
              />
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-600 dark:text-zinc-300 uppercase tracking-widest block mb-2">
                Estructura inicial
              </label>
              <div className="grid grid-cols-1 gap-2">
                {currentRoutine.weeks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMesocycleMode('copy_last_week')}
                    className={`p-3 rounded-[10px] border text-left transition-all ${
                      mesocycleMode === 'copy_last_week'
                        ? 'border-emerald-500 bg-emerald-500/10 text-slate-950 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-zinc-400 hover:border-slate-400'
                    }`}
                  >
                    <div className="text-xs font-black uppercase">Copiar última semana como base</div>
                    <div className="text-[11px] opacity-80 mt-0.5">Mantiene los días y ejercicios para editarlos rápido</div>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMesocycleMode('empty')}
                  className={`p-3 rounded-[10px] border text-left transition-all ${
                    mesocycleMode === 'empty'
                      ? 'border-emerald-500 bg-emerald-500/10 text-slate-950 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-zinc-400 hover:border-slate-400'
                  }`}
                >
                  <div className="text-xs font-black uppercase">Empezar semana 1 en blanco</div>
                  <div className="text-[11px] opacity-80 mt-0.5">Armás los días y ejercicios desde cero</div>
                </button>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowMesocycleModal(false)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-zinc-300 rounded-[10px] font-black text-xs uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isCreatingMesocycle}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-black rounded-[10px] font-black text-xs uppercase tracking-widest transition-colors disabled:opacity-50"
              >
                {isCreatingMesocycle ? 'Creando...' : 'Crear Mesociclo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showEnfoqueModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[300] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#18181b] border border-white/10 rounded-[10px] max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-6 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-black text-white tracking-tight uppercase">Nuevo Día de Entrenamiento</h3>
                <p className="text-xs text-slate-800 dark:text-zinc-300 mt-1">Asignale un título o enfoque (ej: Chest Day, Push, Tracción, Piernas...)</p>
              </div>
              <button
                onClick={() => setShowEnfoqueModal(false)}
                className="p-2 text-slate-900 dark:text-zinc-200 hover:text-white rounded-full hover:bg-white/10 transition-all"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Input */}
            <div className="space-y-2">
              <label className="text-[11px] font-black text-slate-800 dark:text-zinc-300 uppercase tracking-widest block">Título del Día</label>
              <input
                type="text"
                autoFocus
                value={enfoqueModalInput}
                onChange={e => setEnfoqueModalInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') confirmAddEnfoque(); if (e.key === 'Escape') setShowEnfoqueModal(false); }}
                placeholder={`Ej: CHEST DAY, PUSH, TRACCIÓN, PIERNAS (por defecto: ${enfoqueModalDefault})`}
                className="w-full bg-zinc-900 border-2 border-white/10 focus:border-yellow-500 rounded-[10px] px-5 py-4 text-white font-bold text-base focus:outline-none placeholder:text-slate-900 dark:text-zinc-200 placeholder:font-normal transition-all"
              />
            </div>

            {/* Sugerencias rápidas */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold text-slate-900 dark:text-zinc-200 uppercase tracking-wider block">Sugerencias rápidas (tocá para elegir):</span>
              <div className="flex flex-wrap gap-2">
                {[
                  'CHEST DAY',
                  'PUSH',
                  'PULL',
                  'TRACCIÓN',
                  'PIERNAS',
                  'LEGS',
                  'TORSO',
                  'PIERNA ANTERIOR',
                  'PIERNA POSTERIOR',
                  'BRAZOS Y HOMBROS',
                  'FULL BODY'
                ].map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEnfoqueModalInput(s)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${
                      enfoqueModalInput === s
                        ? 'bg-yellow-400 text-black border-yellow-400 shadow-md scale-105'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border-white/10'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Botones */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEnfoqueModal(false)}
                className="flex-1 py-3.5 bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-white font-bold rounded-[10px] text-xs uppercase tracking-wider transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmAddEnfoque}
                className="flex-1 py-3.5 bg-yellow-400 hover:bg-yellow-300 text-black font-black rounded-[10px] text-xs uppercase tracking-wider active:scale-95 transition-all shadow-lg"
              >
                Añadir Día ✓
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Espacioso: Añadir / Modificar Ejercicio en la Biblioteca ── */}
      {showLibraryForm && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-[10px] max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-white">
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between shrink-0 bg-slate-950/60">
              <div>
                <h2 className="text-lg font-black tracking-tight uppercase flex items-center gap-2">
                  <span>{newExercise.id ? '✏️ Modificar Ejercicio' : '✨ Nuevo Ejercicio'}</span>
                </h2>
                <p className="text-xs text-slate-800 dark:text-zinc-300 mt-0.5">
                  Segmentá por grupo muscular, idioma y asigná sustitutos compatibles con búsqueda inteligente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibraryForm(false)}
                className="p-2 rounded-xl text-slate-800 dark:text-zinc-300 hover:text-white hover:bg-slate-800 transition-colors"
                title="Cerrar"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body con scroll */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Nombre del ejercicio */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300 mb-1.5 block">
                  Nombre del ejercicio *
                </label>
                <input
                  placeholder="Ej: Press Smith Inclinado, Squat con Barra, etc."
                  className="w-full px-4 py-3 text-sm rounded-xl bg-black/60 border border-slate-700 focus:border-yellow-500 outline-none font-bold text-white transition-colors"
                  value={newExercise.name}
                  onChange={e => setNewExercise({ ...newExercise, name: e.target.value })}
                  autoFocus
                />
              </div>

              {/* Segmentación por Idioma */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300">
                    Idioma del Ejercicio
                  </label>
                  <span className="text-[10px] text-slate-900 dark:text-zinc-200 font-medium">
                    Segmentá según el idioma de tu rutina
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {SUPPORTED_LANGUAGES.map(l => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setNewExercise({ ...newExercise, language: l.code })}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                        newExercise.language === l.code
                          ? 'bg-yellow-400 text-black border-yellow-400 shadow-md font-black scale-[1.02]'
                          : 'bg-black/40 text-zinc-300 border-slate-800 hover:border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-base">{l.flag}</span>
                      <span>{l.name} ({l.code.toUpperCase()})</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Grupo Muscular */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300">
                    Grupo Muscular
                  </label>
                  {newExercise.muscleGroup && (
                    <span className="text-[10px] font-bold text-yellow-400 uppercase tracking-wider">
                      {DEFAULT_MUSCLE_GROUPS.find(g => g.id === newExercise.muscleGroup)?.name || newExercise.muscleGroup}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {DEFAULT_MUSCLE_GROUPS.map(group => {
                    const isSelected = newExercise.muscleGroup === group.id;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setNewExercise({
                          ...newExercise,
                          muscleGroup: group.id,
                          muscleImage: ''
                        })}
                        className={`flex items-center justify-center p-2 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-yellow-400 bg-yellow-400/10 shadow-md scale-[1.03]'
                            : 'border-slate-700 bg-black/40 hover:border-slate-500 hover:bg-slate-800/60'
                        }`}
                      >
                        <span className={`text-[9px] font-black uppercase tracking-wider leading-tight text-center ${isSelected ? 'text-yellow-400' : 'text-slate-800 dark:text-zinc-300'}`}>
                          {group.name.split('/')[0].trim()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>


              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300 mb-1.5 block">
                  URL Video demostrativo
                </label>
                <input
                  placeholder="URL Video (YouTube, Vimeo, etc.)"
                  className="w-full px-4 py-3 text-sm rounded-xl bg-black/60 border border-slate-700 focus:border-yellow-500 outline-none font-medium text-white transition-colors"
                  value={newExercise.videoUrl}
                  onChange={e => setNewExercise({ ...newExercise, videoUrl: e.target.value })}
                />
              </div>

              {/* Sustitutos Compatibles (Recíprocos) */}
              <div className="bg-slate-950/70 p-4 rounded-[10px] border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-[11px] font-black uppercase tracking-wider text-zinc-300 block">
                      🔀 Sustitutos compatibles
                    </label>
                    <p className="text-[10px] text-slate-900 dark:text-zinc-200">
                      Buscador flexible por palabras clave, grupo muscular e idioma.
                    </p>
                  </div>
                  <span className="text-[9px] text-amber-400 font-bold uppercase tracking-wider bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                    ⚡ Recíproco auto
                  </span>
                </div>

                <AltSearch
                  library={library}
                  excludeIds={[newExercise.id || '', ...(newExercise.alternativeExerciseIds || [])]}
                  targetMuscleGroup={newExercise.muscleGroup}
                  targetLanguage={newExercise.language}
                  onSelect={(id) => {
                    if (!newExercise.alternativeExerciseIds.includes(id)) {
                      setNewExercise({
                        ...newExercise,
                        alternativeExerciseIds: [...newExercise.alternativeExerciseIds, id]
                      });
                    }
                  }}
                />

                {/* Chips de alternativas seleccionadas */}
                {newExercise.alternativeExerciseIds && newExercise.alternativeExerciseIds.length > 0 ? (
                  <div className="space-y-1.5 pt-2">
                    <span className="text-[10px] font-bold text-slate-800 dark:text-zinc-300 uppercase tracking-wider block">
                      Sustitutos vinculados ({newExercise.alternativeExerciseIds.length}):
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {newExercise.alternativeExerciseIds.map((altId) => {
                        const altEx = library.find(l => l.id === altId);
                        const altLang = SUPPORTED_LANGUAGES.find(l => l.code === (altEx?.language || 'es'));
                        return (
                          <span
                            key={altId}
                            className="inline-flex items-center gap-2 text-xs bg-amber-500/10 text-amber-300 border border-amber-500/30 px-3 py-1.5 rounded-xl font-bold"
                          >
                            <span>{altLang?.flag}</span>
                            <span className="truncate max-w-[200px]">{formatExerciseName(altEx?.name || 'Ejercicio')}</span>
                            <span className="text-[10px] text-slate-800 dark:text-zinc-300">({altEx?.muscleGroup || 'General'})</span>
                            <button
                              type="button"
                              onClick={() => setNewExercise({
                                ...newExercise,
                                alternativeExerciseIds: newExercise.alternativeExerciseIds.filter(id => id !== altId)
                              })}
                              className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-red-500/20 hover:text-red-400 text-slate-800 dark:text-zinc-300 transition-colors font-black text-xs ml-1"
                              title="Quitar sustituto"
                            >
                              ✕
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-900 dark:text-zinc-200 italic">
                    Sin sustitutos asignados aún. Seleccioná de la lista o buscá arriba.
                  </p>
                )}
              </div>

              {/* Tips y Recomendaciones */}
              <div>
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-zinc-300 mb-1.5 block">
                  Tips y recomendaciones de técnica (opcional)
                </label>
                <textarea
                  placeholder="Ej: Banco a 45°, retracción escapular, bajar controlado hasta rozar el pecho..."
                  className="w-full px-4 py-3 text-sm rounded-xl bg-black/60 border border-slate-700 focus:border-yellow-500 outline-none h-24 resize-none font-medium text-white transition-colors"
                  value={newExercise.tip}
                  onChange={e => setNewExercise({ ...newExercise, tip: e.target.value })}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-3 bg-slate-950/60 shrink-0">
              <button
                type="button"
                onClick={() => setShowLibraryForm(false)}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-zinc-300 hover:text-white hover:bg-slate-800 transition-colors uppercase tracking-wider"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  if (!newExercise.name.trim()) {
                    alert('Por favor ingresá un nombre para el ejercicio');
                    return;
                  }
                  const payload: Exercise = {
                    id: newExercise.id || Math.random().toString(36).substr(2, 9),
                    name: newExercise.name.trim(),
                    videoUrl: newExercise.videoUrl.trim(),
                    muscleGroup: newExercise.muscleGroup,
                    muscleImage: '',
                    alternativeExerciseIds: newExercise.alternativeExerciseIds,
                    language: newExercise.language || 'es',
                    tip: newExercise.tip.trim()
                  };

                  if (newExercise.id) {
                    onEditLibrary(payload);
                  } else {
                    onAddToLibrary(payload);
                  }
                  setShowLibraryForm(false);
                }}
                className={`px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg ${
                  newExercise.id
                    ? 'bg-green-600 hover:bg-green-500 text-white'
                    : 'bg-yellow-400 hover:bg-yellow-500 text-black'
                }`}
              >
                {newExercise.id ? 'Actualizar Ejercicio' : 'Guardar Ejercicio'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

// Componente de Búsqueda Mejorado para agregar ejercicios al día de entrenamiento
const ExerciseSearch: React.FC<{ library: Exercise[], onSelect: (id: string) => void }> = ({ library, onSelect }) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedMuscle, setSelectedMuscle] = useState('');
  const [selectedLang, setSelectedLang] = useState('');

  const filtered = useMemo(() => {
    return library.filter(e => {
      if (selectedLang && (e.language || 'es') !== selectedLang) return false;
      if (selectedMuscle && (e.muscleGroup || '').toLowerCase() !== selectedMuscle.toLowerCase()) return false;
      if (query.trim()) {
        const combined = `${e.name} ${e.muscleGroup || ''}`;
        return matchesSearchQuery(combined, query);
      }
      return true;
    });
  }, [library, selectedLang, selectedMuscle, query]);

  return (
    <div className="relative">
      <div className="flex items-center w-full px-8 py-5 bg-slate-900 dark:bg-black border border-slate-800 rounded-[10px] text-white font-black uppercase text-[10px] tracking-widest shadow-2xl group">
        <svg className="w-5 h-5 mr-4 text-yellow-500 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
        <input
          placeholder="Buscar ejercicio para añadir al día..."
          className="bg-transparent outline-none w-full text-slate-950 dark:text-white placeholder:text-slate-800 dark:text-zinc-300 dark:placeholder:text-slate-900 dark:text-zinc-200 text-xs font-bold"
          value={query}
          onChange={e => { setQuery(e.target.value); setIsOpen(true); }}
          onFocus={() => setIsOpen(true)}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} className="text-slate-800 dark:text-zinc-300 hover:text-white text-xs font-bold px-2">✕</button>
        )}
      </div>

      {isOpen && (
        <div className="absolute bottom-full left-0 w-full mb-4 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-[10px] shadow-2xl z-50 max-h-80 overflow-hidden flex flex-col p-4 animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* Header filtros dentro de ExerciseSearch */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2 shrink-0">
            <div className="flex items-center gap-1 overflow-x-auto text-[10px]">
              <button
                type="button"
                onClick={() => setSelectedMuscle('')}
                className={`px-2 py-0.5 rounded-lg font-bold uppercase transition-all ${
                  !selectedMuscle ? 'bg-yellow-400 text-black' : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-zinc-200'
                }`}
              >
                Todos
              </button>
              {DEFAULT_MUSCLE_GROUPS.slice(0, 6).map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedMuscle(selectedMuscle === g.id ? '' : g.id)}
                  className={`px-2 py-0.5 rounded-lg font-bold uppercase transition-all ${
                    selectedMuscle === g.id ? 'bg-yellow-400 text-black' : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-zinc-200'
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {SUPPORTED_LANGUAGES.map(l => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setSelectedLang(selectedLang === l.code ? '' : l.code)}
                  className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold ${
                    selectedLang === l.code ? 'bg-yellow-400 text-black' : 'text-slate-800 dark:text-zinc-300'
                  }`}
                >
                  {l.flag}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-slate-800 dark:text-zinc-300 hover:text-white text-xs font-bold px-2 py-0.5"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Listado */}
          <div className="overflow-y-auto space-y-1 mt-2 flex-1 max-h-60">
            {filtered.length > 0 ? filtered.map(ex => (
              <div
                key={ex.id}
                className="p-3 hover:bg-yellow-400 hover:text-black cursor-pointer rounded-[10px] text-xs font-bold text-slate-800 dark:text-slate-100 transition-all flex items-center justify-between group"
                onClick={() => {
                  onSelect(ex.id);
                  setQuery('');
                  setIsOpen(false);
                }}
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <div className="truncate">
                    <span className="font-extrabold">{formatExerciseName(ex.name)}</span>
                    <span className="text-[10px] opacity-70 ml-2">({ex.muscleGroup} • {(ex.language || 'es').toUpperCase()})</span>
                  </div>
                </div>
                <span className="text-yellow-600 group-hover:text-black font-black text-xs shrink-0">+ Añadir</span>
              </div>
            )) : (
              <div className="p-6 text-center text-slate-800 dark:text-zinc-300 dark:text-slate-900 dark:text-zinc-200 font-bold uppercase text-[10px] tracking-widest">
                No se encontraron ejercicios
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Buscador inteligente para sustitutos con filtro de grupo muscular e idioma
const AltSearch: React.FC<{
  library: Exercise[];
  excludeIds: string[];
  targetMuscleGroup?: string;
  targetLanguage?: 'es' | 'en' | 'it';
  onSelect: (id: string) => void;
}> = ({ library, excludeIds, targetMuscleGroup, targetLanguage, onSelect }) => {
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>(targetMuscleGroup || '');
  const [selectedLang, setSelectedLang] = useState<string>(targetLanguage || '');

  useEffect(() => {
    if (targetMuscleGroup) setSelectedMuscle(targetMuscleGroup);
  }, [targetMuscleGroup]);

  useEffect(() => {
    if (targetLanguage) setSelectedLang(targetLanguage);
  }, [targetLanguage]);

  const candidates = useMemo(() => {
    return library.filter(e => {
      if (excludeIds.includes(e.id)) return false;
      if (selectedLang && (e.language || 'es') !== selectedLang) return false;
      if (selectedMuscle && (e.muscleGroup || '').toLowerCase() !== selectedMuscle.toLowerCase()) return false;
      if (query.trim()) {
        const combined = `${e.name} ${e.muscleGroup || ''}`;
        return matchesSearchQuery(combined, query);
      }
      return true;
    });
  }, [library, excludeIds, selectedLang, selectedMuscle, query]);

  return (
    <div className="space-y-2.5 bg-black/40 p-3 rounded-[10px] border border-slate-700/60">
      {/* Input de Búsqueda Flexible */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl focus-within:border-yellow-500 transition-colors">
        <svg className="w-4 h-4 text-yellow-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          placeholder="Buscar por nombre (ej: smith, prensa, mancuerna)..."
          className="bg-transparent outline-none w-full text-xs text-white placeholder:text-slate-900 dark:text-zinc-200 font-medium"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} className="text-slate-800 dark:text-zinc-300 hover:text-white text-xs font-bold px-1">✕</button>
        )}
      </div>

      {/* Filtros rápidos: Grupo Muscular e Idioma */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-[11px]">
        {/* Selector de Músculo */}
        <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
          <span className="text-slate-800 dark:text-zinc-300 font-bold shrink-0">Músculo:</span>
          <select
            value={selectedMuscle}
            onChange={e => setSelectedMuscle(e.target.value)}
            className="bg-slate-900 text-zinc-200 text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-700 outline-none cursor-pointer w-full"
          >
            <option value="">Todos los grupos musculares</option>
            {DEFAULT_MUSCLE_GROUPS.map(g => {
              const count = library.filter(e => !excludeIds.includes(e.id) && (e.muscleGroup || '').toLowerCase() === g.id.toLowerCase()).length;
              return (
                <option key={g.id} value={g.id}>
                  {g.name} ({count})
                </option>
              );
            })}
          </select>
        </div>

        {/* Selector de Idioma */}
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-slate-800 dark:text-zinc-300 font-bold mr-0.5">Idioma:</span>
          <button
            type="button"
            onClick={() => setSelectedLang('')}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase transition-all ${
              !selectedLang ? 'bg-yellow-400 text-black shadow-sm' : 'bg-slate-800 text-slate-800 dark:text-zinc-300 hover:text-white'
            }`}
          >
            Todos
          </button>
          {SUPPORTED_LANGUAGES.map(l => (
            <button
              key={l.code}
              type="button"
              onClick={() => setSelectedLang(selectedLang === l.code ? '' : l.code)}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1 ${
                selectedLang === l.code ? 'bg-yellow-400 text-black shadow-sm' : 'bg-slate-800 text-slate-800 dark:text-zinc-300 hover:text-white'
              }`}
            >
              <span>{l.flag}</span>
              <span>{l.code.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Sugerencias y Resultados */}
      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 mt-1">
        {candidates.length > 0 ? (
          candidates.map(ex => (
            <div
              key={ex.id}
              className="flex items-center justify-between p-2 rounded-xl bg-slate-900/90 hover:bg-yellow-400/10 border border-slate-800 hover:border-yellow-500/40 transition-all group"
            >
              <div className="flex items-center gap-2.5 overflow-hidden min-w-0 pr-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white group-hover:text-yellow-400 truncate">
                    {formatExerciseName(ex.name)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-800 dark:text-zinc-300 mt-0.5">
                    {ex.muscleGroup && (
                      <span className="font-semibold text-zinc-300">{ex.muscleGroup}</span>
                    )}
                    <span className="text-zinc-600">•</span>
                    <span className="uppercase text-yellow-500 font-extrabold">{ex.language || 'es'}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelect(ex.id);
                  setQuery('');
                }}
                className="shrink-0 px-2.5 py-1 bg-yellow-400/20 hover:bg-yellow-400 text-yellow-400 hover:text-black rounded-lg text-[11px] font-black transition-all flex items-center gap-1"
                title="Añadir como sustituto compatible"
              >
                <span>+</span>
                <span>Añadir</span>
              </button>
            </div>
          ))
        ) : (
          <div className="p-4 text-center text-xs text-slate-900 dark:text-zinc-200 italic">
            No se encontraron sustitutos con estos filtros.
          </div>
        )}
      </div>
    </div>
  );
};

export default RoutineBuilder;
