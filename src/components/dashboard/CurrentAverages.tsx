import type { SubjectWithStatus } from '../../interfaces/Subject';
import styles from './CurrentAverages.module.css';

interface CurrentAveragesProps {
  subjects: SubjectWithStatus[];
}

/** Muestra las materias en curso y las notas de sus parciales cargados. */
export default function CurrentAverages({ subjects }: CurrentAveragesProps) {
  return (
    <div className={styles.wrapper}>
      <h3 className={styles.title}>Materias que estás cursando</h3>
      {subjects.length === 0 ? (
        <p className={styles.empty}>No hay materias marcadas como cursando.</p>
      ) : (
        <ul className={styles.list}>
          {subjects.map((subject) => {
            const partialGrades = subject.academicRecord?.partialGrades ?? [];
            return (
              <li key={subject.id} className={styles.item}>
                <div className={styles.subjectInfo}>
                  <span className={styles.name}>{subject.name}</span>
                  {partialGrades.length > 0 ? (
                    <ul className={styles.partialList}>
                      {partialGrades.map((partial) => (
                        <li key={partial.id} className={styles.partial}>
                          {partial.label}:{' '}
                          <strong>{partial.value === null ? 'pendiente' : partial.value}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className={styles.empty}>Todavía no agregaste parciales.</span>
                  )}
                </div>
                {subject.partialAverage !== null ? (
                  <span
                    className={
                      subject.meetsPromotionRequirement ? `${styles.average} ${styles.meets}` : styles.average
                    }
                    aria-label={`Promedio de parciales: ${subject.partialAverage}`}
                  >
                    {subject.partialAverage}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}