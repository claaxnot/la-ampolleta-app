import React, { useState } from "react";
import { supabase, fetchAllPages } from "../lib/supabase.js";
import EventToolbar from "../components/EventToolbar.jsx";
import EventModal from "../components/EventModal.jsx";
import EventDetails, { isAssignmentConfirmed } from "../components/EventDetails.jsx";
import GlassCard from "../components/GlassCard.jsx";
import { permissions } from "../lib/permissions.js";
import { toast } from "react-hot-toast";
import { Copy, ClockAlert } from "lucide-react";
import { useSmartPolling } from "../hooks/useSmartPolling.js";
import ClientLocationsModal from "../components/ClientLocationsModal.jsx";
import { useClientLocations } from "../hooks/useClientLocations.js";

export default function Events({ user }) {
  const [events, setEvents] = useState([]);
  const [pendingCountsByEvent, setPendingCountsByEvent] = useState({});
  const [onlyPendingAttendance, setOnlyPendingAttendance] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [isModalOpen, setModalOpen] = useState(() => {
    try {
      const saved = sessionStorage.getItem("ampolleta_open_event_modal_v1");
      if (!saved) return false;
      const parsed = JSON.parse(saved);
      return Boolean(parsed?.draftKey && localStorage.getItem(parsed.draftKey));
    } catch {
      return false;
    }
  });
  const [editingEvent, setEditingEvent] = useState(() => {
    try {
      const saved = sessionStorage.getItem("ampolleta_open_event_modal_v1");
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed?.draftKey && localStorage.getItem(parsed.draftKey)) {
        return parsed.snapshot || null;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const { locations, saveLocation, deleteLocation } = useClientLocations();
  
  const currentYearStr = String(new Date().getFullYear());
  const currentMonthStr = String(new Date().getMonth() + 1).padStart(2, '0');

  const [selectedYear, setSelectedYear] = useState(currentYearStr);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);

  const handleSearch = (term) => setSearch(term);
  const handleFilter = (status) => setFilter(status);

  const rolePermissions = permissions[user?.systemRole] || permissions.viewer;

  const openModal = (event = null, isDuplicate = false) => {
    if (event) {
      if (isDuplicate) {
        if (!rolePermissions.canCreate) return;
        setEditingEvent({
          ...event,
          id: undefined,
          name: `${event.name} (Copia)`,
          isDuplicate: true,
          duplicateFromId: event.id
        });
      } else {
        if (!rolePermissions.canEdit) return;
        setEditingEvent(event);
      }
    } else {
      if (!rolePermissions.canCreate) return;
      setEditingEvent(null);
    }
    setModalOpen(true);
  };

  const closeModal = () => {
    try {
      sessionStorage.removeItem("ampolleta_open_event_modal_v1");
    } catch {
      // ignore storage errors
    }
    setModalOpen(false);
    setEditingEvent(null);
  };

  const fetchEvents = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [eventsRes, daysRes, assignsRes, logsRes] = await Promise.all([
        fetchAllPages(() => supabase.from('events').select('*').order('date', { ascending: true })),
        fetchAllPages(() => supabase.from('event_days').select('id, event_id, date, status').order('id', { ascending: true })),
        fetchAllPages(() => supabase.from('event_assignments').select('id, event_id, event_day_id, staff_id, status').order('id', { ascending: true })),
        fetchAllPages(() => supabase.from('event_attendance_logs').select('assignment_id, event_id, event_day_id, worker_id, is_complete').order('id', { ascending: true }))
      ]);

      const eventsData = eventsRes.data || [];
      setEvents(eventsData);

      const dayById = {};
      (daysRes.data || []).forEach((d) => {
        dayById[d.id] = d;
      });

      const eventById = {};
      eventsData.forEach((ev) => {
        eventById[ev.id] = ev;
      });

      const logByAssignment = {};
      const logByDayWorker = {};
      (logsRes.data || []).forEach((l) => {
        if (l.assignment_id) logByAssignment[l.assignment_id] = l;
        logByDayWorker[`${l.event_day_id || 'legacy'}_${l.worker_id}`] = l;
      });

      const todayStr = new Date().toLocaleDateString("en-CA");
      const counts = {};

      (assignsRes.data || []).forEach((a) => {
        if (!a.event_id || a.status === "Rechazado") return;
        const ev = eventById[a.event_id];
        if (!ev) return;

        const evStatus = (ev.status || "").toLowerCase();
        if (evStatus === "cancelado" || evStatus === "cancelled") return;

        const dayObj = a.event_day_id ? dayById[a.event_day_id] : null;
        const shiftDate = dayObj?.date || ev.date;
        const shiftStatus = (dayObj?.status || ev.status || "").toLowerCase();
        const isFinishedOrPast =
          ["finalizado", "completado", "completed"].includes(shiftStatus) ||
          (shiftDate && shiftDate <= todayStr);

        if (!isFinishedOrPast) return;

        const log =
          logByAssignment[a.id] ||
          logByDayWorker[`${a.event_day_id || "legacy"}_${a.staff_id}`] ||
          null;

        const normalizedAssign = { ...a, assignment_id: a.id, id: a.staff_id };
        if (!isAssignmentConfirmed(normalizedAssign, log, ev.attendance_control_enabled)) {
          counts[a.event_id] = (counts[a.event_id] || 0) + 1;
        }
      });

      setPendingCountsByEvent(counts);

      const remainingPendingEvents = Object.values(counts).filter((c) => c > 0).length;
      if (remainingPendingEvents === 0) {
        setOnlyPendingAttendance(false);
      }
    } catch (err) {
      console.error("Error fetching events and attendance counts:", err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  React.useEffect(() => {
    fetchEvents();
  }, []);

  // Smart Short-Polling: sincroniza listado de eventos cada 25 segundos cuando no hay modales abiertos (0 conexiones Realtime)
  useSmartPolling(() => fetchEvents(true), 25000, !isModalOpen && !isClientModalOpen && !detailsOpen);

  const handleSubmit = async (eventData) => {
    if (eventData.id && !rolePermissions.canEdit) {
      toast.error("No tienes permisos para editar eventos");
      throw new Error("No edit permissions");
    }
    if (!eventData.id && !rolePermissions.canCreate) {
      toast.error("No tienes permisos para crear eventos");
      throw new Error("No create permissions");
    }

    const staffIds = eventData.staffIds || [];
    delete eventData.staffIds;
    delete eventData.assignedStaff;

    const customRates = eventData.customRates || {};
    delete eventData.customRates;

    const submittedDays = eventData.days || [];
    delete eventData.days;

    const staffDays = eventData.staffDays || {};
    delete eventData.staffDays;

    // Build default single-day array if no days were submitted
    const finalDays = submittedDays.length > 0 
      ? submittedDays 
      : [{
          date: eventData.date,
          time: eventData.time,
          end_time: eventData.end_time || '18:00:00',
          call_time: eventData.call_time || null,
          setup_time: eventData.setup_time || null,
          status: eventData.status || 'Planificado',
          notes: ''
        }];

    // Update parent event details with First Day values for backwards compatibility
    const firstDay = finalDays[0];
    eventData.date = firstDay.date;
    eventData.time = firstDay.time;
    eventData.end_time = firstDay.end_time;
    eventData.call_time = firstDay.call_time;
    eventData.setup_time = firstDay.setup_time;
    eventData.status = firstDay.status;

    // Extraer y borrar bandera del panel avanzado
    const isAdvancedActive = eventData.isAdvancedActive;
    delete eventData.isAdvancedActive;
    delete eventData.ends_next_day;

    // Map camelCase to snake_case for Supabase
    eventData.required_staff = eventData.requiredStaff;
    delete eventData.requiredStaff;

    // 1. Normalizar campos operacionales avanzados
    const advancedFields = ['supervisor_id', 'call_time', 'setup_time', 'end_time', 'priority', 'operational_notes'];
    
    if (isAdvancedActive === false) {
      console.log("ℹ️ Panel avanzado desactivado. Forzando campos avanzados a NULL.");
      advancedFields.forEach(field => {
        eventData[field] = null;
      });
    } else {
      console.log("ℹ️ Panel avanzado activo. Normalizando campos avanzados.");
      advancedFields.forEach(field => {
        const val = eventData[field];
        if (val === "" || val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val))) {
          eventData[field] = null;
        }
      });
    }

    // 2. Normalizar campos generales de texto y número
    const generalTextFields = ['description', 'client', 'location', 'name'];
    generalTextFields.forEach(field => {
      const val = eventData[field];
      if (val === "" || val === undefined || val === null) {
        eventData[field] = null;
      }
    });

    if (eventData.required_staff === undefined || eventData.required_staff === null || Number.isNaN(eventData.required_staff)) {
      eventData.required_staff = 1;
    }

    eventData.operational_info_pending = !!eventData.operational_info_pending;
    eventData.attendance_control_enabled = !!eventData.attendance_control_enabled;
    eventData.attendance_require_confirmed = !!eventData.attendance_require_confirmed;

    // Normalizar coordenadas GPS
    if (eventData.latitude === "" || eventData.latitude === undefined || eventData.latitude === null) {
      eventData.latitude = null;
    } else {
      eventData.latitude = Number(eventData.latitude);
    }
    if (eventData.longitude === "" || eventData.longitude === undefined || eventData.longitude === null) {
      eventData.longitude = null;
    } else {
      eventData.longitude = Number(eventData.longitude);
    }
    if (eventData.allowed_radius_meters === "" || eventData.allowed_radius_meters === undefined || eventData.allowed_radius_meters === null) {
      eventData.allowed_radius_meters = 300;
    } else {
      eventData.allowed_radius_meters = parseInt(eventData.allowed_radius_meters, 10);
    }

    eventData.consolidate_accounting_month = eventData.consolidate_accounting_month !== false;

    let eventId = eventData.id;
    console.log("4️⃣ [INSERTING EVENT] - Iniciando transacción en Supabase con payload normalizado:", eventData);

    try {
      if (eventId) {
        // Update Event
        let { error } = await supabase.from('events').update(eventData).eq('id', eventId);
        if (error && error.message && error.message.includes('consolidate_accounting_month')) {
          console.warn("⚠️ [EVENTS]: Columna consolidate_accounting_month ausente en BD, reintentando sin ella.");
          const fallbackData = { ...eventData };
          delete fallbackData.consolidate_accounting_month;
          const retryRes = await supabase.from('events').update(fallbackData).eq('id', eventId);
          error = retryRes.error;
        }
        if (error) {
          console.error("5️⃣ [UPDATE RESPONSE] - Error de actualización:", error);
          throw error;
        }
        console.log("5️⃣ [UPDATE RESPONSE] - Evento actualizado con éxito en Supabase.");
      } else {
        // Insert new Event
        let insResult = await supabase.from('events').insert([eventData]).select();
        if (insResult.error && insResult.error.message && insResult.error.message.includes('consolidate_accounting_month')) {
          console.warn("⚠️ [EVENTS]: Columna consolidate_accounting_month ausente en BD, reintentando sin ella.");
          const fallbackData = { ...eventData };
          delete fallbackData.consolidate_accounting_month;
          insResult = await supabase.from('events').insert([fallbackData]).select();
        }
        if (insResult.error) {
          console.error("5️⃣ [INSERT RESPONSE] - Error al insertar:", insResult.error);
          throw insResult.error;
        }
        console.log("5️⃣ [INSERT RESPONSE] - Evento insertado con éxito en Supabase. Datos recibidos:", insResult.data);
        if (insResult.data && insResult.data.length > 0) {
          eventId = insResult.data[0].id;
        }
      }

      if (eventId) {
        // --- SYNC JORNADAS (event_days) ---
        // 1. Fetch current days for this event from database
        const { data: dbDays, error: dbDaysErr } = await supabase
          .from('event_days')
          .select('id')
          .eq('event_id', eventId);
        if (dbDaysErr) throw dbDaysErr;

        const dbDayIds = dbDays ? dbDays.map(d => d.id) : [];
        const submittedDayIds = finalDays.map(d => d.id).filter(Boolean);

        // Delete days that were removed
        const dayIdsToDelete = dbDayIds.filter(id => !submittedDayIds.includes(id));
        if (dayIdsToDelete.length > 0) {
          const { error: delErr } = await supabase.from('event_days').delete().in('id', dayIdsToDelete);
          if (delErr) throw delErr;
        }

        // Insert or Update submitted days
        const savedDays = [];
        for (let i = 0; i < finalDays.length; i++) {
          const day = finalDays[i];
          const dayPayload = {
            event_id: eventId,
            date: day.date,
            start_time: day.time,
            end_time: day.end_time || '18:00:00',
            call_time: day.call_time || null,
            setup_time: day.setup_time || null,
            status: day.status || 'Planificado',
            notes: day.notes || null
          };

          if (day.id) {
            // Update
            const { error: updErr } = await supabase.from('event_days').update(dayPayload).eq('id', day.id);
            if (updErr) throw updErr;
            savedDays.push({ ...dayPayload, id: day.id });
          } else {
            // Insert
            const { data: insData, error: insErr } = await supabase.from('event_days').insert([dayPayload]).select();
            if (insErr) throw insErr;
            if (insData && insData[0]) {
              savedDays.push(insData[0]);
            }
          }
        }

        // --- SYNC ASIGNACIONES (event_assignments) PER JORNADA ---
        for (let i = 0; i < savedDays.length; i++) {
          const savedDay = savedDays[i];
          const dayId = savedDay.id;

          // Find staff IDs assigned to this specific day index
          const staffIdsForDay = staffIds.filter(id => {
            const assignedDays = staffDays[id];
            if (Array.isArray(assignedDays)) {
              return assignedDays.includes(i);
            }
            if (!assignedDays) return true; // Default: all days
            return assignedDays.includes(i);
          });

          // Fetch current assignments for this event_day_id
          const { data: existingAssigns, error: fetchErr } = await supabase
            .from('event_assignments')
            .select('*')
            .eq('event_day_id', dayId);
          if (fetchErr) throw fetchErr;

          const existingStaffIds = existingAssigns ? existingAssigns.map(ea => ea.staff_id) : [];

          // Delete removed assignments
          const staffIdsToDelete = existingStaffIds.filter(id => !staffIdsForDay.includes(id));
          if (staffIdsToDelete.length > 0) {
            const { error: delError } = await supabase
              .from('event_assignments')
              .delete()
              .eq('event_day_id', dayId)
              .in('staff_id', staffIdsToDelete);
            if (delError) throw delError;
          }

          // Insert new assignments
          const staffIdsToInsert = staffIdsForDay.filter(id => !existingStaffIds.includes(id));
          if (staffIdsToInsert.length > 0) {
            const newAssigns = staffIdsToInsert.map(id => {
              const rateKey = customRates[`${id}_${i}`] ?? customRates[id];
              const rateVal = rateKey ? parseFloat(rateKey) : null;
              return {
                event_id: eventId,
                event_day_id: dayId,
                staff_id: id,
                custom_rate: rateVal && !Number.isNaN(rateVal) ? rateVal : null
              };
            });
            const { error: assignError } = await supabase.from('event_assignments').insert(newAssigns);
            if (assignError) throw assignError;
          }

          // Update existing custom rates if they changed
          for (const existing of existingAssigns || []) {
            if (staffIdsForDay.includes(existing.staff_id)) {
              const rateKey = customRates[`${existing.staff_id}_${i}`] ?? customRates[existing.staff_id];
              const newRateVal = rateKey ? parseFloat(rateKey) : null;
              const oldRateVal = existing.custom_rate ? parseFloat(existing.custom_rate) : null;
              if (newRateVal !== oldRateVal) {
                const { error: updError } = await supabase
                  .from('event_assignments')
                  .update({
                    custom_rate: newRateVal && !Number.isNaN(newRateVal) ? newRateVal : null
                  })
                  .eq('id', existing.id);
                if (updError) throw updError;
              }
            }
          }
        }
      }

      toast.success(eventData.id ? "¡Evento actualizado con éxito!" : "¡Evento creado con éxito!");
      fetchEvents();
      closeModal();
    } catch (dbError) {
      console.error("❌ SUPABASE TRANSACTION FAILED:", dbError);
      toast.error(`Error en base de datos: ${dbError.message || "Operación fallida"}`);
      throw dbError;
    }
  };

  const openDetails = (event) => {
    setSelectedEvent(event);
    setDetailsOpen(true);
  };
  const closeDetails = () => {
    setDetailsOpen(false);
    fetchEvents(true);
  };

  const handleDelete = async (id) => {
    if (!rolePermissions.canDelete) return;
    if (window.confirm("¿Estás seguro de que deseas eliminar este evento?")) {
      const { error } = await supabase.from('events').delete().eq('id', id);
      if (!error) fetchEvents();
    }
  };

  // Totales de eventos y turnos pendientes de confirmación de asistencia
  const pendingEventsCount = Object.values(pendingCountsByEvent).filter((c) => c > 0).length;
  const pendingTurnsCount = Object.values(pendingCountsByEvent).reduce((acc, c) => acc + c, 0);

  // 1. Obtener lista inteligente de AÑOS que tienen eventos (+ el año actual por defecto)
  const yearsWithEvents = [...new Set(events.map(e => e.date ? e.date.substring(0, 4) : ""))].filter(Boolean);
  if (!yearsWithEvents.includes(currentYearStr)) {
    yearsWithEvents.push(currentYearStr);
  }
  yearsWithEvents.sort((a, b) => b - a); // Mostrar años más recientes primero

  // 2. Obtener lista inteligente de MESES que tienen eventos en el año seleccionado
  const eventsForYear = selectedYear === 'all'
    ? events
    : events.filter(e => e.date && e.date.startsWith(selectedYear));
    
  const monthsWithEvents = [...new Set(eventsForYear.map(e => e.date ? e.date.substring(5, 7) : ""))].filter(Boolean);
  
  // Asegurar que el mes actual sea seleccionable si estamos en el año actual
  if (selectedYear === currentYearStr && !monthsWithEvents.includes(currentMonthStr)) {
    monthsWithEvents.push(currentMonthStr);
  }
  monthsWithEvents.sort();

  const monthNames = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  const monthOptions = monthsWithEvents.map(m => ({
    value: m,
    label: monthNames[parseInt(m) - 1]
  }));

  const filteredEvents = events.filter((e) => {
    const matchesSearch = e.name.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter ? e.status.toLowerCase() === filter : true;

    if (onlyPendingAttendance) {
      return matchesSearch && matchesFilter && (pendingCountsByEvent[e.id] || 0) > 0;
    }
    
    // Filtro por Año
    let matchesYear = true;
    if (selectedYear && selectedYear !== 'all') {
      matchesYear = e.date && e.date.startsWith(selectedYear);
    }
    
    // Filtro por Mes
    let matchesMonth = true;
    if (selectedMonth && selectedMonth !== 'all') {
      matchesMonth = e.date && e.date.substring(5, 7) === selectedMonth;
    }
    
    return matchesSearch && matchesFilter && matchesYear && matchesMonth;
  });

  const getStatusColor = (status) => {
    switch (status.toLowerCase()) {
      case "confirmado":
      case "active":
      case "activo":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
      case "completado":
      case "finalizado":
      case "completed":
        return "bg-gray-500/20 text-gray-400 border-gray-500/30";
      case "cancelado":
      case "cancelled":
        return "bg-red-500/20 text-red-300 border-red-500/30";
      case "planned":
      case "planificado":
      case "pendiente":
      default:
        return "bg-amber-500/20 text-amber-300 border-amber-500/30";
    }
  };

  return (
    <div className="p-8 min-h-screen text-white relative">
      <EventToolbar 
        onSearch={handleSearch} 
        onFilter={handleFilter} 
        onAdd={() => openModal()} 
        canCreate={rolePermissions.canCreate}
        canManageClients={user?.systemRole === "admin"}
        onManageClients={() => setIsClientModalOpen(true)} 
        selectedYear={selectedYear}
        onYearChange={(y) => {
          setSelectedYear(y);
          setOnlyPendingAttendance(false);
        }}
        yearOptions={yearsWithEvents}
        selectedMonth={selectedMonth} 
        onMonthChange={(m) => {
          setSelectedMonth(m);
          setOnlyPendingAttendance(false);
        }}
        monthOptions={monthOptions}
        pendingEventsCount={pendingEventsCount}
        pendingTurnsCount={pendingTurnsCount}
        onlyPendingAttendance={onlyPendingAttendance}
        onTogglePendingAttendance={setOnlyPendingAttendance}
      />

      {onlyPendingAttendance && (
        <div className="mb-4 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <ClockAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Mostrando <strong className="text-amber-300">{filteredEvents.length} evento(s)</strong> con turnos/asistencias pendientes de confirmación (todos los meses). Haz clic en el nombre o en el indicador para confirmar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlyPendingAttendance(false)}
            className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold transition-colors"
          >
            Volver al filtro por fecha
          </button>
        </div>
      )}

      <div className="bg-black/40 backdrop-blur-3xl border border-white/10 rounded-3xl overflow-hidden shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] relative z-10 mt-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-900/50 text-gray-400 text-sm font-semibold tracking-wider">
                <th className="p-4 pl-6">Nombre</th>
                <th className="p-4">Cliente</th>
                <th className="p-4">Fecha & Hora</th>
                <th className="p-4">Ubicación</th>
                <th className="p-4">Estado</th>
                <th className="p-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50 text-gray-200">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-sm text-gray-400 italic">
                    {isLoading ? "Cargando eventos..." : "No hay eventos para los filtros seleccionados."}
                  </td>
                </tr>
              ) : filteredEvents.map((event) => {
                const eventPendingCount = pendingCountsByEvent[event.id] || 0;
                return (
                <tr key={event.id} className="hover:bg-gray-700/20 transition-colors group">
                  <td className="p-4 pl-6">
                    <p className="font-semibold text-white group-hover:text-accent transition-colors cursor-pointer" onClick={() => openDetails(event)}>{event.name}</p>
                  </td>
                  <td className="p-4 font-medium text-gray-300">{event.client}</td>
                  <td className="p-4">
                    <p className="text-sm">{event.date}</p>
                    <p className="text-xs text-gray-500">{event.time}</p>
                  </td>
                  <td className="p-4 text-sm text-gray-300">{event.location}</td>
                  <td className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusColor(event.status)}`}>{event.status}</span>
                      {eventPendingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => openDetails(event)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 transition-colors"
                          title="Faltan asistencias por confirmar. Haz clic para revisar y confirmar."
                        >
                          <ClockAlert className="w-3 h-3 text-amber-400" />
                          <span>{eventPendingCount} sin confirmar</span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="p-4 flex items-center gap-3">
                    <button 
                      onClick={() => openModal(event)} 
                      className={`transition-colors ${!rolePermissions.canEdit ? 'opacity-50 cursor-not-allowed text-gray-500' : 'text-primary hover:text-white font-medium text-sm'}`}
                      title={!rolePermissions.canEdit ? "Disponible solo para administradores" : "Editar evento"}
                      disabled={!rolePermissions.canEdit}
                    >
                      Editar
                    </button>
                    <button 
                      onClick={() => openModal(event, true)} 
                      className={`transition-colors flex items-center gap-1 ${!rolePermissions.canCreate ? 'opacity-50 cursor-not-allowed text-gray-500' : 'text-emerald-400 hover:text-emerald-300 font-medium text-sm'}`}
                      title={!rolePermissions.canCreate ? "Disponible solo para administradores" : "Duplicar este evento"}
                      disabled={!rolePermissions.canCreate}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicar</span>
                    </button>
                    <button 
                      onClick={() => handleDelete(event.id)} 
                      className={`transition-colors ${!rolePermissions.canDelete ? 'opacity-50 cursor-not-allowed text-gray-500' : 'text-red-500 hover:text-red-300 font-medium text-sm'}`}
                      title={!rolePermissions.canDelete ? "Disponible solo para administradores" : "Eliminar evento"}
                      disabled={!rolePermissions.canDelete}
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {isModalOpen && (
        <EventModal
          isOpen={isModalOpen}
          onClose={closeModal}
          onSubmit={handleSubmit}
          userRole={user?.systemRole}
          onOpenClientManager={() => setIsClientModalOpen(true)}
          clientLocations={locations}
          initialData={editingEvent || undefined}
        />
      )}
      {detailsOpen && selectedEvent && (
        <EventDetails event={selectedEvent} isOpen={detailsOpen} onClose={closeDetails} />
      )}
      {isClientModalOpen && user?.systemRole === 'admin' && (
        <ClientLocationsModal
          isOpen={isClientModalOpen}
          onClose={() => setIsClientModalOpen(false)}
          locations={locations}
          onSave={saveLocation}
          onDelete={deleteLocation}
          userRole={user?.systemRole}
        />
      )}
    </div>
  );
}