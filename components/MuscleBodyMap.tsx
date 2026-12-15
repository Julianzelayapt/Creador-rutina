import React from 'react';

interface MuscleBodyMapProps {
  primaryMuscles: string[];
  secondaryMuscles?: string[];
  className?: string;
}

/**
 * Ilustración anatómica frontal y posterior que resalta los grupos musculares trabajados.
 * Usa los IDs de `DEFAULT_MUSCLE_GROUPS` en `muscleGroups.ts`.
 */
export const MuscleBodyMap: React.FC<MuscleBodyMapProps> = ({
  primaryMuscles,
  secondaryMuscles = [],
  className = ''
}) => {
  const primarySet = new Set(primaryMuscles);
  const secondarySet = new Set(secondaryMuscles.filter(m => !primarySet.has(m)));

  const getMuscleClass = (muscleId: string): string => {
    if (primarySet.has(muscleId)) {
      return 'fill-blue-500 dark:fill-blue-500 transition-colors duration-300';
    }
    if (secondarySet.has(muscleId)) {
      return 'fill-blue-400/55 dark:fill-blue-400/45 transition-colors duration-300';
    }
    return 'fill-zinc-300 dark:fill-zinc-700/80 transition-colors duration-300';
  };

  const baseBodyClass = 'fill-zinc-200 dark:fill-zinc-800/90';

  return (
    <div className={`flex items-center justify-center gap-5 sm:gap-8 ${className}`}>
      {/* VISTA FRONTAL */}
      <svg
        viewBox="0 0 180 330"
        className="w-28 sm:w-32 h-auto select-none"
        role="img"
        aria-label="Vista frontal de músculos trabajados"
      >
        {/* Cabeza y cuello */}
        <ellipse cx="90" cy="24" rx="14" ry="17" className={baseBodyClass} />
        <path d="M81 39 L99 39 L103 52 L77 52 Z" className={baseBodyClass} />

        {/* Trapecios frontales */}
        <path d="M77 50 L62 56 L72 60 L82 52 Z" className={getMuscleClass('espalda')} />
        <path d="M103 50 L118 56 L108 60 L98 52 Z" className={getMuscleClass('espalda')} />

        {/* Hombros (deltoides frontal/lateral) */}
        <path d="M60 56 C48 59, 44 72, 47 85 L59 83 C59 74, 61 65, 65 59 Z" className={getMuscleClass('hombros')} />
        <path d="M120 56 C132 59, 136 72, 133 85 L121 83 C121 74, 119 65, 115 59 Z" className={getMuscleClass('hombros')} />

        {/* Pecho (pectorales) */}
        <path d="M64 59 L88 61 L88 89 C77 91, 64 87, 60 79 C59 71, 61 64, 64 59 Z" className={getMuscleClass('pecho')} />
        <path d="M116 59 L92 61 L92 89 C103 91, 116 87, 120 79 C121 71, 119 64, 116 59 Z" className={getMuscleClass('pecho')} />

        {/* Bíceps */}
        <path d="M47 87 L59 85 L57 118 L44 116 C43 105, 44 95, 47 87 Z" className={getMuscleClass('biceps')} />
        <path d="M133 87 L121 85 L123 118 L136 116 C137 105, 136 95, 133 87 Z" className={getMuscleClass('biceps')} />

        {/* Antebrazos y manos (base) */}
        <path d="M43 120 L56 121 L50 158 L41 172 L36 170 L39 152 Z" className={baseBodyClass} />
        <path d="M137 120 L124 121 L130 158 L139 172 L144 170 L141 152 Z" className={baseBodyClass} />

        {/* Abdomen / Core */}
        <path d="M74 92 L88 92 L88 106 L74 106 Z" className={getMuscleClass('abdomen')} />
        <path d="M92 92 L106 92 L106 106 L92 106 Z" className={getMuscleClass('abdomen')} />
        <path d="M74 109 L88 109 L88 123 L75 123 Z" className={getMuscleClass('abdomen')} />
        <path d="M92 109 L106 109 L105 123 L92 123 Z" className={getMuscleClass('abdomen')} />
        <path d="M75 126 L88 126 L88 142 L78 142 Z" className={getMuscleClass('abdomen')} />
        <path d="M92 126 L105 126 L102 142 L92 142 Z" className={getMuscleClass('abdomen')} />

        {/* Oblicuos */}
        <path d="M62 85 L71 91 L73 136 L65 139 C62 122, 60 102, 62 85 Z" className={getMuscleClass('abdomen')} />
        <path d="M118 85 L109 91 L107 136 L115 139 C118 122, 120 102, 118 85 Z" className={getMuscleClass('abdomen')} />

        {/* Zona pélvica base */}
        <path d="M65 143 L115 143 L112 166 L94 175 L86 175 L68 166 Z" className={baseBodyClass} />

        {/* Cuádriceps */}
        <path d="M64 166 L81 175 L82 232 L63 230 C59 208, 59 185, 64 166 Z" className={getMuscleClass('cuadriceps')} />
        <path d="M116 166 L99 175 L98 232 L117 230 C121 208, 121 185, 116 166 Z" className={getMuscleClass('cuadriceps')} />

        {/* Aductores */}
        <path d="M83 176 L88 178 L86 222 L83 226 Z" className={getMuscleClass('aductores')} />
        <path d="M97 176 L92 178 L94 222 L97 226 Z" className={getMuscleClass('aductores')} />

        {/* Rodillas, tibias y pies (base) */}
        <path d="M63 234 L82 235 L79 298 L77 316 L63 316 L64 295 Z" className={baseBodyClass} />
        <path d="M117 234 L98 235 L101 298 L103 316 L117 316 L116 295 Z" className={baseBodyClass} />
      </svg>

      {/* VISTA POSTERIOR */}
      <svg
        viewBox="0 0 180 330"
        className="w-28 sm:w-32 h-auto select-none"
        role="img"
        aria-label="Vista posterior de músculos trabajados"
      >
        {/* Cabeza y cuello */}
        <ellipse cx="90" cy="24" rx="14" ry="17" className={baseBodyClass} />
        <path d="M80 39 L100 39 L103 52 L77 52 Z" className={baseBodyClass} />

        {/* Espalda alta / Trapecio */}
        <path d="M76 49 L90 47 L104 49 L115 62 L90 88 L65 62 Z" className={getMuscleClass('espalda')} />

        {/* Hombros posteriores */}
        <path d="M62 56 C49 59, 44 71, 47 84 L59 82 C59 73, 62 65, 65 60 Z" className={getMuscleClass('hombros')} />
        <path d="M118 56 C131 59, 136 71, 133 84 L121 82 C121 73, 118 65, 115 60 Z" className={getMuscleClass('hombros')} />

        {/* Dorsales y espalda media/baja */}
        <path d="M62 70 L88 92 L88 138 L70 136 C65 116, 61 92, 62 70 Z" className={getMuscleClass('espalda')} />
        <path d="M118 70 L92 92 L92 138 L110 136 C115 116, 119 92, 118 70 Z" className={getMuscleClass('espalda')} />

        {/* Tríceps */}
        <path d="M47 86 L59 84 L56 118 L43 116 C42 105, 44 94, 47 86 Z" className={getMuscleClass('triceps')} />
        <path d="M133 86 L121 84 L124 118 L137 116 C138 105, 136 94, 133 86 Z" className={getMuscleClass('triceps')} />

        {/* Antebrazos y manos (base) */}
        <path d="M43 120 L56 121 L50 158 L41 172 L36 170 L39 152 Z" className={baseBodyClass} />
        <path d="M137 120 L124 121 L130 158 L139 172 L144 170 L141 152 Z" className={baseBodyClass} />

        {/* Glúteos */}
        <path d="M67 141 L88 142 L88 176 C77 177, 65 170, 63 158 C62 150, 64 145, 67 141 Z" className={getMuscleClass('gluteos')} />
        <path d="M113 141 L92 142 L92 176 C103 177, 115 170, 117 158 C118 150, 116 145, 113 141 Z" className={getMuscleClass('gluteos')} />

        {/* Isquiotibiales / Femorales */}
        <path d="M63 174 L86 179 L83 229 L63 227 C59 208, 60 190, 63 174 Z" className={getMuscleClass('isquios')} />
        <path d="M117 174 L94 179 L97 229 L117 227 C121 208, 120 190, 117 174 Z" className={getMuscleClass('isquios')} />

        {/* Gemelos / Pantorrillas */}
        <path d="M63 234 L82 235 C84 256, 82 272, 77 282 L66 282 C61 268, 60 250, 63 234 Z" className={getMuscleClass('gemelos')} />
        <path d="M117 234 L98 235 C96 256, 98 272, 103 282 L114 282 C119 268, 120 250, 117 234 Z" className={getMuscleClass('gemelos')} />

        {/* Tobillos y pies (base) */}
        <path d="M66 285 L77 285 L77 316 L63 316 Z" className={baseBodyClass} />
        <path d="M114 285 L103 285 L103 316 L117 316 Z" className={baseBodyClass} />
      </svg>
    </div>
  );
};
