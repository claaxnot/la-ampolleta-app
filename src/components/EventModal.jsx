import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import GlassCard from "../components/GlassCard.jsx";
import Button from "../components/Button.jsx";
import {
  X, Search, Filter, Calendar, Clock, MapPin,
  Users, ChevronLeft, ChevronRight,
  FileText, AlertTriangle, Settings, Sliders,
  Trash2, Plus, CheckCheck
} from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { toast } from "react-hot-toast";
import ClockPicker from "./ClockPicker.jsx";
import DatePicker from "./DatePicker.jsx";
import CurrencyInputCLP from "./CurrencyInputCLP.jsx";

const mallLocations = [
  { code: "PAK", address: "Av. Pdte. Kennedy 5413, Las Condes, Santiago", latitude: -33.4033686, longitude: -70.5787967, allowed_radius_meters: 300 },
  { code: "MAM", address: "Av. Américo Vespucio 399, Maipú, Región Metropolitana", latitude: -33.4814037, longitude: -70.7519018, allowed_radius_meters: 300 },
  { code: "MAE", address: "Av. Alameda Libertador Bernardo O'Higgins 3250, Estación Central", latitude: -33.4522129, longitude: -70.6797104, allowed_radius_meters: 300 },
  { code: "MAQ", address: "Av. Bernardo O'Higgins 581, Quilicura", latitude: -33.3679549, longitude: -70.7303442, allowed_radius_meters: 300 },
  { code: "AEB", address: "Gran Av. José Miguel Carrera 10375, El Bosque", latitude: -33.5536663, longitude: -70.6769562, allowed_radius_meters: 300 },
  { code: "ASA", address: "Barros Luco 105, San Antonio, Valparaíso", latitude: -33.5816088, longitude: -71.613832, allowed_radius_meters: 300 },
  { code: "ACH", address: "El Roble 770, Chillán, Ñuble", latitude: -36.6097439, longitude: -72.1007552, allowed_radius_meters: 300 },
  { code: "ACO", address: "Carlos Pratt González 913, Coronel, Bío Bío", latitude: -37.0131897, longitude: -73.1586072, allowed_radius_meters: 300 },
  { code: "PAN", address: "Av. Angamos 02170, Antofagasta", latitude: -23.6950327, longitude: -70.4162149, allowed_radius_meters: 300 },
  { code: "BOM", address: "San Ignacio 500, Quilicura, Región Metropolitana", latitude: -33.3320303, longitude: -70.7035477, allowed_radius_meters: 300 },
  { code: "CUR", address: "Av. Lomas de la Luz 4650, Curauma, Valparaíso", latitude: -33.1316449, longitude: -71.564289, allowed_radius_meters: 300 },
  { code: "COQ", address: "Camino La Cantera 2325, Coquimbo", latitude: -29.9763306, longitude: -71.2961941, allowed_radius_meters: 300 },
  { code: "CON", address: "Av. Portal San Pedro 4850, San Pedro de la Paz, Bío Bío", latitude: -36.8664577, longitude: -73.1368322, allowed_radius_meters: 300 },
  { code: "BUIN", address: "Kilómetro 37 de la Ruta 5 Sur, Buin", latitude: -33.7612571, longitude: -70.7429046, allowed_radius_meters: 300 },
  { code: "CHICUREO", address: "Avenida Chicureo 125, Chicureo, Colina", latitude: -33.2858607, longitude: -70.6785264, allowed_radius_meters: 300 },
  { code: "QUILIN", address: "Av. Américo Vespucio 3300 / Av. Quilín, Peñalolén", latitude: -33.4875358, longitude: -70.5776595, allowed_radius_meters: 300 },
  { code: "LAAMP", address: "Mahuida 956, San Bernardo", latitude: -33.5991537, longitude: -70.7119985, allowed_radius_meters: 300 }
];

const SHIFT_PRESETS = [
  { label: "Turno AM", time: "08:00", endTime: "14:00" },
  { label: "Turno PM", time: "14:00", endTime: "20:00" },
  { label: "Completo", time: "09:00", endTime: "18:00" },
  { label: "Montaje", time: "20:00", endTime: "02:00", nextDay: true }
];

const MODAL_TABS = [
  { id: "general", label: "Datos Generales", shortLabel: "Datos", icon: FileText },
  { id: "shifts", label: "Jornadas y Turnos", shortLabel: "Jornadas", icon: Calendar },
  { id: "staff", label: "Personal y Tarifas", shortLabel: "Personal", icon: Users },
  { id: "attendance", label: "Asistencia y GPS", shortLabel: "GPS", icon: MapPin }
];

// Zod Schema tolerante y flexible para evitar bloqueos silenciosos
const eventSchema = z.object({
  name: z.string().min(3, "El nombre debe tener al menos 3 caracteres"),
  client: z.string().min(2, "El nombre del cliente es obligatorio"),
  date: z.string().min(1, "Selecciona una fecha en la pestaña Jornadas y Turnos"),
  time: z.string().min(1, "La hora de inicio es obligatoria"),
  location: z.string().min(3, "La ubicación es obligatoria"),
  requiredStaff: z.coerce.number().min(1, "Debe requerir al menos 1 persona"),
  description: z.string().optional(),
  status: z.string().min(1, "El estado es obligatorio"),
  staffIds: z.array(z.string()).default([]),

  // Tipo de Evento
  type: z.string().default("Producción técnica"),

  // Campos avanzados flexibles
  supervisor_id: z.string().nullable().optional(),
  call_time: z.string().optional().or(z.literal("")),
  setup_time: z.string().optional().or(z.literal("")),
  end_time: z.string().optional().or(z.literal("")),
  priority: z.string().default("Media"),
  operational_notes: z.string().optional(),
  operational_info_pending: z.boolean().default(false),
  attendance_control_enabled: z.boolean().default(false),
  attendance_require_confirmed: z.boolean().default(true),
  latitude: z.string().nullable().optional(),
  longitude: z.string().nullable().optional(),
  allowed_radius_meters: z.preprocess((val) => val === "" || val === null || val === undefined ? 300 : Number(val), z.number().default(300)),
  ends_next_day: z.boolean().default(false),
}).refine((data) => {
  if (!data.call_time || !data.time || !data.call_time.includes(":") || !data.time.includes(":")) return true;
  return data.call_time < data.time;
}, {
  message: "La hora de presentación debe ser anterior a la hora de inicio",
  path: ["call_time"]
}).refine((data) => {
  if (!data.setup_time || !data.call_time || !data.setup_time.includes(":") || !data.call_time.includes(":")) return true;
  return data.setup_time <= data.call_time;
}, {
  message: "La hora de montaje debe ser anterior o igual a la de presentación",
  path: ["setup_time"]
}).refine((data) => {
  if (!data.end_time || !data.time || !data.end_time.includes(":") || !data.time.includes(":")) return true;
  if (data.ends_next_day) return true;
  return data.end_time > data.time;
}, {
  message: "La hora de finalización debe ser posterior a la de inicio del evento",
  path: ["end_time"]
});

export default function EventModal({
  isOpen,
  onClose,
  onSubmit,
  initialData: rawInitialData = {},
  userRole = "",
  onOpenClientManager = null,
  clientLocations = null
}) {
  const initialData = rawInitialData || {};
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors }
  } = useForm({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      name: "",
      client: "",
      date: "",
      time: "",
      location: "",
      requiredStaff: 1,
      description: "",
      status: "Planificado",
      staffIds: [],
      type: "Producción técnica",
      supervisor_id: "",
      call_time: "",
      setup_time: "",
      end_time: "",
      priority: "Media",
      operational_notes: "",
      operational_info_pending: false,
      attendance_control_enabled: false,
      attendance_require_confirmed: true,
      latitude: "",
      longitude: "",
      allowed_radius_meters: 300,
      ends_next_day: false
    }
  });

  const selectedStaffIds = watch("staffIds") || [];
  const eventNameValue = watch("name");
  const eventDate = watch("date");
  const eventStatusValue = watch("status");
  const eventType = watch("type") || "Producción técnica";
  const eventStartTime = watch("time");
  const clientValue = watch("client");
  const attendanceControlEnabled = watch("attendance_control_enabled");
  const prevInitialClientRef = useRef("");

  const [activeTab, setActiveTab] = useState("general");
  const [staffSearch, setStaffSearch] = useState("");
  const [staffRole, setStaffRole] = useState("");
  const [showOnlyAvailable, setShowOnlyAvailable] = useState(false);
  const [dbStaff, setDbStaff] = useState([]);
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [assignedStaffMap, setAssignedStaffMap] = useState({});
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [customRates, setCustomRates] = useState({});
  const [fullDayRates, setFullDayRates] = useState({});
  const [customLabelRates, setCustomLabelRates] = useState({});

  const getShiftRateGroup = (day) => {
    const rawLabel = (day?.notes || "").trim();
    const normalized = rawLabel.toLowerCase().replace(/\s+/g, " ");

    if (!normalized) {
      return { type: "normal", key: "normal", label: "Turno AM / PM" };
    }
    if (normalized.includes("completo")) {
      return { type: "full", key: "full", label: "Turno Completo" };
    }
    // Agrupar exclusivamente Turno AM y Turno PM en la tarifa normal compartida
    if (/^(?:(?:turno|jornada)\s+)?(am|pm)(?:\s+\d+)?$/i.test(normalized)) {
      return { type: "normal", key: "normal", label: "Turno AM / PM" };
    }
    // Etiquetas genéricas autogeneradas sin nombre personalizado (ej. "Día 2", "Turno 3")
    if (/^(?:día|dia|turno|jornada)\s*\d+$/i.test(normalized)) {
      return { type: "normal", key: "normal", label: "Turno AM / PM" };
    }
    // Turno personalizado: cada nombre distinto mantiene su propia tarifa agrupada por nombre
    return {
      type: "custom",
      key: `custom:${normalized}`,
      label: rawLabel
    };
  };

  const isFullDayShift = (day) => getShiftRateGroup(day).type === "full";

  const [days, setDays] = useState([
    { date: "", time: "10:00", end_time: "18:00", ends_next_day: false, call_time: "", setup_time: "", status: "Planificado", notes: "" }
  ]);
  const [staffDays, setStaffDays] = useState({});
  const [activeShiftTab, setActiveShiftTab] = useState(0);
  const [consolidateAccountingMonth, setConsolidateAccountingMonth] = useState(true);

  const safeShiftTab = Math.max(0, Math.min(activeShiftTab, days.length - 1));
  const selectedDay = days[safeShiftTab] || days[0];
  const activeShiftDate = selectedDay?.date || eventDate;

  const formatDateShort = (dateStr) => {
    if (!dateStr || !dateStr.includes("-")) return "Sin fecha";
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  const handleDayChange = (index, field, value) => {
    setDays(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const addShiftSameDay = () => {
    const baseDay = days[safeShiftTab] || days[days.length - 1];
    const dateVal = baseDay?.date || new Date().toISOString().split("T")[0];
    const lastEndTime = baseDay?.end_time || "14:00";
    const [h, m] = (lastEndTime || "14:00").split(":");
    const endH = Math.min(23, parseInt(h || "14", 10) + 6);
    const suggestedEndTime = `${String(endH).padStart(2, "0")}:${m || "00"}`;

    const newIdx = days.length;
    setDays(prev => {
      const updated = [...prev];
      if (updated.length === 1 && (!updated[0].notes || updated[0].notes === "Turno 1")) {
        updated[0] = {
          ...updated[0],
          notes: "Turno AM",
          time: updated[0].time || "08:00",
          end_time: updated[0].end_time || "14:00"
        };
      }
      return [
        ...updated,
        {
          date: dateVal,
          time: lastEndTime,
          end_time: suggestedEndTime,
          ends_next_day: false,
          call_time: "",
          setup_time: "",
          status: "Planificado",
          notes: updated.length === 1 && updated[0].notes === "Turno AM" ? "Turno PM" : `Turno ${newIdx + 1}`
        }
      ];
    });
    setActiveShiftTab(newIdx);
  };

  const addDayNextDay = () => {
    const lastDay = days[days.length - 1];
    let nextDateStr = "";
    if (lastDay && lastDay.date) {
      const parts = lastDay.date.split("-");
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        d.setDate(d.getDate() + 1);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const dayVal = String(d.getDate()).padStart(2, "0");
        nextDateStr = `${y}-${m}-${dayVal}`;
      }
    } else {
      nextDateStr = new Date().toISOString().split("T")[0];
    }

    const newIdx = days.length;
    setDays(prev => [
      ...prev,
      {
        date: nextDateStr,
        time: lastDay?.time || "10:00",
        end_time: lastDay?.end_time || "18:00",
        ends_next_day: !!lastDay?.ends_next_day,
        call_time: lastDay?.call_time || "",
        setup_time: lastDay?.setup_time || "",
        status: "Planificado",
        notes: lastDay?.notes && ["Turno AM", "Turno PM", "Completo", "Montaje"].includes(lastDay.notes)
          ? lastDay.notes
          : `Día ${newIdx + 1}`
      }
    ]);
    setActiveShiftTab(newIdx);
  };

  const removeDay = (index) => {
    if (days.length <= 1) return;
    setDays(prev => prev.filter((_, idx) => idx !== index));
    setStaffDays(prev => {
      const copy = {};
      Object.keys(prev).forEach(staffId => {
        const assigned = prev[staffId] || [];
        const updated = assigned
          .filter(idx => idx !== index)
          .map(idx => (idx > index ? idx - 1 : idx));
        if (updated.length > 0) {
          copy[staffId] = updated;
        }
      });
      const allSelected = Object.keys(copy).filter(sId => (copy[sId] || []).length > 0);
      setValue("staffIds", allSelected, { shouldDirty: true, shouldValidate: true });
      return copy;
    });
    setActiveShiftTab(prev => Math.max(0, Math.min(prev, days.length - 2)));
  };

  const copyStaffFromTab = (fromIdx, toIdx) => {
    setStaffDays(prev => {
      const copy = { ...prev };
      const staffInFrom = Object.keys(copy).filter(id => (copy[id] || []).includes(fromIdx));
      Object.keys(copy).forEach(id => {
        const list = copy[id] || [];
        if (staffInFrom.includes(id)) {
          if (!list.includes(toIdx)) copy[id] = [...list, toIdx];
        } else {
          copy[id] = list.filter(d => d !== toIdx);
        }
      });
      const all = Object.keys(copy).filter(sId => (copy[sId] || []).length > 0);
      setValue("staffIds", all, { shouldDirty: true, shouldValidate: true });
      return copy;
    });
    const fromName = days[fromIdx]?.notes || `Jornada ${fromIdx + 1}`;
    const toName = days[toIdx]?.notes || `Jornada ${toIdx + 1}`;
    toast.success(`Personal de "${fromName}" copiado a "${toName}"`);
  };

  const applyCurrentShiftStaffToAll = () => {
    const staffInCurrent = Object.keys(staffDays).filter(id => (staffDays[id] || []).includes(safeShiftTab));
    if (staffInCurrent.length === 0) {
      toast.error("No hay personal seleccionado en el turno actual para replicar.");
      return;
    }
    const allIndices = days.map((_, idx) => idx);
    setStaffDays(prev => {
      const copy = { ...prev };
      staffInCurrent.forEach(id => {
        copy[id] = [...allIndices];
      });
      const all = Object.keys(copy).filter(sId => (copy[sId] || []).length > 0);
      setValue("staffIds", all, { shouldDirty: true, shouldValidate: true });
      return copy;
    });
    toast.success(`${staffInCurrent.length} trabajador(es) asignados a las ${days.length} jornadas.`);
  };

  // Sync first day details back to React Hook Form for schema validations & parent compatibility
  useEffect(() => {
    if (days[0]) {
      setValue("date", days[0].date || "", { shouldValidate: true, shouldDirty: true });
      setValue("time", days[0].time || "", { shouldValidate: true, shouldDirty: true });
      setValue("ends_next_day", !!days[0].ends_next_day, { shouldValidate: true });
      setValue("end_time", days[0].end_time || "", { shouldValidate: true });
      setValue("call_time", days[0].call_time || "", { shouldValidate: true });
      setValue("setup_time", days[0].setup_time || "", { shouldValidate: true });
    }
  }, [days, setValue]);

  useEffect(() => {
    const fetchStaff = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, name, role, monto_transferencia, email")
        .eq("status", "Activo")
        .neq("email", "admin@laampolleta.tv");
      if (data) setDbStaff(data);
    };
    fetchStaff();
  }, []);

  // Autocompletado inteligente al cambiar Tipo de Evento (solo al crear evento nuevo para no sobreescribir ediciones)
  useEffect(() => {
    if (!isOpen || initialData?.id) return;

    if (eventType === "Anfitrionas" || eventType === "Promotoría") {
      setValue("priority", "Baja");
      if (eventStartTime && eventStartTime.includes(":")) {
        const [h, m] = eventStartTime.split(":");
        let hr = parseInt(h, 10);
        let min = parseInt(m, 10) - 30;
        if (min < 0) {
          min += 60;
          hr = (hr - 1 + 24) % 24;
        }
        const callTimeSuggest = `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        setValue("call_time", callTimeSuggest);
      }
    } else if (eventType === "Producción técnica" || eventType === "Streaming") {
      setValue("priority", "Media");
    }
  }, [eventType, setValue, isOpen, eventStartTime, initialData?.id]);

  // Autocompletado inteligente por código de Mall
  useEffect(() => {
    if (!isOpen || !clientValue) return;
    if (prevInitialClientRef.current === clientValue) return;

    const codeTrimmed = clientValue.trim().toUpperCase();
    const activeLocations = clientLocations && clientLocations.length > 0 ? clientLocations : mallLocations;
    const match = activeLocations.find(loc => loc.code.toUpperCase() === codeTrimmed);

    if (match) {
      setValue("location", match.address, { shouldDirty: true });
      setValue("latitude", String(match.latitude), { shouldDirty: true });
      setValue("longitude", String(match.longitude), { shouldDirty: true });
      setValue("allowed_radius_meters", match.allowed_radius_meters, { shouldDirty: true });
      setValue("attendance_control_enabled", true, { shouldDirty: true });

      if (clientValue !== match.code) {
        setValue("client", match.code, { shouldDirty: true });
      }

      toast.success(`Código de Mall "${match.code}" detectado. Datos de ubicación autocompletados.`, {
        id: "mall-autocomplete-toast",
        duration: 3000
      });
    }
  }, [clientValue, isOpen, setValue, clientLocations]);

  // Availability check for the currently selected shift date
  useEffect(() => {
    if (!isOpen) return;

    const fetchAvailabilityAndAssignments = async () => {
      if (!activeShiftDate) {
        setAvailabilityMap({});
        setAssignedStaffMap({});
        return;
      }
      setIsLoadingAvailability(true);
      try {
        const { data: availData } = await supabase
          .from("staff_availability")
          .select("staff_id, status")
          .eq("date", activeShiftDate);

        const newAvailMap = {};
        if (availData) {
          availData.forEach(item => {
            newAvailMap[item.staff_id] = item.status;
          });
        }
        setAvailabilityMap(newAvailMap);

        const { data: daysOnDate } = await supabase
          .from("event_days")
          .select("id, event_id")
          .eq("date", activeShiftDate);

        const { data: eventsOnDate } = await supabase
          .from("events")
          .select("id")
          .eq("date", activeShiftDate);

        const eventIds = [
          ...new Set([
            ...(eventsOnDate ? eventsOnDate.map(e => e.id) : []),
            ...(daysOnDate ? daysOnDate.map(d => d.event_id) : [])
          ])
        ].filter(Boolean);

        const newAssignedMap = {};
        if (eventIds.length > 0) {
          const { data: assignmentsOnDate } = await supabase
            .from("event_assignments")
            .select("staff_id, event_id, event_day_id")
            .in("event_id", eventIds);

          const matchingDayIds = new Set((daysOnDate || []).map(d => d.id));
          if (assignmentsOnDate) {
            assignmentsOnDate.forEach(a => {
              if (initialData?.id && a.event_id === initialData.id) return;
              if (!a.event_day_id || matchingDayIds.has(a.event_day_id)) {
                newAssignedMap[a.staff_id] = true;
              }
            });
          }
        }
        setAssignedStaffMap(newAssignedMap);
      } catch (err) {
        console.error("Error al obtener la disponibilidad:", err);
      } finally {
        setIsLoadingAvailability(false);
      }
    };

    fetchAvailabilityAndAssignments();
  }, [activeShiftDate, isOpen, initialData?.id]);

  const activeStaff = dbStaff;
  const uniqueRoles = [...new Set(activeStaff.map(s => s.role?.toLowerCase() || ""))].filter(Boolean);

  const getStaffStatus = (staffId) => {
    if (assignedStaffMap[staffId]) return "En evento";
    const avail = availabilityMap[staffId];
    if (avail === "busy") return "No disponible";
    return "Disponible";
  };

  const filteredStaff = activeStaff.filter(s => {
    const matchesSearch = s.name?.toLowerCase().includes(staffSearch.toLowerCase());
    const matchesRole = staffRole === "" ? true : s.role?.toLowerCase() === staffRole;

    const isCheckedInTab = (staffDays[s.id] || []).includes(safeShiftTab);
    const status = getStaffStatus(s.id);
    const passesAvailability = !showOnlyAvailable || !activeShiftDate || isCheckedInTab || status === "Disponible";

    return matchesSearch && matchesRole && passesAvailability;
  });

  const prevOpenRef = useRef(false);
  const prevInitialIdRef = useRef(null);
  const hasInitializedDraftRef = useRef(false);
  const draftTimerRef = useRef(null);
  const [draftRestored, setDraftRestored] = useState(false);

  const draftKey = `ampolleta_event_draft_v1_${
    initialData?.id || (initialData?.duplicateFromId ? `dup_${initialData.duplicateFromId}` : "new")
  }`;

  const clearDraft = React.useCallback((targetKey = draftKey) => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    try {
      localStorage.removeItem(targetKey);
      sessionStorage.removeItem("ampolleta_open_event_modal_v1");
    } catch {
      // ignore storage errors
    }
    setDraftRestored(false);
  }, [draftKey]);

  const loadCleanInitialData = React.useCallback(() => {
    hasInitializedDraftRef.current = false;
    setDraftRestored(false);

    if (initialData && Object.keys(initialData).length > 0) {
      prevInitialClientRef.current = initialData.client || "";
      reset({
        name: initialData.name || "",
        client: initialData.client || "",
        date: initialData.date || "",
        time: initialData.time || "",
        location: initialData.location || "",
        requiredStaff: initialData.required_staff || initialData.requiredStaff || 1,
        description: initialData.description || "",
        status: initialData.status || "Planificado",
        staffIds: [],
        type: initialData.type || "Producción técnica",
        supervisor_id: initialData.supervisor_id || "",
        call_time: initialData.call_time || "",
        setup_time: initialData.setup_time || "",
        end_time: initialData.end_time || "",
        priority: initialData.priority || "Media",
        operational_notes: initialData.operational_notes || "",
        operational_info_pending: initialData.operational_info_pending || false,
        attendance_control_enabled: initialData.attendance_control_enabled || false,
        attendance_require_confirmed: initialData.attendance_require_confirmed !== false,
        latitude: initialData.latitude !== null && initialData.latitude !== undefined ? String(initialData.latitude) : "",
        longitude: initialData.longitude !== null && initialData.longitude !== undefined ? String(initialData.longitude) : "",
        allowed_radius_meters: initialData.allowed_radius_meters !== null && initialData.allowed_radius_meters !== undefined ? initialData.allowed_radius_meters : 300
      });

      setConsolidateAccountingMonth(
        initialData.consolidate_accounting_month !== undefined
          ? initialData.consolidate_accounting_month !== false
          : true
      );

      const targetIdForAssignments = initialData?.id || initialData?.duplicateFromId;
      if (targetIdForAssignments) {
        supabase
          .from("event_days")
          .select("*")
          .eq("event_id", targetIdForAssignments)
          .order("date", { ascending: true })
          .order("start_time", { ascending: true })
          .then(({ data: daysData }) => {
            let loadedDays = [];
            if (daysData && daysData.length > 0) {
              loadedDays = daysData.map(d => {
                const startTimeStr = d.start_time ? d.start_time.substring(0, 5) : "10:00";
                const endTimeStr = d.end_time ? d.end_time.substring(0, 5) : "18:00";
                return {
                  id: d.id,
                  date: d.date,
                  time: startTimeStr,
                  end_time: endTimeStr,
                  ends_next_day: startTimeStr > endTimeStr,
                  call_time: d.call_time ? d.call_time.substring(0, 5) : "",
                  setup_time: d.setup_time ? d.setup_time.substring(0, 5) : "",
                  status: d.status,
                  notes: d.notes || ""
                };
              });
              if (initialData.isDuplicate) {
                setDays(loadedDays.map(d => ({ ...d, id: undefined })));
              } else {
                setDays(loadedDays);
              }
            } else {
              const initialTime = initialData.time ? initialData.time.substring(0, 5) : "10:00";
              const initialEndTime = initialData.end_time ? initialData.end_time.substring(0, 5) : "18:00";
              loadedDays = [{
                date: initialData.date || "",
                time: initialTime,
                end_time: initialEndTime,
                ends_next_day: initialTime > initialEndTime,
                call_time: initialData.call_time ? initialData.call_time.substring(0, 5) : "",
                setup_time: initialData.setup_time ? initialData.setup_time.substring(0, 5) : "",
                status: initialData.status || "Planificado",
                notes: ""
              }];
              setDays(loadedDays);
            }

            if (loadedDays[0]) {
              setValue("date", loadedDays[0].date || "");
              setValue("time", loadedDays[0].time || "");
              setValue("ends_next_day", !!loadedDays[0].ends_next_day);
            }

            supabase
              .from("event_assignments")
              .select("staff_id, event_day_id, custom_rate")
              .eq("event_id", targetIdForAssignments)
              .then(({ data: assignData }) => {
                if (assignData) {
                  setValue("staffIds", [...new Set(assignData.map(a => a.staff_id))]);
                  const normalRatesMap = {};
                  const fullRatesMap = {};
                  const labelRatesMap = {};
                  const sDays = {};

                  assignData.forEach(a => {
                    const dayIdx = a.event_day_id
                      ? loadedDays.findIndex(d => d.id === a.event_day_id)
                      : (loadedDays.length === 1 ? 0 : -1);

                    if (dayIdx !== -1) {
                      if (!sDays[a.staff_id]) sDays[a.staff_id] = [];
                      sDays[a.staff_id].push(dayIdx);
                    }

                    if (a.custom_rate !== null && a.custom_rate !== undefined) {
                      const rateStr = String(Math.round(Number(a.custom_rate)));
                      const group = dayIdx !== -1 ? getShiftRateGroup(loadedDays[dayIdx]) : { type: "normal", key: "normal" };
                      if (group.type === "full") {
                        fullRatesMap[a.staff_id] = rateStr;
                      } else if (group.type === "custom") {
                        if (!labelRatesMap[a.staff_id]) labelRatesMap[a.staff_id] = {};
                        labelRatesMap[a.staff_id][group.key] = rateStr;
                      } else {
                        normalRatesMap[a.staff_id] = rateStr;
                      }
                    }
                  });

                  setCustomRates(normalRatesMap);
                  setFullDayRates(fullRatesMap);
                  setCustomLabelRates(labelRatesMap);
                  setStaffDays(sDays);
                }
                hasInitializedDraftRef.current = true;
              });
          });
      } else {
        hasInitializedDraftRef.current = true;
      }
    } else {
      prevInitialClientRef.current = "";
      setCustomRates({});
      setFullDayRates({});
      setCustomLabelRates({});
      setStaffDays({});
      setConsolidateAccountingMonth(true);
      const defaultDay = {
        date: "",
        time: "10:00",
        end_time: "18:00",
        ends_next_day: false,
        call_time: "",
        setup_time: "",
        status: "Planificado",
        notes: ""
      };
      setDays([defaultDay]);
      reset({
        name: "",
        client: "",
        date: "",
        time: "",
        location: "",
        requiredStaff: 1,
        description: "",
        status: "Planificado",
        staffIds: [],
        type: "Producción técnica",
        supervisor_id: "",
        call_time: "",
        setup_time: "",
        end_time: "",
        priority: "Media",
        operational_notes: "",
        operational_info_pending: false,
        attendance_control_enabled: false,
        attendance_require_confirmed: true,
        latitude: "",
        longitude: "",
        allowed_radius_meters: 300,
        ends_next_day: false
      });
      hasInitializedDraftRef.current = true;
    }
  }, [initialData, reset, setValue]);

  // Sync initial data (or restore local draft) when opening
  useEffect(() => {
    if (isOpen) {
      const initialId = initialData?.id || initialData?.duplicateFromId || null;
      const isFirstOpen = !prevOpenRef.current;
      const isDifferentRecord = initialId !== prevInitialIdRef.current;

      if (isFirstOpen || isDifferentRecord) {
        prevInitialIdRef.current = initialId;
        setActiveTab("general");
        setActiveShiftTab(0);
        setStaffSearch("");
        setStaffRole("");
        setShowOnlyAvailable(false);
        setIsSubmittingForm(false);

        let restored = false;
        try {
          const rawDraft = localStorage.getItem(draftKey);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft);
            const isRecent = parsed?.savedAt && Date.now() - parsed.savedAt < 24 * 60 * 60 * 1000;
            if (isRecent && parsed?.formValues) {
              prevInitialClientRef.current = parsed.formValues.client || "";
              reset(parsed.formValues);
              if (Array.isArray(parsed.days) && parsed.days.length > 0) setDays(parsed.days);
              if (parsed.staffDays) setStaffDays(parsed.staffDays);
              if (parsed.customRates) setCustomRates(parsed.customRates);
              if (parsed.fullDayRates) setFullDayRates(parsed.fullDayRates);
              if (parsed.customLabelRates) setCustomLabelRates(parsed.customLabelRates);
              if (parsed.consolidateAccountingMonth !== undefined) {
                setConsolidateAccountingMonth(parsed.consolidateAccountingMonth !== false);
              }
              setDraftRestored(true);
              hasInitializedDraftRef.current = true;
              restored = true;
            }
          }
        } catch {
          // ignore corrupted drafts
        }

        if (!restored) {
          loadCleanInitialData();
        }
      }
    }
    prevOpenRef.current = isOpen;
    if (!isOpen) {
      prevInitialIdRef.current = null;
      hasInitializedDraftRef.current = false;
    }
  }, [isOpen, initialData?.id, initialData?.duplicateFromId, draftKey, loadCleanInitialData, reset]);

  const scheduleDraftSave = React.useCallback(() => {
    if (!isOpen || !hasInitializedDraftRef.current) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      try {
        const formValues = getValues();
        const hasContent =
          Boolean(initialData?.id || initialData?.duplicateFromId) ||
          Boolean(formValues.name?.trim() || formValues.client?.trim() || formValues.location?.trim()) ||
          days.length > 1 ||
          Boolean(days[0]?.date) ||
          Object.keys(staffDays).length > 0;

        if (!hasContent) return;

        localStorage.setItem(
          draftKey,
          JSON.stringify({
            savedAt: Date.now(),
            formValues,
            days,
            staffDays,
            customRates,
            fullDayRates,
            customLabelRates,
            consolidateAccountingMonth
          })
        );
        sessionStorage.setItem(
          "ampolleta_open_event_modal_v1",
          JSON.stringify({
            draftKey,
            snapshot: initialData || null
          })
        );
      } catch {
        // ignore storage quota errors
      }
    }, 350);
  }, [isOpen, draftKey, initialData, getValues, days, staffDays, customRates, fullDayRates, customLabelRates, consolidateAccountingMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const subscription = watch(() => {
      scheduleDraftSave();
    });
    return () => subscription.unsubscribe();
  }, [isOpen, watch, scheduleDraftSave]);

  useEffect(() => {
    scheduleDraftSave();
  }, [days, staffDays, customRates, fullDayRates, customLabelRates, consolidateAccountingMonth, scheduleDraftSave]);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const handleExplicitClose = () => {
    clearDraft();
    onClose();
  };

  const onSubmitForm = async (data) => {
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      if (!d.date) {
        setActiveTab("shifts");
        setActiveShiftTab(i);
        toast.error(`Falta seleccionar la fecha en la Jornada ${i + 1}.`);
        return;
      }
      if (d.time && d.end_time && d.end_time <= d.time && !d.ends_next_day) {
        setActiveTab("shifts");
        setActiveShiftTab(i);
        toast.error(`En la Jornada ${i + 1}, confirma si la jornada termina al día siguiente (+1 día).`);
        return;
      }
    }

    const eventData = { ...data };
    if (initialData?.id) eventData.id = initialData.id;
    eventData.staffIds = data.staffIds || [];

    // Resolver tarifas por jornada (${staffId}_${dayIdx}):
    // 1) AM/PM (normal), 2) Turno Completo (x2 por defecto), 3) Personalizados agrupados por nombre exacto
    const resolvedCustomRates = {};
    eventData.staffIds.forEach((staffId) => {
      const staff = dbStaff.find((s) => s.id === staffId);
      const baseline = staff?.monto_transferencia ? parseInt(staff.monto_transferencia, 10) : 25000;

      const rawNormal = customRates[staffId];
      const hasNormalOverride = rawNormal !== undefined && rawNormal !== "" && !Number.isNaN(Number(rawNormal));
      const effectiveNormal = hasNormalOverride ? parseInt(rawNormal, 10) : baseline;

      const rawFull = fullDayRates[staffId];
      const hasFullOverride = rawFull !== undefined && rawFull !== "" && !Number.isNaN(Number(rawFull));
      const effectiveFullDay = hasFullOverride ? parseInt(rawFull, 10) : effectiveNormal * 2;

      const staffCustomLabels = customLabelRates[staffId] || {};

      const assignedIdxs = staffDays[staffId] && staffDays[staffId].length > 0
        ? staffDays[staffId]
        : days.map((_, idx) => idx);

      assignedIdxs.forEach((dayIdx) => {
        const group = getShiftRateGroup(days[dayIdx]);
        if (group.type === "full") {
          resolvedCustomRates[`${staffId}_${dayIdx}`] = String(effectiveFullDay);
        } else if (group.type === "custom") {
          const rawCustom = staffCustomLabels[group.key];
          const hasCustomOverride = rawCustom !== undefined && rawCustom !== "" && !Number.isNaN(Number(rawCustom));
          if (hasCustomOverride) {
            resolvedCustomRates[`${staffId}_${dayIdx}`] = String(parseInt(rawCustom, 10));
          }
        } else if (hasNormalOverride) {
          resolvedCustomRates[`${staffId}_${dayIdx}`] = String(effectiveNormal);
        }
      });
    });

    eventData.customRates = resolvedCustomRates;
    eventData.isAdvancedActive = true;
    eventData.consolidate_accounting_month = consolidateAccountingMonth;

    const mainStatus = data.status || "Planificado";
    eventData.days = days.map(d => ({ ...d, status: mainStatus }));
    eventData.staffDays = staffDays;

    setIsSubmittingForm(true);
    try {
      await onSubmit(eventData);
      clearDraft();
      onClose();
    } catch (err) {
      console.error("❌ [SUBMIT TRANSACTION ERROR] - Error al guardar evento:", err);
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSubmit(
      (data) => {
        onSubmitForm(data);
      },
      (formErrors) => {
        console.error("❌ [VALIDATION FAILED] - Errores de Zod detectados:", formErrors);
        const errorKeys = Object.keys(formErrors);
        const firstErrorKey = errorKeys[0];
        const firstErrorMessage = formErrors[firstErrorKey]?.message || "Verifica los campos obligatorios";

        // Auto-focus the tab containing the validation error
        if (["date", "time", "end_time", "call_time", "setup_time", "ends_next_day"].includes(firstErrorKey)) {
          setActiveTab("shifts");
        } else if (["latitude", "longitude", "allowed_radius_meters"].includes(firstErrorKey)) {
          setActiveTab("attendance");
        } else {
          setActiveTab("general");
        }

        toast.error(`Error de validación: ${firstErrorMessage}`, {
          duration: 4000,
          position: "top-center",
          style: {
            background: "#1f2937",
            color: "#f87171",
            border: "1px solid rgba(248, 113, 113, 0.2)"
          }
        });
      }
    )(e);
  };

  const toggleStaff = (id) => {
    const currDays = staffDays[id] || [];
    const isAssignedInTab = currDays.includes(safeShiftTab);

    if (isAssignedInTab) {
      const nextDays = currDays.filter(idx => idx !== safeShiftTab);
      const updatedStaffDays = { ...staffDays, [id]: nextDays };
      setStaffDays(updatedStaffDays);

      const allSelected = Object.keys(updatedStaffDays).filter(sId => (updatedStaffDays[sId] || []).length > 0);
      setValue("staffIds", allSelected, { shouldDirty: true, shouldValidate: true });

      if (nextDays.length === 0) {
        setCustomRates(prev => {
          const copy = { ...prev };
          delete copy[id];
          delete copy[`${id}_${safeShiftTab}`];
          return copy;
        });
        setFullDayRates(prev => {
          const copy = { ...prev };
          delete copy[id];
          return copy;
        });
        setCustomLabelRates(prev => {
          const copy = { ...prev };
          delete copy[id];
          return copy;
        });
      } else {
        setCustomRates(prev => {
          const copy = { ...prev };
          delete copy[`${id}_${safeShiftTab}`];
          return copy;
        });
      }
    } else {
      const staff = dbStaff.find(s => s.id === id);
      const status = getStaffStatus(id);

      if (status === "En evento") {
        const confirmAssign = window.confirm(
          `⚠️ ADVERTENCIA OPERACIONAL:\n\n¿Estás seguro de que quieres asignar a "${staff?.name || "este trabajador"}"?\nYa cuenta con otro evento asignado para este mismo día.`
        );
        if (!confirmAssign) return;
      } else if (status === "No disponible") {
        const confirmAssign = window.confirm(
          `⚠️ ADVERTENCIA DE DISPONIBILIDAD:\n\n¿Estás seguro de que quieres asignar a "${staff?.name || "este trabajador"}"?\nHa marcado este día como NO disponible en su calendario.`
        );
        if (!confirmAssign) return;
      }

      const nextDays = [...currDays, safeShiftTab];
      const updatedStaffDays = { ...staffDays, [id]: nextDays };
      setStaffDays(updatedStaffDays);

      const allSelected = Object.keys(updatedStaffDays).filter(sId => (updatedStaffDays[sId] || []).length > 0);
      setValue("staffIds", allSelected, { shouldDirty: true, shouldValidate: true });
    }
  };

  // Tab error indicators
  const hasGeneralErrors = Boolean(errors.name || errors.client || errors.location || errors.requiredStaff);
  const hasShiftErrors =
    Boolean(errors.date || errors.time || errors.end_time || errors.call_time || errors.setup_time) ||
    days.some(d => !d.date || (d.time && d.end_time && d.end_time <= d.time && !d.ends_next_day));

  const currentTabIndex = MODAL_TABS.findIndex(t => t.id === activeTab);
  const goToPrevTab = () => {
    if (currentTabIndex > 0) setActiveTab(MODAL_TABS[currentTabIndex - 1].id);
  };
  const goToNextTab = () => {
    if (currentTabIndex < MODAL_TABS.length - 1) setActiveTab(MODAL_TABS[currentTabIndex + 1].id);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 flex items-center justify-center z-50 bg-black/85 backdrop-blur-sm p-3 sm:p-4 md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="relative w-full max-w-5xl"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <GlassCard className="p-0 relative border border-white/10 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden bg-[#0d121d]/95">
              <form onSubmit={handleFormSubmit} className="flex flex-col max-h-[92vh] min-h-0">
                {/* STICKY HEADER + NAVIGATION TABS */}
                <div className="px-3.5 pt-3.5 pb-3 sm:px-6 sm:pt-4 border-b border-white/10 bg-white/[0.02] shrink-0 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                        <Calendar className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base sm:text-xl font-black text-white tracking-tight">
                            {initialData?.id ? "Editar Evento" : initialData?.isDuplicate ? "Duplicar Evento" : "Crear Nuevo Evento"}
                          </h2>
                          {eventStatusValue && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {eventStatusValue}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] sm:text-xs text-gray-400 truncate mt-0.5">
                          {eventNameValue || "Nuevo evento"}
                          {clientValue ? ` · ${clientValue}` : ""}
                          {` · ${days.length} ${days.length === 1 ? "jornada" : "jornadas"}`}
                          {` · ${selectedStaffIds.length} staff`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleExplicitClose}
                      className="text-gray-400 hover:text-white transition-colors p-1.5 bg-white/5 rounded-full hover:bg-white/10 shrink-0"
                      aria-label="Cerrar modal"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {draftRestored && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                      <span>📝 Borrador recuperado automáticamente para que no pierdas tus cambios.</span>
                      <button
                        type="button"
                        onClick={() => {
                          clearDraft();
                          loadCleanInitialData();
                        }}
                        className="font-bold text-amber-300 hover:text-white underline shrink-0"
                      >
                        Descartar borrador
                      </button>
                    </div>
                  )}

                  {/* Section Tabs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                    {MODAL_TABS.map((tab, idx) => {
                      const Icon = tab.icon;
                      const isActive = activeTab === tab.id;
                      const showDotError =
                        (tab.id === "general" && hasGeneralErrors) ||
                        (tab.id === "shifts" && hasShiftErrors);

                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all border flex items-center justify-center gap-1.5 sm:gap-2 min-w-0 relative ${
                            isActive
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md ring-1 ring-amber-500/20"
                              : "bg-black/30 text-gray-400 border-white/5 hover:bg-white/5 hover:text-gray-200"
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? "text-amber-400" : "text-gray-500"}`} />
                          <span className="sm:hidden truncate">{idx + 1}. {tab.shortLabel}</span>
                          <span className="hidden sm:inline truncate">{idx + 1}. {tab.label}</span>
                          {tab.id === "shifts" && (
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold shrink-0 ${
                              isActive ? "bg-amber-400/25 text-amber-200" : "bg-white/10 text-gray-300"
                            }`}>
                              {days.length}
                            </span>
                          )}
                          {tab.id === "staff" && (
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold shrink-0 ${
                              selectedStaffIds.length > 0
                                ? isActive ? "bg-amber-400/25 text-amber-200" : "bg-emerald-500/20 text-emerald-300"
                                : "bg-white/10 text-gray-400"
                            }`}>
                              {selectedStaffIds.length}
                            </span>
                          )}
                          {tab.id === "attendance" && attendanceControlEnabled && (
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Control GPS activo" />
                          )}
                          {showDotError && (
                            <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse shrink-0" title="Campos pendientes o inválidos" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SCROLLABLE TAB BODY (All tabs stay mounted via hidden/block so RHF never loses inputs) */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar p-3.5 sm:p-6 min-h-0">

                  {/* ================= TAB 1: DATOS GENERALES ================= */}
                  <div className={activeTab === "general" ? "block space-y-5" : "hidden"}>
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      {/* Left Column: Event Core Identity */}
                      <div className="lg:col-span-7 bg-black/25 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2.5">
                          <FileText className="w-4 h-4 text-amber-400" />
                          <h3 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                            Información Principal del Evento
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="flex flex-col">
                            <label className="text-amber-400 mb-1.5 text-xs font-bold uppercase tracking-wider flex items-center gap-1" htmlFor="type">
                              <Sliders className="w-3.5 h-3.5" /> Tipo de Evento
                            </label>
                            <select
                              id="type"
                              {...register("type")}
                              className="w-full bg-gray-800/80 border border-amber-500/30 rounded-xl p-2.5 text-sm text-amber-300 font-bold focus:outline-none focus:border-amber-500 transition-colors"
                            >
                              <option value="Producción técnica">Producción técnica</option>
                              <option value="Evento corporativo">Evento corporativo</option>
                              <option value="Activación">Activación</option>
                              <option value="Anfitrionas">Anfitrionas (Modelo/Promotora)</option>
                              <option value="Promotoría">Promotoría</option>
                              <option value="Streaming">Streaming / Streaming Live</option>
                              <option value="Montaje/Desmontaje">Montaje / Desmontaje</option>
                              <option value="CCTV">CCTV</option>
                              <option value="Encuestadores/as">Encuestadores/as</option>
                              <option value="Flete/transporte">Flete / Transporte</option>
                              <option value="Instalación/es">Instalación/es</option>
                              <option value="Reciclaje/Basura">Reciclaje/Basura</option>
                              <option value="Traslado a Vertedero">Traslado a Vertedero</option>
                              <option value="Servicios Especiales">Servicios Especiales</option>
                              <option value="Servicios Fotografía">Servicios Fotografía</option>
                              <option value="Visita Técnica">Visita Técnica</option>
                              <option value="Otro">Otro</option>
                            </select>
                          </div>

                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="name">Nombre del Evento *</label>
                            <input
                              id="name"
                              placeholder="Ej: Arauco Talentos..."
                              {...register("name")}
                              className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.name ? "border-red-500 focus:ring-red-500" : "border-gray-700"}`}
                            />
                            {errors.name && <span className="text-red-400 text-xs mt-1">{errors.name.message}</span>}
                          </div>

                          <div className="flex flex-col">
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-gray-300 text-xs font-semibold" htmlFor="client">
                                Cliente (Código) *
                              </label>
                              {userRole === "admin" && onOpenClientManager && (
                                <button
                                  type="button"
                                  onClick={onOpenClientManager}
                                  className="text-amber-400 hover:text-amber-300 text-[11px] font-medium flex items-center gap-1 transition-colors"
                                  title="Gestionar catálogo de clientes y recintos"
                                >
                                  <Settings className="w-3 h-3" />
                                  <span>Gestionar Clientes</span>
                                </button>
                              )}
                            </div>
                            <input
                              id="client"
                              placeholder="Ej: PAK, MAM, LAAMP o nombre..."
                              list="mall-codes"
                              {...register("client")}
                              className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.client ? "border-red-500 focus:ring-red-500" : "border-gray-700"}`}
                            />
                            <datalist id="mall-codes">
                              {(clientLocations && clientLocations.length > 0 ? clientLocations : mallLocations).map((loc) => (
                                <option key={loc.code} value={loc.code}>
                                  {loc.code} - {loc.name || loc.address.split(",")[0]}
                                </option>
                              ))}
                            </datalist>
                            {errors.client && <span className="text-red-400 text-xs mt-1">{errors.client.message}</span>}
                          </div>

                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="location">Ubicación (Dirección) *</label>
                            <input
                              id="location"
                              placeholder="Dirección o Recinto del evento"
                              {...register("location")}
                              className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.location ? "border-red-500 focus:ring-red-500" : "border-gray-700"}`}
                            />
                            {errors.location && <span className="text-red-400 text-xs mt-1">{errors.location.message}</span>}
                          </div>
                        </div>

                        <div className="flex flex-col">
                          <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="description">Descripción Breve</label>
                          <textarea
                            id="description"
                            placeholder="Detalles generales del evento visibles para el equipo..."
                            {...register("description")}
                            className="w-full h-24 bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 resize-none"
                          />
                        </div>
                      </div>

                      {/* Right Column: Operational Details */}
                      <div className="lg:col-span-5 bg-black/25 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2.5">
                          <Sliders className="w-4 h-4 text-amber-400" />
                          <h3 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                            Operación y Logística
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="status">Estado Operacional</label>
                            <select
                              id="status"
                              {...register("status")}
                              className="bg-gray-800/60 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors"
                            >
                              <option value="Planificado">Planificado</option>
                              <option value="Confirmado">Confirmado</option>
                              <option value="En progreso">En progreso</option>
                              <option value="Finalizado">Finalizado</option>
                              <option value="Cancelado">Cancelado</option>
                            </select>
                          </div>

                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="requiredStaff">Staff Requerido</label>
                            <input
                              id="requiredStaff"
                              type="number"
                              min="1"
                              {...register("requiredStaff")}
                              className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors ${errors.requiredStaff ? "border-red-500 focus:ring-red-500" : "border-gray-700"}`}
                            />
                            {errors.requiredStaff && <span className="text-red-400 text-xs mt-1">{errors.requiredStaff.message}</span>}
                          </div>

                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="priority">Prioridad</label>
                            <select
                              id="priority"
                              {...register("priority")}
                              className="bg-gray-800/60 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors"
                            >
                              <option value="Baja">Baja (Gris)</option>
                              <option value="Media">Media (Azul)</option>
                              <option value="Alta">Alta (Amarillo)</option>
                              <option value="Crítica">Crítica (Rojo)</option>
                            </select>
                          </div>

                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="supervisor_id">Supervisor Operativo</label>
                            <select
                              id="supervisor_id"
                              {...register("supervisor_id")}
                              className="bg-gray-800/60 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors font-medium"
                            >
                              <option value="">Sin Supervisor</option>
                              {dbStaff.map(s => (
                                <option key={s.id} value={s.id}>
                                  {s.name} ({s.role})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-col">
                          <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="operational_notes">
                            Notas de Logística & Acceso Técnico
                          </label>
                          <textarea
                            id="operational_notes"
                            placeholder="Ej: Acceso de carga por calle norte. Contacto cliente: +569... Exigir credenciales..."
                            {...register("operational_notes")}
                            className="w-full h-24 bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 resize-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ================= TAB 2: JORNADAS Y TURNOS (MASTER-DETAIL) ================= */}
                  <div className={activeTab === "shifts" ? "block space-y-4" : "hidden"}>
                    {/* Top Action Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-black/25 border border-white/10 rounded-2xl p-3.5">
                      <div>
                        <h3 className="text-xs font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-amber-400" />
                          <span>{days.length === 1 ? "1 Jornada configurada" : `${days.length} Jornadas y Turnos configurados`}</span>
                        </h3>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          Selecciona cualquier jornada de la lista izquierda para ver o editar sus horarios sin desplazarte.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={addShiftSameDay}
                          className="px-3 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                          title="Agrega otro turno en la misma fecha (ej: Turno AM y Turno PM)"
                        >
                          <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>+ Turno mismo día</span>
                        </button>
                        <button
                          type="button"
                          onClick={addDayNextDay}
                          className="px-3 py-2 bg-white/5 hover:bg-white/10 text-gray-200 border border-white/10 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                          title="Agrega una jornada para el día siguiente (+1 día)"
                        >
                          <Plus className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>+ Día siguiente</span>
                        </button>
                      </div>
                    </div>

                    {/* Master-Detail Split */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      {/* Left List: Compact Shift Cards */}
                      <div className="lg:col-span-5 bg-black/25 border border-white/10 rounded-2xl p-3 space-y-2 max-h-52 lg:max-h-[430px] overflow-y-auto custom-scrollbar">
                        {days.map((day, idx) => {
                          const isSelected = safeShiftTab === idx;
                          const staffCount = Object.keys(staffDays).filter(stId => (staffDays[stId] || []).includes(idx)).length;
                          const shiftGroup = getShiftRateGroup(day);
                          const isFull = shiftGroup.type === "full";
                          const isCustomRateShift = shiftGroup.type === "custom";
                          const hasWarning = !day.date || (day.time && day.end_time && day.end_time <= day.time && !day.ends_next_day);

                          return (
                            <div
                              key={idx}
                              onClick={() => setActiveShiftTab(idx)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setActiveShiftTab(idx);
                                }
                              }}
                              className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? "bg-amber-500/15 border-amber-500/50 shadow-md ring-1 ring-amber-500/20"
                                  : "bg-white/[0.03] border-white/5 hover:bg-white/[0.07] hover:border-white/15"
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                                    isSelected ? "bg-amber-500/30 text-amber-200" : "bg-white/10 text-gray-300"
                                  }`}>
                                    #{idx + 1}
                                  </span>
                                  <span className="text-xs font-bold text-white truncate">
                                    {day.notes || `Jornada ${idx + 1}`}
                                  </span>
                                  {isFull && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-extrabold">
                                      x2
                                    </span>
                                  )}
                                  {isCustomRateShift && (
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-violet-500/20 text-violet-300 border border-violet-500/30 font-extrabold">
                                      Tarifa aparte
                                    </span>
                                  )}
                                  {hasWarning && (
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" title="Revisa fecha o cruce de medianoche" />
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-gray-400 font-mono">
                                  <span>📅 {formatDateShort(day.date)}</span>
                                  <span>🕒 {day.time || "--:--"} - {day.end_time || "--:--"}</span>
                                  <span className={`font-sans font-bold ${staffCount > 0 ? "text-emerald-400" : "text-gray-500"}`}>
                                    👥 {staffCount}
                                  </span>
                                </div>
                              </div>

                              {days.length > 1 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeDay(idx);
                                  }}
                                  className="p-1.5 text-red-400/80 hover:text-red-300 hover:bg-red-500/15 rounded-lg transition-colors shrink-0"
                                  title="Eliminar esta jornada"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Right Detail Panel: Selected Shift Editor */}
                      {selectedDay && (
                        <div className="lg:col-span-7 bg-gradient-to-b from-white/[0.04] to-black/30 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 pb-6">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-black uppercase tracking-wider">
                                Editando Jornada {safeShiftTab + 1} de {days.length}
                              </span>
                              {isFullDayShift(selectedDay) && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold">
                                  Tarifa x2 por defecto
                                </span>
                              )}
                              {getShiftRateGroup(selectedDay).type === "custom" && (
                                <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-extrabold">
                                  Tarifa aparte por nombre
                                </span>
                              )}
                            </div>

                            {days.length > 1 && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={safeShiftTab === 0}
                                  onClick={() => setActiveShiftTab(prev => Math.max(0, prev - 1))}
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 border border-white/10 transition-colors"
                                  title="Jornada anterior"
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={safeShiftTab >= days.length - 1}
                                  onClick={() => setActiveShiftTab(prev => Math.min(days.length - 1, prev + 1))}
                                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 border border-white/10 transition-colors"
                                  title="Siguiente jornada"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Nombre del Turno y Accesos Rápidos */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">
                                Nombre o Tipo de Turno
                              </label>
                              <span className="text-[10px] text-gray-500">Ej: Turno AM, Turno PM, Completo</span>
                            </div>
                            <input
                              type="text"
                              placeholder="Escribe el nombre o usa los accesos rápidos abajo..."
                              value={selectedDay.notes || ""}
                              onChange={(e) => handleDayChange(safeShiftTab, "notes", e.target.value)}
                              className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                            />
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-[10px] text-gray-400 font-semibold mr-1">Turnos rápidos:</span>
                              {SHIFT_PRESETS.map(preset => {
                                const isPresetSelected = selectedDay.notes === preset.label;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      setDays(prev => {
                                        const updated = [...prev];
                                        updated[safeShiftTab] = {
                                          ...updated[safeShiftTab],
                                          notes: preset.label,
                                          time: preset.time,
                                          end_time: preset.endTime,
                                          ends_next_day: !!preset.nextDay
                                        };
                                        return updated;
                                      });
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border flex items-center gap-1 ${
                                      isPresetSelected
                                        ? "bg-amber-500/25 text-amber-300 border-amber-500/50 shadow-sm ring-1 ring-amber-500/30"
                                        : "bg-white/5 text-gray-400 border-white/5 hover:bg-white/10 hover:text-white"
                                    }`}
                                    title={`Aplicar ${preset.label} (${preset.time} a ${preset.endTime})`}
                                  >
                                    <span>{preset.label}</span>
                                    <span className="opacity-60 text-[9px] font-normal">({preset.time}-{preset.endTime})</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Fecha y Horas Principales */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <DatePicker
                              value={selectedDay.date}
                              onChange={(val) => handleDayChange(safeShiftTab, "date", val)}
                              label={`Fecha Jornada ${safeShiftTab + 1} *`}
                              id={`day-date-${safeShiftTab}`}
                            />
                            <div className="grid grid-cols-2 gap-2.5">
                              <ClockPicker
                                value={selectedDay.time}
                                onChange={(val) => handleDayChange(safeShiftTab, "time", val)}
                                label="Hora Inicio"
                                id={`day-time-${safeShiftTab}`}
                              />
                              <ClockPicker
                                value={selectedDay.end_time}
                                onChange={(val) => handleDayChange(safeShiftTab, "end_time", val)}
                                label="Hora Término"
                                id={`day-endtime-${safeShiftTab}`}
                                align="right"
                              />
                            </div>
                          </div>

                          {selectedDay.time && selectedDay.end_time && selectedDay.end_time <= selectedDay.time && (
                            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-xl p-3 text-xs flex items-start gap-2.5 shadow-md">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                              <div className="flex-1">
                                <p className="font-extrabold text-amber-200">Hora de término anterior o igual a la de inicio</p>
                                <p className="text-gray-400 mt-0.5">Esto indica que la jornada cruza la medianoche.</p>
                                <label className="flex items-center gap-2 mt-2 cursor-pointer text-amber-400 hover:text-amber-300 font-black select-none">
                                  <input
                                    type="checkbox"
                                    checked={!!selectedDay.ends_next_day}
                                    onChange={(e) => handleDayChange(safeShiftTab, "ends_next_day", e.target.checked)}
                                    className="rounded bg-gray-950 border-amber-500/30 text-amber-500 focus:ring-amber-500/30 w-4 h-4"
                                  />
                                  <span>Confirmar que termina al día siguiente (+1 día)</span>
                                </label>
                              </div>
                            </div>
                          )}

                          {/* Horarios Operativos Opcionales */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/5">
                            <ClockPicker
                              value={selectedDay.setup_time}
                              onChange={(val) => handleDayChange(safeShiftTab, "setup_time", val)}
                              label="Montaje Técnico (opcional)"
                              id={`day-setuptime-${safeShiftTab}`}
                            />
                            <ClockPicker
                              value={selectedDay.call_time}
                              onChange={(val) => handleDayChange(safeShiftTab, "call_time", val)}
                              label="Citación / Presentación (opcional)"
                              id={`day-calltime-${safeShiftTab}`}
                              align="right"
                            />
                          </div>

                          <div className="pt-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => setActiveTab("staff")}
                              className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition-all flex items-center gap-1.5"
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>Asignar personal de esta jornada →</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Opción de Corte Contable para Eventos Multidía */}
                    {days.length > 1 && (
                      <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3.5 flex items-start gap-3">
                        <input
                          type="checkbox"
                          id="consolidate_accounting_month"
                          checked={consolidateAccountingMonth}
                          onChange={(e) => setConsolidateAccountingMonth(e.target.checked)}
                          className="mt-0.5 form-checkbox h-4 w-4 text-amber-500 bg-gray-900 border-gray-600 rounded focus:ring-amber-500/50 shrink-0 cursor-pointer"
                        />
                        <label htmlFor="consolidate_accounting_month" className="cursor-pointer select-none">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-amber-300">
                              Imputar finanzas y boletas al mes de inicio del evento
                            </span>
                            <span className="text-[10px] bg-amber-400/20 text-amber-300 px-1.5 py-0.2 rounded font-extrabold uppercase">
                              Recomendado
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">
                            Si el evento cruza de mes, todas sus jornadas se liquidarán y solicitarán boleta en el mes inicial ({days[0]?.date ? new Date(days[0].date + "T12:00:00").toLocaleDateString("es-CL", { month: "long" }) : "del evento"}), consolidando la contabilidad en una sola factura o lote.
                          </p>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* ================= TAB 3: PERSONAL Y TARIFAS ================= */}
                  <div className={activeTab === "staff" ? "block space-y-4" : "hidden"}>
                    {/* Active Shift Context Bar for Multi-Day Events (Responsive & No Overflow) */}
                    {days.length > 1 && (
                      <div className="bg-black/30 p-3 sm:p-3.5 rounded-2xl border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto min-w-0">
                          <span className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                            <Calendar className="w-3.5 h-3.5 text-amber-400" /> Turno activo:
                          </span>
                          <div className="flex items-center gap-1.5 w-full lg:w-auto min-w-0">
                            <button
                              type="button"
                              disabled={safeShiftTab === 0}
                              onClick={() => setActiveShiftTab(prev => Math.max(0, prev - 1))}
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 border border-white/10 transition-colors shrink-0"
                              title="Turno anterior"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <select
                              value={safeShiftTab}
                              onChange={(e) => setActiveShiftTab(parseInt(e.target.value, 10))}
                              className="flex-1 min-w-0 w-full max-w-full bg-gray-800 border border-amber-500/40 rounded-xl px-2.5 py-2 text-xs font-bold text-amber-200 focus:outline-none focus:border-amber-400 truncate"
                            >
                              {days.map((d, dIdx) => {
                                const shiftName = d.notes || `Jornada ${dIdx + 1}`;
                                const timeStr = d.time ? `${d.time}-${d.end_time || ""}` : "";
                                const count = Object.keys(staffDays).filter(stId => (staffDays[stId] || []).includes(dIdx)).length;
                                return (
                                  <option key={dIdx} value={dIdx}>
                                    #{dIdx + 1} {shiftName} · {formatDateShort(d.date)} ({timeStr}) · {count} asig.
                                  </option>
                                );
                              })}
                            </select>
                            <button
                              type="button"
                              disabled={safeShiftTab >= days.length - 1}
                              onClick={() => setActiveShiftTab(prev => Math.min(days.length - 1, prev + 1))}
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 border border-white/10 transition-colors shrink-0"
                              title="Siguiente turno"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full lg:w-auto min-w-0">
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const fromIdx = parseInt(e.target.value, 10);
                              if (!isNaN(fromIdx) && fromIdx !== safeShiftTab) {
                                copyStaffFromTab(fromIdx, safeShiftTab);
                              }
                              e.target.value = "";
                            }}
                            className="w-full sm:w-auto min-w-0 max-w-full bg-gray-800 border border-gray-700 rounded-xl px-2.5 py-2 text-[11px] text-gray-200 focus:outline-none truncate"
                          >
                            <option value="" disabled>Copiar equipo desde...</option>
                            {days.map((d, dIdx) => {
                              if (dIdx === safeShiftTab) return null;
                              const shiftName = d.notes || `Jornada ${dIdx + 1}`;
                              const count = Object.keys(staffDays).filter(stId => (staffDays[stId] || []).includes(dIdx)).length;
                              return (
                                <option key={dIdx} value={dIdx}>
                                  #{dIdx + 1} {shiftName} ({formatDateShort(d.date)}) · {count}
                                </option>
                              );
                            })}
                          </select>

                          <button
                            type="button"
                            onClick={applyCurrentShiftStaffToAll}
                            className="w-full sm:w-auto px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 shrink-0"
                            title="Asigna el personal marcado en este turno a todas las jornadas del evento"
                          >
                            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>Replicar a todos ({days.length})</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Two-Column Staff Picker & Rates Panel */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      {/* Left Column: Staff Directory & Filters */}
                      <div className="lg:col-span-6 bg-black/25 border border-white/10 rounded-2xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-amber-400" />
                            <span>Seleccionar Personal</span>
                          </h4>
                          <span className="text-[10px] text-gray-400 font-medium">
                            {activeShiftDate ? `Disp. ${formatDateShort(activeShiftDate)}` : "Selecciona fecha"}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                            <input
                              type="text"
                              placeholder="Buscar por nombre..."
                              value={staffSearch}
                              onChange={(e) => setStaffSearch(e.target.value)}
                              className="w-full pl-8 pr-2 py-1.5 bg-gray-800/80 border border-gray-700 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                            />
                          </div>

                          <div className="relative">
                            <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                            <select
                              value={staffRole}
                              onChange={(e) => setStaffRole(e.target.value)}
                              className="w-full pl-8 pr-6 py-1.5 bg-gray-800/80 border border-gray-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-500/50 appearance-none capitalize"
                            >
                              <option value="">Todos los roles</option>
                              {uniqueRoles.map(role => (
                                <option key={role} value={role} className="capitalize">{role}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center gap-1.5 cursor-pointer bg-white/5 hover:bg-white/10 px-2.5 py-1.5 rounded-lg border border-white/5 text-[11px] font-bold text-gray-300 transition-all select-none w-max">
                          <input
                            type="checkbox"
                            checked={showOnlyAvailable}
                            onChange={(e) => setShowOnlyAvailable(e.target.checked)}
                            className="form-checkbox h-3.5 w-3.5 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/30"
                          />
                          <span>Solo disponibles en esta fecha</span>
                        </label>

                        <div className="space-y-1.5 max-h-64 lg:max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
                          {isLoadingAvailability ? (
                            <p className="text-gray-400 text-xs text-center py-8 flex items-center justify-center gap-2">
                              <svg className="animate-spin h-4 w-4 text-amber-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                              </svg>
                              Consultando disponibilidad...
                            </p>
                          ) : filteredStaff.length === 0 ? (
                            <p className="text-gray-400 text-xs text-center py-8">
                              No hay trabajadores disponibles que coincidan con la búsqueda.
                            </p>
                          ) : (
                            filteredStaff.map((staff) => {
                              const isCheckedInTab = (staffDays[staff.id] || []).includes(safeShiftTab);
                              const otherAssignedCount = (staffDays[staff.id] || []).filter(idx => idx !== safeShiftTab).length;
                              const status = getStaffStatus(staff.id);
                              let badgeColor = "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
                              if (status === "En evento") badgeColor = "bg-amber-500/20 text-amber-300 border-amber-500/30";
                              if (status === "No disponible") badgeColor = "bg-red-500/20 text-red-300 border-red-500/30";

                              return (
                                <label
                                  key={staff.id}
                                  className={`flex items-center justify-between gap-2 text-gray-200 cursor-pointer p-2 rounded-xl transition-colors border ${
                                    isCheckedInTab
                                      ? "bg-amber-500/10 border-amber-500/30"
                                      : "border-transparent hover:bg-white/5 hover:border-white/10"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <input
                                      type="checkbox"
                                      checked={isCheckedInTab}
                                      onChange={() => toggleStaff(staff.id)}
                                      className="form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50 shrink-0"
                                    />
                                    <img
                                      src={staff.avatar || `https://ui-avatars.com/api/?name=${staff.name}`}
                                      alt=""
                                      className="w-6 h-6 rounded-full shrink-0"
                                    />
                                    <div className="flex flex-col min-w-0 flex-1">
                                      <span className="truncate text-xs font-semibold text-gray-100">{staff.name}</span>
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                        <span className="text-[10px] text-gray-400 capitalize truncate">{staff.role}</span>
                                        {otherAssignedCount > 0 && (
                                          <span className="text-[9px] text-amber-300/80 font-medium">
                                            ✓ +{otherAssignedCount} turno(s)
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  {activeShiftDate && (
                                    <span className={`px-2 py-0.5 text-[9px] rounded-full border font-bold shrink-0 ${badgeColor}`}>
                                      {status}
                                    </span>
                                  )}
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Right Column: Assigned Team, Tariffs & Shift Shortcuts */}
                      <div className="lg:col-span-6 bg-black/25 border border-white/10 rounded-2xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                            <Sliders className="w-3.5 h-3.5 text-amber-400" />
                            <span>Tarifas y Turnos ({selectedStaffIds.length})</span>
                          </h4>
                          <span className="text-[10px] text-gray-400">Ajusta por persona</span>
                        </div>

                        {selectedStaffIds.length === 0 ? (
                          <div className="py-12 text-center text-xs text-gray-400 italic border border-dashed border-white/10 rounded-xl">
                            Marca trabajadores a la izquierda para configurar sus tarifas y turnos.
                          </div>
                        ) : (
                          <div className="space-y-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                            {selectedStaffIds.map(id => {
                              const staff = dbStaff.find(s => s.id === id);
                              if (!staff) return null;
                              const baseline = staff.monto_transferencia ? parseInt(staff.monto_transferencia, 10) : 25000;
                              const assignedDaysList = staffDays[id] || [];
                              const effectiveDaysList = assignedDaysList.length > 0 ? assignedDaysList : days.map((_, idx) => idx);
                              const hasFullDayShifts = effectiveDaysList.some(dayIdx => getShiftRateGroup(days[dayIdx]).type === "full");
                              const hasNormalShifts = effectiveDaysList.some(dayIdx => getShiftRateGroup(days[dayIdx]).type === "normal");

                              const customGroupsMap = new Map();
                              effectiveDaysList.forEach((dayIdx) => {
                                const group = getShiftRateGroup(days[dayIdx]);
                                if (group.type === "custom" && !customGroupsMap.has(group.key)) {
                                  customGroupsMap.set(group.key, group);
                                }
                              });
                              const customGroups = Array.from(customGroupsMap.values());

                              const rawNormal = customRates[id];
                              const hasNormalOverride = rawNormal !== undefined && rawNormal !== "" && !Number.isNaN(Number(rawNormal));
                              const effectiveNormal = hasNormalOverride ? parseInt(rawNormal, 10) : baseline;
                              const defaultFullDay = effectiveNormal * 2;

                              const rawFull = fullDayRates[id];
                              const hasFullOverride = rawFull !== undefined && rawFull !== "" && !Number.isNaN(Number(rawFull));
                              const effectiveFullDay = hasFullOverride ? parseInt(rawFull, 10) : defaultFullDay;

                              const staffLabelRates = customLabelRates[id] || {};

                              return (
                                <div key={id} className="bg-gray-900/50 p-3 rounded-xl border border-white/10 space-y-2.5">
                                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <img
                                        src={staff.avatar || `https://ui-avatars.com/api/?name=${staff.name}`}
                                        alt=""
                                        className="w-6 h-6 rounded-full shrink-0"
                                      />
                                      <div className="flex flex-col min-w-0">
                                        <span className="text-xs font-bold text-gray-100 truncate">{staff.name}</span>
                                        <span className="text-[10px] text-gray-400 font-medium">
                                          Tarifa base: ${baseline.toLocaleString("es-CL")}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-start gap-2.5 ml-auto">
                                      {hasNormalShifts && (
                                        <div className="flex flex-col items-end gap-0.5">
                                          <span className="text-[10px] text-amber-300/90 font-semibold">
                                            {(hasFullDayShifts || customGroups.length > 0) ? "Turno AM / PM:" : "Tarifa por turno:"}
                                          </span>
                                          <CurrencyInputCLP
                                            compact
                                            placeholder={baseline.toLocaleString("es-CL")}
                                            value={customRates[id] ?? ""}
                                            onChange={(val) => {
                                              setCustomRates(prev => ({
                                                ...prev,
                                                [id]: val
                                              }));
                                            }}
                                          />
                                        </div>
                                      )}

                                      {customGroups.map((group) => (
                                        <div key={group.key} className="flex flex-col items-end gap-0.5">
                                          <span
                                            className="text-[10px] text-violet-300 font-bold max-w-[140px] truncate"
                                            title={group.label}
                                          >
                                            {group.label}:
                                          </span>
                                          <CurrencyInputCLP
                                            compact
                                            placeholder={baseline.toLocaleString("es-CL")}
                                            value={staffLabelRates[group.key] ?? ""}
                                            onChange={(val) => {
                                              setCustomLabelRates(prev => ({
                                                ...prev,
                                                [id]: {
                                                  ...(prev[id] || {}),
                                                  [group.key]: val
                                                }
                                              }));
                                            }}
                                            className="border-violet-500/40 focus:border-violet-400 text-violet-200"
                                          />
                                        </div>
                                      ))}

                                      {hasFullDayShifts && (
                                        <div className="flex flex-col items-end gap-0.5">
                                          <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                                            <span>Turno Completo:</span>
                                            <span className="text-[9px] px-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                                              x2
                                            </span>
                                          </span>
                                          <CurrencyInputCLP
                                            compact
                                            placeholder={defaultFullDay.toLocaleString("es-CL")}
                                            value={fullDayRates[id] ?? ""}
                                            onChange={(val) => {
                                              setFullDayRates(prev => ({
                                                ...prev,
                                                [id]: val
                                              }));
                                            }}
                                            className="border-emerald-500/40 focus:border-emerald-400 text-emerald-200"
                                          />
                                          {hasFullOverride && effectiveFullDay !== defaultFullDay ? (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setFullDayRates(prev => {
                                                  const copy = { ...prev };
                                                  delete copy[id];
                                                  return copy;
                                                });
                                              }}
                                              className="text-[9px] text-amber-400 hover:text-amber-300 underline font-semibold"
                                              title="Restablecer al doble automático"
                                            >
                                              Usar x2 (${defaultFullDay.toLocaleString("es-CL")})
                                            </button>
                                          ) : (
                                            <span className="text-[9px] text-emerald-400/80 font-medium">
                                              Auto x2: ${defaultFullDay.toLocaleString("es-CL")}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {days.length > 1 && (
                                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide">
                                          Turnos ({assignedDaysList.length}/{days.length}):
                                        </span>
                                        <div className="flex items-center gap-2 text-[10px] font-bold">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const allIdxs = days.map((_, i) => i);
                                              setStaffDays(prev => {
                                                const updated = { ...prev, [id]: allIdxs };
                                                const all = Object.keys(updated).filter(sId => (updated[sId] || []).length > 0);
                                                setValue("staffIds", all, { shouldDirty: true, shouldValidate: true });
                                                return updated;
                                              });
                                            }}
                                            className="text-amber-400 hover:text-amber-300"
                                          >
                                            Todos
                                          </button>
                                          <span className="text-gray-600">·</span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setStaffDays(prev => {
                                                const updated = { ...prev, [id]: [] };
                                                const all = Object.keys(updated).filter(sId => (updated[sId] || []).length > 0);
                                                setValue("staffIds", all, { shouldDirty: true, shouldValidate: true });
                                                return updated;
                                              });
                                              setFullDayRates(fPrev => {
                                                const copy = { ...fPrev };
                                                delete copy[id];
                                                return copy;
                                              });
                                              setCustomLabelRates(cPrev => {
                                                const copy = { ...cPrev };
                                                delete copy[id];
                                                return copy;
                                              });
                                            }}
                                            className="text-red-400/80 hover:text-red-300"
                                          >
                                            Quitar
                                          </button>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar pr-1">
                                        {days.map((day, dayIdx) => {
                                          const isAssigned = assignedDaysList.includes(dayIdx);
                                          const shiftName = day.notes || `J${dayIdx + 1}`;
                                          const dateTag = day.date ? day.date.substring(5).split("-").reverse().join("/") : "";
                                          const shiftGroup = getShiftRateGroup(day);
                                          const isFull = shiftGroup.type === "full";
                                          const isCustom = shiftGroup.type === "custom";
                                          return (
                                            <button
                                              key={dayIdx}
                                              type="button"
                                              onClick={() => {
                                                setStaffDays(prev => {
                                                  const curr = prev[id] || [];
                                                  const next = curr.includes(dayIdx) ? curr.filter(x => x !== dayIdx) : [...curr, dayIdx];
                                                  const updated = { ...prev, [id]: next };
                                                  const all = Object.keys(updated).filter(sId => (updated[sId] || []).length > 0);
                                                  setValue("staffIds", all, { shouldDirty: true, shouldValidate: true });
                                                  if (next.length === 0) {
                                                    setFullDayRates(fPrev => {
                                                      const copy = { ...fPrev };
                                                      delete copy[id];
                                                      return copy;
                                                    });
                                                    setCustomLabelRates(cPrev => {
                                                      const copy = { ...cPrev };
                                                      delete copy[id];
                                                      return copy;
                                                    });
                                                  }
                                                  return updated;
                                                });
                                              }}
                                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all border flex items-center gap-1 ${
                                                isAssigned
                                                  ? isFull
                                                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                                    : isCustom
                                                      ? "bg-violet-500/20 text-violet-300 border-violet-500/40"
                                                      : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                                                  : "bg-white/5 text-gray-500 border-white/5 hover:bg-white/10"
                                              }`}
                                              title={`${shiftName} (${formatDateShort(day.date)} ${day.time || ""}-${day.end_time || ""})`}
                                            >
                                              <span>{isAssigned ? "✓" : "+"}</span>
                                              <span>{shiftName}</span>
                                              {dateTag && <span className="opacity-70 text-[9px] font-mono">{dateTag}</span>}
                                              {isFull && <span className="text-[8px] px-1 rounded bg-emerald-500/25 text-emerald-200 font-extrabold">x2</span>}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ================= TAB 4: ASISTENCIA Y GPS ================= */}
                  <div className={activeTab === "attendance" ? "block space-y-5" : "hidden"}>
                    <div className="bg-black/25 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex items-center gap-2 border-b border-white/5 pb-2.5">
                        <MapPin className="w-4 h-4 text-amber-400" />
                        <h3 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                          Opciones de Asistencia y Control en Terreno
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label
                          className="flex items-start gap-3 cursor-pointer bg-white/5 hover:bg-white/10 p-3.5 rounded-xl border border-white/10 transition-colors select-none"
                          title="Activa esta opción para que el personal pueda registrar su horario de entrada y salida en este evento."
                        >
                          <input
                            type="checkbox"
                            {...register("attendance_control_enabled")}
                            className="mt-0.5 form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50"
                          />
                          <div>
                            <span className="text-xs font-bold text-amber-300 block">
                              Habilitar control de ingreso/salida
                            </span>
                            <span className="text-[11px] text-gray-400">
                              Permite que el personal registre entrada, salida y geolocalización desde su portal.
                            </span>
                          </div>
                        </label>

                        <label className="flex items-start gap-3 cursor-pointer bg-white/5 hover:bg-white/10 p-3.5 rounded-xl border border-white/10 transition-colors select-none">
                          <input
                            type="checkbox"
                            {...register("operational_info_pending")}
                            className="mt-0.5 form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50"
                          />
                          <div>
                            <span className="text-xs font-bold text-amber-300 block">
                              Información operacional pendiente
                            </span>
                            <span className="text-[11px] text-gray-400">
                              Marca el evento con aviso de que faltan detalles logísticos por confirmar.
                            </span>
                          </div>
                        </label>

                        {attendanceControlEnabled && (
                          <label
                            className="md:col-span-2 flex items-start gap-3 cursor-pointer bg-emerald-500/5 hover:bg-emerald-500/10 p-3.5 rounded-xl border border-emerald-500/20 transition-colors select-none"
                            title="Exigir que el trabajador tenga su asignación en estado 'Confirmado' o 'Aceptado' para marcar entrada."
                          >
                            <input
                              type="checkbox"
                              {...register("attendance_require_confirmed")}
                              className="mt-0.5 form-checkbox h-4 w-4 text-emerald-500 bg-gray-700 border-gray-600 rounded focus:ring-emerald-500/50"
                            />
                            <div>
                              <span className="text-xs font-bold text-emerald-300 block">
                                Exigir asignación confirmada para marcar asistencia
                              </span>
                              <span className="text-[11px] text-gray-400">
                                Si se desmarca, el trabajador podrá marcar entrada incluso si su asignación aún está en estado "Pendiente".
                              </span>
                            </div>
                          </label>
                        )}
                      </div>
                    </div>

                    {attendanceControlEnabled && (
                      <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2.5">
                          <MapPin className="w-4 h-4 text-amber-400" />
                          <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                            Ubicación GPS Permitida
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                          <div className="md:col-span-2 flex flex-col gap-1.5">
                            <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">
                              Pegar Enlace Google Maps o Coordenadas (lat, lng)
                            </label>
                            <input
                              type="text"
                              placeholder="Ej: https://maps.google.com/?q=-33.4429,-70.6538 o -33.4429, -70.6538"
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const coordRegex = /(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/;
                                const match = val.match(coordRegex);
                                if (match) {
                                  setValue("latitude", match[1]);
                                  setValue("longitude", match[2]);
                                  toast.success(`Coordenadas extraídas: Lat ${match[1]}, Lng ${match[2]}`);
                                } else {
                                  const urlRegex = /@(-?\d+\.\d+),(-?\d+\.\d+)/;
                                  const matchUrl = val.match(urlRegex);
                                  if (matchUrl) {
                                    setValue("latitude", matchUrl[1]);
                                    setValue("longitude", matchUrl[2]);
                                    toast.success(`Coordenadas de enlace extraídas: Lat ${matchUrl[1]}, Lng ${matchUrl[2]}`);
                                  }
                                }
                              }}
                              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                            />
                          </div>

                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              if (!navigator.geolocation) {
                                toast.error("Geolocalización no soportada en este navegador.");
                                return;
                              }
                              toast.loading("Obteniendo tu ubicación actual...", { id: "gps-admin-loader" });
                              navigator.geolocation.getCurrentPosition(
                                (position) => {
                                  setValue("latitude", String(position.coords.latitude.toFixed(6)));
                                  setValue("longitude", String(position.coords.longitude.toFixed(6)));
                                  toast.success("Ubicación actual obtenida con éxito.", { id: "gps-admin-loader" });
                                },
                                () => {
                                  toast.error("Error al obtener ubicación. Asegúrate de dar permisos de GPS.", { id: "gps-admin-loader" });
                                },
                                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
                              );
                            }}
                            className="w-full text-xs py-2 h-9 flex items-center justify-center gap-1.5"
                          >
                            <span>📍 Usar ubicación actual</span>
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">Latitud</label>
                            <input
                              type="text"
                              placeholder="Ej: -33.4429"
                              {...register("latitude")}
                              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">Longitud</label>
                            <input
                              type="text"
                              placeholder="Ej: -70.6538"
                              {...register("longitude")}
                              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                            />
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">Radio permitido (metros)</label>
                            <input
                              type="number"
                              placeholder="Ej: 300"
                              {...register("allowed_radius_meters")}
                              className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                            />
                          </div>
                        </div>

                        <p className="text-[10px] text-gray-500 leading-relaxed italic">
                          💡 Deja latitud/longitud en blanco si no deseas exigir control de ubicación para este evento. El personal podrá marcar desde cualquier lugar sin advertencias si no hay coordenadas.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* STICKY FOOTER */}
                <div className="px-3.5 py-3 sm:px-6 sm:py-3.5 border-t border-white/10 bg-white/[0.02] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={goToPrevTab}
                      disabled={currentTabIndex === 0}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none text-xs font-semibold text-gray-300 border border-white/10 transition-colors flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>
                    <button
                      type="button"
                      onClick={goToNextTab}
                      disabled={currentTabIndex >= MODAL_TABS.length - 1}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none text-xs font-semibold text-gray-300 border border-white/10 transition-colors flex items-center gap-1"
                    >
                      <span>Siguiente</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3 ml-auto">
                    <Button type="button" variant="secondary" onClick={handleExplicitClose} disabled={isSubmittingForm}>
                      Cancelar
                    </Button>
                    <Button type="submit" variant="primary" disabled={isSubmittingForm}>
                      {isSubmittingForm ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4 text-gray-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Guardando...
                        </span>
                      ) : (
                        initialData?.id ? "Actualizar Evento" : "Crear Evento"
                      )}
                    </Button>
                  </div>
                </div>
              </form>
            </GlassCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
