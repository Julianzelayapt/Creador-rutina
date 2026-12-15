// Catálogo centralizado de grupos musculares

export interface MuscleGroupInfo {
  id: string;
  name: string;
  category: 'tren_superior' | 'tren_inferior' | 'core' | 'cardio' | 'otro';
  defaultImage?: string;
}

export const DEFAULT_MUSCLE_GROUPS: MuscleGroupInfo[] = [
  { id: 'pecho', name: 'Pecho', category: 'tren_superior' },
  { id: 'espalda', name: 'Espalda', category: 'tren_superior' },
  { id: 'hombros', name: 'Hombros', category: 'tren_superior' },
  { id: 'biceps', name: 'Bíceps', category: 'tren_superior' },
  { id: 'triceps', name: 'Tríceps', category: 'tren_superior' },
  { id: 'cuadriceps', name: 'Cuádriceps', category: 'tren_inferior' },
  { id: 'isquios', name: 'Isquios / Femorales', category: 'tren_inferior' },
  { id: 'gluteos', name: 'Glúteos', category: 'tren_inferior' },
  { id: 'aductores', name: 'Aductores', category: 'tren_inferior' },
  { id: 'gemelos', name: 'Gemelos / Pantorrillas', category: 'tren_inferior' },
  { id: 'abdomen', name: 'Abdomen / Core', category: 'core' },
  { id: 'cardio', name: 'Cardio', category: 'cardio' },
  { id: 'general', name: 'Cuerpo Completo / Otro', category: 'otro' }
];

export const getCustomMuscleImages = (): Record<string, string> => {
  return {};
};

export const setCustomMuscleImage = (_groupId: string, _imageUrl: string) => {
};

export const getMuscleGroupImage = (_groupId?: string): string => {
  return '';
};

export const findMuscleGroupById = (idOrName?: string): MuscleGroupInfo | undefined => {
  if (!idOrName) return undefined;
  const target = idOrName.toLowerCase();
  return DEFAULT_MUSCLE_GROUPS.find(g => g.id.toLowerCase() === target || g.name.toLowerCase() === target);
};

// Serializador seguro de metadatos en el campo tip para compatibilidad 100% con Supabase
const META_TAG_REGEX = /<!--\s*meta:({.*?})\s*-->/s;

export interface ExerciseMeta {
  muscleGroup?: string;
  alternativeExerciseIds?: string[];
  language?: 'es' | 'en' | 'it';
}

export const extractExerciseMeta = (rawTip?: string): { cleanTip: string; meta: ExerciseMeta } => {
  if (!rawTip) return { cleanTip: '', meta: {} };
  const match = rawTip.match(META_TAG_REGEX);
  if (!match) return { cleanTip: rawTip, meta: {} };

  try {
    const meta = JSON.parse(match[1]) as ExerciseMeta;
    const cleanTip = rawTip.replace(META_TAG_REGEX, '').trim();
    return { cleanTip, meta };
  } catch {
    return { cleanTip: rawTip, meta: {} };
  }
};

export const embedExerciseMeta = (tip: string, meta: ExerciseMeta): string => {
  const cleanTip = tip.replace(META_TAG_REGEX, '').trim();
  const hasMeta = meta.muscleGroup || meta.language || (meta.alternativeExerciseIds && meta.alternativeExerciseIds.length > 0);
  if (!hasMeta) return cleanTip;
  const metaString = `<!-- meta:${JSON.stringify(meta)} -->`;
  return cleanTip ? `${cleanTip}\n\n${metaString}` : metaString;
};

export interface LanguageOption {
  code: 'es' | 'en' | 'it';
  name: string;
  flag: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' }
];

export const normalizeSearchText = (str?: string): string => {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

export const matchesSearchQuery = (text: string, query: string): boolean => {
  if (!query || !query.trim()) return true;
  const normText = normalizeSearchText(text);
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every(token => normText.includes(token));
};

export const formatExerciseName = (name?: string): string => {
  if (!name) return '';
  const trimmed = name.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
};

const NAME_TO_MUSCLE_RULES: { keywords: string[]; muscle: string }[] = [
  { keywords: ['banca', 'pecho', 'pectoral', 'apertura', 'fly', 'cruce', 'chest', 'bench', 'pec'], muscle: 'pecho' },
  { keywords: ['jalon', 'dominada', 'remo', 'espalda', 'dorsal', 'pull', 'row', 'lat', 'pulldown'], muscle: 'espalda' },
  { keywords: ['hombro', 'deltoide', 'lateral', 'militar', 'face pull', 'pajaro', 'shoulder', 'raise', 'arnold'], muscle: 'hombros' },
  { keywords: ['bicep', 'curl', 'martillo', 'predicador', 'hammer'], muscle: 'biceps' },
  { keywords: ['tricep', 'frances', 'copa', 'fondos', 'dip', 'pushdown', 'extension de tricep'], muscle: 'triceps' },
  { keywords: ['sentadilla', 'cuadricep', 'prensa', 'extension de pierna', 'zancada', 'bulgara', 'hack', 'squat', 'leg press', 'lunge'], muscle: 'cuadriceps' },
  { keywords: ['isquio', 'femoral', 'peso muerto', 'rumano', 'rdl', 'deadlift', 'hamstring', 'leg curl'], muscle: 'isquios' },
  { keywords: ['gluteo', 'hip thrust', 'puente', 'patada', 'abduccion', 'glute'], muscle: 'gluteos' },
  { keywords: ['aductor', 'adductor'], muscle: 'aductores' },
  { keywords: ['gemelo', 'pantorrilla', 'talon', 'calf', 'calves'], muscle: 'gemelos' },
  { keywords: ['abdomen', 'abdominal', 'crunch', 'plancha', 'plank', 'core', 'oblicuo', 'elevacion de piernas'], muscle: 'abdomen' }
];

/**
 * Determina el músculo principal y los músculos secundarios trabajados por un ejercicio,
 * usando `muscleGroup` como fuente principal y el nombre del ejercicio como respaldo/enriquecimiento.
 */
export const inferWorkedMusclesForExercise = (
  exerciseName?: string,
  muscleGroup?: string
): { primary: string[]; secondary: string[] } => {
  const normName = normalizeSearchText(exerciseName);
  const resolvedInfo = findMuscleGroupById(muscleGroup);
  let primaryId = resolvedInfo?.id;

  if (!primaryId || primaryId === 'general') {
    const matchedRule = NAME_TO_MUSCLE_RULES.find(r => r.keywords.some(k => normName.includes(k)));
    if (matchedRule) {
      primaryId = matchedRule.muscle;
    }
  }

  if (!primaryId) {
    return { primary: [], secondary: [] };
  }

  const secondary = new Set<string>();

  if (primaryId === 'pecho') {
    if (/press|banca|flexion|push|fondos|dip|inclinad/.test(normName)) {
      secondary.add('hombros');
      secondary.add('triceps');
    } else if (/apertura|fly|cruce/.test(normName)) {
      secondary.add('hombros');
    }
  } else if (primaryId === 'espalda') {
    if (/jalon|dominada|remo|pull|row|chin/.test(normName)) {
      secondary.add('biceps');
      secondary.add('hombros');
    }
  } else if (primaryId === 'hombros') {
    if (/press|militar|arnold|empuje/.test(normName)) {
      secondary.add('triceps');
    } else if (/face pull|pajaro|posterior/.test(normName)) {
      secondary.add('espalda');
    }
  } else if (primaryId === 'cuadriceps') {
    if (/sentadilla|squat|prensa|zancada|lunge|bulgara|hack/.test(normName)) {
      secondary.add('gluteos');
      secondary.add('isquios');
    }
  } else if (primaryId === 'isquios') {
    if (/peso muerto|deadlift|rumano|rdl|buenos dias/.test(normName)) {
      secondary.add('gluteos');
      secondary.add('espalda');
    }
  } else if (primaryId === 'gluteos') {
    if (/hip thrust|puente|sentadilla|zancada|peso muerto|prensa/.test(normName)) {
      secondary.add('isquios');
      secondary.add('cuadriceps');
    }
  } else if (primaryId === 'triceps') {
    if (/fondos|dip|cerrado/.test(normName)) {
      secondary.add('pecho');
      secondary.add('hombros');
    }
  } else if (primaryId === 'biceps') {
    if (/dominada|chin/.test(normName)) {
      secondary.add('espalda');
    }
  } else if (primaryId === 'cardio') {
    secondary.add('cuadriceps');
    secondary.add('gemelos');
  }

  secondary.delete(primaryId);

  return {
    primary: primaryId === 'general' ? ['pecho', 'espalda', 'cuadriceps'] : [primaryId],
    secondary: Array.from(secondary)
  };
};

