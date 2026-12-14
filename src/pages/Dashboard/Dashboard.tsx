import { useState } from 'react';
import { useCurriculum } from '../../hooks/useCurriculum';
import { useSemesterPlanner } from '../../hooks/useSemesterPlanner';
import StatsSummary from '../../components/dashboard/StatsSummary';
import ProgressBar from '../../components/dashboard/ProgressBar';
import UpcomingSubjects from '../../components/dashboard/UpcomingSubjects';
import SemesterProgressTable from '../../components/dashboard/SemesterProgressTable';
import CurrentAverages from '../../components/dashboard/CurrentAverages';
import CompletedAverages from '../../components/dashboard/CompletedAverages';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import styles from './Dashboard.module.css';

export default function Dashboard() {
  const { subjects, stats, resetProgress } = useCurriculum();
  const { activePlan, getPlanSummary, resetPlans } = useSemesterPlanner();
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const activePlanSummary = activePlan ? getPlanSummary(activePlan.id) : null;

  function handleConfirmReset() {
    resetProgress();
    resetPlans();
    setShowResetDialog(false);
  }

  async function handleExport() {
    setIsExporting(true);
    setExportError(null);
    try {
      const { exportCurriculumToExcel } = await import('../../services/curriculumExcelService');
      await exportCurriculumToExcel(subjects, stats.cbcAverage, stats.careerAverage);
    } catch (error) {
      console.error('[Dashboard] No se pudo exportar el plan de estudios.', error);
      setExportError('No se pudo generar el archivo Excel. Intentá nuevamente.');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="page">
      <div className={styles.headerRow}>
        <div className="pageHeader">
          <h1 className="pageTitle">Dashboard</h1>
          <p className="pageSubtitle">Un vistazo rápido a tu avance en la carrera.</p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.exportButton}
            onClick={handleExport}
            disabled={isExporting}
          >
            {isExporting ? 'Generando Excel...' : 'Exportar Excel'}
          </button>
          <button type="button" className={styles.resetButton} onClick={() => setShowResetDialog(true)}>
            Restablecer progreso
          </button>
        </div>
      </div>
      {exportError ? <p className={styles.exportError} role="alert">{exportError}</p> : null}

      <StatsSummary stats={stats} />

      <div className={styles.grid}>
        <div className={styles.column}>
          <ProgressBar percentBySubjects={stats.percentBySubjects} percentByHours={stats.percentByHours} />
          <CompletedAverages cbc={stats.cbcAverage} career={stats.careerAverage} />
          <CurrentAverages subjects={stats.inProgressSubjects} />
          <SemesterProgressTable rows={stats.approvedBySemester} />
        </div>

        <div className={styles.column}>
          <UpcomingSubjects subjects={stats.nextAvailable} />

          <div className={styles.plannedCard}>
            <h3 className={styles.plannedTitle}>Cuatrimestre planificado</h3>
            {activePlan && activePlanSummary && activePlanSummary.subjectCount > 0 ? (
              <>
                <p className={styles.plannedName}>{activePlan.name}</p>
                <p className={styles.plannedStat}>
                  {activePlanSummary.subjectCount} materias · {activePlanSummary.totalWeeklyHours} h/semana ·{' '}
                  {activePlanSummary.totalHours} h totales
                </p>
              </>
            ) : (
              <p className={styles.plannedEmpty}>
                Todavía no armaste tu próximo cuatrimestre. Andá a "Planificar cuatrimestre" para
                empezar.
              </p>
            )}
          </div>
        </div>
      </div>

      {showResetDialog ? (
        <ConfirmDialog
          title="Restablecer progreso"
          message="Esto borra todas las materias aprobadas y todos los planes de cuatrimestre guardados. No se puede deshacer. ¿Confirmás?"
          confirmLabel="Sí, borrar todo"
          danger
          onConfirm={handleConfirmReset}
          onCancel={() => setShowResetDialog(false)}
        />
      ) : null}
    </div>
  );
}