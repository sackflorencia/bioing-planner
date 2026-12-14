import type { CompletedSubjectAverage } from '../../utils/curriculumUtils';
import styles from './CompletedAverages.module.css';

interface CompletedAveragesProps {
  cbc: CompletedSubjectAverage;
  career: CompletedSubjectAverage;
}

function formatAverage(average: number | null): string {
  return average === null ? '—' : average.toFixed(2);
}

export default function CompletedAverages({ cbc, career }: CompletedAveragesProps) {
  return (
    <section className={styles.wrapper}>
      <h3 className={styles.title}>Promedio de materias aprobadas</h3>
      <div className={styles.averages}>
        <div className={styles.averageCard}>
          <span className={styles.value}>{formatAverage(cbc.average)}</span>
          <span className={styles.label}>CBC</span>
          <span className={styles.detail}>
            {cbc.subjectCount} {cbc.subjectCount === 1 ? 'materia considerada' : 'materias consideradas'}
          </span>
        </div>
        <div className={styles.averageCard}>
          <span className={styles.value}>{formatAverage(career.average)}</span>
          <span className={styles.label}>Carrera (sin CBC)</span>
          <span className={styles.detail}>
            {career.subjectCount} {career.subjectCount === 1 ? 'materia considerada' : 'materias consideradas'}
          </span>
        </div>
      </div>
      <p className={styles.note}>
        Cuenta solo materias aprobadas con nota: promoción usa el promedio de los parciales y final usa la nota del examen.
      </p>
    </section>
  );
}
