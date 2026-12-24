import React, { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import GlassCard from "../components/GlassCard.jsx";
import Button from "../components/Button.jsx";
import {
  X,
  Clock,
  Edit,
  Save,
  AlertTriangle,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Calendar,
  MapPin,
  Users,
  Search,
  CheckCircle2,
  ChevronsUpDown
} from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { toast } from "react-hot-toast";
import DatePicker from "./DatePicker.jsx";
import ClockPicker from "./ClockPicker.jsx";
import { useSmartPolling } from "../hooks/useSmartPolling.js";
import { useAuth } from "../hooks/useAuth.js";
import { permissions } from "../lib/permissions.js";

/**
 * Computes scheduled check-in / check-out ISO timestamps and duration (minutes)
 * for a given shift (event_day) or fallback event object.
 */
function computeShiftTimestamps(dayObj, event) {
  const evDate = dayObj?.date || event?.date || new Date().toISOString().split("T")[0];
  const startTime = (dayObj?.start_time || event?.time || "10:00").substring(0, 5);
  const endTime = (dayObj?.end_time || event?.end_time || "18:00").substring(0, 5);

  const checkInDate = new Date(`${evDate}T${startTime}`);
  const checkOutDate = new Date(`${evDate}T${endTime}`);

  if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime())) {
    const nowIso = new Date().toISOString();
    return { checkInISO: nowIso, checkOutISO: nowIso, durationMins: 0 };
  }

  if (endTime <= startTime) {
    checkOutDate.setDate(checkOutDate.getDate() + 1);
  }

  const diffMs = checkOutDate - checkInDate;
  const durationMins = Math.max(0, Math.floor(diffMs / 60000));

  return {
    checkInISO: checkInDate.toISOString(),
    checkOutISO: checkOutDate.toISOString(),
    durationMins
  };
}

/**
 * Determines whether an assignment still needs attendance confirmation by admin.
 */
export function isAssignmentConfirmed(assignment, log, attendanceControlEnabled) {
  if (!assignment || assignment.status === "Rechazado") return true;
  if (!attendanceControlEnabled) {
    return (
      assignment.status === "Confirmado" ||
      assignment.status === "Aceptado" ||
      Boolean(log?.is_complete)
    );
  }
  return (
    Boolean(log?.is_complete) &&
    (assignment.status === "Confirmado" || assignment.status === "Aceptado")
  );
}

/**
 * EventDetails – shows full information, shift list, and bulk/individual
 * attendance confirmation for a selected event.
 */
export default function EventDetails({ event, isOpen, onClose }) {
  const { user } = useAuth();
  const rolePermissions = permissions[user?.systemRole] || permissions.viewer;
  const canEditAttendance = Boolean(rolePermissions.canEdit);

  const [eventDays, setEventDays] = React.useState([]);
  const [allAssignments, setAllAssignments] = React.useState([]);
  const [attendanceByAssignment, setAttendanceByAssignment] = React.useState({});
  const [attendanceByDayWorker, setAttendanceByDayWorker] = React.useState({});
  const [isLoadingData, setIsLoadingData] = React.useState(false);

  // Navigation & filtering for multi-shift events
  const [expandedDayIds, setExpandedDayIds] = React.useState({});
  const [shiftFilter, setShiftFilter] = React.useState("all"); // 'all' | 'pending' | 'confirmed'
  const [searchQuery, setSearchQuery] = React.useState("");
  const initializedEventRef = React.useRef(null);

  // Attendance editing (keyed by assignment_id so multi-shift workers edit only 1 shift)
  const [editingAssignmentId, setEditingAssignmentId] = React.useState(null);
  const [editNotes, setEditNotes] = React.useState("");
  const [editCheckInDate, setEditCheckInDate] = React.useState("");
  const [editCheckInTime, setEditCheckInTime] = React.useState("09:00");
  const [editCheckOutDate, setEditCheckOutDate] = React.useState("");
  const [editCheckOutTime, setEditCheckOutTime] = React.useState("18:00");

  // Confirmation & loading indicators
  const [isSavingCorrection, setIsSavingCorrection] = React.useState(false);
  const [confirmingScope, setConfirmingScope] = React.useState(null); // 'all' | dayId | assignmentId
  const [showBulkConfirmPrompt, setShowBulkConfirmPrompt] = React.useState(false);

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return "-";
    return dateStr.split("-").reverse().join("/");
  };

  const formatChileDateTime = (isoString) => {
    if (!isoString) return "";
    const date = new Date(isoString);
    const dateStr = date.toLocaleDateString("es-CL", {
      timeZone: "America/Santiago",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
    const timeStr = date.toLocaleTimeString("es-CL", {
      timeZone: "America/Santiago",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    return `${dateStr} ${timeStr}`;
  };

  const toDatetimeLocalString = (isoString) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    const formatter = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Santiago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    return formatter.format(d).replace(" ", "T");
  };

  const formatDurationMinutes = (mins) => {
    if (!mins) return "0 min";
    const hours = Math.floor(mins / 60);
    const minutes = mins % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  const renderGPSBadge = (status, distance, accuracy, lat, lng) => {
    if (!status || status === "unavailable") {
      return (
        <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-gray-400 border border-white/5 font-extrabold uppercase tracking-wider">
          ⚪ Sin GPS
        </span>
      );
    }

    const formattedDist = distance !== null && distance !== undefined ? `${Math.round(distance)}m` : "?m";
    const formattedAcc = accuracy !== null && accuracy !== undefined ? `±${Math.round(accuracy)}m` : "";
    const tooltip = `Coordenadas: ${lat || "?"}, ${lng || "?"}. Precisión del dispositivo: ${formattedAcc}`;

    if (status === "verified") {
      return (
        <span
          className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-extrabold uppercase tracking-wider cursor-help"
          title={tooltip}
        >
          🟢 Verificada ({formattedDist})
        </span>
      );
    }
    if (status === "approximate") {
      return (
        <span
          className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-extrabold uppercase tracking-wider cursor-help"
          title={tooltip}
        >
          🟡 Aproximada ({formattedDist})
        </span>
      );
    }
    if (status === "out_of_range") {
      return (
        <span
          className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/20 font-extrabold uppercase tracking-wider cursor-help animate-pulse"
          title={tooltip}
        >
          🔴 Fuera de rango ({formattedDist})
        </span>
      );
    }
    return null;
  };

  const getLogForAssignment = (assignment) => {
    if (!assignment) return null;
    if (attendanceByAssignment[assignment.assignment_id]) {
      return attendanceByAssignment[assignment.assignment_id];
    }
    const dayKey = `${assignment.event_day_id || "legacy"}_${assignment.id}`;
    return attendanceByDayWorker[dayKey] || null;
  };

  const fetchEventDetailsData = async ({ silent = false } = {}) => {
    if (!event?.id) return;
    if (!silent) setIsLoadingData(true);

    try {
      const [daysRes, assignsRes, logsRes] = await Promise.all([
        supabase
          .from("event_days")
          .select("*")
          .eq("event_id", event.id)
          .order("date", { ascending: true })
          .order("start_time", { ascending: true }),
        supabase
          .from("event_assignments")
          .select(`
            id,
            staff_id,
            status,
            custom_rate,
            event_day_id,
            profiles:staff_id (name, role, monto_transferencia)
          `)
          .eq("event_id", event.id),
        supabase
          .from("event_attendance_logs")
          .select("*")
          .eq("event_id", event.id)
      ]);

      const daysData = daysRes.data || [];
      const assignsData = (assignsRes.data || []).map((d) => ({
        assignment_id: d.id,
        id: d.staff_id,
        status: d.status,
        custom_rate: d.custom_rate,
        base_rate: d.profiles?.monto_transferencia || null,
        event_day_id: d.event_day_id,
        name: d.profiles?.name || "Desconocido",
        role: d.profiles?.role || ""
      }));

      const byAssign = {};
      const byDayWorker = {};
      (logsRes.data || []).forEach((log) => {
        if (log.assignment_id) {
          byAssign[log.assignment_id] = log;
        }
        const key = `${log.event_day_id || "legacy"}_${log.worker_id}`;
        byDayWorker[key] = log;
      });

      setEventDays(daysData);
      setAllAssignments(assignsData);
      setAttendanceByAssignment(byAssign);
      setAttendanceByDayWorker(byDayWorker);

      // Initialize default expanded shifts once when opening an event
      if (initializedEventRef.current !== event.id && daysData.length > 0) {
        initializedEventRef.current = event.id;
        const initialExpanded = {};
        if (daysData.length <= 3) {
          daysData.forEach((d) => {
            initialExpanded[d.id] = true;
          });
        } else {
          // Expand up to the first 3 shifts with pending confirmations, or first shift if all confirmed
          let expandedCount = 0;
          daysData.forEach((d) => {
            const dayAssigns = assignsData.filter((a) => a.event_day_id === d.id);
            const hasPending = dayAssigns.some((a) => {
              const log = byAssign[a.assignment_id] || byDayWorker[`${d.id}_${a.id}`];
              return !isAssignmentConfirmed(a, log, event.attendance_control_enabled);
            });
            if (hasPending && expandedCount < 3) {
              initialExpanded[d.id] = true;
              expandedCount++;
            }
          });
          if (expandedCount === 0 && daysData[0]) {
            initialExpanded[daysData[0].id] = true;
          }
        }
        setExpandedDayIds(initialExpanded);
      }
    } catch (err) {
      console.error("Error fetching event details:", err);
      if (!silent) toast.error("Error al cargar el detalle del evento.");
    } finally {
      if (!silent) setIsLoadingData(false);
    }
  };

  React.useEffect(() => {
    if (!isOpen) {
      initializedEventRef.current = null;
      setEditingAssignmentId(null);
      setShowBulkConfirmPrompt(false);
      setShiftFilter("all");
      setSearchQuery("");
      return;
    }
    if (!event?.id) return;
    if (initializedEventRef.current !== event.id) {
      setEventDays([]);
      setAllAssignments([]);
      setAttendanceByAssignment({});
      setAttendanceByDayWorker({});
      setExpandedDayIds({});
      setShowBulkConfirmPrompt(false);
      setEditingAssignmentId(null);
      setShiftFilter("all");
      setSearchQuery("");
    }
    fetchEventDetailsData();
  }, [isOpen, event?.id]);

  // Smart Short-Polling while modal is open and no edit form or bulk prompt is active
  useSmartPolling(
    () => {
      fetchEventDetailsData({ silent: true });
    },
    6000,
    isOpen && !!event?.id && !editingAssignmentId && !confirmingScope
  );

  // Derived groupings and statistics across the whole event
  const {
    assignmentsByDay,
    orphanAssignments,
    activeAssignments,
    pendingAssignments,
    confirmedAssignmentsCount,
    daysWithStats
  } = useMemo(() => {
    const dayMap = {};
    const dayIdSet = new Set(eventDays.map((d) => d.id));
    eventDays.forEach((d) => {
      dayMap[d.id] = [];
    });

    const orphans = [];
    allAssignments.forEach((a) => {
      if (a.event_day_id && dayIdSet.has(a.event_day_id)) {
        dayMap[a.event_day_id].push(a);
      } else {
        orphans.push(a);
      }
    });

    const active = allAssignments.filter((a) => a.status !== "Rechazado");
    const pending = active.filter((a) => {
      const log = getLogForAssignment(a);
      return !isAssignmentConfirmed(a, log, event?.attendance_control_enabled);
    });

    const enrichedDays = eventDays.map((day, idx) => {
      const list = dayMap[day.id] || [];
      const dayActive = list.filter((a) => a.status !== "Rechazado");
      const dayPending = dayActive.filter((a) => {
        const log = getLogForAssignment(a);
        return !isAssignmentConfirmed(a, log, event?.attendance_control_enabled);
      });
      const dayConfirmedCount = dayActive.length - dayPending.length;

      return {
        ...day,
        index: idx,
        assignments: list,
        activeCount: dayActive.length,
        pendingAssignments: dayPending,
        pendingCount: dayPending.length,
        confirmedCount: dayConfirmedCount
      };
    });

    return {
      assignmentsByDay: dayMap,
      orphanAssignments: orphans,
      activeAssignments: active,
      pendingAssignments: pending,
      confirmedAssignmentsCount: active.length - pending.length,
      daysWithStats: enrichedDays
    };
  }, [eventDays, allAssignments, attendanceByAssignment, attendanceByDayWorker, event?.attendance_control_enabled]);

  const filteredDays = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return daysWithStats.filter((day) => {
      if (shiftFilter === "pending" && day.pendingCount === 0) return false;
      if (shiftFilter === "confirmed" && (day.activeCount === 0 || day.pendingCount > 0)) return false;

      if (!query) return true;
      const dateStr = formatDateDisplay(day.date).toLowerCase();
      const notesStr = (day.notes || `Jornada ${day.index + 1}`).toLowerCase();
      const timeStr = (day.start_time || "").substring(0, 5);
      const staffMatch = day.assignments.some(
        (a) =>
          (a.name || "").toLowerCase().includes(query) ||
          (a.role || "").toLowerCase().includes(query)
      );
      return (
        dateStr.includes(query) ||
        notesStr.includes(query) ||
        timeStr.includes(query) ||
        staffMatch
      );
    });
  }, [daysWithStats, shiftFilter, searchQuery]);

  const daysWithPendingCount = useMemo(
    () => daysWithStats.filter((d) => d.pendingCount > 0).length,
    [daysWithStats]
  );

  const daysCompletedCount = useMemo(
    () => daysWithStats.filter((d) => d.activeCount > 0 && d.pendingCount === 0).length,
    [daysWithStats]
  );

  const toggleDayExpanded = (dayId) => {
    setExpandedDayIds((prev) => ({
      ...prev,
      [dayId]: !prev[dayId]
    }));
  };

  const areAllFilteredExpanded =
    filteredDays.length > 0 && filteredDays.every((d) => Boolean(expandedDayIds[d.id]));

  const toggleExpandAll = () => {
    if (areAllFilteredExpanded) {
      const next = { ...expandedDayIds };
      filteredDays.forEach((d) => {
        next[d.id] = false;
      });
      setExpandedDayIds(next);
    } else {
      const next = { ...expandedDayIds };
      filteredDays.forEach((d) => {
        next[d.id] = true;
      });
      setExpandedDayIds(next);
    }
  };

  const startEditingAttendance = (staffAssignment, dayObj) => {
    const log = getLogForAssignment(staffAssignment);
    const defaultDate = dayObj?.date || event.date || new Date().toISOString().split("T")[0];
    const defaultStart = (dayObj?.start_time || event.time || "09:00").substring(0, 5);
    const defaultEnd = (dayObj?.end_time || event.end_time || "").substring(0, 5);

    setEditingAssignmentId(staffAssignment.assignment_id);
    if (log) {
      const checkInFormatted = toDatetimeLocalString(log.check_in_at);
      if (checkInFormatted) {
        const [d, t] = checkInFormatted.split("T");
        setEditCheckInDate(d);
        setEditCheckInTime(t);
      } else {
        setEditCheckInDate(defaultDate);
        setEditCheckInTime(defaultStart);
      }

      if (log.check_out_at) {
        const checkOutFormatted = toDatetimeLocalString(log.check_out_at);
        const [d, t] = checkOutFormatted.split("T");
        setEditCheckOutDate(d);
        setEditCheckOutTime(t);
      } else {
        setEditCheckOutDate(defaultDate);
        setEditCheckOutTime(defaultEnd);
      }
      setEditNotes(log.admin_adjustment_notes || "");
    } else {
      setEditCheckInDate(defaultDate);
      setEditCheckInTime(defaultStart);
      setEditCheckOutDate(defaultDate);
      setEditCheckOutTime(defaultEnd);
      setEditNotes("");
    }
  };

  const handleSaveCorrection = async (staffAssignment, dayObj) => {
    if (!editNotes.trim()) {
      toast.error("Por favor, ingresa el motivo de la corrección.");
      return;
    }

    if (!editCheckInDate || !editCheckInTime) {
      toast.error("La fecha y hora de entrada son obligatorias.");
      return;
    }

    setIsSavingCorrection(true);
    try {
      const {
        data: { user: adminUser }
      } = await supabase.auth.getUser();
      const adminId = adminUser?.id || user?.id;
      if (!adminId) {
        toast.error("Sesión de administrador no válida.");
        return;
      }

      const checkInISO = new Date(`${editCheckInDate}T${editCheckInTime}`).toISOString();
      const checkOutISO =
        editCheckOutDate && editCheckOutTime && editCheckOutTime !== ""
          ? new Date(`${editCheckOutDate}T${editCheckOutTime}`).toISOString()
          : null;

      let durationMins = 0;
      if (checkOutISO) {
        const diffMs = new Date(checkOutISO) - new Date(checkInISO);
        durationMins = Math.max(0, Math.floor(diffMs / 60000));
      }

      const existingLog = getLogForAssignment(staffAssignment);

      if (existingLog) {
        const { error } = await supabase
          .from("event_attendance_logs")
          .update({
            check_in_at: checkInISO,
            check_out_at: checkOutISO,
            verified_by_admin: true,
            admin_adjusted_by: adminId,
            admin_adjustment_notes: editNotes,
            is_complete: !!checkOutISO,
            total_duration_minutes: durationMins,
            original_check_in_at: existingLog.original_check_in_at || existingLog.check_in_at,
            original_check_out_at: existingLog.original_check_out_at || existingLog.check_out_at,
            updated_at: new Date().toISOString()
          })
          .eq("id", existingLog.id);

        if (error) throw error;
        toast.success("Asistencia corregida correctamente.");
      } else {
        const { error } = await supabase.from("event_attendance_logs").upsert(
          [
            {
              event_id: event.id,
              event_day_id: dayObj?.id || staffAssignment.event_day_id || null,
              worker_id: staffAssignment.id,
              assignment_id: staffAssignment.assignment_id,
              check_in_at: checkInISO,
              check_out_at: checkOutISO,
              verified_by_admin: true,
              admin_adjusted_by: adminId,
              admin_adjustment_notes: editNotes,
              is_complete: !!checkOutISO,
              total_duration_minutes: durationMins,
              check_in_source: "admin_manual",
              check_out_source: "admin_manual"
            }
          ],
          { onConflict: "assignment_id" }
        );

        if (error) throw error;
        toast.success("Asistencia manual registrada.");
      }

      if (staffAssignment.assignment_id && staffAssignment.status !== "Confirmado") {
        const { error: assignUpdateError } = await supabase
          .from("event_assignments")
          .update({ status: "Confirmado" })
          .eq("id", staffAssignment.assignment_id);
        if (assignUpdateError) throw assignUpdateError;
      }

      setEditingAssignmentId(null);
      setEditNotes("");
      await fetchEventDetailsData({ silent: true });
    } catch (err) {
      console.error("Error saving attendance correction:", err);
      toast.error(err.message || "Error al guardar los cambios.");
    } finally {
      setIsSavingCorrection(false);
    }
  };

  /**
   * Confirms attendance for a batch of assignments (1 worker, 1 shift, or the entire event).
   * Preserves already-complete worker clock-in/out logs and only fills missing/incomplete ones.
   */
  const confirmAssignmentsBatch = async (targetAssignments, scopeKey, successLabel) => {
    if (!targetAssignments || targetAssignments.length === 0) return;

    setConfirmingScope(scopeKey);
    try {
      const {
        data: { user: adminUser }
      } = await supabase.auth.getUser();
      const adminId = adminUser?.id || user?.id;
      if (!adminId) {
        toast.error("Sesión de administrador no válida.");
        return;
      }

      const dayLookup = {};
      eventDays.forEach((d) => {
        dayLookup[d.id] = d;
      });

      const logsToUpsert = [];
      const logsToUpdate = [];
      const assignmentIdsToConfirm = [];

      targetAssignments.forEach((assign) => {
        if (assign.status === "Rechazado") return;
        const existingLog = getLogForAssignment(assign);
        const dayObj = assign.event_day_id ? dayLookup[assign.event_day_id] : null;

        let checkInISO = null;
        let checkOutISO = null;
        let durationMins = 0;

        if (event.attendance_control_enabled) {
          const computed = computeShiftTimestamps(dayObj, event);
          checkInISO = computed.checkInISO;
          checkOutISO = computed.checkOutISO;
          durationMins = computed.durationMins;
        }

        if (!existingLog) {
          logsToUpsert.push({
            event_id: event.id,
            event_day_id: assign.event_day_id || null,
            worker_id: assign.id,
            assignment_id: assign.assignment_id,
            check_in_at: checkInISO,
            check_out_at: checkOutISO,
            verified_by_admin: true,
            admin_adjusted_by: adminId,
            admin_adjustment_notes:
              scopeKey === "all"
                ? "Confirmado masivamente por administración"
                : "Confirmado por administración",
            is_complete: true,
            total_duration_minutes: durationMins,
            check_in_source: "admin_manual",
            check_out_source: "admin_manual"
          });
        } else if (!existingLog.is_complete) {
          const finalCheckIn = existingLog.check_in_at || checkInISO;
          const finalCheckOut = existingLog.check_out_at || checkOutISO;
          let finalDuration = existingLog.total_duration_minutes || 0;
          if (finalCheckIn && finalCheckOut) {
            const diffMs = new Date(finalCheckOut) - new Date(finalCheckIn);
            finalDuration = Math.max(0, Math.floor(diffMs / 60000));
          }

          logsToUpdate.push({
            id: existingLog.id,
            check_in_at: finalCheckIn,
            check_out_at: finalCheckOut,
            verified_by_admin: true,
            admin_adjusted_by: adminId,
            admin_adjustment_notes: existingLog.check_in_at
              ? "Salida completada por administración"
              : "Confirmado por administración",
            is_complete: true,
            total_duration_minutes: finalDuration,
            original_check_in_at: existingLog.original_check_in_at || existingLog.check_in_at,
            original_check_out_at: existingLog.original_check_out_at || existingLog.check_out_at,
            check_out_source: existingLog.check_out_at ? existingLog.check_out_source : "admin_manual",
            updated_at: new Date().toISOString()
          });
        }

        if (assign.assignment_id && assign.status !== "Confirmado") {
          assignmentIdsToConfirm.push(assign.assignment_id);
        }
      });

      if (logsToUpsert.length > 0) {
        const { error: upsertErr } = await supabase
          .from("event_attendance_logs")
          .upsert(logsToUpsert, { onConflict: "assignment_id" });
        if (upsertErr) throw upsertErr;
      }

      if (logsToUpdate.length > 0) {
        const updateResults = await Promise.all(
          logsToUpdate.map((entry) => {
            const { id, ...fields } = entry;
            return supabase.from("event_attendance_logs").update(fields).eq("id", id);
          })
        );
        const failed = updateResults.find((r) => r.error);
        if (failed?.error) throw failed.error;
      }

      if (assignmentIdsToConfirm.length > 0) {
        const { error: assignErr } = await supabase
          .from("event_assignments")
          .update({ status: "Confirmado" })
          .in("id", assignmentIdsToConfirm);
        if (assignErr) throw assignErr;
      }

      toast.success(successLabel);
      setShowBulkConfirmPrompt(false);
      await fetchEventDetailsData({ silent: true });
    } catch (err) {
      console.error("Error confirming attendance batch:", err);
      toast.error(err.message || "Error al confirmar asistencia.");
    } finally {
      setConfirmingScope(null);
    }
  };

  if (!event) return null;

  const isFinalized = event.status
    ? ["finalizado", "completado", "completed"].includes(event.status.toLowerCase())
    : false;

  const dateRangeLabel = (() => {
    if (eventDays.length > 1) {
      const firstDate = formatDateDisplay(eventDays[0].date);
      const lastDate = formatDateDisplay(eventDays[eventDays.length - 1].date);
      return firstDate === lastDate ? firstDate : `${firstDate} al ${lastDate}`;
    }
    if (eventDays.length === 1) {
      return formatDateDisplay(eventDays[0].date);
    }
    return formatDateDisplay(event.date);
  })();

  const renderStaffCard = (s, dayObj = null) => {
    const log = getLogForAssignment(s);
    const isEditing = editingAssignmentId === s.assignment_id;
    const isBusyThis = confirmingScope === s.assignment_id || confirmingScope === "all" || (dayObj && confirmingScope === dayObj.id);

    let badgeStyle = "bg-amber-500/10 text-amber-400 border-amber-500/20";
    let statusLabel = "Pendiente";
    if (s.status === "Confirmado" || s.status === "Aceptado") {
      badgeStyle = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
      statusLabel = s.status === "Aceptado" ? "Aceptado" : "Confirmado";
    } else if (s.status === "Rechazado") {
      badgeStyle = "bg-red-500/10 text-red-400 border-red-500/20";
      statusLabel = "Rechazado";
    }

    const showConfirmBtn =
      canEditAttendance &&
      s.status !== "Rechazado" &&
      (!log || !log.is_complete || s.status === "Pendiente");

    const confirmBtnLabel = log && log.check_in_at && !log.check_out_at ? "Completar Salida" : "Confirmar Asistencia";

    return (
      <div
        key={s.assignment_id}
        className="p-3.5 rounded-2xl bg-black/35 border border-white/5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-bold text-gray-100 text-sm">{s.name}</span>
            <span className="text-[11px] text-gray-400 block capitalize">{s.role || "Staff"}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${badgeStyle}`}>
              {statusLabel}
            </span>
            <span className="px-2 py-0.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-400 text-[10px] font-black font-mono">
              Liq: ${(() => {
                const customVal = s.custom_rate && parseFloat(s.custom_rate) > 0 ? parseFloat(s.custom_rate) : null;
                const baseVal = s.base_rate && parseFloat(s.base_rate) > 0 ? parseFloat(s.base_rate) : 25000;
                return (customVal ?? baseVal).toLocaleString("es-CL");
              })()}
            </span>
            {canEditAttendance && !isEditing && (
              <button
                type="button"
                onClick={() => startEditingAttendance(s, dayObj)}
                className="p-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-amber-400 hover:text-amber-300 border border-white/10 transition-colors shadow-sm"
                title="Corregir asistencia o registrar manual"
              >
                <Edit className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 space-y-3">
            <div className="text-[10px] font-extrabold text-amber-400 flex items-center gap-1 uppercase tracking-wider">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Corrección Administrativa
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2 bg-black/20 p-3 rounded-2xl border border-white/5">
                <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider block mb-1">
                  ⏰ Entrada (Chile)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <DatePicker
                    value={editCheckInDate}
                    onChange={(val) => setEditCheckInDate(val)}
                    label="Fecha"
                  />
                  <ClockPicker
                    value={editCheckInTime}
                    onChange={(val) => setEditCheckInTime(val)}
                    label="Hora"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 bg-black/20 p-3 rounded-2xl border border-white/5">
                <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider block mb-1">
                  🚪 Salida (Chile)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <DatePicker
                    value={editCheckOutDate}
                    onChange={(val) => setEditCheckOutDate(val)}
                    label="Fecha"
                  />
                  <ClockPicker
                    value={editCheckOutTime}
                    onChange={(val) => setEditCheckOutTime(val)}
                    label="Hora"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">
                Motivo del Ajuste (Obligatorio)
              </label>
              <input
                type="text"
                placeholder="Ej: Olvidó marcar salida al finalizar el evento"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="bg-black/40 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 transition-all font-medium w-full"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingAssignmentId(null)}
                className="px-3 py-1.5 bg-white/5 hover:bg-white/10 rounded-lg text-xs font-semibold text-gray-300 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSaveCorrection(s, dayObj)}
                disabled={isSavingCorrection}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 text-gray-900 hover:bg-emerald-400 rounded-lg text-xs font-bold transition-all shadow-md disabled:opacity-50"
              >
                {isSavingCorrection ? (
                  <span className="w-3.5 h-3.5 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" /> Guardar
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          (() => {
            if (!event.attendance_control_enabled && !log && (s.status === "Confirmado" || s.status === "Aceptado")) {
              return null;
            }
            const isOutOfRange =
              log &&
              (log.check_in_location_status === "out_of_range" ||
                log.check_out_location_status === "out_of_range");
            const containerBg = isOutOfRange
              ? "bg-red-500/5 border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.07)]"
              : "bg-black/25 border-white/5";

            return (
              <div
                className={`rounded-xl p-3 border flex flex-wrap justify-between items-center gap-3 transition-all ${containerBg}`}
              >
                {!log ? (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 w-full ${
                      !event.attendance_control_enabled ? "justify-end" : ""
                    }`}
                  >
                    {event.attendance_control_enabled && (
                      <span className="text-xs font-extrabold text-amber-400/90 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20 shadow-inner flex items-center gap-1">
                        ⚠️ Sin registro de asistencia
                      </span>
                    )}
                    {showConfirmBtn && (
                      <button
                        type="button"
                        onClick={() =>
                          confirmAssignmentsBatch(
                            [s],
                            s.assignment_id,
                            `Asistencia de ${s.name} confirmada.`
                          )
                        }
                        disabled={Boolean(confirmingScope)}
                        className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
                      >
                        <Clock className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{isBusyThis ? "Confirmando..." : confirmBtnLabel}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {!event.attendance_control_enabled ? (
                      <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                        <span>✔️ Asistencia Confirmada</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-300">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[9px] text-gray-500 uppercase tracking-wider font-extrabold">
                            Entrada
                          </span>
                          <span className="font-semibold text-gray-200">
                            📥 {formatChileDateTime(log.check_in_at)}
                          </span>
                          <div className="mt-0.5">
                            {renderGPSBadge(
                              log.check_in_location_status,
                              log.check_in_distance_meters,
                              log.check_in_accuracy,
                              log.check_in_lat,
                              log.check_in_lng
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[9px] text-gray-500 uppercase tracking-wider font-extrabold">
                            Salida
                          </span>
                          <span className="font-semibold text-gray-200">
                            {log.check_out_at
                              ? `📤 ${formatChileDateTime(log.check_out_at)}`
                              : "En curso ⏳"}
                          </span>
                          {log.check_out_at && (
                            <div className="mt-0.5">
                              {renderGPSBadge(
                                log.check_out_location_status,
                                log.check_out_distance_meters,
                                log.check_out_accuracy,
                                log.check_out_lat,
                                log.check_out_lng
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap ml-auto">
                      {log.verified_by_admin && (
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold uppercase tracking-wider cursor-help"
                          title={`Corregido por admin: ${log.admin_adjustment_notes || "Sin observaciones"}`}
                        >
                          ✍️ Corregido
                        </span>
                      )}
                      {event.attendance_control_enabled && log.is_complete && (
                        <span className="text-xs font-extrabold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20 shadow-inner">
                          {formatDurationMinutes(log.total_duration_minutes)}
                        </span>
                      )}
                      {showConfirmBtn && (
                        <button
                          type="button"
                          onClick={() =>
                            confirmAssignmentsBatch(
                              [s],
                              s.assignment_id,
                              `Asistencia de ${s.name} confirmada.`
                            )
                          }
                          disabled={Boolean(confirmingScope)}
                          className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{isBusyThis ? "..." : confirmBtnLabel}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })()
        )}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 flex items-center justify-center z-50 bg-black/70 backdrop-blur-sm p-3 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="relative w-full max-w-4xl"
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <GlassCard className="p-0 relative max-h-[90vh] flex flex-col overflow-hidden border border-white/10 shadow-2xl bg-[#0d121d]/95">
              {/* Sticky Header */}
              <div className="px-5 py-4 sm:px-6 border-b border-white/10 flex items-start justify-between gap-4 bg-white/[0.02] shrink-0">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      Detalle del Evento
                    </h2>
                    {event.status && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          isFinalized
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        }`}
                      >
                        {event.status}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-300 font-medium mt-0.5">
                    {event.name}
                    {event.client ? (
                      <span className="text-gray-400 font-normal"> · {event.client}</span>
                    ) : null}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="text-gray-400 hover:text-white transition-colors p-1.5 bg-white/5 rounded-full hover:bg-white/10 shrink-0"
                  aria-label="Cerrar modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Main Content */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-5 text-gray-200">
                {/* General Event Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 rounded-2xl bg-black/25 border border-white/5 text-sm">
                  <div className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block">
                        {eventDays.length > 1 ? "Rango de Fechas" : "Fecha y Hora"}
                      </span>
                      <span className="text-gray-100 font-medium">
                        {dateRangeLabel}
                        {eventDays.length <= 1 && event.time ? ` · ${event.time.substring(0, 5)}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block">
                        Ubicación
                      </span>
                      <span className="text-gray-100 font-medium">{event.location || "Sin ubicación"}</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Users className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 font-bold block">
                        Cobertura & Control
                      </span>
                      <span className="text-gray-100 font-medium">
                        {eventDays.length > 0 ? `${eventDays.length} ${eventDays.length === 1 ? "turno" : "turnos"}` : "Jornada única"} ·{" "}
                        {event.attendance_control_enabled ? "GPS/Horario activo" : "Sin marcador"}
                      </span>
                    </div>
                  </div>

                  {event.description && (
                    <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-white/5 text-xs text-gray-300">
                      <strong className="text-gray-400 uppercase tracking-wider text-[10px] mr-1.5">
                        Notas del Evento:
                      </strong>
                      {event.description}
                    </div>
                  )}
                </div>

                {/* Global Attendance Summary & Bulk Confirm Action */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        {isFinalized
                          ? "Auditoría Final de Personal y Asistencia"
                          : "Personal y Asistencia del Evento"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                        {eventDays.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-gray-300 font-medium">
                            📅 {eventDays.length} {eventDays.length === 1 ? "turno" : "turnos"}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold">
                          ✓ {confirmedAssignmentsCount}/{activeAssignments.length} confirmados
                        </span>
                        {pendingAssignments.length > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 font-semibold">
                            ⏳ {pendingAssignments.length} pendientes
                          </span>
                        )}
                      </div>
                    </div>

                    {canEditAttendance && activeAssignments.length > 0 && (
                      <div className="shrink-0">
                        {pendingAssignments.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setShowBulkConfirmPrompt((prev) => !prev)}
                            disabled={Boolean(confirmingScope)}
                            className="w-full sm:w-auto px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-gray-950 rounded-xl text-xs font-extrabold transition-all shadow-lg shadow-emerald-500/15 flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                          >
                            <CheckCheck className="w-4 h-4" />
                            <span>
                              {confirmingScope === "all"
                                ? "Confirmando turnos..."
                                : `Confirmar Asistencia de Todos los Turnos (${pendingAssignments.length})`}
                            </span>
                          </button>
                        ) : (
                          <div className="px-3.5 py-2 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Todos los turnos confirmados</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Inline safety prompt before confirming all shifts */}
                  <AnimatePresence>
                    {showBulkConfirmPrompt && pendingAssignments.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <p className="text-xs text-emerald-100 leading-relaxed">
                            ¿Confirmar la asistencia de los{" "}
                            <strong className="text-emerald-300">
                              {pendingAssignments.length} registros pendientes
                            </strong>{" "}
                            en todo este evento? Se registrará el horario programado de cada turno sin
                            modificar las marcas que el personal ya haya completado.
                          </p>
                          <div className="flex items-center gap-2 shrink-0 justify-end">
                            <button
                              type="button"
                              onClick={() => setShowBulkConfirmPrompt(false)}
                              disabled={confirmingScope === "all"}
                              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-gray-200 transition-colors"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmAssignmentsBatch(
                                  pendingAssignments,
                                  "all",
                                  `¡Asistencia confirmada para ${pendingAssignments.length} registro(s) en todo el evento!`
                                )
                              }
                              disabled={confirmingScope === "all"}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-gray-950 text-xs font-extrabold transition-all flex items-center gap-1.5 disabled:opacity-60"
                            >
                              {confirmingScope === "all" ? (
                                <span className="w-3.5 h-3.5 border-2 border-gray-950 border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <CheckCheck className="w-3.5 h-3.5" />
                              )}
                              <span>Sí, confirmar todos</span>
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {!event.attendance_control_enabled && (
                    <div className="text-[11px] text-amber-400/90 font-medium flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Este evento no tenía control de ingreso/salida habilitado.</span>
                    </div>
                  )}
                </div>

                {/* Loading state */}
                {isLoadingData ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-gray-400 text-sm">
                    <span className="w-6 h-6 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                    <span>Cargando turnos y asistencias...</span>
                  </div>
                ) : eventDays.length > 0 ? (
                  <div className="space-y-3">
                    {/* Filter, Search & Expand/Collapse Controls (no horizontal scrolling) */}
                    {eventDays.length > 1 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShiftFilter("all")}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                              shiftFilter === "all"
                                ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                                : "bg-white/5 text-gray-400 border-white/10 hover:text-white"
                            }`}
                          >
                            Todos ({eventDays.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftFilter("pending")}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                              shiftFilter === "pending"
                                ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                                : "bg-white/5 text-gray-400 border-white/10 hover:text-white"
                            }`}
                          >
                            Pendientes ({daysWithPendingCount})
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftFilter("confirmed")}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                              shiftFilter === "confirmed"
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                : "bg-white/5 text-gray-400 border-white/10 hover:text-white"
                            }`}
                          >
                            Confirmados ({daysCompletedCount})
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {eventDays.length >= 4 && (
                            <div className="relative flex-1 sm:w-48">
                              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar turno, fecha o staff..."
                                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/30 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={toggleExpandAll}
                            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-gray-300 hover:text-white transition-colors flex items-center gap-1.5 shrink-0"
                          >
                            <ChevronsUpDown className="w-3.5 h-3.5 text-amber-400" />
                            <span>{areAllFilteredExpanded ? "Colapsar" : "Expandir"}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Vertical List of Collapsible Shift Cards */}
                    {filteredDays.length === 0 ? (
                      <div className="p-6 text-center rounded-2xl bg-black/20 border border-white/5 text-xs text-gray-400 italic">
                        No hay turnos que coincidan con el filtro seleccionado.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredDays.map((day) => {
                          const isExpanded = Boolean(expandedDayIds[day.id]);
                          const dateStr = formatDateDisplay(day.date);
                          const timeRange =
                            day.start_time && day.end_time
                              ? `${day.start_time.substring(0, 5)} - ${day.end_time.substring(0, 5)}`
                              : day.start_time
                              ? day.start_time.substring(0, 5)
                              : "";
                          const isDayConfirming = confirmingScope === day.id || confirmingScope === "all";

                          return (
                            <div
                              key={day.id}
                              className={`rounded-2xl border transition-all overflow-hidden ${
                                isExpanded
                                  ? "bg-white/[0.04] border-amber-500/30 shadow-md"
                                  : "bg-black/25 border-white/10 hover:border-white/20"
                              }`}
                            >
                              {/* Shift Accordion Header */}
                              <div
                                onClick={() => toggleDayExpanded(day.id)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleDayExpanded(day.id);
                                  }
                                }}
                                className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 cursor-pointer select-none"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="p-1 rounded-lg bg-white/5 text-gray-300 shrink-0">
                                    {isExpanded ? (
                                      <ChevronDown className="w-4 h-4 text-amber-400" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-sm text-white truncate">
                                        {day.notes || `Jornada ${day.index + 1}`}
                                      </span>
                                      <span className="text-xs font-mono text-amber-300/90 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
                                        {dateStr}
                                      </span>
                                      {timeRange && (
                                        <span className="text-xs text-gray-400 font-mono">
                                          🕒 {timeRange}
                                        </span>
                                      )}
                                      {day.status && (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-300 font-semibold">
                                          {day.status}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 ml-auto">
                                  {day.activeCount === 0 ? (
                                    <span className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 text-gray-400 border border-white/5">
                                      Sin personal
                                    </span>
                                  ) : day.pendingCount === 0 ? (
                                    <span className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 font-bold">
                                      ✓ {day.confirmedCount}/{day.activeCount} Confirmados
                                    </span>
                                  ) : (
                                    <>
                                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/25 font-bold">
                                        ⏳ {day.confirmedCount}/{day.activeCount}
                                      </span>
                                      {canEditAttendance && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            confirmAssignmentsBatch(
                                              day.pendingAssignments,
                                              day.id,
                                              `Turno "${day.notes || dateStr}" confirmado (${day.pendingCount} registro/s).`
                                            );
                                          }}
                                          disabled={Boolean(confirmingScope)}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/35 text-[11px] font-bold transition-all flex items-center gap-1 active:scale-95 disabled:opacity-50"
                                          title="Confirmar asistencia de todos los trabajadores en este turno"
                                        >
                                          <CheckCheck className="w-3.5 h-3.5" />
                                          <span>
                                            {isDayConfirming ? "Confirmando..." : "Confirmar turno"}
                                          </span>
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Expanded Shift Staff List */}
                              <AnimatePresence initial={false}>
                                {isExpanded && (
                                  <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: "auto" }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.18 }}
                                    className="overflow-hidden border-t border-white/5"
                                  >
                                    <div className="p-3.5 space-y-2.5 bg-black/20">
                                      {day.assignments.length === 0 ? (
                                        <span className="text-xs text-gray-400 italic block px-1">
                                          Ningún trabajador asignado a este turno.
                                        </span>
                                      ) : (
                                        day.assignments.map((s) => renderStaffCard(s, day))
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Fallback if any assignments lack a valid event_day_id */}
                    {orphanAssignments.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Otras Asignaciones
                        </h4>
                        {orphanAssignments.map((s) => renderStaffCard(s, null))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Legacy / single-day event without event_days rows */
                  <div className="space-y-2.5">
                    {allAssignments.length === 0 ? (
                      <span className="text-xs text-gray-400 italic">
                        Ningún trabajador asignado a este evento.
                      </span>
                    ) : (
                      allAssignments.map((s) => renderStaffCard(s, null))
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 sm:px-6 border-t border-white/10 flex justify-end bg-white/[0.02] shrink-0">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cerrar
                </Button>
              </div>
            </GlassCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
