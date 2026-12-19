import type { Subject, SubjectStatus, SubjectWithStatus } from '../interfaces/Subject';
import type { AcademicRecord } from '../interfaces/AcademicRecord';
import { calculateAverage, meetsPromotionRequirement, roundPartialAverage } from './academicUtils';

/**
 * Lógica de negocio "pura" del plan de estudios: no sabe nada de React,
 * de localStorage ni de la UI. Recibe datos y devuelve datos, lo que la
 * hace fácil de testear y de reutilizar (por ejemplo, el día de mañana,
 * en un backend).
 */

export function getSubjectById(subjects: Subject[], id: string): Subject | undefined {
  return subjects.find((subject) => subject.id === id);
}

/** Créditos = suma de weeklyHours de las materias aprobadas. Es lo que
 *  usa el requisito de "100 créditos" de Legislación y Ejercicio
 *  Profesional. */
export function computeApprovedCredits(subjects: Subject[], completedIds: string[]): number {
  const completedSet = new Set(completedIds);
  return subjects
    .filter((subject) => completedSet.has(subject.id))
    .reduce((sum, subject) => sum + subject.weeklyHours, 0);
}

export function getMissingPrerequisites(subject: Subject, completedIds: string[]): string[] {
  const completedSet = new Set(completedIds);
  return subject.prerequisites.filter((id) => !completedSet.has(id));
}

/**
 * Determina el estado de una materia:
 *  - "approved"    si el usuario ya la marcó como tal (promocionada,
 *                  aprobada por final, o marcada directamente).
 *  - "in_progress" si la está cursando (y todavía no está aprobada).
 *  - "locked"      si falta aprobar alguna correlativa, o si no llega
 *                  al mínimo de creditsRequired (cuando la materia lo
 *                  define).
 *  - "available"   en cualquier otro caso (incluidas las materias sin
 *                  correlativas, que están disponibles desde el
 *                  comienzo).
 *
 * MUY IMPORTANTE: `getMissingPrerequisites` (y por lo tanto esta
 * función) sólo mira `approvedIds` para decidir si una correlativa
 * está cumplida. `inProgressIds` NUNCA entra en esa cuenta: una
 * materia "Cursando" no desbloquea a quienes la tienen como
 * correlativa, sólo lo hace una vez que pasa a "approved" (ya sea por
 * promoción, por final, o marcada directamente).
 *
 * Esta función sigue siendo completamente genérica: no tiene ningún
 * caso especial hardcodeado por materia.
 */
export function computeSubjectStatus(
  subject: Subject,
  approvedIds: string[],
  inProgressIds: string[],
  approvedCredits: number
): SubjectStatus {
  if (approvedIds.includes(subject.id)) {
    return 'approved';
  }

  if (inProgressIds.includes(subject.id)) {
    return 'in_progress';
  }

  const hasMissingPrerequisites = getMissingPrerequisites(subject, approvedIds).length > 0;
  const hasMissingCredits =
    subject.creditsRequired !== undefined && approvedCredits < subject.creditsRequired;

  if (hasMissingPrerequisites || hasMissingCredits) {
    return 'locked';
  }

  return 'available';
}

/** Materias que tienen a `subjectId` como correlativa DIRECTA. Se
 *  recalcula siempre recorriendo el plan completo: nunca se guarda a
 *  mano, para que nunca quede desincronizado de `prerequisites`. */
function getDirectUnlocks(subjectId: string, allSubjects: Subject[]): string[] {
  return allSubjects
    .filter((subject) => subject.prerequisites.includes(subjectId))
    .map((subject) => subject.id);
}

/** Enriquece todo el plan de estudios con el estado calculado para el
 *  progreso actual del usuario (aprobadas + cursando) y su información
 *  académica (parciales/promedio/promoción). Es la función "central"
 *  que consumen el grafo, el dashboard, el planificador y el panel de
 *  detalle: todos parten del mismo cálculo, así que nunca puede haber
 *  una materia "Cursando" en un lugar y "Disponible" en otro. */
export function computeAllSubjectStatuses(
  subjects: Subject[],
  completedIds: string[],
  inProgressIds: string[],
  academicRecords: Record<string, AcademicRecord>
): SubjectWithStatus[] {
  const approvedCredits = computeApprovedCredits(subjects, completedIds);

  return subjects.map((subject) => {
    const academicRecord = academicRecords[subject.id];
    const partialAverage = academicRecord ? calculateAverage(academicRecord.partialGrades) : null;
    const effectiveSubject: Subject = {
      ...subject,
      isPromotable: academicRecord?.isPromotable ?? subject.isPromotable,
      promotionAverage: academicRecord?.promotionAverage ?? subject.promotionAverage,
    };

    return {
      ...effectiveSubject,
      status: computeSubjectStatus(subject, completedIds, inProgressIds, approvedCredits),
      missingPrerequisites: getMissingPrerequisites(subject, completedIds),
      unlocks: getDirectUnlocks(subject.id, subjects),
      approvedCreditsSoFar: approvedCredits,
      academicRecord,
      partialAverage,
      meetsPromotionRequirement: meetsPromotionRequirement(effectiveSubject, partialAverage),
    };
  });
}

export function groupBySemester(
  subjects: SubjectWithStatus[]
): Map<number, SubjectWithStatus[]> {
  const map = new Map<number, SubjectWithStatus[]>();
  subjects.forEach((subject) => {
    const list = map.get(subject.semester) ?? [];
    list.push(subject);
    map.set(subject.semester, list);
  });
  return map;
}

/** 0 -> "CBC", cualquier otro número -> "3° cuatrimestre", etc. */
export function formatSemesterLabel(semester: number): string {
  if (semester === 0) return 'CBC';
  return `${semester}° cuatrimestre`;
}

export interface SemesterProgress {
  semester: number;
  label: string;
  approved: number;
  total: number;
}

export interface CurriculumStats {
  totalSubjects: number;
  approvedCount: number;
  availableCount: number;
  inProgressCount: number;
  lockedCount: number;
  totalHours: number;
  approvedHours: number;
  approvedCredits: number;
  remainingHours: number;
  /** Progreso en % según cantidad de materias aprobadas / total. */
  percentBySubjects: number;
  /** Progreso en % según horas aprobadas / horas totales. */
  percentByHours: number;
  approvedBySemester: SemesterProgress[];
  /** Próximas materias disponibles (no aprobadas todavía), ordenadas
   *  por cuatrimestre. */
  nextAvailable: SubjectWithStatus[];
  /** Materias que se están cursando actualmente, para el bloque
   *  "Promedios actuales" del dashboard. Incluye las que todavía no
   *  tienen ningún parcial cargado (partialAverage === null). */
  inProgressSubjects: SubjectWithStatus[];
  /** Promedios de materias aprobadas con una nota registrada. */
  cbcAverage: CompletedSubjectAverage;
  careerAverage: CompletedSubjectAverage;
}

export interface CompletedSubjectAverage {
  average: number | null;
  subjectCount: number;
}

function calculateCompletedSubjectAverage(subjects: SubjectWithStatus[]): CompletedSubjectAverage {
  const grades = subjects.flatMap((subject) => {
    if (subject.status !== 'approved' || !subject.academicRecord) return [];
    if (subject.academicRecord.passedByPromotion === true) {
      const partials = subject.academicRecord.partialGrades.slice(0, 2);
      const firstGrade = partials[0]?.value;
      const secondGrade = partials[1]?.value;
      if (firstGrade === null || firstGrade === undefined || secondGrade === null || secondGrade === undefined) {
        return [];
      }
      return [roundPartialAverage((firstGrade + secondGrade) / 2)];
    }
    if (subject.academicRecord.passedByPromotion === false) {
      const finalGrade = subject.academicRecord.finalGrade;
      return finalGrade === null ? [] : [finalGrade];
    }
    return [];
  });

  if (grades.length === 0) return { average: null, subjectCount: 0 };
  return {
    average: Math.round((grades.reduce((sum, grade) => sum + grade, 0) / grades.length) * 100) / 100,
    subjectCount: grades.length,
  };
}

export function computeDashboardStats(subjects: SubjectWithStatus[]): CurriculumStats {
  const totalSubjects = subjects.length;
  const approvedCount = subjects.filter((s) => s.status === 'approved').length;
  const availableCount = subjects.filter((s) => s.status === 'available').length;
  const inProgressCount = subjects.filter((s) => s.status === 'in_progress').length;
  const lockedCount = subjects.filter((s) => s.status === 'locked').length;

  const totalHours = subjects.reduce((sum, s) => sum + s.totalHours, 0);
  const approvedHours = subjects
    .filter((s) => s.status === 'approved')
    .reduce((sum, s) => sum + s.totalHours, 0);
  const approvedCredits = subjects
    .filter((s) => s.status === 'approved')
    .reduce((sum, s) => sum + s.weeklyHours, 0);
  const remainingHours = totalHours - approvedHours;

  const percentBySubjects = totalSubjects === 0 ? 0 : Math.round((approvedCount / totalSubjects) * 100);
  const percentByHours = totalHours === 0 ? 0 : Math.round((approvedHours / totalHours) * 100);

  const semesters = Array.from(new Set(subjects.map((s) => s.semester))).sort((a, b) => a - b);
  const approvedBySemester: SemesterProgress[] = semesters.map((semester) => {
    const inSemester = subjects.filter((s) => s.semester === semester);
    return {
      semester,
      label: formatSemesterLabel(semester),
      approved: inSemester.filter((s) => s.status === 'approved').length,
      total: inSemester.length,
    };
  });

  const nextAvailable = subjects
    .filter((s) => s.status === 'available')
    .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));

  const inProgressSubjects = subjects
    .filter((s) => s.status === 'in_progress')
    .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));
  const gradedSubjects = subjects.filter((subject) => !subject.isElectivePlaceholder);
  const cbcAverage = calculateCompletedSubjectAverage(gradedSubjects.filter((subject) => subject.semester === 0));
  const careerAverage = calculateCompletedSubjectAverage(gradedSubjects.filter((subject) => subject.semester !== 0));

  return {
    totalSubjects,
    approvedCount,
    availableCount,
    inProgressCount,
    lockedCount,
    totalHours,
    approvedHours,
    approvedCredits,
    remainingHours,
    percentBySubjects,
    percentByHours,
    approvedBySemester,
    nextAvailable,
    inProgressSubjects,
    cbcAverage,
    careerAverage,
  };
}