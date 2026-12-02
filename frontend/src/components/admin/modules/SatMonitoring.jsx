import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  RefreshCw,
  HeartHandshake,
  X,
  Search,
  ChevronRight,
  FileSignature,
  Clock,
  Users,
  Sliders,
  Plus,
  Minus,
  RotateCcw,
  FileText,
  Calendar,
  TrendingUp,
  Check,
  Info,
  Shield,
  MessageSquare,
  BookOpen,
} from 'lucide-react';
import { api } from '@services/api';
import { useAccessibility } from '@context/AccessibilityContext';
import { useAuth } from '@context/AuthContext';
import { StudentDetailModal } from '@components/admin/StudentDetailModal';
import {
  evaluateAttendanceStatus,
  getSatRiskBadgeMeta,
  extractCourseAttendanceRate,
} from '@utils/satUtils';
import { DEFAULT_CAMPUS, matchesRutQuery } from '@utils/studentUtils';
import { ADMIN_THEME } from '@components/admin/adminTheme';
import { Button } from '@components/ui/Button';
import { Modal } from '@components/ui/Modal';

const SAT_RISK_BADGE_MAP = {
  LEVEL_2_CRITICAL: 'critico',
  LEVEL_1_PREVENTIVE: 'preventivo',
  NONE: 'normal',
};

function resolveStudentSatBadgeClass(riskLevel) {
  if (riskLevel === 'PAEDIS_JUSTIFIED') {
    return 'bg-purple-100 text-purple-900 border border-purple-300';
  }
  const meta = getSatRiskBadgeMeta(SAT_RISK_BADGE_MAP[riskLevel] || 'normal');
  return meta.badgeClass + ' border';
}

const SAT_LIFECYCLE_STATES = [
  { id: 'PENDING', label: 'Pendiente', stepNumber: 1, description: 'Alerta generada, contacto pendiente', badgeClass: 'bg-rose-100 text-rose-950 border border-rose-300', activeClass: 'bg-rose-50 text-rose-950 border-rose-400 ring-2 ring-rose-400' },
  { id: 'IN_PROGRESS', label: 'En gestión / Contactado', stepNumber: 2, description: 'Estudiante contactado y en seguimiento activo', badgeClass: 'bg-amber-100 text-amber-950 border border-amber-300', activeClass: 'bg-amber-50 text-amber-950 border-amber-400 ring-2 ring-amber-400' },
  { id: 'AGREEMENT', label: 'Acuerdo o Derivación', stepNumber: 3, description: 'Compromiso académico o derivación asistencial firmada', badgeClass: 'bg-blue-100 text-blue-950 border border-blue-300', activeClass: 'bg-blue-50 text-blue-950 border-blue-400 ring-2 ring-blue-400' },
  { id: 'RESOLVED', label: 'Resuelta', stepNumber: 4, description: 'Caso resuelto o justificación curricular aprobada', badgeClass: 'bg-emerald-100 text-emerald-950 border border-emerald-300', activeClass: 'bg-emerald-50 text-emerald-950 border-emerald-400 ring-2 ring-emerald-400' },
];

function getSatLifecycleMeta(status) {
  const norm = String(status || '').toUpperCase();
  return SAT_LIFECYCLE_STATES.find((s) => s.id === norm) || SAT_LIFECYCLE_STATES[0];
}

function getSatTriggerFactor(student) {
  const sat = student.satEvaluation || {};
  const courses = sat.coursesDetails || student.courseAttendance || [];

  if (sat.riskLevel === 'LEVEL_2_CRITICAL') {
    const criticalCourse = courses.find((c) => {
      const pct = extractCourseAttendanceRate(c);
      const abs = Number(c.consecutiveAbsences || 0);
      const minReq = Number(c.minAttendanceRequired ?? 70);
      return !c.paedisJustified && ((pct !== null && pct < minReq) || abs >= 3 || c.missedKeySession);
    }) || courses[0];

    const rawPct = criticalCourse ? extractCourseAttendanceRate(criticalCourse) : null;
    const pct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
    const abs = criticalCourse ? Number(criticalCourse.consecutiveAbsences || 0) : 0;
    const minReq = Number(criticalCourse?.minAttendanceRequired ?? 70);

    let triggerReason =
      (criticalCourse?.courseCode || 'Asignatura') +
      ' (' +
      (criticalCourse?.courseName || 'Ramo') +
      '): ' +
      (pct !== null ? `${pct}% de asistencia (bajo el ${minReq}% exigido).` : 'sin registros de asistencia suficientes.');
    if (abs >= 3) triggerReason += ' Acumula ' + abs + ' inasistencias consecutivas.';
    if (criticalCourse?.missedKeySession) triggerReason += ' Falta a evaluación o certamen clave institucional.';

    return {
      severity: 'CRITICAL',
      title: 'Motivo de alerta: Asistencia bajo el mínimo (riesgo de RI)',
      courseCode: criticalCourse?.courseCode || '',
      courseName: criticalCourse?.courseName || '',
      attendancePct: pct,
      description: triggerReason,
      boxClass: 'bg-rose-50 border-rose-300 text-rose-950',
      badgeClass: 'bg-rose-700 text-white',
      icon: AlertOctagon,
      iconClass: 'text-rose-700',
    };
  }

  if (sat.riskLevel === 'LEVEL_1_PREVENTIVE') {
    const prevCourse = courses.find((c) => {
      const pct = extractCourseAttendanceRate(c);
      const abs = Number(c.consecutiveAbsences || 0);
      return !c.paedisJustified && ((pct !== null && pct >= 70 && pct <= 74.9) || abs === 2);
    }) || courses[0];

    const rawPct = prevCourse ? extractCourseAttendanceRate(prevCourse) : null;
    const pct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
    const desc =
      (prevCourse?.courseCode || 'Asignatura') +
      ' (' +
      (prevCourse?.courseName || 'Ramo') +
      '): ' +
      (pct !== null ? `${pct}% de asistencia (entre 70% y 74,9%). Conviene revisar a tiempo.` : 'inasistencias reiteradas sin porcentaje verificado.');
    return {
      severity: 'PREVENTIVE',
      title: 'Motivo de alerta: Alerta preventiva (cerca del 70%)',
      courseCode: prevCourse?.courseCode || '',
      courseName: prevCourse?.courseName || '',
      attendancePct: pct,
      description: desc,
      boxClass: 'bg-amber-50 border-amber-300 text-amber-950',
      badgeClass: 'bg-amber-500 text-slate-950',
      icon: AlertTriangle,
      iconClass: 'text-amber-700',
    };
  }

  if (sat.riskLevel === 'PAEDIS_JUSTIFIED') {
    return {
      severity: 'JUSTIFIED',
      title: 'Motivo de alerta: Respaldo PAEDIS vigente',
      courseCode: '',
      courseName: '',
      attendancePct: null,
      description: 'Inasistencias respaldadas por expediente confidencial de ajustes razonables (Ley N° 21.719).',
      boxClass: 'bg-purple-50 border-purple-300 text-purple-950',
      badgeClass: 'bg-purple-700 text-white',
      icon: HeartHandshake,
      iconClass: 'text-purple-700',
    };
  }

  const hasVerifiedCourses = courses.some((c) => extractCourseAttendanceRate(c) !== null);
  return {
    severity: 'REGULAR',
    title: hasVerifiedCourses ? 'Sin alertas activas' : 'Sin registros suficientes',
    courseCode: '',
    courseName: '',
    attendancePct: null,
    description: hasVerifiedCourses
      ? 'Todas sus asignaturas con registro tienen asistencia normal (75% o más).'
      : 'No existen sesiones de asistencia verificadas para evaluar el umbral institucional.',
    boxClass: hasVerifiedCourses
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : 'bg-slate-50 border-slate-300 text-slate-800',
    badgeClass: hasVerifiedCourses ? 'bg-emerald-700 text-white' : 'bg-slate-600 text-white',
    icon: hasVerifiedCourses ? CheckCircle2 : Info,
    iconClass: hasVerifiedCourses ? 'text-emerald-700' : 'text-slate-600',
  };
}

function resolvePrimaryAlertCourse(student) {
  const sat = student.satEvaluation || {};
  const courses = sat.coursesDetails || student.courseAttendance || [];
  if (courses.length === 0) return null;
  const sorted = [...courses].sort((a, b) => {
    const pA = extractCourseAttendanceRate(a);
    const pB = extractCourseAttendanceRate(b);
    if (pA === null && pB === null) return 0;
    if (pA === null) return 1;
    if (pB === null) return -1;
    return pA - pB;
  });
  return sorted[0];
}

function getStudentInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function clampRisk(val) {
  return Math.max(4, Math.min(95, Math.round(val)));
}

function deriveInactivityDays(student) {
  const explicitDays =
    student?.inactivityDays ??
    student?.daysWithoutActivity ??
    student?.diasSinActividad ??
    student?.satEvaluation?.inactivityDays;
  if (explicitDays !== undefined && explicitDays !== null && explicitDays !== '') {
    const parsedDays = Number(explicitDays);
    if (Number.isFinite(parsedDays) && parsedDays >= 0) {
      return Math.round(parsedDays);
    }
  }
  const lastAt = student?.lastActivityAt || student?.lastLoginAt;
  if (lastAt) {
    const parsed = Date.parse(lastAt);
    if (Number.isFinite(parsed)) {
      const diff = Math.max(0, Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24)));
      if (diff <= 180) return diff;
    }
  }
  return null;
}

function deriveAverageGrade(student) {
  const explicitGrade =
    student?.averageGrade ??
    student?.gpa ??
    student?.promedio ??
    student?.satEvaluation?.averageGrade;
  if (explicitGrade === undefined || explicitGrade === null || explicitGrade === '') {
    return null;
  }
  const parsed = Number(explicitGrade);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Number(parsed.toFixed(1));
  }
  return null;
}

function computeDropoutRiskModel({ student, course, extraAttended, extraMissed, interventions }) {
  const sat = student?.satEvaluation || {};
  const riskLevel = sat.riskLevel || 'NONE';
  const minRequired = Number(course?.minAttendanceRequired ?? 70);
  const rawTotal = course?.completedSessions ?? course?.totalSessions ?? 0;
  const baseTotal = Math.max(0, Number(rawTotal) || 0);
  const baseAttended = baseTotal === 0 ? 0 : Math.max(0, Math.min(baseTotal, Number(course?.attendedSessions ?? 0)));
  const rawPct = course ? extractCourseAttendanceRate(course) : null;
  const basePct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
  const consecutiveAbsences = Math.max(0, Number(course?.consecutiveAbsences ?? 0));
  const inactivityDays = deriveInactivityDays(student);
  const averageGrade = deriveAverageGrade(student);
  const isPaedisBacked = Boolean(
    course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED' || student?.isPaedis
  );
  const hasVerifiedAttendance = basePct !== null;
  const hasSufficientSignals =
    hasVerifiedAttendance || averageGrade !== null || inactivityDays !== null || consecutiveAbsences > 0;

  // Índice heurístico orientativo basado únicamente en señales reales registradas (alineado a umbrales canónicos SAT)
  const scoreFromSignals = (pct, streak, days, grade, paedis) => {
    let score = 0;
    if (pct !== null) {
      if (pct < minRequired) {
        score += 34 + Math.min(24, (minRequired - pct) * 1.8);
      } else if (pct < minRequired + 5) {
        score += 22 + (minRequired + 5 - pct) * 2.2;
      } else {
        score += Math.max(6, 20 - (pct - (minRequired + 5)) * 0.5);
      }
    }

    if (streak >= 3) score += 12;
    else if (streak === 2) score += 7;
    else if (streak === 1) score += 3;

    if (days !== null) {
      score += Math.min(14, Math.round(days * 0.9));
    }

    if (grade !== null) {
      if (grade < 4.0) score += 11;
      else if (grade < 4.5) score += 5;
    }

    if (paedis) score -= 10;
    return clampRisk(score);
  };

  const baselineRisk = hasSufficientSignals
    ? scoreFromSignals(
        basePct,
        consecutiveAbsences,
        inactivityDays,
        averageGrade,
        Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED')
      )
    : null;

  // Proyección hipotética con participación futura simulada e intervenciones institucionales
  const projTotal = baseTotal + extraAttended + extraMissed;
  const projAttended = baseAttended + extraAttended;
  const hasProjectedActivity = extraAttended > 0 || extraMissed > 0;
  const projectedAttendancePct =
    projTotal > 0 ? Math.round((projAttended / projTotal) * 1000) / 10 : basePct;

  const projectedStreak =
    extraMissed > 0
      ? consecutiveAbsences + extraMissed
      : Math.max(0, consecutiveAbsences - extraAttended);

  const projectedInactivity =
    inactivityDays !== null
      ? Math.max(1, inactivityDays - (interventions.contact ? 7 : 0) - extraAttended * 2 + extraMissed * 2)
      : null;

  const activeInterventionCount =
    (interventions.contact ? 1 : 0) +
    (interventions.tutoring ? 1 : 0) +
    (interventions.paedisSupport ? 1 : 0);

  const canComputeProjection = hasSufficientSignals || hasProjectedActivity;
  const isHypotheticalWithoutBaseline = !hasVerifiedAttendance && hasProjectedActivity;

  let projectedRisk = null;
  if (canComputeProjection) {
    let projectedScore = scoreFromSignals(
      projectedAttendancePct,
      projectedStreak,
      projectedInactivity,
      averageGrade,
      Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED')
    );

    if (interventions.contact) projectedScore -= 10;
    if (interventions.tutoring) projectedScore -= 12;
    if (interventions.paedisSupport) projectedScore -= 11;
    if (activeInterventionCount >= 2) projectedScore -= 3;
    projectedRisk = clampRisk(projectedScore);
  }

  const deltaPts = baselineRisk !== null && projectedRisk !== null ? projectedRisk - baselineRisk : null;

  const baselineMeta = !hasSufficientSignals
    ? {
        badge: 'Sin datos suficientes',
        headline: 'Sin sesiones ni señales verificadas',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        dotClass: 'bg-slate-400',
        stroke: '#94A3B8',
      }
    : riskLevel === 'PAEDIS_JUSTIFIED'
      ? {
          badge: 'Con acompañamiento PAEDIS',
          headline: 'Respaldo institucional activo',
          badgeClass: 'bg-purple-50 text-purple-900 border-purple-200',
          dotClass: 'bg-purple-600',
          stroke: '#7C3AED',
        }
      : baselineRisk >= 60 || riskLevel === 'LEVEL_2_CRITICAL'
        ? {
            badge: 'Crítico',
            headline: 'Requiere contacto prioritario',
            badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
            dotClass: 'bg-rose-600',
            stroke: '#DC2626',
          }
        : baselineRisk >= 35 || riskLevel === 'LEVEL_1_PREVENTIVE'
          ? {
              badge: 'Preventivo',
              headline: 'Requiere seguimiento preventivo',
              badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
              dotClass: 'bg-amber-500',
              stroke: '#D97706',
            }
          : {
              badge: 'Bajo',
              headline: 'Participación regular',
              badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
              dotClass: 'bg-emerald-600',
              stroke: '#059669',
            };

  const projectedDiagnostic =
    projectedRisk === null
      ? {
          title: 'Sin datos base para proyectar',
          body: 'Este estudiante aún no registra asistencia, promedio ni inactividad real. Registra clases futuras en el paso 2 para ensayar un escenario hipotético.',
          boxClass: 'bg-slate-50 border-slate-200 text-slate-800',
          iconClass: 'text-slate-600',
        }
      : isHypotheticalWithoutBaseline
        ? {
            title: 'Escenario hipotético sin línea base real',
            body: 'No hay asistencia real previa registrada; el resultado refleja únicamente las clases simuladas en el panel central.',
            boxClass: 'bg-sky-50 border-sky-200 text-sky-950',
            iconClass: 'text-sky-700',
          }
        : projectedRisk >= 60
          ? {
              title: 'El riesgo heurístico sigue siendo alto',
              body: 'En este escenario las acciones seleccionadas aún no son suficientes. Se recomienda contacto prioritario y seguimiento cercano.',
              boxClass: 'bg-rose-50 border-rose-200 text-rose-950',
              iconClass: 'text-rose-700',
            }
          : projectedRisk >= 35
            ? {
                title: 'Riesgo moderado en transición',
                body:
                  projectedAttendancePct !== null && projectedAttendancePct < minRequired
                    ? `Las medidas ayudan, pero la asistencia proyectada (${projectedAttendancePct}%) aún está bajo el ${minRequired}% RI.`
                    : 'Las acciones reducen parte de las señales de riesgo. Conviene sostener la asistencia y confirmar acuerdos.',
                boxClass: 'bg-amber-50 border-amber-200 text-amber-950',
                iconClass: 'text-amber-700',
              }
            : {
                title: 'El riesgo heurístico disminuye a nivel menor',
                body: 'El escenario fortalece la continuidad académica. Registra el acuerdo y monitorea la asistencia semanal.',
                boxClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
                iconClass: 'text-emerald-700',
              };

  const firstName = String(student?.fullName || student?.nombre || 'el estudiante').trim().split(/\s+/)[0];
  let suggestedNextStep = `Revisar registros de asistencia y actividad de ${firstName} antes de definir intervenciones.`;
  if (projectedRisk !== null && projectedRisk >= 60 && !interventions.contact) {
    suggestedNextStep = `Contactar hoy a ${firstName} para comprender las causas de desconexión y acordar un plan de apoyo.`;
  } else if (projectedRisk !== null && projectedRisk >= 60 && interventions.contact) {
    suggestedNextStep = `Registrar el contacto con ${firstName}, sumar tutoría o apoyo especializado y hacer seguimiento en 48 horas.`;
  } else if (projectedRisk !== null && projectedRisk >= 35) {
    suggestedNextStep = `Formalizar el compromiso de asistencia sobre ${minRequired}% con ${firstName} y revisar su avance esta semana.`;
  } else if (projectedRisk !== null) {
    suggestedNextStep = `Guardar las acciones acordadas con ${firstName} en la Ficha 360 y mantener monitoreo semanal.`;
  }

  return {
    baseTotal,
    baseAttended,
    basePct,
    minRequired,
    consecutiveAbsences,
    inactivityDays,
    averageGrade,
    isPaedisBacked,
    hasVerifiedAttendance,
    hasSufficientSignals,
    isHypotheticalWithoutBaseline,
    baselineRisk,
    projectedRisk,
    deltaPts,
    projectedAttendancePct,
    projAttended,
    projTotal,
    activeInterventionCount,
    baselineMeta,
    projectedDiagnostic,
    suggestedNextStep,
  };
}

function SatDropoutRiskSimulator({
  student,
  course,
  students = [],
  selectedUserId,
  selectedCourseCode,
  onSelectStudent,
  onSelectCourse,
  onRegisterObservation,
  onScheduleFollowup,
  getVoiceProps,
  announce,
}) {
  const [extraAttended, setExtraAttended] = useState(0);
  const [extraMissed, setExtraMissed] = useState(0);
  const [interventions, setInterventions] = useState({
    contact: false,
    tutoring: false,
    paedisSupport: false,
  });

  useEffect(() => {
    setExtraAttended(0);
    setExtraMissed(0);
    setInterventions({ contact: false, tutoring: false, paedisSupport: false });
  }, [selectedUserId, selectedCourseCode]);

  const model = useMemo(
    () =>
      computeDropoutRiskModel({
        student,
        course,
        extraAttended,
        extraMissed,
        interventions,
      }),
    [student, course, extraAttended, extraMissed, interventions]
  );

  const studentName = student?.fullName || student?.nombre || 'Sin estudiante seleccionado';
  const studentCareer = student?.career || 'Carrera sin asignar';
  const studentCourses = student?.courseAttendance || [];
  const hasScenarioChanges =
    extraAttended > 0 ||
    extraMissed > 0 ||
    interventions.contact ||
    interventions.tutoring ||
    interventions.paedisSupport;

  const handleResetScenario = () => {
    setExtraAttended(0);
    setExtraMissed(0);
    setInterventions({ contact: false, tutoring: false, paedisSupport: false });
    announce('Escenario de simulación restablecido.', 'polite');
  };

  const toggleIntervention = (key, label) => {
    setInterventions((prev) => {
      const nextVal = !prev[key];
      announce(`${label} ${nextVal ? 'activada' : 'desactivada'} en simulación.`, 'polite');
      return { ...prev, [key]: nextVal };
    });
  };

  const baseLabel = model.baselineRisk !== null ? `${model.baselineRisk}/100` : 'S/D';
  const projLabel = model.projectedRisk !== null ? `${model.projectedRisk}/100` : 'S/D';
  const deltaLabel =
    model.deltaPts === null
      ? 'sin variación comparable'
      : model.deltaPts > 0
        ? `+${model.deltaPts} pts`
        : `${model.deltaPts} pts`;

  const scenarioSummaryNote = [
    `[ESCENARIO SIMULADO ORIENTATIVO] Seguimiento SAT (${course?.courseCode || 'SAT'}):`,
    `Índice heurístico base ${baseLabel} -> Proyectado simulado ${projLabel} (${deltaLabel}).`,
    `Participación simulada: +${extraAttended} asistencias, +${extraMissed} faltas.`,
    `Intervenciones: ${
      [
        interventions.contact && 'Contacto y entrevista',
        interventions.tutoring && 'Tutoría académica',
        interventions.paedisSupport && 'Apoyo PAEDIS o bienestar',
      ]
        .filter(Boolean)
        .join(', ') || 'Ninguna seleccionada'
    }.`,
  ].join(' ');

  // Geometría del anillo circular SVG
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    model.baselineRisk !== null ? circumference * (1 - model.baselineRisk / 100) : circumference;

  const interventionOptions = [
    {
      key: 'contact',
      title: 'Contacto y entrevista',
      desc: 'El equipo logra conversar con el estudiante.',
      Icon: MessageSquare,
    },
    {
      key: 'tutoring',
      title: 'Tutoría académica',
      desc: 'Se activa apoyo en asignaturas críticas.',
      Icon: BookOpen,
    },
    {
      key: 'paedisSupport',
      title: 'Apoyo PAEDIS o bienestar',
      desc: 'Se deriva a un acompañamiento especializado.',
      Icon: HeartHandshake,
    },
  ];

  return (
    <section
      id="sat-simulator-section"
      aria-labelledby="sat-simulator-title"
      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
    >
      {/* 1. Encabezado superior del simulador */}
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <TrendingUp className="w-3.5 h-3.5 text-[#002B49] shrink-0" aria-hidden="true" />
            <span>Sistema de Alerta Temprana</span>
          </div>
          <h3 id="sat-simulator-title" className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#001B2E]">
            Simulador de acompañamiento y riesgo académico SAT
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            Ensaya escenarios hipotéticos sobre señales reales registradas para planificar acciones de acompañamiento, sin alterar los datos oficiales.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-200 bg-sky-50/80 text-[#002B49] text-[11px] font-bold uppercase tracking-wider shrink-0 self-start">
          <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" aria-hidden="true" />
          <span>Modo simulación</span>
        </span>
      </div>

      {/* 2. Franja de contexto del estudiante */}
      <div className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-7 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-full bg-amber-100 border border-amber-200 text-amber-900 font-bold text-sm flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {getStudentInitials(studentName)}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Estudiante seleccionado
              </span>
              <span className="font-bold text-sm text-[#001B2E] block truncate">{studentName}</span>
              <span className="text-xs text-slate-600 block truncate">{studentCareer}</span>
            </div>
          </div>

          <div className="sm:border-l sm:border-slate-200 sm:pl-6 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Señal principal
            </span>
            <span className="font-bold text-sm text-[#001B2E] block truncate">
              {course?.courseName || 'Asistencia general'}
            </span>
            <span className="text-xs text-slate-600 block truncate">
              {course
                ? `${course.courseCode}${course.section ? `, Sec. ${course.section}` : ''}, ${
                    model.basePct !== null ? `${model.basePct}% asistencia` : 'sin registros'
                  }`
                : 'Sin asignaturas inscritas'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex items-start gap-2 max-w-xs ${
              model.baselineRisk === null
                ? 'bg-slate-100 border-slate-200 text-slate-800'
                : model.baselineRisk >= 60
                  ? 'bg-amber-50/90 border-amber-200 text-amber-950'
                  : 'bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <span className="font-bold block">
                {model.baselineRisk === null
                  ? 'Sin datos suficientes'
                  : model.baselineRisk >= 60
                    ? 'Riesgo alto'
                    : model.baselineRisk >= 35
                      ? 'Alerta preventiva'
                      : 'Señal estable'}
              </span>
              <span className="text-[11px] block">
                {model.consecutiveAbsences} faltas seguidas,{' '}
                {model.inactivityDays !== null
                  ? `${model.inactivityDays} días sin actividad`
                  : 'sin dato de inactividad'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="sat-dropout-student-select" className="sr-only">
              Cambiar estudiante en simulación
            </label>
            <select
              id="sat-dropout-student-select"
              value={selectedUserId || ''}
              onChange={(e) => onSelectStudent && onSelectStudent(e.target.value)}
              {...getVoiceProps('Cambiar estudiante en el simulador de riesgo')}
              className="min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-[#001B2E] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
            >
              <option value="" disabled>
                Cambiar estudiante
              </option>
              {students.map((stu) => (
                <option key={stu.id || stu._id} value={stu.id || stu._id}>
                  {stu.fullName || stu.nombre}
                </option>
              ))}
            </select>

            {studentCourses.length > 1 && (
              <>
                <label htmlFor="sat-dropout-course-select" className="sr-only">
                  Cambiar asignatura del estudiante
                </label>
                <select
                  id="sat-dropout-course-select"
                  value={selectedCourseCode || ''}
                  onChange={(e) => onSelectCourse && onSelectCourse(e.target.value)}
                  {...getVoiceProps('Cambiar asignatura analizada en el simulador')}
                  className="min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer max-w-[200px] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  {studentCourses.map((c) => {
                    const rate = extractCourseAttendanceRate(c);
                    return (
                      <option key={c.courseCode} value={c.courseCode}>
                        {c.courseCode} ({rate !== null ? `${rate}%` : 'Sin datos'})
                      </option>
                    );
                  })}
                </select>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Flujo guiado en 3 columnas (1 -> 2 -> 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* COLUMNA 1: Señales actuales (solo lectura) */}
        <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="space-y-5">
            <div className="flex items-start gap-2.5">
              <span
                className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-[#002B49] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                1
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Datos reales registrados — solo lectura</span>
                </span>
                <h4 className="text-base sm:text-lg font-bold text-[#001B2E] mt-0.5">
                  Índice heurístico actual
                </h4>
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4">
              <div className="relative w-28 h-28 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="10"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={model.baselineMeta.stroke}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300 motion-reduce:transition-none"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-extrabold text-[#001B2E] tabular-nums leading-none">
                    {model.baselineRisk !== null ? model.baselineRisk : 'S/D'}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-1">
                    {model.baselineRisk !== null ? 'pts / 100' : 'sin datos'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${model.baselineMeta.badgeClass}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${model.baselineMeta.dotClass}`} aria-hidden="true" />
                  <span>{model.baselineMeta.badge}</span>
                </span>
                <p className="text-sm font-bold text-[#001B2E] leading-snug">
                  {model.baselineMeta.headline}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Índice descriptivo calculado con señales reales disponibles, sin rellenos sintéticos.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1 min-w-0">
                <span className="text-[11px] font-medium text-slate-500 block">Asistencia</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.basePct !== null ? `${model.basePct}%` : 'Sin datos'}
                </span>
                <span className="text-[11px] text-slate-500 block truncate">
                  {model.baseTotal > 0 ? `${model.baseAttended} de ${model.baseTotal} clases` : 'Sin clases registradas'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1 min-w-0">
                <span className="text-[11px] font-medium text-slate-500 block">Promedio</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.averageGrade !== null ? model.averageGrade.toFixed(1) : 'Sin registro'}
                </span>
                <span className="text-[11px] text-slate-500 block truncate">
                  {model.averageGrade !== null ? 'Rendimiento informado' : 'No informado'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 bg-white space-y-1 min-w-0">
                <span className="text-[11px] font-medium text-slate-500 block">Desconexión</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.inactivityDays !== null ? `${model.inactivityDays} días` : 'Sin registro'}
                </span>
                <span className="text-[11px] text-slate-500 block truncate">
                  {model.inactivityDays !== null ? 'Sin actividad académica' : 'No informado'}
                </span>
              </div>
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2 text-xs text-slate-600">
            <Shield className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-slate-800">Estos registros reales no cambian.</strong> La simulación es hipotética y no modifica antecedentes académicos.
            </span>
          </div>
        </div>

        {/* COLUMNA 2: Prueba una intervención */}
        <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="space-y-4">
            <div className="flex items-start gap-2.5">
              <span
                className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-[#002B49] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                2
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Sliders className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Prueba una intervención</span>
                </span>
                <h4 className="text-base sm:text-lg font-bold text-[#001B2E] mt-0.5">
                  ¿Qué apoyo podría recibir?
                </h4>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <span className="text-xs font-bold text-[#001B2E] block">
                  Participación las próximas semanas
                </span>
                <span className="text-xs text-slate-500 block">
                  Simula si retoma o sigue perdiendo clases durante el acompañamiento.
                </span>
              </div>

              {/* Contador 1: Clases a las que asiste */}
              <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => setExtraAttended((prev) => Math.max(0, prev - 1))}
                  disabled={extraAttended <= 0}
                  aria-label="Disminuir clases a las que asiste"
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0 px-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 min-w-0 truncate">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span className="truncate">Clases a las que asiste</span>
                  </span>
                  <span className="font-mono font-bold text-sm text-[#001B2E] tabular-nums shrink-0">
                    {extraAttended}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExtraAttended((prev) => Math.min(20, prev + 1))}
                  aria-label="Aumentar clases a las que asiste"
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* Contador 2: Clases a las que falta */}
              <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => setExtraMissed((prev) => Math.max(0, prev - 1))}
                  disabled={extraMissed <= 0}
                  aria-label="Disminuir clases a las que falta"
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0 px-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 min-w-0 truncate">
                    <X className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
                    <span className="truncate">Clases a las que falta</span>
                  </span>
                  <span className="font-mono font-bold text-sm text-[#001B2E] tabular-nums shrink-0">
                    {extraMissed}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExtraMissed((prev) => Math.min(20, prev + 1))}
                  aria-label="Aumentar clases a las que falta"
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 3 intervenciones seleccionables */}
            <div className="space-y-2 pt-1">
              {interventionOptions.map(({ key, title, desc, Icon }) => {
                const isActive = interventions[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => toggleIntervention(key, title)}
                    {...getVoiceProps(`${title}. ${desc}`)}
                    className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                      isActive
                        ? 'bg-[#001B2E]/5 border-[#002B49] ring-1 ring-[#002B49]'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#001B2E] text-[#FFB800]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                        aria-hidden="true"
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[#001B2E] block truncate">{title}</span>
                        <span className="text-[11px] text-slate-500 block leading-snug">{desc}</span>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#001B2E] border-[#001B2E] text-white'
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-3 h-3 shrink-0" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetScenario}
            disabled={!hasScenarioChanges}
            {...getVoiceProps('Restablecer escenario de simulación')}
            className="w-full min-h-[38px] py-2 text-xs font-semibold text-slate-600 hover:text-[#001B2E] inline-flex items-center justify-center gap-1.5 rounded-lg cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Restablecer escenario</span>
          </button>
        </div>

        {/* COLUMNA 3: Proyección (no oficial) */}
        <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="space-y-4">
            <div className="flex items-start gap-2.5">
              <span
                className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-[#002B49] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                3
              </span>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                  <span>Escenario hipotético, Simulación</span>
                </span>
                <h4 className="text-base sm:text-lg font-bold text-[#001B2E] mt-0.5">
                  Índice proyectado (simulado)
                </h4>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-4xl font-extrabold text-[#001B2E] tabular-nums leading-none">
                  {model.projectedRisk !== null ? `${model.projectedRisk}` : 'S/D'}
                </span>
                {model.projectedRisk !== null && (
                  <span className="text-sm font-bold text-slate-500">/ 100</span>
                )}
                {model.deltaPts !== null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold tabular-nums border ${
                      model.deltaPts < 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : model.deltaPts > 0
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {model.deltaPts > 0 ? `+${model.deltaPts} pts` : `${model.deltaPts} pts`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Indicador heurístico orientativo de seguimiento (no equivale a probabilidad estadística de deserción)
              </p>
            </div>

            <div className={`p-4 rounded-xl border flex items-start gap-3 ${model.projectedDiagnostic.boxClass}`}>
              <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${model.projectedDiagnostic.iconClass}`} aria-hidden="true" />
              <div className="space-y-1 min-w-0">
                <span className="text-xs sm:text-sm font-bold block">
                  {model.projectedDiagnostic.title}
                </span>
                <p className="text-xs leading-relaxed">
                  {model.projectedDiagnostic.body}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600 font-medium">Participación</span>
                <span className="font-semibold tabular-nums">
                  <span className="text-emerald-700">{extraAttended} asistencias</span>
                  <span className="text-slate-400 mx-1.5">/</span>
                  <span className="text-rose-700">{extraMissed} faltas</span>
                  {model.projectedAttendancePct !== null && (
                    <span className="text-slate-500 font-mono ml-1.5">({model.projectedAttendancePct}%)</span>
                  )}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-600 font-medium">Intervenciones activas</span>
                <span className="font-bold text-[#001B2E] tabular-nums">
                  {model.activeInterventionCount} de 3
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-slate-700">Es una estimación orientativa.</strong> No determina por sí sola una decisión sobre el estudiante.
            </span>
          </div>
        </div>
      </div>

      {/* 4. Barra inferior de acción sugerida y conexión operativa */}
      <div className="px-5 sm:px-6 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-[#001B2E] block">Siguiente paso sugerido</span>
            <p className="text-xs text-slate-600 leading-relaxed">{model.suggestedNextStep}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            disabled={!student}
            onClick={() =>
              onRegisterObservation &&
              onRegisterObservation(student, {
                status: 'IN_PROGRESS',
                slaDays: '2',
                notes: scenarioSummaryNote,
              })
            }
            {...getVoiceProps('Registrar observación en la Ficha 360 del estudiante')}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl bg-white border-slate-300 text-[#001B2E] hover:bg-slate-50"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Registrar observación</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!student}
              onClick={() =>
                onScheduleFollowup &&
                onScheduleFollowup(student, {
                  status: model.activeInterventionCount >= 2 ? 'AGREEMENT' : 'IN_PROGRESS',
                  slaDays: model.projectedRisk !== null && model.projectedRisk >= 60 ? '1' : '2',
                  notes: `${model.suggestedNextStep} ${scenarioSummaryNote}`,
                })
              }
            {...getVoiceProps('Agendar seguimiento en la Ficha 360 del estudiante')}
            className="min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl bg-[#001B2E] hover:bg-[#002B49] text-white"
          >
            <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Agendar seguimiento</span>
          </Button>
        </div>
      </div>
    </section>
  );
}

const FILTER_LEVEL_TABS = [
  { id: 'ALL', label: 'Todos' },
  { id: 'LEVEL_2_CRITICAL', label: 'Crítico' },
  { id: 'LEVEL_1_PREVENTIVE', label: 'Preventivo' },
  { id: 'PAEDIS_JUSTIFIED', label: 'PAEDIS' },
  { id: 'NONE', label: 'Sin riesgo' },
];

export function SatMonitoring({ announce: announceProp, isCoordinator: propCoordinator, isAdmin: propAdmin } = {}) {
  const { announce: contextAnnounce, getVoiceProps } = useAccessibility();
  const announce = announceProp || contextAnnounce;
  const { user } = useAuth();
  const userRole = (user?.role || '').toLowerCase();
  const isCoordinator = propCoordinator ?? (userRole === 'coordinador_paedis');
  const isAdmin = propAdmin ?? (userRole === 'admin' || userRole === 'administrador');

  const [loading, setLoading] = useState(true);
  const [satData, setSatData] = useState({ metrics: {}, students: [] });
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState(null);
  const [selectedStudentForIntervention, setSelectedStudentForIntervention] = useState(null);
  const [statusFeedback, setStatusFeedback] = useState(null);

  const [interventionForm, setInterventionForm] = useState({
    assignedTo: 'Coordinación PAEDIS Duoc UC',
    status: 'IN_PROGRESS',
    notes: '',
    slaDays: '2',
  });
  const [simulationTarget, setSimulationTarget] = useState({ userId: '', courseCode: '' });

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const loadSatAlerts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getSatAlerts();
      if (!isMountedRef.current) return;
      if (res?.success) {
        const loadedStudents = res.students || [];
        setSatData({ metrics: res.metrics || {}, students: loadedStudents });
        const priorityRank = { LEVEL_2_CRITICAL: 1, LEVEL_1_PREVENTIVE: 2, PAEDIS_JUSTIFIED: 3, NONE: 4 };
        const prioritized = [...loadedStudents]
          .filter((s) => s.courseAttendance && s.courseAttendance.length > 0)
          .sort((a, b) => (priorityRank[a.satEvaluation?.riskLevel] || 5) - (priorityRank[b.satEvaluation?.riskLevel] || 5));
        const defaultStu = prioritized[0] || loadedStudents[0];
        if (defaultStu) {
          const defaultCourse = resolvePrimaryAlertCourse(defaultStu) || defaultStu.courseAttendance?.[0];
          setSimulationTarget((prev) =>
            prev.userId
              ? prev
              : {
                  userId: defaultStu.id || defaultStu._id,
                  courseCode: defaultCourse?.courseCode || '',
                }
          );
        }
      }
    } catch (err) {
      console.error('[EarlyWarningSAT] Error al cargar alertas SAT:', err);
      if (isMountedRef.current) setStatusFeedback({ type: 'error', text: 'No fue posible cargar las alertas del SAT. Intente nuevamente.' });
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSatAlerts().catch((err) => {
      console.error('[EarlyWarningSAT] Fallo al inicializar alertas SAT:', err);
    });
  }, [loadSatAlerts]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const hasDigitQuery = /\d/.test(searchQuery);
    const riskRank = { LEVEL_2_CRITICAL: 1, LEVEL_1_PREVENTIVE: 2, PAEDIS_JUSTIFIED: 3, NONE: 4 };
    const list = (satData.students || []).filter((s) => {
      const sat = s.satEvaluation || {};
      const matchesLevel = filterLevel === 'ALL' || sat.riskLevel === filterLevel;
      const name = (s.fullName || s.nombre || '').toLowerCase();
      const email = (s.email || '').toLowerCase();
      const courses = sat.coursesDetails || s.courseAttendance || [];
      const matchesCourse = courses.some(
        (c) =>
          (c.courseCode || '').toLowerCase().includes(q) ||
          (c.courseName || '').toLowerCase().includes(q)
      );
      const matchesSearch =
        !q ||
        name.includes(q) ||
        email.includes(q) ||
        matchesCourse ||
        (hasDigitQuery && matchesRutQuery(s.rut, searchQuery));
      return matchesLevel && matchesSearch;
    });
    return list.sort((a, b) => {
      const rA = riskRank[a.satEvaluation?.riskLevel] || 5;
      const rB = riskRank[b.satEvaluation?.riskLevel] || 5;
      if (rA !== rB) return rA - rB;
      const getMinAttendance = (student) => {
        const courses = Array.isArray(student.courseAttendance) ? student.courseAttendance : [];
        const verifiedRates = courses
          .map((c) => extractCourseAttendanceRate(c))
          .filter((rate) => rate !== null);
        if (verifiedRates.length === 0) return Infinity;
        return Math.min(...verifiedRates);
      };
      const minA = getMinAttendance(a);
      const minB = getMinAttendance(b);
      if (minA !== minB) return minA - minB;
      const nameA = (a.fullName || a.nombre || a.email || '').trim();
      const nameB = (b.fullName || b.nombre || b.email || '').trim();
      return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
    });
  }, [satData.students, filterLevel, searchQuery]);

  const currentSimStudent = useMemo(() => {
    if (!simulationTarget.userId) return null;
    return (satData.students || []).find((s) => String(s.id || s._id) === String(simulationTarget.userId));
  }, [satData.students, simulationTarget.userId]);

  const selectedSimCourse = useMemo(() => {
    const courses = currentSimStudent?.courseAttendance || [];
    if (!courses.length) return null;
    return (
      courses.find((c) => c.courseCode === simulationTarget.courseCode) ||
      resolvePrimaryAlertCourse(currentSimStudent) ||
      courses[0] ||
      null
    );
  }, [currentSimStudent, simulationTarget.courseCode]);

  const handleOpenInterventionModal = (student, prefill = null) => {
    if (!student) return;
    setSelectedStudentForIntervention(student);
    const existing = student.satIntervention || {};
    const existingNotes = existing.notes ? `${existing.notes}\n` : '';
    setInterventionForm({
      assignedTo: existing.assignedTo || 'Coordinación PAEDIS Duoc UC',
      status: prefill?.status || existing.status || 'IN_PROGRESS',
      notes: prefill?.notes ? `${existingNotes}${prefill.notes}`.trim() : existing.notes || '',
      slaDays: prefill?.slaDays || '2',
    });
  };

  const handleSaveIntervention = useCallback(async (e) => {
    e.preventDefault();
    if (!selectedStudentForIntervention) return;
    try {
      const days = Number.parseInt(interventionForm.slaDays || 2, 10);
      const slaDeadline = new Date(Date.now() + days * 24 * 3600 * 1000);
      const res = await api.saveSatIntervention(selectedStudentForIntervention.id || selectedStudentForIntervention._id, {
        assignedTo: interventionForm.assignedTo,
        status: interventionForm.status,
        notes: interventionForm.notes,
        slaDeadline,
      });
      if (!isMountedRef.current) return;
      if (res?.success) {
        setStatusFeedback({
          type: 'success',
          text: 'Ficha 360 registrada para ' + (selectedStudentForIntervention.fullName || 'el estudiante') + '. Estado: ' + getSatLifecycleMeta(interventionForm.status).label + '.',
        });
        announce('Intervención guardada exitosamente.', 'polite');
        setSelectedStudentForIntervention(null);
        await loadSatAlerts();
      } else {
        setStatusFeedback({ type: 'error', text: res?.message || 'Error al guardar la intervención.' });
      }
    } catch (err) {
      console.error('[EarlyWarningSAT] Error guardando intervención:', err);
      if (isMountedRef.current) setStatusFeedback({ type: 'error', text: 'Error de comunicación al actualizar la Ficha 360.' });
    }
  }, [selectedStudentForIntervention, interventionForm, announce, loadSatAlerts]);

  const filterCounts = useMemo(() => {
    const counts = {
      ALL: (satData.students || []).length,
      LEVEL_2_CRITICAL: 0,
      LEVEL_1_PREVENTIVE: 0,
      PAEDIS_JUSTIFIED: 0,
      NONE: 0,
    };
    (satData.students || []).forEach((s) => {
      const level = s.satEvaluation?.riskLevel || 'NONE';
      if (Object.hasOwn(counts, level)) {
        counts[level]++;
      }
    });
    return counts;
  }, [satData.students]);

  const kpiCards = [
    {
      id: 'kpi-critical',
      label: 'Atención inmediata',
      value: satData.metrics?.criticalCount ?? 0,
      accentBorder: 'border-l-rose-600',
      iconBox: 'bg-rose-50 text-rose-700',
      Icon: AlertTriangle,
      subtitle: 'Estudiantes críticos (<70% o 3 faltas)',
    },
    {
      id: 'kpi-preventive',
      label: 'Alerta preventiva',
      value: satData.metrics?.preventiveCount ?? 0,
      accentBorder: 'border-l-amber-500',
      iconBox: 'bg-amber-50 text-amber-700',
      Icon: Clock,
      subtitle: 'Entre 70% y 74,9% por revisar',
    },
    {
      id: 'kpi-justified',
      label: 'Con respaldo PAEDIS',
      value: satData.metrics?.paedisJustifiedCount ?? 0,
      accentBorder: 'border-l-emerald-600',
      iconBox: 'bg-emerald-50 text-emerald-700',
      Icon: CheckCircle2,
      subtitle: 'Licencia o ajuste curricular registrado',
    },
    {
      id: 'kpi-monitored',
      label: 'Estudiantes en seguimiento',
      value: satData.metrics?.totalMonitored ?? 0,
      accentBorder: 'border-l-[#002B49]',
      iconBox: 'bg-slate-100 text-[#002B49]',
      Icon: Users,
      subtitle: 'Con asignaturas inscritas este semestre',
    },
  ];

  const handleLoadCourseIntoSimulator = (student, course) => {
    setSimulationTarget({ userId: student.id || student._id, courseCode: course.courseCode });
    announce('Asignatura ' + course.courseCode + ' cargada en el Simulador SAT', 'polite');
    const simEl = document.getElementById('sat-simulator-title');
    if (simEl) simEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-clip">
      {/* Cabecera de módulo con kicker y botones de acción */}
      <section aria-labelledby="sat-header-title" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className={ADMIN_THEME.pageKicker}>
            Sistema de Alerta Temprana — Sede {DEFAULT_CAMPUS}
          </span>
          <h2 id="sat-header-title" className={ADMIN_THEME.moduleTitle}>
            Seguimiento SAT
          </h2>
          <p className={`${ADMIN_THEME.moduleSubtitle} max-w-3xl`}>
            Prioriza estudiantes en riesgo y registra acciones de acompañamiento. Cada ramo exige al menos <strong>70% de asistencia</strong> para evitar reprobación por inasistencia (RI).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadSatAlerts().catch((err) => {
                console.error('[EarlyWarningSAT] Error actualizando alertas SAT:', err);
              });
            }}
            disabled={loading}
            {...getVoiceProps('Actualizar datos del Sistema de Alerta Temprana')}
            className="min-h-[42px] px-4 py-2 font-semibold text-xs rounded-lg bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            <span>Actualizar</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const simEl = document.getElementById('sat-simulator-title');
              if (simEl) simEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            {...getVoiceProps('Ir al simulador de asistencia SAT')}
            className="min-h-[42px] px-4 py-2 font-bold text-xs rounded-lg bg-[#001B2E] hover:bg-[#002B49] text-white"
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
            <span>Simulador 70%</span>
          </Button>
        </div>
      </section>

      {statusFeedback && (
        <div
          role="status"
          aria-live="polite"
          {...getVoiceProps(statusFeedback.text)}
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold transition-all ${statusFeedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-rose-50 border-rose-200 text-rose-950'}`}
        >
          <div className="flex items-center gap-2.5">
            {statusFeedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
            )}
            <span>{statusFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            {...getVoiceProps('Cerrar notificación')}
            className="text-neutral-500 hover:text-neutral-900 p-2 rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tarjetas KPI con acento lateral de color */}
      <section aria-labelledby="sat-kpis-title" className="space-y-3">
        <h3 id="sat-kpis-title" className="sr-only">Métricas Clave del Sistema de Alerta Temprana</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((kpi) => {
            const KpiIcon = kpi.Icon;
            return (
              <div
                key={kpi.id}
                className={`${ADMIN_THEME.kpiCard} ${kpi.accentBorder}`}
                {...getVoiceProps(kpi.label + ': ' + kpi.value + '. ' + kpi.subtitle)}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${kpi.iconBox}`} aria-hidden="true">
                    <KpiIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className={`${ADMIN_THEME.cardLabel} block`}>{kpi.label}</span>
                    <span className={`${ADMIN_THEME.kpiValue} block mt-0.5`}>{kpi.value}</span>
                  </div>
                </div>
                <span className={`${ADMIN_THEME.metaText} block pt-1 border-t border-slate-100`}>{kpi.subtitle}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tabla ordenada: Casos que requieren atención */}
      <section aria-labelledby="sat-directory-title" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 space-y-4 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 id="sat-directory-title" className={ADMIN_THEME.sectionTitle}>
                Casos que requieren atención
              </h3>
              <p className={ADMIN_THEME.metaText}>
                Ordenados por urgencia y menor asistencia registrada ({filteredStudents.length} mostrados).
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              Actualizado
            </span>
          </div>

          {/* Buscador + Filtros rápidos */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="sat-search-input" className="sr-only">
                Buscar por estudiante, asignatura, código o RUT
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="sat-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por estudiante, asignatura, código o RUT..."
                {...getVoiceProps('Buscar estudiante por nombre, asignatura, código o RUT')}
                className={`w-full pl-10 pr-4 ${ADMIN_THEME.controlInput}`}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap sm:flex-wrap pb-1 lg:pb-0" role="group" aria-label="Filtrar por nivel SAT">
              {FILTER_LEVEL_TABS.map((tab) => {
                const isActive = filterLevel === tab.id;
                const count = filterCounts[tab.id] ?? 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterLevel(tab.id)}
                    aria-pressed={isActive}
                    {...getVoiceProps('Filtrar alertas SAT por ' + tab.label)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                      isActive
                        ? 'bg-[#001B2E] text-white border-[#001B2E]'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id !== 'ALL' && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[11px] font-bold tabular-nums ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500 font-semibold space-y-2">
            <RefreshCw className="w-6 h-6 mx-auto animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span className="block text-sm">Cargando casos SAT...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-slate-600 font-medium text-sm">
            No se encontraron estudiantes en este nivel o filtro de búsqueda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className={ADMIN_THEME.tableHeaderRow}>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Estudiante</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Nivel</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Asignatura en alerta</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Asistencia</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Última gestión</th>
                  <th scope="col" className={`${ADMIN_THEME.tableHeaderCell} text-right`}>Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredStudents.map((student) => {
                  const sat = student.satEvaluation || {};
                  const courses = sat.coursesDetails || student.courseAttendance || [];
                  const primaryCourse = resolvePrimaryAlertCourse(student);
                  const rawPct = primaryCourse ? extractCourseAttendanceRate(primaryCourse) : null;
                  const pct = rawPct === null ? null : Math.round(rawPct * 10) / 10;
                  const minRequired = Number(primaryCourse?.minAttendanceRequired ?? 70);
                  const intervention = student.satIntervention || {};
                  const studentName = student.fullName || student.nombre || 'Estudiante';
                  const studentCampus = student.campus || DEFAULT_CAMPUS;
                  const badgeClass = resolveStudentSatBadgeClass(sat.riskLevel);
                  const trigger = getSatTriggerFactor(student);
                  const lifecycleMeta = getSatLifecycleMeta(intervention.status);
                  const hasManagement = intervention.status && intervention.status !== 'PENDING';
                  const voiceMsg = 'Alerta SAT de ' + studentName + ', ' + student.career + ', ' + studentCampus + '. Estado: ' + (sat.riskLabel || 'Sin riesgo') + '. ' + trigger.description;

                  const barColor =
                    sat.riskLevel === 'PAEDIS_JUSTIFIED'
                      ? 'bg-purple-600'
                      : pct !== null && pct < minRequired
                        ? 'bg-rose-600'
                        : pct !== null && pct < minRequired + 5
                          ? 'bg-amber-500'
                          : 'bg-emerald-600';
                  const pctTextColor =
                    sat.riskLevel === 'PAEDIS_JUSTIFIED'
                      ? 'text-purple-800'
                      : pct !== null && pct < minRequired
                        ? 'text-rose-700'
                        : pct !== null && pct < minRequired + 5
                          ? 'text-amber-700'
                          : 'text-emerald-700';

                  return (
                    <tr
                      key={student.id || student._id}
                      {...getVoiceProps(voiceMsg)}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      {/* ESTUDIANTE */}
                      <td className={ADMIN_THEME.tableCell}>
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div
                            className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#001B2E] font-bold text-xs flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            {getStudentInitials(studentName)}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentForDetail(student)}
                              className="font-bold text-[#001B2E] text-sm hover:underline text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded block truncate"
                              {...getVoiceProps('Ver ficha integral de ' + studentName)}
                            >
                              {studentName}
                            </button>
                            <span className="text-xs text-slate-500 block truncate max-w-[240px]">
                              {student.career || 'Carrera'} — {studentCampus}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* NIVEL */}
                      <td className={ADMIN_THEME.tableCell}>
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${badgeClass}`}>
                            {sat.riskLabel || 'Sin riesgo'}
                          </span>
                          {student.isPaedis && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                              PAEDIS
                            </span>
                          )}
                        </div>
                      </td>

                      {/* ASIGNATURA EN ALERTA */}
                      <td className={ADMIN_THEME.tableCell}>
                        {primaryCourse ? (
                          <div className="space-y-1 min-w-[210px] max-w-[280px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#001B2E] text-sm truncate" title={primaryCourse.courseName}>
                                {primaryCourse.courseName}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-slate-700">{primaryCourse.courseCode}</span>
                              {Number(primaryCourse.consecutiveAbsences || 0) > 0 && (
                                <span>— {primaryCourse.consecutiveAbsences} falta(s) seguida(s)</span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleLoadCourseIntoSimulator(student, primaryCourse)}
                                className="ml-auto text-xs font-semibold text-[#002B49] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1"
                              >
                                Simular
                              </button>
                            </div>
                            {courses.length > 1 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {courses.slice(1, 4).map((c) => {
                                  const rate = extractCourseAttendanceRate(c);
                                  return (
                                    <button
                                      key={c.courseCode}
                                      type="button"
                                      onClick={() => handleLoadCourseIntoSimulator(student, c)}
                                      title={`Simular ${c.courseCode} (${rate !== null ? `${rate}%` : 'Sin datos'})`}
                                      className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                                    >
                                      {c.courseCode}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">{trigger.description}</span>
                        )}
                      </td>

                      {/* ASISTENCIA + referencia mín. 70% */}
                      <td className={ADMIN_THEME.tableCell}>
                        {pct !== null ? (
                          <div className="w-36 space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className={`text-sm font-extrabold tabular-nums ${pctTextColor}`}>
                                {pct}%
                              </span>
                              <span className="text-[11px] text-slate-500 font-medium">
                                mín. {minRequired}%
                              </span>
                            </div>
                            <div className="relative w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-800/70"
                                style={{ left: `${minRequired}%` }}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Sin registros, mín. {minRequired}%</span>
                        )}
                      </td>

                      {/* ÚLTIMA GESTIÓN */}
                      <td className={ADMIN_THEME.tableCell}>
                        <button
                          type="button"
                          onClick={() => handleOpenInterventionModal(student)}
                          {...getVoiceProps('Registrar o editar gestión SAT de ' + studentName)}
                          className={`text-left text-xs font-semibold cursor-pointer hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1 ${
                            hasManagement ? 'text-slate-700' : 'text-rose-700'
                          }`}
                        >
                          {hasManagement ? lifecycleMeta.label : 'Sin gestión registrada'}
                        </button>
                      </td>

                      {/* ACCIÓN: Ver ficha > */}
                      <td className={`${ADMIN_THEME.tableCell} text-right`}>
                        <button
                          type="button"
                          onClick={() => setSelectedStudentForDetail(student)}
                          {...getVoiceProps('Ver ficha integral de ' + studentName)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#001B2E] font-semibold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                        >
                          <span>Ver ficha</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Simulador de acompañamiento y riesgo académico SAT (3 columnas) */}
      <SatDropoutRiskSimulator
        student={currentSimStudent}
        course={selectedSimCourse}
        students={satData.students || []}
        selectedUserId={simulationTarget.userId}
        selectedCourseCode={simulationTarget.courseCode}
        onSelectStudent={(userId) => {
          const stu = (satData.students || []).find((s) => String(s.id || s._id) === String(userId));
          const primaryCourse = stu ? resolvePrimaryAlertCourse(stu) || stu.courseAttendance?.[0] : null;
          setSimulationTarget({ userId, courseCode: primaryCourse?.courseCode || '' });
        }}
        onSelectCourse={(courseCode) => {
          setSimulationTarget((prev) => ({ ...prev, courseCode }));
        }}
        onRegisterObservation={handleOpenInterventionModal}
        onScheduleFollowup={handleOpenInterventionModal}
        getVoiceProps={getVoiceProps}
        announce={announce}
      />

      {/* Modal Ficha 360 de Intervención */}
      <Modal
        isOpen={Boolean(selectedStudentForIntervention)}
        onClose={() => setSelectedStudentForIntervention(null)}
        title={
          selectedStudentForIntervention
            ? `Ficha 360 de Intervención: ${selectedStudentForIntervention.fullName || selectedStudentForIntervention.nombre}`
            : 'Ficha 360 de Intervención'
        }
        size="lg"
      >
        {selectedStudentForIntervention && (
          <form onSubmit={handleSaveIntervention} className="space-y-4 text-xs sm:text-sm">
            <p className="text-xs text-neutral-500">
              {selectedStudentForIntervention.email} — {selectedStudentForIntervention.career}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="sat-int-status" className="text-xs font-bold text-neutral-700">
                  Etapa del Ciclo Cerrado SAT
                </label>
                <select
                  id="sat-int-status"
                  value={interventionForm.status}
                  onChange={(e) => setInterventionForm((prev) => ({ ...prev, status: e.target.value }))}
                  className="w-full min-h-[42px] px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl font-semibold text-neutral-900"
                >
                  {SAT_LIFECYCLE_STATES.map((s) => (
                    <option key={s.id} value={s.id}>
                      Etapa {s.stepNumber}: {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="sat-int-sla" className="text-xs font-bold text-neutral-700">
                  Plazo SLA (días)
                </label>
                <select
                  id="sat-int-sla"
                  value={interventionForm.slaDays}
                  onChange={(e) => setInterventionForm((prev) => ({ ...prev, slaDays: e.target.value }))}
                  className="w-full min-h-[42px] px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl font-semibold text-neutral-900"
                >
                  <option value="1">1 día (Urgente)</option>
                  <option value="2">2 días (Estándar SAT)</option>
                  <option value="5">5 días (Seguimiento)</option>
                </select>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="sat-int-assigned" className="text-xs font-bold text-neutral-700">
                  Responsable de Gestión
                </label>
                <input
                  id="sat-int-assigned"
                  type="text"
                  value={interventionForm.assignedTo}
                  onChange={(e) => setInterventionForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                  className="w-full min-h-[42px] px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl font-semibold text-neutral-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sat-int-notes" className="text-xs font-bold text-neutral-700">
                Bitácora de Acuerdos y Derivación
              </label>
              <textarea
                id="sat-int-notes"
                rows={3}
                value={interventionForm.notes}
                onChange={(e) => setInterventionForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Registra contacto, compromisos académicos o derivación..."
                className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-300 rounded-xl font-medium text-neutral-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
              <Button variant="secondary" size="sm" onClick={() => setSelectedStudentForIntervention(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm">
                <FileSignature className="w-4 h-4" aria-hidden="true" />
                <span>Guardar Ficha 360</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Ficha Integral Unificada */}
      {selectedStudentForDetail && (
        <StudentDetailModal
          isOpen={Boolean(selectedStudentForDetail)}
          onClose={() => setSelectedStudentForDetail(null)}
          student={selectedStudentForDetail}
          isAdmin={isAdmin}
          isCoordinator={isCoordinator}
          getVoiceProps={getVoiceProps}
          announce={announce}
          onOpenIntervention={(stu) => {
            handleOpenInterventionModal(stu);
          }}
        />
      )}
    </div>
  );
}

export default SatMonitoring;