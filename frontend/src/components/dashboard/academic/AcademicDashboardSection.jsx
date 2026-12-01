import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  Calendar,
  CheckSquare,
  FileSpreadsheet,
  Compass,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShieldAlert,
  HelpCircle,
  Info,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useAcademicDashboard, ACADEMIC_STATUS } from '../../../hooks/useAcademicDashboard';
import { AcademicOverview } from './AcademicOverview';
import { AcademicAttendance } from './AcademicAttendance';
import { AcademicGrades } from './AcademicGrades';
import { AcademicSchedule } from './AcademicSchedule';
import { AcademicProgress } from './AcademicProgress';

const SUB_TABS = [
  { id: 'overview', label: 'Resumen', icon: GraduationCap },
  { id: 'attendance', label: 'Asistencias', icon: CheckSquare },
  { id: 'grades', label: 'Calificaciones', icon: FileSpreadsheet },
  { id: 'schedule', label: 'Horario', icon: Calendar },
  { id: 'progress', label: 'Progreso Malla', icon: Compass },
];

const REFERENCE_COURSES = [
  {
    courseCode: 'DSY2131',
    courseName: 'Desarrollo de Software (Referencia)',
    totalSessions: 24,
    attendedSessions: 21,
    attendancePercentage: 87.5,
  },
  {
    courseCode: 'ASY4131',
    courseName: 'Arquitectura de Sistemas (Referencia)',
    totalSessions: 20,
    attendedSessions: 15,
    attendancePercentage: 75,
  },
  {
    courseCode: 'MAT1111',
    courseName: 'Matemática Aplicada (Referencia)',
    totalSessions: 18,
    attendedSessions: 12,
    attendancePercentage: 66.7,
  },
];

const REFERENCE_GRADES = [
  {
    carrera: 'Vista de Consulta Institucional (Referencia)',
    asignaturas: [
      {
        codigo: 'DSY2131',
        nombre: 'Desarrollo de Software (Referencia)',
        periodo: '2026-1',
        promedio: 5.8,
        notaPresentacion: 5.8,
        parciales: [
          { nombre: 'Evaluación 1', nota: 5.6, ponderacion: '30%' },
          { nombre: 'Evaluación 2', nota: 6.0, ponderacion: '35%' },
          { nombre: 'Examen Transversal', nota: null, ponderacion: '35%' },
        ],
        examenes: [],
      },
      {
        codigo: 'ASY4131',
        nombre: 'Arquitectura de Sistemas (Referencia)',
        periodo: '2026-1',
        promedio: 5.1,
        notaPresentacion: 5.1,
        parciales: [
          { nombre: 'Taller Práctico 1', nota: 5.2, ponderacion: '40%' },
          { nombre: 'Evaluación 2', nota: 5.0, ponderacion: '60%' },
        ],
        examenes: [],
      },
    ],
  },
];

const REFERENCE_SCHEDULE = [
  {
    carrera: 'Vista de Consulta Institucional (Referencia)',
    dias: [
      {
        dia: 1,
        ramos: [
          {
            codigo: 'DSY2131',
            nombre: 'Desarrollo de Software',
            seccion: '001D',
            horaInicio: '08:31',
            horaFin: '09:50',
            sala: 'AL-304',
            sede: 'Sede Alameda',
            docente: 'Equipo Docente Duoc UC',
          },
        ],
      },
      {
        dia: 3,
        ramos: [
          {
            codigo: 'ASY4131',
            nombre: 'Arquitectura de Sistemas',
            seccion: '003D',
            horaInicio: '10:01',
            horaFin: '11:20',
            sala: 'AL-402',
            sede: 'Sede Alameda',
            docente: 'Equipo Docente Duoc UC',
          },
        ],
      },
      {
        dia: 5,
        ramos: [
          {
            codigo: 'MAT1111',
            nombre: 'Matemática Aplicada',
            seccion: '002D',
            horaInicio: '11:31',
            horaFin: '12:50',
            sala: 'AL-210',
            sede: 'Sede Alameda',
            docente: 'Equipo Docente Duoc UC',
          },
        ],
      },
    ],
  },
];

const REFERENCE_PROGRESS = {
  carrera: 'Vista de Consulta Institucional (Referencia)',
  codigoCarrera: 'NEXO-REF',
  creditosTotales: 240,
  avanceCreditos: {
    aprobados: 96,
    inscritos: 24,
    pendientes: 120,
    porcentaje: '40%',
  },
  asignaturas: {
    total: 38,
    aprobadas: 15,
    reprobadas: 0,
    inscritas: 3,
  },
  avanceEsperado: { alDia: true },
};

/**
 * AcademicDashboardSection (Bloque B)
 * Contenedor principal de la información académica oficial proveniente de Experiencia Vivo Duoc UC.
 *
 * Cumplimiento WCAG 2.2 AA:
 * - Sistema de pestañas con role="tablist", role="tab", aria-selected, aria-controls
 * - Alertas y estados con role="status" / role="alert" y aria-live
 * - Tamaños táctiles mínimos de 44x44px
 * - Banners informativos para todos los estados (completo, parcial, no configurado, no autorizado, no disponible, simulado)
 */
export const AcademicDashboardSection = ({
  onNavigateToSat = null,
  onNavigateToManual = null,
  onNavigateToHelpCenter = null,
  dashboardOverride = null,
  initialTab = 'overview',
}) => {
  const [activeSubTab, setActiveSubTab] = useState(initialTab);

  const auth = useAuth() || {};
  const currentUser = auth.user || null;

  // Si se provee un override (para testing o inyección directa), usarlo; de lo contrario invocar hook
  const hookResult = useAcademicDashboard({
    autoFetch: !dashboardOverride,
    initialData: dashboardOverride,
  });

  const {
    loading,
    status,
    source,
    isSimulated,
    data,
    meta,
    error,
    reload,
  } = dashboardOverride ? { ...hookResult, ...dashboardOverride, loading: false } : hookResult;

  // Fallback informativo desde el perfil local cuando no hay conexión en vivo con Vivo Duoc
  const localFallback = useMemo(() => {
    if (data || !currentUser) return null;
    const role = String(currentUser.role || '').toLowerCase();
    const isAdminAccount = role === 'admin' || role === 'administrador' || role === 'coordinador_paedis';
    const campusLabel = currentUser.campus || currentUser.sede || 'Sede Alameda';
    const rawCourses = Array.isArray(currentUser.enrolledCourses) ? currentUser.enrolledCourses : [];
    const hasPersonalCourses = rawCourses.length > 0;
    const isReferencePreview = isAdminAccount || !hasPersonalCourses;

    return {
      isAdminAccount,
      isReferencePreview,
      matricula: {
        carrera: currentUser.career || currentUser.carrera || (isAdminAccount ? 'Gestión Institucional Nexo360' : 'Carrera en consulta'),
        codigoCarrera: currentUser.careerCode || currentUser.codigoCarrera || (isAdminAccount ? 'NEXO-AL' : undefined),
        sede: campusLabel,
        periodo: '2026-1',
        estado: currentUser.academicStatus || (isAdminAccount ? 'Cuenta Administrativa' : 'Registro local Nexo360'),
        codAlumno: currentUser.studentId || currentUser.codAlumno || (isAdminAccount ? 'Perfil Institucional' : undefined),
        rut: currentUser.rut || undefined,
      },
      perfilAcademico: {
        ...REFERENCE_PROGRESS,
        carrera: currentUser.career || currentUser.carrera || (isAdminAccount ? 'Gestión Institucional Nexo360' : REFERENCE_PROGRESS.carrera),
        codigoCarrera: currentUser.careerCode || currentUser.codigoCarrera || REFERENCE_PROGRESS.codigoCarrera,
      },
      infoPersona: {
        nombreCompleto: currentUser.fullName || currentUser.nombre || null,
        rut: currentUser.rut || undefined,
      },
      asistencias: hasPersonalCourses
        ? rawCourses.map((c) => ({
            courseCode: c.courseCode || c.codigo || '—',
            courseName: c.courseName || c.nombre || 'Asignatura inscrita',
            totalSessions: c.totalSessions ?? null,
            attendedSessions: c.attendedSessions ?? null,
            attendancePercentage: c.attendancePercentage ?? null,
          }))
        : REFERENCE_COURSES,
      notas: REFERENCE_GRADES,
      horario: REFERENCE_SCHEDULE,
    };
  }, [data, currentUser]);

  const effectiveMatricula = data?.matricula || localFallback?.matricula || null;
  const effectivePerfilAcademico = data?.perfilAcademico || localFallback?.perfilAcademico || null;
  const effectiveInfoPersona = data?.infoPersona || localFallback?.infoPersona || null;
  const effectiveAsistencias = data?.asistencias || localFallback?.asistencias || [];
  const effectiveNotas = data?.notas || localFallback?.notas || [];
  const effectiveHorario = data?.horario || localFallback?.horario || [];

  const formatDate = (isoStr) => {
    if (!isoStr) return 'Reciente';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('es-CL', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return isoStr;
    }
  };

  const statusHeadline = isSimulated ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFB800]">
      <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Modo Simulación / Demo</span>
    </span>
  ) : !isSimulated && (status === 'complete' || status === 'partial') && source === 'vivo_duoc' ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Conexión Institucional Oficial</span>
    </span>
  ) : status === 'not_configured' ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
      <AlertCircle className="w-3.5 h-3.5 text-[#FFB800] shrink-0" aria-hidden="true" />
      <span>
        {localFallback ? 'Integración No Habilitada — Vista de consulta Nexo360' : 'Integración No Habilitada'}
      </span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{localFallback ? 'Vista de consulta institucional Nexo360' : 'Sin Conexión Académica'}</span>
    </span>
  );

  return (
    <section
      role="region"
      aria-label="Panel de Información Académica Oficial Vivo Duoc"
      className="space-y-6"
    >
      {/* 1. Banda Hero Estandarizada con Degradado Metalizado Duoc */}
      <div className="duoc-banner-metallic relative -mx-4 sm:-mx-6 lg:-mx-10 min-h-[248px] md:min-h-[232px] flex flex-col justify-between px-5 py-6 sm:px-6 lg:px-8 lg:py-7 text-white overflow-hidden">
        <div className="nexo-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

        <div className="nexo-fluid-container relative z-10 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-3xl min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="inline-block w-6 h-0.5 bg-[#FFB800] shrink-0" aria-hidden="true" />
                <span className="font-semibold text-slate-200">
                  Vivo Duoc UC
                </span>
                <span className="text-slate-400" aria-hidden="true">/</span>
                {statusHeadline}
                {meta?.cached && (
                  <span className="font-mono text-[11px] text-slate-300 border border-white/15 bg-white/10 px-2 py-0.5 rounded-md">
                    Caché
                  </span>
                )}
              </div>

              <h2 className="nexo-fluid-banner-title font-extrabold tracking-tight text-white leading-tight">
                Panel Académico Integrado
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
                Consulta tu matrícula, asistencias oficiales, calificaciones parciales y horario semanal directamente desde los sistemas de Duoc UC.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="text-left md:text-right text-xs text-slate-300 hidden xl:block mr-2">
                <span className="block font-medium text-white">
                  Origen:{' '}
                  {source === 'vivo_duoc'
                    ? 'API Oficial Duoc'
                    : source === 'mock_demo'
                    ? 'Simulador Institucional'
                    : localFallback
                    ? 'Vista de consulta Nexo360'
                    : 'Sin conexión'}
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  Sincronizado: {formatDate(meta?.generatedAt)}
                </span>
              </div>

              <button
                type="button"
                onClick={reload}
                disabled={loading}
                className="inline-flex items-center justify-center p-2.5 min-h-[44px] min-w-[44px] rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/15 transition-colors motion-reduce:transition-none disabled:opacity-50 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                aria-label="Actualizar información académica"
                title="Actualizar información"
              >
                <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin text-[#FFB800]' : ''}`} aria-hidden="true" />
              </button>

              {typeof onNavigateToManual === 'function' && (
                <button
                  type="button"
                  onClick={onNavigateToManual}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl text-xs font-bold bg-[#FFB800] hover:bg-[#E6A500] text-[#001B2E] transition-colors motion-reduce:transition-none cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                  aria-label="Ver manual y guía de servicios de Experiencia Vivo Duoc"
                >
                  <HelpCircle className="w-4 h-4 text-[#001B2E] shrink-0" aria-hidden="true" />
                  <span>Guía de Servicios</span>
                </button>
              )}

              {typeof onNavigateToHelpCenter === 'function' && (
                <button
                  type="button"
                  onClick={onNavigateToHelpCenter}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/20 transition-colors motion-reduce:transition-none cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#FFB800]"
                  aria-label="Ir al Centro de Ayuda institucional"
                  title="Centro de Ayuda"
                >
                  <HelpCircle className="w-4 h-4 text-[#FFB800] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Centro de Ayuda</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Banner de estado contextual según respuesta del backend */}
          {(!loading && isSimulated) && (
            <div
              role="alert"
              className="p-3.5 bg-amber-500/15 border border-[#FFB800]/40 rounded-xl flex items-start gap-3 text-xs sm:text-sm text-amber-100"
            >
              <AlertTriangle className="w-4 h-4 text-[#FFB800] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong className="font-bold text-white">Modo de Demostración / Simulación Activo:</strong> Los datos visualizados en este panel corresponden a un entorno de pruebas y no representan registros oficiales de Vivo Duoc UC.
              </div>
            </div>
          )}

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="p-3.5 bg-white/10 border border-white/15 rounded-xl flex items-center gap-3 text-xs sm:text-sm text-slate-100"
            >
              <RefreshCw className="w-4 h-4 animate-spin text-[#FFB800] shrink-0" aria-hidden="true" />
              <span>Sincronizando información académica con Experiencia Vivo Duoc...</span>
            </div>
          )}

          {!loading && status === ACADEMIC_STATUS.PARTIAL && (
            <div
              role="alert"
              className="p-3.5 bg-amber-500/15 border border-[#FFB800]/40 rounded-xl flex items-start gap-3 text-xs sm:text-sm text-amber-100"
            >
              <AlertTriangle className="w-4 h-4 text-[#FFB800] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong className="font-bold text-white">Información parcial disponible:</strong> Algunas secciones presentaron intermitencia temporal en el servidor institucional. Las secciones disponibles se muestran a continuación.
              </div>
            </div>
          )}

          {!loading && status === ACADEMIC_STATUS.NOT_CONFIGURED && (
            <div
              role="status"
              className="p-4 bg-white/10 border border-white/15 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-slate-100"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#FFB800] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="font-bold text-white">
                    {localFallback?.isAdminAccount
                      ? 'Vista informativa para cuenta institucional:'
                      : 'Modo local activo:'}
                  </strong>{' '}
                  {localFallback?.isAdminAccount
                    ? 'Tu sesión corresponde a un perfil de administración o coordinación sin matrícula académica personal en Vivo Duoc. Se muestra la ficha institucional local y puedes consultar el manual interactivo del portal.'
                    : 'La conexión en vivo con Experiencia Vivo Duoc no está habilitada en este entorno local. Se muestran los datos guardados de tu perfil en Nexo360.'}
                </div>
              </div>
              {typeof onNavigateToManual === 'function' && (
                <button
                  type="button"
                  onClick={onNavigateToManual}
                  className="min-h-[38px] px-3.5 py-1.5 bg-[#FFB800] hover:bg-[#E6A500] text-[#001B2E] font-bold text-xs rounded-lg shrink-0 cursor-pointer transition-colors"
                >
                  Abrir Manual Vivo Duoc
                </button>
              )}
            </div>
          )}

          {!loading && status === ACADEMIC_STATUS.UNAUTHORIZED && (
            <div
              role="alert"
              className="p-4 bg-rose-500/20 border border-rose-300/40 rounded-xl flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-100"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="font-bold block text-sm text-white">Sesión de Vivo Duoc expirada</strong>
                  <span>Tu token institucional ha caducado. Vuelve a iniciar sesión para renovar tus credenciales seguras.</span>
                </div>
              </div>

              <button
                type="button"
                onClick={reload}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition-colors"
              >
                Reconectar
              </button>
            </div>
          )}

          {!loading && status === ACADEMIC_STATUS.UNAVAILABLE && (
            <div
              role="alert"
              className="p-4 bg-rose-500/20 border border-rose-300/40 rounded-xl flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-100"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="font-bold block text-sm text-white">Servicio no disponible temporalmente</strong>
                  <span>
                    {localFallback
                      ? 'No se pudo contactar a Experiencia Vivo Duoc en este momento; se muestra tu información local disponible en Nexo360.'
                      : error || 'No se pudo contactar al servidor de Experiencia Vivo Duoc. Por favor intenta más tarde.'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={reload}
                className="px-3 py-1.5 bg-white text-[#001B2E] hover:bg-slate-100 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition-colors"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. Barra de Navegación por Pestañas Plana con Indicador Inferior (WCAG 2.2 AA Tablist) */}
      <div className="border-b border-slate-200">
        <div
          role="tablist"
          aria-label="Pestañas de información académica"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeSubTab === tab.id;

            return (
              <button
                key={tab.id}
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveSubTab(tab.id)}
                className={`min-h-[44px] min-w-[44px] px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 -mb-px flex items-center gap-2 whitespace-nowrap transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB800] ${
                  isSelected
                    ? 'border-[#002B49] text-[#001B2E] font-bold'
                    : 'border-transparent text-slate-600 hover:text-[#001B2E] hover:border-slate-300'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#002B49]' : 'text-slate-500'}`} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Aviso explícito cuando se muestra vista de consulta institucional (referencia) */}
      {localFallback?.isReferencePreview && (
        <div
          role="status"
          className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-slate-800"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-[#002B49] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <strong className="font-bold text-[#001B2E]">Vista de consulta institucional (referencia):</strong>{' '}
              esta sesión no cuenta con matrícula personal activa en Vivo Duoc, por lo que puedes recorrer las 5 pestañas con datos referenciales de Sede Alameda.
            </div>
          </div>
          {typeof onNavigateToManual === 'function' && (
            <button
              type="button"
              onClick={onNavigateToManual}
              className="min-h-[38px] px-3.5 py-1.5 bg-[#001B2E] hover:bg-[#002B49] text-white font-semibold text-xs rounded-lg shrink-0 cursor-pointer transition-colors"
            >
              Manual Vivo Duoc
            </button>
          )}
        </div>
      )}

      {/* 4. Paneles de Contenido (WCAG 2.2 AA Tabpanels) */}
      <div className="space-y-6">
        {/* Panel Resumen */}
        <div
          role="tabpanel"
          id="panel-overview"
          aria-labelledby="tab-overview"
          hidden={activeSubTab !== 'overview'}
          className={activeSubTab === 'overview' ? 'animate-fade-in' : 'hidden'}
        >
          <AcademicOverview
            matricula={effectiveMatricula}
            perfilAcademico={effectivePerfilAcademico}
            infoPersona={effectiveInfoPersona}
            isSimulated={isSimulated}
            source={source}
          />
        </div>

        {/* Panel Asistencias */}
        <div
          role="tabpanel"
          id="panel-attendance"
          aria-labelledby="tab-attendance"
          hidden={activeSubTab !== 'attendance'}
          className={activeSubTab === 'attendance' ? 'animate-fade-in' : 'hidden'}
        >
          <AcademicAttendance
            asistencias={effectiveAsistencias}
            onNavigateToSat={onNavigateToSat}
            onNavigateToHelpCenter={onNavigateToHelpCenter}
          />
        </div>

        {/* Panel Calificaciones */}
        <div
          role="tabpanel"
          id="panel-grades"
          aria-labelledby="tab-grades"
          hidden={activeSubTab !== 'grades'}
          className={activeSubTab === 'grades' ? 'animate-fade-in' : 'hidden'}
        >
          <AcademicGrades notas={effectiveNotas} />
        </div>

        {/* Panel Horario */}
        <div
          role="tabpanel"
          id="panel-schedule"
          aria-labelledby="tab-schedule"
          hidden={activeSubTab !== 'schedule'}
          className={activeSubTab === 'schedule' ? 'animate-fade-in' : 'hidden'}
        >
          <AcademicSchedule horario={effectiveHorario} />
        </div>

        {/* Panel Progreso */}
        <div
          role="tabpanel"
          id="panel-progress"
          aria-labelledby="tab-progress"
          hidden={activeSubTab !== 'progress'}
          className={activeSubTab === 'progress' ? 'animate-fade-in' : 'hidden'}
        >
          <AcademicProgress perfilAcademico={effectivePerfilAcademico} />
        </div>
      </div>
    </section>
  );
};
export default AcademicDashboardSection;
