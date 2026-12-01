import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  RotateCcw,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HeartHandshake,
  Plus,
  Minus,
  ArrowUpRight,
  Info,
  CalendarPlus,
  History,
} from 'lucide-react';
import { useAccessibility } from '@context/AccessibilityContext';
import { ADMIN_THEME } from '@components/admin/adminTheme';
import { calculateBidirectionalSimulation, DUOC_ATTENDANCE_THRESHOLDS } from '@utils/satUtils';

function getTrafficLightMeta(pct, isJustified, minRequired = DUOC_ATTENDANCE_THRESHOLDS.RI_CRITICAL) {
  if (isJustified) {
    return {
      status: 'justified',
      label: 'Excepción simulada (referencial)',
      sublabel: 'Escenario de prueba con licencia o ajuste PAEDIS (no es un trámite oficial)',
      badgeClass: 'bg-purple-100 text-purple-900 border-purple-300',
      barColor: 'bg-purple-600',
      textColor: 'text-purple-800',
      borderColor: 'border-purple-200',
      bgTint: 'bg-purple-50/70',
      icon: HeartHandshake,
    };
  }

  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) {
    return {
      status: 'no_data',
      label: 'Sin clases registradas',
      sublabel: 'Todavía no hay clases ingresadas en esta asignatura',
      badgeClass: 'bg-neutral-100 text-neutral-800 border-neutral-300',
      barColor: 'bg-neutral-400',
      textColor: 'text-neutral-700',
      borderColor: 'border-neutral-200',
      bgTint: 'bg-neutral-50/70',
      icon: Info,
    };
  }

  const num = Number(pct);
  const regularMin = minRequired + 5;
  if (num >= regularMin) {
    return {
      status: 'normal',
      label: `Asistencia normal (${regularMin}% o más)`,
      sublabel: 'Sobre el mínimo exigido por Duoc UC',
      badgeClass: 'bg-emerald-100 text-emerald-950 border-emerald-300',
      barColor: 'bg-emerald-600',
      textColor: 'text-emerald-800',
      borderColor: 'border-emerald-200',
      bgTint: 'bg-emerald-50/70',
      icon: CheckCircle2,
    };
  }

  if (num >= minRequired) {
    return {
      status: 'preventive',
      label: `Alerta preventiva (${minRequired}% a ${(regularMin - 0.1).toFixed(1)}%)`,
      sublabel: 'Cerca del mínimo; quedan pocas faltas disponibles',
      badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
      barColor: 'bg-amber-500',
      textColor: 'text-amber-800',
      borderColor: 'border-amber-200',
      bgTint: 'bg-amber-50/70',
      icon: AlertTriangle,
    };
  }

  return {
    status: 'ri',
    label: `En riesgo de reprobar (<${minRequired}%)`,
    sublabel: 'Por debajo del mínimo exigido para evitar RI',
    badgeClass: 'bg-rose-100 text-rose-950 border-rose-300',
    barColor: 'bg-rose-600',
    textColor: 'text-rose-800',
    borderColor: 'border-rose-200',
    bgTint: 'bg-rose-50/70',
    icon: AlertOctagon,
  };
}

function buildBaselineSnapshot(course) {
  if (!course) return null;
  const rawTotal = course.completedSessions ?? course.totalSessions;
  const totalSessions = rawTotal === undefined || rawTotal === null ? 0 : Math.max(0, Number(rawTotal));
  const attendedSessions =
    totalSessions === 0
      ? 0
      : Math.max(0, Math.min(totalSessions, Number(course.attendedSessions ?? 0)));
  return {
    courseCode: course.courseCode,
    totalSessions,
    attendedSessions,
    consecutiveAbsences: Number(course.consecutiveAbsences || 0),
    paedisJustified: Boolean(course.paedisJustified),
    missedKeySession: Boolean(course.missedKeySession),
    minAttendanceRequired:
      Number.isFinite(Number(course.minAttendanceRequired)) && Number(course.minAttendanceRequired) > 0
        ? Number(course.minAttendanceRequired)
        : DUOC_ATTENDANCE_THRESHOLDS.RI_CRITICAL,
    scheduledSessions:
      course.scheduledSessions !== undefined && course.scheduledSessions !== null
        ? Number(course.scheduledSessions)
        : null,
    pendingSessions:
      course.pendingSessions !== undefined && course.pendingSessions !== null
        ? Number(course.pendingSessions)
        : null,
  };
}

export const SatAttendanceSimulator = React.memo(function SatAttendanceSimulator({
  student,
  course,
  students = [],
  selectedUserId,
  selectedCourseCode,
  onSelectStudent,
  onSelectCourse,
  onRunSimulation,
  isSimulating = false,
  activeSimulationInfo = null,
}) {
  const { getVoiceProps } = useAccessibility();

  const baselineMapRef = useRef(new Map());
  const selectionKey = `${selectedUserId || ''}::${selectedCourseCode || course?.courseCode || ''}`;

  // Capturar el baseline exacto la primera vez que se selecciona un estudiante/asignatura
  if (course && !baselineMapRef.current.has(selectionKey)) {
    baselineMapRef.current.set(selectionKey, buildBaselineSnapshot(course));
  }

  const baseline = baselineMapRef.current.get(selectionKey) || buildBaselineSnapshot(course);

  // Separación explícita: proyección futura vs corrección de registro pasado
  const [futureAttendedDelta, setFutureAttendedDelta] = useState(0);
  const [futureMissedDelta, setFutureMissedDelta] = useState(0);
  const [pastCorrectionDelta, setPastCorrectionDelta] = useState(0);
  const [isJustifiedOverride, setIsJustifiedOverride] = useState(null);

  useEffect(() => {
    setFutureAttendedDelta(0);
    setFutureMissedDelta(0);
    setPastCorrectionDelta(0);
    setIsJustifiedOverride(null);
  }, [selectionKey]);

  const baseTotal = baseline?.totalSessions ?? 0;
  const baseAttended = baseline?.attendedSessions ?? 0;
  const baseAbsences = Math.max(0, baseTotal - baseAttended);
  const baseConsecutiveAbsences = baseline?.consecutiveAbsences ?? 0;
  const baseJustified = baseline?.paedisJustified ?? false;
  const minRequiredThreshold = baseline?.minAttendanceRequired ?? DUOC_ATTENDANCE_THRESHOLDS.RI_CRITICAL;

  const basePct = baseTotal === 0 ? null : Math.round((baseAttended / baseTotal) * 1000) / 10;

  // Cálculo simulado combinando corrección de registro pasado (sobre baseTotal) + clases futuras (+1 a total y/o attended)
  const correctedPastAttended =
    baseTotal === 0 ? 0 : Math.max(0, Math.min(baseTotal, baseAttended + pastCorrectionDelta));
  const simulatedTotal = baseTotal + futureAttendedDelta + futureMissedDelta;
  const simulatedAttended = Math.max(
    0,
    Math.min(simulatedTotal, correctedPastAttended + futureAttendedDelta)
  );
  const simulatedAbsences = Math.max(0, simulatedTotal - simulatedAttended);
  const simulatedPct =
    simulatedTotal === 0 ? null : Math.round((simulatedAttended / simulatedTotal) * 1000) / 10;

  const deltaPct =
    basePct !== null && simulatedPct !== null
      ? Math.round((simulatedPct - basePct) * 10) / 10
      : null;

  const currentJustified = isJustifiedOverride !== null ? isJustifiedOverride : baseJustified;

  const simulatedConsecutive = Math.max(
    0,
    futureMissedDelta > 0 || pastCorrectionDelta < 0
      ? baseConsecutiveAbsences + futureMissedDelta + Math.max(0, -pastCorrectionDelta)
      : Math.max(0, baseConsecutiveAbsences - futureAttendedDelta - Math.max(0, pastCorrectionDelta))
  );

  // Evaluar factibilidad real de recuperación desde el estado simulado actual
  const basePending =
    baseline?.pendingSessions !== undefined && baseline?.pendingSessions !== null
      ? baseline.pendingSessions
      : baseline?.scheduledSessions !== null && baseline?.scheduledSessions !== undefined
        ? Math.max(0, baseline.scheduledSessions - baseTotal)
        : null;

  const remainingPendingSessions =
    basePending === null
      ? null
      : Math.max(0, basePending - (futureAttendedDelta + futureMissedDelta));

  const simAnalysis = useMemo(() => {
    return calculateBidirectionalSimulation({
      totalSessions: simulatedTotal,
      attendedSessions: simulatedAttended,
      consecutiveAbsences: simulatedConsecutive,
      paedisJustified: currentJustified,
      minAttendanceRequired: minRequiredThreshold,
      pendingSessions: remainingPendingSessions,
    });
  }, [
    simulatedTotal,
    simulatedAttended,
    simulatedConsecutive,
    currentJustified,
    minRequiredThreshold,
    remainingPendingSessions,
  ]);

  const minRequiredSessions = simAnalysis?.recovery?.minRequiredSessions ?? Math.ceil(simulatedTotal * (minRequiredThreshold / 100));
  const maxAllowedAbsences = Math.max(0, simulatedTotal - minRequiredSessions);
  const classesNeededForMin = simAnalysis?.recovery?.futureClassesNeeded ?? 0;
  const recoveryPossible = simAnalysis?.recoveryPossible ?? false;
  const canAddFutureSession = remainingPendingSessions === null || remainingPendingSessions > 0;

  const baseMeta = useMemo(
    () => getTrafficLightMeta(basePct, baseJustified, minRequiredThreshold),
    [basePct, baseJustified, minRequiredThreshold]
  );
  const simMeta = useMemo(
    () => getTrafficLightMeta(simulatedPct, currentJustified, minRequiredThreshold),
    [simulatedPct, currentJustified, minRequiredThreshold]
  );

  const hasLocalDelta =
    futureAttendedDelta !== 0 ||
    futureMissedDelta !== 0 ||
    pastCorrectionDelta !== 0 ||
    isJustifiedOverride !== null;

  const handleReset = useCallback(async () => {
    setFutureAttendedDelta(0);
    setFutureMissedDelta(0);
    setPastCorrectionDelta(0);
    setIsJustifiedOverride(null);
    if (onRunSimulation) {
      await onRunSimulation('reset');
    }
  }, [onRunSimulation]);

  // Proyectar próxima clase (+1 clase futura asistida -> (attended+1)/(total+1))
  const handleFutureAttend = useCallback(async () => {
    if (!canAddFutureSession) return;
    setFutureAttendedDelta((prev) => prev + 1);
    if (onRunSimulation) {
      await onRunSimulation('future_class_attend');
    }
  }, [canAddFutureSession, onRunSimulation]);

  // Proyectar próxima clase inasistida -> attended/(total+1)
  const handleFutureMiss = useCallback(async () => {
    if (!canAddFutureSession) return;
    setFutureMissedDelta((prev) => prev + 1);
    if (onRunSimulation) {
      await onRunSimulation('future_class_miss');
    }
  }, [canAddFutureSession, onRunSimulation]);

  // Corregir registro pasado (+1 asistencia sin cambiar total)
  const handlePastCorrectionPositive = useCallback(async () => {
    if (baseTotal === 0 || correctedPastAttended >= baseTotal) return;
    setPastCorrectionDelta((prev) => prev + 1);
    if (onRunSimulation) {
      await onRunSimulation('correct_past_attendance');
    }
  }, [baseTotal, correctedPastAttended, onRunSimulation]);

  // Corregir registro pasado (-1 asistencia / +1 falta sin cambiar total)
  const handlePastCorrectionNegative = useCallback(async () => {
    if (baseTotal === 0 || correctedPastAttended <= 0) return;
    setPastCorrectionDelta((prev) => prev - 1);
    if (onRunSimulation) {
      await onRunSimulation('add_absence');
    }
  }, [baseTotal, correctedPastAttended, onRunSimulation]);

  // Simular recuperación mediante clases futuras consecutivas (solo si recoveryPossible)
  const handleRecoverToMin = useCallback(async () => {
    if (!recoveryPossible || !Number.isFinite(classesNeededForMin) || classesNeededForMin <= 0) return;
    setFutureAttendedDelta((prev) => prev + classesNeededForMin);
    if (onRunSimulation) {
      await onRunSimulation('recover_to_70');
    }
  }, [recoveryPossible, classesNeededForMin, onRunSimulation]);

  // Simulación hipotética de excepción médica/PAEDIS (no otorga excepción oficial)
  const handleToggleJustified = useCallback(async () => {
    const nextState = !currentJustified;
    setIsJustifiedOverride(nextState);
    if (onRunSimulation) {
      await onRunSimulation('paedis_justify');
    }
  }, [currentJustified, onRunSimulation]);

  const SimIcon = simMeta.icon;

  return (
    <div className="space-y-6">
      {/* Encabezado claro y botón para restablecer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200">
        <div className="space-y-1">
          <span className="text-xs font-medium text-slate-600 block">
            Simulador de asistencia — Duoc UC
          </span>
          <h3 id="sat-simulator-title" className={`${ADMIN_THEME.sectionTitle} text-lg text-neutral-900`}>
            Simulador de asistencia (regla del {minRequiredThreshold}%)
          </h3>
          <p className={`${ADMIN_THEME.moduleSubtitle} max-w-2xl`}>
            En Duoc UC necesitas al menos <strong>{minRequiredThreshold}% de asistencia</strong> en cada asignatura para no reprobar por inasistencia (RI). Usa los botones de abajo para probar qué pasa si el estudiante asiste, falta o corrige clases.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={isSimulating || (!hasLocalDelta && !activeSimulationInfo)}
          {...getVoiceProps('Restablecer datos reales del estudiante')}
          className="self-start sm:self-auto shrink-0 min-h-[42px] px-4 py-2 bg-white hover:bg-neutral-50 active:bg-neutral-100 text-neutral-800 text-xs font-bold rounded-xl border border-neutral-300 shadow-2xs inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C]"
        >
          <RotateCcw className={`w-3.5 h-3.5 text-neutral-600 ${isSimulating ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Restablecer datos reales</span>
        </button>
      </div>

      {/* Selectores de Estudiante y Asignatura */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-neutral-50/80 p-4 rounded-2xl border border-neutral-200">
        <div className="space-y-1.5">
          <label htmlFor="sat-simulator-student-select" className="text-xs font-semibold block text-neutral-800">
            1. Estudiante
          </label>
          <select
            id="sat-simulator-student-select"
            value={selectedUserId || ''}
            onChange={(e) => onSelectStudent && onSelectStudent(e.target.value)}
            disabled={isSimulating}
            {...getVoiceProps('Seleccionar estudiante para simulación')}
            className={`w-full bg-white ${ADMIN_THEME.controlInput}`}
          >
            {students.map((stu) => (
              <option key={stu.id || stu._id} value={stu.id || stu._id}>
                {stu.fullName || stu.nombre} ({stu.career || 'Carrera'})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sat-simulator-course-select" className="text-xs font-semibold block text-neutral-800">
            2. Asignatura
          </label>
          <select
            id="sat-simulator-course-select"
            value={selectedCourseCode || ''}
            onChange={(e) => onSelectCourse && onSelectCourse(e.target.value)}
            disabled={isSimulating || !student?.courseAttendance?.length}
            {...getVoiceProps('Seleccionar asignatura a evaluar')}
            className={`w-full bg-white ${ADMIN_THEME.controlInput}`}
          >
            {student?.courseAttendance?.map((c) => (
              <option key={c.courseCode} value={c.courseCode}>
                {c.courseCode} - {c.courseName} ({c.attendancePercentage ?? 'Sin datos'}%)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Aviso de simulación activa */}
      {activeSimulationInfo && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-3 bg-[#002B49]/5 border border-[#002B49]/20 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-[#002B49] font-medium"
        >
          <div className="flex items-center gap-2.5">
            <Info className="w-4 h-4 text-[#002B49] shrink-0" aria-hidden="true" />
            <span>
              Simulación aplicada en <strong>{activeSimulationInfo.courseCode}</strong> ({activeSimulationInfo.studentName}): <strong>{activeSimulationInfo.action}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="font-bold underline hover:text-[#002B49]/80 cursor-pointer"
          >
            Restablecer datos reales
          </button>
        </div>
      )}

      {/* Resumen comparativo: situación real vs resultado de prueba */}
      <div className={`p-5 sm:p-6 rounded-2xl border ${simMeta.borderColor} ${simMeta.bgTint} transition-colors duration-200 space-y-5`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-neutral-600">
                Situación actual
              </span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${baseMeta.badgeClass}`}>
                {baseMeta.label}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black text-neutral-900 tracking-tight font-mono">
                {basePct === null ? 'Sin datos' : `${basePct}%`}
              </span>
              <span className="text-sm font-semibold text-neutral-700">
                {baseAttended} de {baseTotal} clases registradas
              </span>
            </div>
            <p className="text-xs text-neutral-600">
              {baseAbsences} falta(s) acumulada(s), {baseConsecutiveAbsences} seguida(s)
              {remainingPendingSessions !== null && `, quedan ${remainingPendingSessions} clase(s) por dictar`}
            </p>
          </div>

          <div className="lg:col-span-2 flex lg:flex-col items-center lg:justify-center gap-2 py-2 lg:py-3 border-y lg:border-y-0 lg:border-x border-neutral-200/80">
            <span className="text-xs font-medium text-neutral-600">Cambio</span>
            <span
              className={`text-sm font-bold font-mono px-2.5 py-0.5 rounded-md border ${
                deltaPct !== null && deltaPct > 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : deltaPct !== null && deltaPct < 0
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-white text-neutral-700 border-neutral-200'
              }`}
            >
              {deltaPct === null || deltaPct === 0 ? '0%' : deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
            </span>
          </div>

          <div className="lg:col-span-5 space-y-2 lg:text-right">
            <div className="flex items-center gap-2 lg:justify-end flex-wrap">
              <span className="text-xs font-semibold text-neutral-600">
                Resultado simulado
              </span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold border ${simMeta.badgeClass}`}>
                <SimIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{simMeta.label}</span>
              </span>
            </div>

            <div className="flex items-baseline gap-3 lg:justify-end">
              <span className={`text-3xl sm:text-4xl font-black tracking-tight font-mono ${simMeta.textColor}`}>
                {simulatedPct === null ? 'Sin datos' : `${simulatedPct}%`}
              </span>
              <span className="text-sm font-semibold text-neutral-700">
                {simulatedAttended} de {simulatedTotal} clases proyectadas
              </span>
            </div>

            <div className="flex items-center gap-2 lg:justify-end text-xs font-medium">
              {hasLocalDelta ? (
                <span className="text-[#002B49]">
                  {futureAttendedDelta > 0 && `+${futureAttendedDelta} asistida(s) `}
                  {futureMissedDelta > 0 && `+${futureMissedDelta} falta(s) `}
                  {pastCorrectionDelta !== 0 && `(${pastCorrectionDelta > 0 ? `+${pastCorrectionDelta}` : pastCorrectionDelta} en registro pasado)`}
                </span>
              ) : (
                <span className="text-neutral-600">Igual a los datos reales</span>
              )}
            </div>
          </div>
        </div>

        {/* Barra de asistencia con marcador del mínimo exigido */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-700">
            <span>0%</span>
            <span className="font-semibold text-neutral-900 bg-white px-2.5 py-0.5 rounded-md border border-neutral-200">
              Mínimo exigido para aprobar: {minRequiredThreshold}%
            </span>
            <span>100%</span>
          </div>

          <div className="relative w-full h-7 bg-neutral-200/80 rounded-lg overflow-hidden p-1">
            {basePct !== null && (
              <div
                className="absolute left-1 top-1 bottom-1 bg-neutral-400/40 rounded-md transition-all duration-300"
                style={{ width: `calc(${Math.min(100, Math.max(0, basePct))}% - 8px)` }}
                title={`Asistencia actual: ${basePct}%`}
              />
            )}

            <div
              className={`h-full rounded-md transition-all duration-300 ease-out ${simMeta.barColor}`}
              style={{ width: `${simulatedPct === null ? 0 : Math.min(100, Math.max(0, simulatedPct))}%` }}
              role="progressbar"
              aria-valuenow={simulatedPct ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={simulatedPct === null ? 'Sin registros de asistencia' : `Porcentaje simulado: ${simulatedPct}%`}
            />

            <div
              className="absolute top-0 bottom-0 w-1 bg-neutral-900 z-10 pointer-events-none"
              style={{ left: `${minRequiredThreshold}%` }}
              title={`Mínimo exigido (${minRequiredThreshold}%)`}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-700 pt-1">
            <span>
              {simulatedPct === null ? (
                <strong className="text-neutral-800 inline-flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Sin clases registradas aún. Prueba sumar una clase en «Simular próxima clase».
                </strong>
              ) : simulatedPct >= minRequiredThreshold ? (
                <strong className="text-emerald-800 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Cumple con el {minRequiredThreshold}% mínimo para no reprobar por inasistencia (RI).
                </strong>
              ) : currentJustified ? (
                <strong className="text-purple-800 inline-flex items-center gap-1.5">
                  <HeartHandshake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Excepción simulada activa (solo referencia; requiere validación oficial en sede).
                </strong>
              ) : !recoveryPossible ? (
                <strong className="text-rose-800 inline-flex items-center gap-1.5">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  No alcanza a llegar al {minRequiredThreshold}% con las clases que quedan en el semestre.
                </strong>
              ) : (
                <strong className="text-rose-800 inline-flex items-center gap-1.5">
                  <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Está bajo el {minRequiredThreshold}%: necesita asistir a {classesNeededForMin} {classesNeededForMin === 1 ? 'clase seguida' : 'clases seguidas'} para recuperarse.
                </strong>
              )}
            </span>
            <span className="font-mono font-medium text-neutral-700">
              Faltas acumuladas: {simulatedAbsences} de {maxAllowedAbsences} permitidas
            </span>
          </div>
        </div>

        {/* Indicadores simples en grilla dividida */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 space-y-1">
            <span className="text-xs font-semibold text-neutral-600 block">
              Faltas disponibles
            </span>
            <div className="flex items-baseline gap-2">
              <span className={`text-xl font-black font-mono ${simulatedAbsences > maxAllowedAbsences ? 'text-rose-700' : simulatedAbsences === maxAllowedAbsences ? 'text-amber-700' : 'text-neutral-900'}`}>
                {Math.max(0, maxAllowedAbsences - simulatedAbsences)}
              </span>
              <span className="text-xs text-neutral-600 font-medium">
                de {maxAllowedAbsences} máx.
              </span>
            </div>
            <p className="text-xs text-neutral-600 leading-snug">
              {simulatedAbsences > maxAllowedAbsences
                ? `Superó el máximo por ${simulatedAbsences - maxAllowedAbsences} falta(s).`
                : 'Faltas que aún puede tener sin bajar del mínimo.'}
            </p>
          </div>

          <div className="p-4 space-y-1">
            <span className="text-xs font-semibold text-neutral-600 block">
              Faltas seguidas
            </span>
            <div className="flex items-baseline gap-2">
              <span className={`text-xl font-black font-mono ${simulatedConsecutive >= 3 ? 'text-rose-700' : simulatedConsecutive === 2 ? 'text-amber-700' : 'text-neutral-900'}`}>
                {simulatedConsecutive}
              </span>
              <span className="text-xs text-neutral-600 font-medium">
                seguida(s)
              </span>
            </div>
            <p className="text-xs text-neutral-600 leading-snug">
              {simulatedConsecutive >= 3
                ? 'Con 3 o más faltas seguidas se activa alerta crítica.'
                : 'A partir de 3 faltas seguidas se activa alerta.'}
            </p>
          </div>

          <div className="p-4 space-y-1">
            <span className="text-xs font-semibold text-neutral-600 block">
              Regla aplicada
            </span>
            <div>
              <span className={`text-sm font-bold ${currentJustified ? 'text-purple-800' : 'text-neutral-900'}`}>
                {currentJustified ? 'Excepción simulada' : `Mínimo ${minRequiredThreshold}% (regla RI)`}
              </span>
            </div>
            <p className="text-xs text-neutral-600 leading-snug">
              {currentJustified
                ? 'Vista referencial con justificación; no es un trámite formal.'
                : `Debe mantener al menos ${minRequiredThreshold}% para aprobar por asistencia.`}
            </p>
          </div>
        </div>
      </div>

      {/* CONTROLES CLAROS PARA PROBAR ESCENARIOS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Simular próxima clase */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Simular próxima clase</span>
            </span>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Agrega 1 clase nueva al total del ramo para ver cómo sube o baja el porcentaje.
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={handleFutureAttend}
              disabled={isSimulating || !canAddFutureSession}
              {...getVoiceProps('Simular que asiste a la próxima clase')}
              className="w-full min-h-[42px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Asistir (+1 clase)</span>
            </button>
            <button
              type="button"
              onClick={handleFutureMiss}
              disabled={isSimulating || !canAddFutureSession}
              {...getVoiceProps('Simular que falta a la próxima clase')}
              className="w-full min-h-[42px] px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Faltar (+1 clase)</span>
            </button>
          </div>
        </div>

        {/* 2. Corregir registro pasado */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#002B49] shrink-0" aria-hidden="true" />
                <span>Corregir registro pasado</span>
              </span>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-800 border border-neutral-200">
                {pastCorrectionDelta >= 0 ? `+${pastCorrectionDelta}` : pastCorrectionDelta}
              </span>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Suma o resta una asistencia ya registrada (sobre las {baseTotal} clases actuales) sin agregar clases nuevas.
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handlePastCorrectionNegative}
              disabled={isSimulating || baseTotal === 0 || correctedPastAttended <= 0}
              {...getVoiceProps('Restar 1 asistencia en el registro pasado')}
              className="flex-1 min-h-[42px] px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 rounded-xl font-bold text-xs border border-neutral-300 inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] cursor-pointer"
              aria-label="Restar 1 asistencia del registro pasado"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1</span>
            </button>
            <div className="px-3 py-2 bg-neutral-50 rounded-xl border border-neutral-200 text-center min-w-[50px]">
              <span className="font-mono font-bold text-sm text-neutral-900">
                {correctedPastAttended}
              </span>
            </div>
            <button
              type="button"
              onClick={handlePastCorrectionPositive}
              disabled={isSimulating || baseTotal === 0 || correctedPastAttended >= baseTotal}
              {...getVoiceProps('Sumar 1 asistencia en el registro pasado')}
              className="flex-1 min-h-[42px] px-3 py-2 bg-[#002B49] hover:bg-[#001D33] text-white rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] cursor-pointer"
              aria-label="Sumar 1 asistencia al registro pasado"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1</span>
            </button>
          </div>
        </div>

        {/* 3. Recuperar al 70% */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4 text-[#002B49] shrink-0" aria-hidden="true" />
              <span>Recuperar a {minRequiredThreshold}%</span>
            </span>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {!recoveryPossible
                ? 'Las clases pendientes no alcanzan para volver al mínimo exigido.'
                : `Agrega de una vez las clases seguidas necesarias para alcanzar el ${minRequiredThreshold}%.`}
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleRecoverToMin}
              disabled={
                isSimulating ||
                !recoveryPossible ||
                (simulatedPct !== null && simulatedPct >= minRequiredThreshold) ||
                !Number.isFinite(classesNeededForMin) ||
                classesNeededForMin <= 0
              }
              {...getVoiceProps(
                !recoveryPossible
                  ? 'No alcanza a recuperar el porcentaje mínimo'
                  : simulatedPct !== null && simulatedPct >= minRequiredThreshold
                    ? `Ya cumple el ${minRequiredThreshold} por ciento mínimo`
                    : `Agregar ${classesNeededForMin} clases futuras para llegar a ${minRequiredThreshold} por ciento`
              )}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] ${
                !recoveryPossible || (simulatedPct !== null && simulatedPct >= minRequiredThreshold)
                  ? 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                  : 'bg-[#002B49] hover:bg-[#001D33] text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4 shrink-0 text-[#FFB81C]" aria-hidden="true" />
              <span>
                {!recoveryPossible
                  ? 'Recuperación imposible'
                  : simulatedPct !== null && simulatedPct >= minRequiredThreshold
                    ? `Ya cumple ${minRequiredThreshold}%`
                    : `Recuperar a ${minRequiredThreshold}% (+${classesNeededForMin} ${classesNeededForMin === 1 ? 'clase' : 'clases'})`}
              </span>
            </button>
          </div>
        </div>

        {/* 4. Simular excepción */}
        <div className="p-5 rounded-xl border border-neutral-200 bg-white space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-purple-700 shrink-0" aria-hidden="true" />
              <span>Simular Excepción</span>
            </span>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Muestra de forma referencial cómo quedaría el ramo con una licencia o ajuste PAEDIS (no es oficial).
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleToggleJustified}
              disabled={isSimulating}
              {...getVoiceProps(
                currentJustified
                  ? 'Quitar simulación de excepción'
                  : 'Simular cómo se vería con licencia o ajuste PAEDIS'
              )}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FFB81C] ${
                currentJustified
                  ? 'bg-purple-700 hover:bg-purple-800 text-white'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300'
              }`}
            >
              <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{currentJustified ? 'Quitar excepción' : 'Simular Excepción'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default SatAttendanceSimulator;
