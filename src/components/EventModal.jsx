import React, { useEffect, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import GlassCard from "../components/GlassCard.jsx";
import Button from "../components/Button.jsx";
import {
  X, Search, Filter, Calendar, Clock, MapPin,
  Users, UserCheck, Shield, ChevronDown, Check,
  AlertCircle, FileText, Activity, AlertTriangle, Settings, Sliders,
  Trash2, Plus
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

// Zod Schema tolerante y flexible para evitar bloqueos silenciosos
const eventSchema = z.object({
  name: z.string().min(3, "El nombre debe tener al menos 3 caracteres"),
  client: z.string().min(2, "El nombre del cliente es obligatorio"),
  date: z.string().min(1, "Selecciona una fecha"),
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
  // Validar: hora presentación < hora inicio
  if (!data.call_time || !data.time || !data.call_time.includes(":") || !data.time.includes(":")) return true;
  return data.call_time < data.time;
}, {
  message: "La hora de presentación debe ser anterior a la hora de inicio",
  path: ["call_time"]
}).refine((data) => {
  // Validar: hora montaje <= presentación
  if (!data.setup_time || !data.call_time || !data.setup_time.includes(":") || !data.call_time.includes(":")) return true;
  return data.setup_time <= data.call_time;
}, {
  message: "La hora de montaje debe ser anterior o igual a la de presentación",
  path: ["setup_time"]
}).refine((data) => {
  // Validar: hora finalización > inicio, a menos que termine el día siguiente (cruce de medianoche)
  if (!data.end_time || !data.time || !data.end_time.includes(":") || !data.time.includes(":")) return true;
  if (data.ends_next_day) return true;
  return data.end_time > data.time;
}, {
  message: "La hora de finalización debe ser posterior a la de inicio del evento",
  path: ["end_time"]
});

export default function EventModal({ isOpen, onClose, onSubmit, initialData: rawInitialData = {}, userRole = "", onOpenClientManager = null, clientLocations = null }) {
  const initialData = rawInitialData || {};
  const {
    register,
    handleSubmit,
    reset,
    setValue,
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
  const eventDate = watch("date");
  const selectedSupervisorId = watch("supervisor_id");
  const eventType = watch("type") || "Producción técnica";
  const eventStartTime = watch("time");
  const clientValue = watch("client");
  const prevInitialClientRef = useRef("");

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

  const isFullDayShift = (day) => {
    if (!day) return false;
    const label = (day.notes || "").trim().toLowerCase();
    return label.includes("completo");
  };

  const [days, setDays] = useState([
    { date: "", time: "10:00", end_time: "18:00", ends_next_day: false, call_time: "", setup_time: "", status: "Planificado", notes: "" }
  ]);
  const [staffDays, setStaffDays] = useState({});
  const [activeShiftTab, setActiveShiftTab] = useState(0);
  const [consolidateAccountingMonth, setConsolidateAccountingMonth] = useState(true);

  const safeShiftTab = Math.max(0, Math.min(activeShiftTab, days.length - 1));
 
  const handleDayChange = (index, field, value) => {
    setDays(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };
 
  const addShiftSameDay = () => {
    const lastDay = days[days.length - 1];
    const dateVal = lastDay?.date || new Date().toISOString().split('T')[0];
    const lastEndTime = lastDay?.end_time || "14:00";
    const [h, m] = (lastEndTime || "14:00").split(':');
    const endH = Math.min(23, parseInt(h || "14", 10) + 6);
    const suggestedEndTime = `${String(endH).padStart(2, '0')}:${m || '00'}`;

    const newIdx = days.length;
    setDays(prev => {
      const updated = [...prev];
      // Si el primer día no tiene nombre explícito, asignamos Turno AM para mayor claridad
      if (updated.length === 1 && (!updated[0].notes || updated[0].notes === "Turno 1")) {
        updated[0] = { ...updated[0], notes: "Turno AM", time: updated[0].time || "08:00", end_time: updated[0].end_time || "14:00" };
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
      const parts = lastDay.date.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        d.setDate(d.getDate() + 1);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dayVal = String(d.getDate()).padStart(2, '0');
        nextDateStr = `${y}-${m}-${dayVal}`;
      }
    } else {
      nextDateStr = new Date().toISOString().split('T')[0];
    }

    const newIdx = days.length;
    setDays(prev => [
      ...prev,
      {
        date: nextDateStr,
        time: lastDay?.time || "10:00",
        end_time: lastDay?.end_time || "18:00",
        ends_next_day: false,
        call_time: "",
        setup_time: "",
        status: "Planificado",
        notes: `Día ${newIdx + 1}`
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
 
  // Sync first day details back to React Hook Form for backwards-compatible schema validations
  useEffect(() => {
    if (days[0]) {
      setValue("date", days[0].date || "", { shouldValidate: true, shouldDirty: true });
      setValue("time", days[0].time || "", { shouldValidate: true, shouldDirty: true });
      setValue("ends_next_day", !!days[0].ends_next_day, { shouldValidate: true });
      if (days[0].end_time) setValue("end_time", days[0].end_time, { shouldValidate: true });
      if (days[0].call_time) setValue("call_time", days[0].call_time, { shouldValidate: true });
      if (days[0].setup_time) setValue("setup_time", days[0].setup_time, { shouldValidate: true });
    }
  }, [days, setValue]);

  // Drawer colapsable para configuración avanzada
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showAdvancedFinished, setShowAdvancedFinished] = useState(false);

  // Searchable select para Supervisor
  const [supervisorSearch, setSupervisorSearch] = useState("");
  const [isSupervisorDropdownOpen, setIsSupervisorDropdownOpen] = useState(false);

  // Ocultar dinámicamente según Tipo de Evento (Siempre visibles por requerimiento del administrador)
  const showSetupField = true;
  const showSupervisorField = true;

  useEffect(() => {
    const fetchStaff = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('status', 'Activo')
        .neq('email', 'admin@laampolleta.tv');
      if (data) setDbStaff(data);
    };
    fetchStaff();
  }, []);

  // Autocompletado inteligente al cambiar Tipo de Evento
  useEffect(() => {
    if (!isOpen) return;

    if (eventType === "Anfitrionas" || eventType === "Promotoría") {
      setValue("priority", "Baja");
      setValue("setup_time", "");
      setValue("supervisor_id", "");

      // Sugerir citación de presentación 30 min antes si hay hora de inicio
      if (eventStartTime && eventStartTime.includes(":")) {
        const [h, m] = eventStartTime.split(":");
        let hr = parseInt(h);
        let min = parseInt(m) - 30;
        if (min < 0) {
          min += 60;
          hr = (hr - 1 + 24) % 24;
        }
        const callTimeSuggest = `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
        setValue("call_time", callTimeSuggest);
      }
    } else if (eventType === "Producción técnica" || eventType === "Streaming") {
      setValue("priority", "Media");
    }
  }, [eventType, setValue, isOpen, eventStartTime]);

  // Autocompletado inteligente por código de Mall
  useEffect(() => {
    if (!isOpen || !clientValue) return;

    // Si coincide con el cliente inicial cargado al abrir, evitar sobreescribir (respetar personalizaciones previas)
    if (prevInitialClientRef.current === clientValue) {
      return;
    }

    const codeTrimmed = clientValue.trim().toUpperCase();
    const activeLocations = clientLocations && clientLocations.length > 0 ? clientLocations : mallLocations;
    const match = activeLocations.find(loc => loc.code.toUpperCase() === codeTrimmed);

    if (match) {
      // Autocompletar datos del catálogo base
      setValue("location", match.address, { shouldDirty: true });
      setValue("latitude", String(match.latitude), { shouldDirty: true });
      setValue("longitude", String(match.longitude), { shouldDirty: true });
      setValue("allowed_radius_meters", match.allowed_radius_meters, { shouldDirty: true });
      setValue("attendance_control_enabled", true, { shouldDirty: true });

      // Si el input original no estaba en mayúsculas completas, normalizarlo
      if (clientValue !== match.code) {
        setValue("client", match.code, { shouldDirty: true });
      }

      toast.success(`Código de Mall "${match.code}" detectado. Datos de ubicación autocompletados.`, {
        id: "mall-autocomplete-toast",
        duration: 3000
      });
    }
  }, [clientValue, isOpen, setValue]);

  useEffect(() => {
    if (!isOpen) return;

    const fetchAvailabilityAndAssignments = async () => {
      if (!eventDate) {
        setAvailabilityMap({});
        setAssignedStaffMap({});
        return;
      }
      setIsLoadingAvailability(true);
      try {
        const { data: availData } = await supabase
          .from('staff_availability')
          .select('staff_id, status')
          .eq('date', eventDate);

        const newAvailMap = {};
        if (availData) {
          availData.forEach(item => {
            newAvailMap[item.staff_id] = item.status;
          });
        }
        setAvailabilityMap(newAvailMap);

        const { data: eventsOnDate } = await supabase
          .from('events')
          .select('id')
          .eq('date', eventDate);

        const eventIds = eventsOnDate ? eventsOnDate.map(e => e.id) : [];

        const newAssignedMap = {};
        if (eventIds.length > 0) {
          const { data: assignmentsOnDate } = await supabase
            .from('event_assignments')
            .select('staff_id, event_id')
            .in('event_id', eventIds);

          if (assignmentsOnDate) {
            assignmentsOnDate.forEach(a => {
              if (!initialData?.id || a.event_id !== initialData?.id) {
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
  }, [eventDate, isOpen, initialData?.id]);

  const activeStaff = dbStaff;
  const uniqueRoles = [...new Set(activeStaff.map(s => s.role?.toLowerCase() || ''))].filter(Boolean);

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
    const passesAvailability = !showOnlyAvailable || !eventDate || isCheckedInTab || status === "Disponible";

    return matchesSearch && matchesRole && passesAvailability;
  });

  const availableCount = activeStaff.filter(s => !eventDate || getStaffStatus(s.id) === "Disponible").length;

  const filteredSupervisors = dbStaff.filter(s =>
    s.name?.toLowerCase().includes(supervisorSearch.toLowerCase())
  );

  const selectedSupervisor = dbStaff.find(s => s.id === selectedSupervisorId);

  const prevOpenRef = useRef(false);
  const prevInitialIdRef = useRef(null);

  // Sync initial data for edit mode or reset when opening
  useEffect(() => {
    if (isOpen) {
      const initialId = initialData?.id || initialData?.duplicateFromId || null;
      const isFirstOpen = !prevOpenRef.current;
      const isDifferentRecord = initialId !== prevInitialIdRef.current;

      if (isFirstOpen || isDifferentRecord) {
        prevInitialIdRef.current = initialId;
      setSupervisorSearch("");
      setIsSupervisorDropdownOpen(false);
      setIsSubmittingForm(false);

      const hasAdvancedFields = initialData?.supervisor_id || initialData?.call_time || initialData?.setup_time || initialData?.operational_notes;
      setShowAdvanced(!!hasAdvancedFields);
      setShowAdvancedFinished(!!hasAdvancedFields);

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
          // Fetch event days first, then fetch and map staff assignments to indices
          supabase.from('event_days').select('*').eq('event_id', targetIdForAssignments).order('date', { ascending: true }).then(({ data: daysData }) => {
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
                // Clear the day IDs so they are inserted as new days instead of updating original ones
                setDays(loadedDays.map(d => ({ ...d, id: undefined })));
              } else {
                setDays(loadedDays);
              }
            } else {
              const initialTime = initialData.time || "10:00";
              const initialEndTime = initialData.end_time || "18:00";
              loadedDays = [{
                date: initialData.date || "",
                time: initialTime,
                end_time: initialEndTime,
                ends_next_day: initialTime > initialEndTime,
                call_time: initialData.call_time || "",
                setup_time: initialData.setup_time || "",
                status: initialData.status || "Planificado",
                notes: ""
              }];
              setDays(loadedDays);
            }

            // Sync values to form
            if (loadedDays[0]) {
              setValue("date", loadedDays[0].date || "");
              setValue("time", loadedDays[0].time || "");
              setValue("ends_next_day", !!loadedDays[0].ends_next_day);
            }

            // Fetch assignments
            supabase.from('event_assignments').select('staff_id, event_day_id, custom_rate').eq('event_id', targetIdForAssignments).then(({ data: assignData }) => {
              if (assignData) {
                setValue("staffIds", [...new Set(assignData.map(a => a.staff_id))]);
                const normalRatesMap = {};
                const fullRatesMap = {};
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
                    const isFull = dayIdx !== -1 && isFullDayShift(loadedDays[dayIdx]);
                    if (isFull) {
                      fullRatesMap[a.staff_id] = rateStr;
                    } else {
                      normalRatesMap[a.staff_id] = rateStr;
                    }
                  }
                });

                setCustomRates(normalRatesMap);
                setFullDayRates(fullRatesMap);
                setStaffDays(sDays);
              }
            });
          });
        }
      } else {
        prevInitialClientRef.current = "";
        setCustomRates({});
        setFullDayRates({});
        setStaffDays({});
        setConsolidateAccountingMonth(true);
        const defaultDay = {
          date: "", time: "10:00", end_time: "18:00", ends_next_day: false, call_time: "", setup_time: "", status: "Planificado", notes: ""
        };
        setDays([defaultDay]);
        reset({
          name: "", client: "", date: "", time: "", location: "",
          requiredStaff: 1, description: "", status: "Planificado", staffIds: [],
          type: "Producción técnica", supervisor_id: "", call_time: "",
          setup_time: "", end_time: "", priority: "Media", operational_notes: "",
          operational_info_pending: false,
          attendance_control_enabled: false,
          attendance_require_confirmed: true,
          latitude: "",
          longitude: "",
          allowed_radius_meters: 300,
          ends_next_day: false
        });
      }
      }
    }
    prevOpenRef.current = isOpen;
    if (!isOpen) {
      prevInitialIdRef.current = null;
    }
  }, [isOpen, initialData?.id, initialData?.duplicateFromId, reset, setValue]);

  const onSubmitForm = async (data) => {
    console.log("3️⃣ [VALIDATIONS PASSED] - Formulario válido. Preparando datos para el controlador padre:", data);

    // Validar manualmente que si la hora de término es anterior o igual a la de inicio, se haya confirmado que termina al día siguiente
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      if (d.time && d.end_time && d.end_time <= d.time && !d.ends_next_day) {
        toast.error(`Error de validación: En la Jornada ${i + 1}, la hora de término es anterior o igual a la de inicio. Debes confirmar si termina al día siguiente.`);
        return;
      }
    }

    const eventData = { ...data };
    if (initialData?.id) eventData.id = initialData.id;
    eventData.staffIds = data.staffIds || [];

    // Resolver tarifas por jornada (${staffId}_${dayIdx}) diferenciando Turno Normal vs Turno Completo (x2 por defecto)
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

      const assignedIdxs = staffDays[staffId] && staffDays[staffId].length > 0
        ? staffDays[staffId]
        : days.map((_, idx) => idx);

      assignedIdxs.forEach((dayIdx) => {
        if (isFullDayShift(days[dayIdx])) {
          resolvedCustomRates[`${staffId}_${dayIdx}`] = String(effectiveFullDay);
        } else if (hasNormalOverride) {
          resolvedCustomRates[`${staffId}_${dayIdx}`] = String(effectiveNormal);
        }
      });
    });

    eventData.customRates = resolvedCustomRates;
    eventData.isAdvancedActive = showAdvanced;
    eventData.consolidate_accounting_month = consolidateAccountingMonth;

    // Sincronizar el estado operacional seleccionado con todas las jornadas del evento
    const mainStatus = data.status || "Planificado";
    eventData.days = days.map(d => ({ ...d, status: mainStatus }));
    eventData.staffDays = staffDays;

    setIsSubmittingForm(true);
    try {
      // Llamar al submit asíncrono de la página padre
      await onSubmit(eventData);
      console.log("🟢 [SUBMIT SUCCESS] - Evento guardado con éxito.");
      onClose();
    } catch (err) {
      console.error("❌ [SUBMIT TRANSACTION ERROR] - Error al guardar evento:", err);
      // Mantener modal abierto en caso de error
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    console.log("1️⃣ [SUBMIT START] - Iniciando envío del formulario");

    // Obtener los datos actuales del formulario antes de validar
    const currentValues = {
      name: watch("name"),
      client: watch("client"),
      date: watch("date"),
      time: watch("time"),
      location: watch("location"),
      requiredStaff: watch("requiredStaff"),
      type: watch("type"),
      status: watch("status"),
      priority: watch("priority")
    };
    console.log("2️⃣ [FORM DATA] - Datos antes de validar:", currentValues);

    handleSubmit(
      (data) => {
        onSubmitForm(data);
      },
      (formErrors) => {
        console.error("❌ [VALIDATION FAILED] - Errores de Zod detectados:", formErrors);

        // Desplegar un toast visual indicando qué campo está fallando
        const firstErrorKey = Object.keys(formErrors)[0];
        const firstErrorMessage = formErrors[firstErrorKey]?.message || "Verifica los campos obligatorios";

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
      // Remove from current shift tab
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
          `⚠️ ADVERTENCIA OPERACIONAL:\n\n¿Estás seguro de que quieres asignar a "${staff?.name || 'este trabajador'}"?\nYa cuenta con otro evento asignado para este mismo día.`
        );
        if (!confirmAssign) return;
      } else if (status === "No disponible") {
        const confirmAssign = window.confirm(
          `⚠️ ADVERTENCIA DE DISPONIBILIDAD:\n\n¿Estás seguro de que quieres asignar a "${staff?.name || 'este trabajador'}"?\nHa marcado este día como NO disponible en su calendario.`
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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 flex items-center justify-center z-50 bg-black/85 backdrop-blur overflow-y-auto p-4 md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="relative w-full max-w-3xl my-auto"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <GlassCard className="p-6 md:p-8 relative border border-white/10 shadow-2xl max-h-[90vh] overflow-y-auto">

              <button
                type="button"
                onClick={onClose}
                className="absolute top-5 right-5 text-gray-400 hover:text-white transition-colors p-1 bg-white/5 rounded-full hover:bg-white/10 z-10"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-2xl font-black mb-6 text-white tracking-tight flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Calendar className="w-6 h-6" />
                </span>
                {initialData?.id ? "Editar Evento" : initialData?.isDuplicate ? "Duplicar Evento" : "Crear Nuevo Evento"}
              </h2>

              <form onSubmit={handleFormSubmit} className="space-y-6">

                {/* 1️⃣ SECCIÓN BASE: INFORMACIÓN GENERAL (SIEMPRE VISIBLE) */}
                <div className="border-b border-white/5 pb-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                    {/* Selector del Tipo de Evento */}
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
                      <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="name">Nombre del Evento</label>
                      <input
                        id="name"
                        placeholder="Ej: Arauco Talentos..."
                        {...register("name")}
                        className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.name ? 'border-red-500 focus:ring-red-500' : 'border-gray-700'}`}
                      />
                      {errors.name && <span className="text-red-400 text-xs mt-1">{errors.name.message}</span>}
                    </div>

                    <div className="flex flex-col">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-gray-300 text-xs font-semibold" htmlFor="client">
                          Cliente (Código)
                        </label>
                        {userRole === 'admin' && onOpenClientManager && (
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
                        placeholder="Ej: PAK, MAM, LAAMP o nombre de cliente..."
                        list="mall-codes"
                        {...register("client")}
                        className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.client ? 'border-red-500 focus:ring-red-500' : 'border-gray-700'}`}
                      />
                      <datalist id="mall-codes">
                        {(clientLocations && clientLocations.length > 0 ? clientLocations : mallLocations).map((loc) => (
                          <option key={loc.code} value={loc.code}>
                            {loc.code} - {loc.name || loc.address.split(',')[0]}
                          </option>
                        ))}
                      </datalist>
                      {errors.client && <span className="text-red-400 text-xs mt-1">{errors.client.message}</span>}
                    </div>

                    <div className="flex flex-col">
                      <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="location">Ubicación (Dirección)</label>
                      <input
                        id="location"
                        placeholder="Dirección o Recinto del evento"
                        {...register("location")}
                        className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-colors ${errors.location ? 'border-red-500 focus:ring-red-500' : 'border-gray-700'}`}
                      />
                      {errors.location && <span className="text-red-400 text-xs mt-1">{errors.location.message}</span>}
                    </div>

                    {/* JORNADAS Y TURNOS DEL EVENTO */}
                    <div className="col-span-full bg-black/20 border border-white/10 rounded-2xl p-4 mt-2 space-y-4 shadow-xl backdrop-blur-md">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <Calendar className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                              Jornadas y Turnos del Evento
                            </h4>
                            <p className="text-[10px] text-gray-400 font-medium">
                              {days.length === 1 ? "1 jornada configurada" : `${days.length} jornadas/turnos configurados`}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={addShiftSameDay}
                            className="px-3 py-2 bg-amber-500/15 hover:bg-amber-500/25 active:bg-amber-500/35 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                            title="Agrega otro turno en la misma fecha (ej: Turno AM y Turno PM)"
                          >
                            <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>+ Turno mismo día</span>
                          </button>
                          <button
                            type="button"
                            onClick={addDayNextDay}
                            className="px-3 py-2 bg-white/5 hover:bg-white/10 active:bg-white/15 text-gray-200 border border-white/10 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5"
                            title="Agrega una jornada para el día siguiente (+1 día)"
                          >
                            <Plus className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span>+ Día siguiente</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-4">
                        {days.map((day, idx) => (
                          <div key={idx} className="bg-gradient-to-b from-white/[0.04] to-black/30 border border-white/10 rounded-2xl p-4 relative space-y-3.5 shadow-lg">
                            {/* Cabecera de la Jornada */}
                            <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-black uppercase tracking-wider">
                                  Jornada {idx + 1}
                                </span>
                                {day.notes && (
                                  <span className="text-xs text-gray-300 font-semibold truncate max-w-[150px] sm:max-w-none">
                                    • {day.notes}
                                  </span>
                                )}
                                {isFullDayShift(day) && (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold">
                                    Tarifa x2 por defecto
                                  </span>
                                )}
                              </div>
                              {days.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeDay(idx)}
                                  className="flex items-center gap-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 px-2.5 py-1 rounded-lg text-xs font-bold transition-all border border-red-500/20 ml-auto"
                                  title="Eliminar este turno o jornada"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Eliminar Turno</span>
                                </button>
                              )}
                            </div>

                            {/* Nombre del Turno y Accesos Rápidos */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">
                                  Nombre o Tipo de Turno
                                </label>
                                <span className="text-[10px] text-gray-500">Ej: Turno AM, Turno PM, Montaje</span>
                              </div>
                              <input
                                type="text"
                                placeholder="Escribe el nombre o usa los accesos rápidos abajo..."
                                value={day.notes || ""}
                                onChange={(e) => handleDayChange(idx, "notes", e.target.value)}
                                className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50 transition-all font-medium"
                              />
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <span className="text-[10px] text-gray-400 font-semibold mr-1">Turnos rápidos:</span>
                                {[
                                  { label: "Turno AM", time: "08:00", endTime: "14:00" },
                                  { label: "Turno PM", time: "14:00", endTime: "20:00" },
                                  { label: "Completo", time: "09:00", endTime: "18:00" },
                                  { label: "Montaje", time: "20:00", endTime: "02:00", nextDay: true }
                                ].map(preset => {
                                  const isSelected = day.notes === preset.label;
                                  return (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => {
                                        setDays(prev => {
                                          const updated = [...prev];
                                          updated[idx] = {
                                            ...updated[idx],
                                            notes: preset.label,
                                            time: preset.time,
                                            end_time: preset.endTime,
                                            ends_next_day: !!preset.nextDay
                                          };
                                          return updated;
                                        });
                                      }}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all border flex items-center gap-1 ${
                                        isSelected
                                          ? 'bg-amber-500/25 text-amber-300 border-amber-500/50 shadow-sm ring-1 ring-amber-500/30'
                                          : 'bg-white/5 text-gray-400 border-white/5 hover:bg-white/10 hover:text-white'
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

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                              <DatePicker
                                value={day.date}
                                onChange={(val) => handleDayChange(idx, "date", val)}
                                label={`Fecha Jornada ${idx + 1}`}
                                id={`day-date-${idx}`}
                              />
                              <div className="grid grid-cols-2 gap-2.5">
                                <ClockPicker
                                  value={day.time}
                                  onChange={(val) => handleDayChange(idx, "time", val)}
                                  label="Hora Inicio"
                                  id={`day-time-${idx}`}
                                />
                                <ClockPicker
                                  value={day.end_time}
                                  onChange={(val) => handleDayChange(idx, "end_time", val)}
                                  label="Hora Término"
                                  id={`day-endtime-${idx}`}
                                  align="right"
                                />
                              </div>
                            </div>

                            {day.time && day.end_time && day.end_time <= day.time && (
                              <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded-xl p-3 text-xs flex items-start gap-2.5 shadow-md">
                                <AlertTriangle className="w-4.5 h-4.5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
                                <div className="flex-1">
                                  <p className="font-extrabold text-amber-200">Hora de término anterior o igual a la de inicio</p>
                                  <p className="text-gray-400 mt-0.5">Esto indica que la jornada se extiende hasta el día siguiente (cruce de medianoche).</p>
                                  <label className="flex items-center gap-2 mt-2.5 cursor-pointer text-amber-400 hover:text-amber-300 font-black select-none">
                                    <input
                                      type="checkbox"
                                      checked={!!day.ends_next_day}
                                      onChange={(e) => handleDayChange(idx, "ends_next_day", e.target.checked)}
                                      className="rounded bg-gray-950 border-amber-500/30 text-amber-500 focus:ring-amber-500/30 w-4 h-4"
                                    />
                                    <span>Confirmar que la jornada termina al día siguiente (+1 día)</span>
                                  </label>
                                </div>
                              </div>
                            )}

                            {showAdvanced && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/[0.02]">
                                <ClockPicker
                                  value={day.setup_time}
                                  onChange={(val) => handleDayChange(idx, "setup_time", val)}
                                  label="Montaje Técnico"
                                  id={`day-setuptime-${idx}`}
                                />
                                <ClockPicker
                                  value={day.call_time}
                                  onChange={(val) => handleDayChange(idx, "call_time", val)}
                                  label="Citación / Presentación"
                                  id={`day-calltime-${idx}`}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Opción de Corte Contable para Eventos Multidía */}
                      {days.length > 1 && (
                        <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3.5 flex items-start gap-3 mt-3">
                          <input
                            type="checkbox"
                            id="consolidate_accounting_month"
                            checked={consolidateAccountingMonth}
                            onChange={(e) => setConsolidateAccountingMonth(e.target.checked)}
                            className="mt-0.5 form-checkbox h-4 w-4 text-amber-500 bg-gray-900 border-gray-600 rounded focus:ring-amber-500/50 shrink-0 cursor-pointer"
                          />
                          <label htmlFor="consolidate_accounting_month" className="cursor-pointer select-none">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-amber-300">
                                Imputar finanzas y boletas al mes de inicio del evento
                              </span>
                              <span className="text-[10px] bg-amber-400/20 text-amber-300 px-1.5 py-0.2 rounded font-extrabold uppercase">
                                Recomendado
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">
                              Si el evento cruza de mes (ej: 31 de Octubre a 1 de Noviembre), todas sus jornadas se liquidarán y solicitarán boleta en el mes inicial ({days[0]?.date ? new Date(days[0].date + "T12:00:00").toLocaleDateString("es-CL", { month: "long" }) : "del evento"}), consolidando la contabilidad en una sola factura o lote.
                            </p>
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col">
                      <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="requiredStaff">Staff Requerido</label>
                      <input
                        id="requiredStaff"
                        type="number"
                        min="1"
                        {...register("requiredStaff")}
                        className={`w-full bg-gray-800/50 border rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors ${errors.requiredStaff ? 'border-red-500 focus:ring-red-500' : 'border-gray-700'}`}
                      />
                      {errors.requiredStaff && <span className="text-red-400 text-xs mt-1">{errors.requiredStaff.message}</span>}
                    </div>
                  </div>

                  <div className="flex flex-col mt-4">
                    <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="description">Descripción Breve</label>
                    <textarea
                      id="description"
                      placeholder="Detalles rápidos y breves del evento..."
                      {...register("description")}
                      className="w-full h-16 bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                    />
                  </div>
                </div>

                {/* 2️⃣ SECCIÓN DE CONFIGURACIÓN OPERACIONAL AVANZADA (COLAPSABLE CON FRAMER MOTION) */}
                <div className="border-b border-white/5 pb-4">
                  <div className="flex flex-wrap items-center gap-4 mb-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (showAdvanced) {
                          setShowAdvancedFinished(false);
                        }
                        setShowAdvanced(!showAdvanced);
                      }}
                      className="flex items-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-xs font-bold uppercase tracking-wider text-amber-400 transition-colors focus:outline-none shadow-md"
                    >
                      <span>{showAdvanced ? "▼ Ocultar Configuración Avanzada" : "▶ Mostrar Configuración Avanzada"}</span>
                      <span className="text-[10px] text-gray-400 normal-case font-medium">
                        ({showAdvanced ? "Haga clic para cerrar" : "Supervisor, horarios detallados, notas"})
                      </span>
                    </button>

                    <label className="flex items-center gap-2.5 cursor-pointer bg-white/5 hover:bg-white/10 px-3 py-2 rounded-xl border border-white/10 text-xs font-bold text-amber-300 transition-colors shadow-md select-none">
                      <input
                        type="checkbox"
                        {...register("operational_info_pending")}
                        className="form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50"
                      />
                      <span>Información operacional pendiente</span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer bg-white/5 hover:bg-white/10 px-3 py-2 rounded-xl border border-white/10 text-xs font-bold text-amber-300 transition-colors shadow-md select-none" title="Activa esta opción para que las trabajadoras puedan registrar su horario de entrada y salida en este evento.">
                      <input
                        type="checkbox"
                        {...register("attendance_control_enabled")}
                        className="form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50"
                      />
                      <span>Habilitar control de ingreso/salida</span>
                    </label>

                    {watch("attendance_control_enabled") && (
                      <label className="flex items-center gap-2.5 cursor-pointer bg-white/5 hover:bg-white/10 px-3 py-2 rounded-xl border border-white/10 text-xs font-bold text-emerald-300 transition-colors shadow-md select-none" title="Exigir que la trabajadora tenga su asignación en estado 'Confirmado' o 'Aceptado' para marcar entrada. Si se desmarca, permite marcar en estado 'Pendiente'.">
                        <input
                          type="checkbox"
                          {...register("attendance_require_confirmed")}
                          className="form-checkbox h-4 w-4 text-emerald-500 bg-gray-700 border-gray-600 rounded focus:ring-emerald-500/50"
                        />
                        <span>Exigir asignación confirmada</span>
                      </label>
                    )}

                    {watch("attendance_control_enabled") && (
                      <div className="col-span-full bg-white/[0.02] border border-white/10 rounded-2xl p-4 mt-2 space-y-4 shadow-xl backdrop-blur-md">
                        <div className="flex items-center gap-2 border-b border-white/5 pb-2.5">
                          <MapPin className="w-4 h-4 text-amber-400" />
                          <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">Ubicación para control de asistencia</h4>
                        </div>

                        {/* Paste Coord box or Current Location Button */}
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
                                // Regex to find lat/lng coordinates in string or google maps url
                                const coordRegex = /(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/;
                                const match = val.match(coordRegex);
                                if (match) {
                                  setValue("latitude", match[1]);
                                  setValue("longitude", match[2]);
                                  toast.success(`Coordenadas extraídas: Lat ${match[1]}, Lng ${match[2]}`);
                                } else {
                                  // Check for google maps @lat,lng format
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
                                (err) => {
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

                        {/* Lat, Lng, Radius inputs */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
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
                          💡 Deja latitud/longitud en blanco si no deseas exigir control de ubicación para este evento. Las trabajadoras podrán marcar desde cualquier lugar sin advertencias si no hay coordenadas.
                        </p>
                      </div>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {showAdvanced && (
                      <motion.div
                        key="advanced-drawer"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className={showAdvancedFinished ? "overflow-visible" : "overflow-hidden"}
                        onAnimationComplete={(definition) => {
                          if (definition.opacity === 1) {
                            setShowAdvancedFinished(true);
                          }
                        }}
                      >
                        <div className="pt-5 space-y-6">

                          {/* Subsección: Estado, Prioridad y Supervisor */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                            {/* Supervisor del Evento (Native Select) */}
                            {showSupervisorField ? (
                              <div className="flex flex-col">
                                <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="supervisor_id">Supervisor Operativo</label>
                                <select
                                  id="supervisor_id"
                                  {...register("supervisor_id")}
                                  className="bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors font-medium"
                                >
                                  <option value="">Sin Supervisor</option>
                                  {dbStaff.map(s => (
                                    <option key={s.id} value={s.id}>
                                      {s.name} ({s.role})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="hidden" />
                            )}

                            <div className="flex flex-col">
                              <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="status">Estado Operacional</label>
                              <select
                                id="status"
                                {...register("status")}
                                className="bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors"
                              >
                                <option value="Planificado">Planificado</option>
                                <option value="Confirmado">Confirmado</option>
                                <option value="En progreso">En progreso</option>
                                <option value="Finalizado">Finalizado</option>
                                <option value="Cancelado">Cancelado</option>
                              </select>
                            </div>

                            <div className="flex flex-col">
                              <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="priority">Prioridad</label>
                              <select
                                id="priority"
                                {...register("priority")}
                                className="bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:border-amber-500/50 transition-colors"
                              >
                                <option value="Baja">Baja (Gris)</option>
                                <option value="Media">Media (Azul)</option>
                                <option value="Alta">Alta (Amarillo)</option>
                                <option value="Crítica">Crítica (Rojo)</option>
                              </select>
                            </div>
                          </div>

                          {/* Notas operativas avanzadas */}
                          <div className="flex flex-col">
                            <label className="text-gray-300 mb-1.5 text-xs font-semibold" htmlFor="operational_notes">Notas de Logística & Acceso Técnico (Instrucciones Especiales)</label>
                            <textarea
                              id="operational_notes"
                              placeholder="Ej: Acceso de carga por calle norte. Contacto cliente: +569... Exigir credenciales..."
                              {...register("operational_notes")}
                              className="w-full h-20 bg-gray-800/50 border border-gray-700 rounded-xl p-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                            />
                          </div>

                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* 3️⃣ SECCIÓN: ASIGNACIÓN DE STAFF POR TURNO / JORNADA */}
                  <div className="col-span-full bg-black/10 border border-white/5 rounded-2xl p-4 mt-2 space-y-4 shadow-xl backdrop-blur-md">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between pb-2 border-b border-white/5 gap-3">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-amber-400" />
                        <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">Asignación de Staff</h4>
                        <span className="text-xs bg-amber-500/10 text-amber-300 border border-amber-500/20 px-2 py-0.5 rounded-full font-bold">
                          {selectedStaffIds.length} en total
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">
                        <label className="flex items-center gap-1.5 cursor-pointer bg-white/5 hover:bg-white/10 px-2.5 py-1.5 rounded-lg border border-white/5 text-[11px] font-bold text-gray-300 transition-all select-none">
                          <input
                            type="checkbox"
                            checked={showOnlyAvailable}
                            onChange={(e) => setShowOnlyAvailable(e.target.checked)}
                            className="form-checkbox h-3.5 w-3.5 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/30"
                          />
                          <span>Solo disponibles</span>
                        </label>

                        <div className="relative flex-1 md:flex-initial">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                          <input
                            type="text"
                            placeholder="Buscar por nombre..."
                            value={staffSearch}
                            onChange={(e) => setStaffSearch(e.target.value)}
                            className="w-full pl-8 pr-2 py-1.5 bg-gray-800/80 border border-gray-700 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                          />
                        </div>

                        <div className="relative flex-1 md:flex-initial">
                          <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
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
                    </div>

                    {/* Pestañas de Turno / Jornada si hay más de 1 */}
                    {days.length > 1 && (
                      <div className="bg-black/25 p-3 rounded-xl border border-white/5 space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[11px] font-extrabold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-amber-400" /> Selecciona el Turno a Asignar:
                          </span>
                          {days.length > 1 && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-gray-400">Copiar equipo desde:</span>
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  const fromIdx = parseInt(e.target.value, 10);
                                  if (!isNaN(fromIdx) && fromIdx !== safeShiftTab) {
                                    copyStaffFromTab(fromIdx, safeShiftTab);
                                  }
                                  e.target.value = "";
                                }}
                                className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1 text-[11px] text-amber-300 focus:outline-none"
                              >
                                <option value="" disabled>Seleccionar turno...</option>
                                {days.map((d, dIdx) => {
                                  if (dIdx === safeShiftTab) return null;
                                  const shiftName = d.notes || `Jornada ${dIdx + 1}`;
                                  const count = Object.keys(staffDays).filter(stId => (staffDays[stId] || []).includes(dIdx)).length;
                                  return (
                                    <option key={dIdx} value={dIdx}>
                                      {shiftName} ({count} asignados)
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                          {days.map((d, dIdx) => {
                            const isSelected = safeShiftTab === dIdx;
                            const shiftName = d.notes || `Jornada ${dIdx + 1}`;
                            const timeStr = d.time ? `${d.time}-${d.end_time || ''}` : '';
                            const count = Object.keys(staffDays).filter(stId => (staffDays[stId] || []).includes(dIdx)).length;
                            return (
                              <button
                                key={dIdx}
                                type="button"
                                onClick={() => setActiveShiftTab(dIdx)}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md ring-1 ring-amber-500/30'
                                    : 'bg-white/5 text-gray-400 border-white/5 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span>{shiftName}</span>
                                <span className="text-[10px] opacity-75">({d.date ? d.date.substring(5) : '?'} · {timeStr})</span>
                                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                                  count > 0 ? 'bg-amber-400/20 text-amber-300' : 'bg-white/10 text-gray-400'
                                }`}>
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Lista de técnicos con checkboxes */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-black/30 p-3.5 rounded-xl border border-white/5 max-h-52 overflow-y-auto">
                      {isLoadingAvailability ? (
                        <p className="text-gray-400 text-xs col-span-2 text-center py-4 flex items-center justify-center gap-2">
                          <svg className="animate-spin h-4 w-4 text-amber-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Consultando disponibilidad real...
                        </p>
                      ) : filteredStaff.length === 0 ? (
                        <p className="text-gray-400 text-xs col-span-2 text-center py-4">
                          No hay trabajadores disponibles que coincidan con la búsqueda.
                        </p>
                      ) : (
                        filteredStaff.map((staff) => {
                          const isCheckedInTab = (staffDays[staff.id] || []).includes(safeShiftTab);
                          const otherAssignedTabs = (staffDays[staff.id] || []).filter(idx => idx !== safeShiftTab);
                          const status = getStaffStatus(staff.id);
                          let badgeColor = "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
                          if (status === "En evento") badgeColor = "bg-amber-500/20 text-amber-300 border-amber-500/30";
                          if (status === "No disponible") badgeColor = "bg-red-500/20 text-red-300 border-red-500/30";

                          return (
                            <label key={staff.id} className="flex items-center justify-between text-gray-200 cursor-pointer hover:bg-white/5 p-2 rounded-lg transition-colors border border-transparent hover:border-white/5">
                              <div className="flex items-center space-x-3 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isCheckedInTab}
                                  onChange={() => toggleStaff(staff.id)}
                                  className="form-checkbox h-4 w-4 text-amber-500 bg-gray-700 border-gray-600 rounded focus:ring-amber-500/50 shrink-0"
                                />
                                <div className="flex items-center gap-2 min-w-0">
                                  <img src={staff.avatar || "https://ui-avatars.com/api/?name=" + staff.name} alt="" className="w-6 h-6 rounded-full shrink-0" />
                                  <div className="flex flex-col min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate max-w-[120px] text-xs font-semibold">{staff.name}</span>
                                      <span className="text-[10px] text-gray-400 capitalize">({staff.role})</span>
                                    </div>
                                    {otherAssignedTabs.length > 0 && (
                                      <span className="text-[9px] text-amber-300/80 font-medium truncate">
                                        ✓ En: {otherAssignedTabs.map(idx => days[idx]?.notes || `Jornada ${idx + 1}`).join(', ')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {eventDate && (
                                <span className={`px-2 py-0.5 text-[9px] rounded-full border font-bold shrink-0 ml-2 ${badgeColor}`}>
                                  {status}
                                </span>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>

                    {/* Detalle y Tarifas del Personal Seleccionado */}
                    {selectedStaffIds.length > 0 && (
                      <div className="mt-4 p-3.5 bg-black/40 rounded-xl border border-white/5">
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="text-[11px] font-extrabold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                            <Sliders className="w-3.5 h-3.5 text-amber-400" /> Detalle de Asignación y Tarifas ({selectedStaffIds.length})
                          </h4>
                          <span className="text-[10px] text-gray-400">Puedes ajustar los turnos y tarifas por persona</span>
                        </div>
                        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                          {selectedStaffIds.map(id => {
                            const staff = dbStaff.find(s => s.id === id);
                            if (!staff) return null;
                            const baseline = staff.monto_transferencia ? parseInt(staff.monto_transferencia, 10) : 25000;
                            const assignedDaysList = staffDays[id] || [];
                            const effectiveDaysList = assignedDaysList.length > 0 ? assignedDaysList : days.map((_, idx) => idx);
                            const hasFullDayShifts = effectiveDaysList.some(dayIdx => isFullDayShift(days[dayIdx]));
                            const hasNormalShifts = effectiveDaysList.some(dayIdx => !isFullDayShift(days[dayIdx]));

                            const rawNormal = customRates[id];
                            const hasNormalOverride = rawNormal !== undefined && rawNormal !== "" && !Number.isNaN(Number(rawNormal));
                            const effectiveNormal = hasNormalOverride ? parseInt(rawNormal, 10) : baseline;
                            const defaultFullDay = effectiveNormal * 2;

                            const rawFull = fullDayRates[id];
                            const hasFullOverride = rawFull !== undefined && rawFull !== "" && !Number.isNaN(Number(rawFull));
                            const effectiveFullDay = hasFullOverride ? parseInt(rawFull, 10) : defaultFullDay;

                            return (
                              <div key={id} className="bg-gray-900/40 p-3 rounded-lg border border-white/5 space-y-2.5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <img src={staff.avatar || "https://ui-avatars.com/api/?name=" + staff.name} alt="" className="w-6 h-6 rounded-full shrink-0" />
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-xs font-semibold text-gray-200 truncate">{staff.name}</span>
                                      <span className="text-[10px] text-gray-400 font-medium">
                                        Tarifa base: ${baseline.toLocaleString('es-CL')}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-3 ml-auto">
                                    {hasNormalShifts && (
                                      <div className="flex flex-col items-end gap-0.5">
                                        <span className="text-[10px] text-gray-400 font-semibold">
                                          {hasFullDayShifts ? "Tarifa turno normal:" : "Tarifa por turno:"}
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

                                    {hasFullDayShifts && (
                                      <div className="flex flex-col items-end gap-0.5">
                                        <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                                          <span>Tarifa Turno Completo:</span>
                                          <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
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
                                            Usar x2 (${defaultFullDay.toLocaleString('es-CL')})
                                          </button>
                                        ) : (
                                          <span className="text-[9px] text-emerald-400/80 font-medium">
                                            Auto x2: ${defaultFullDay.toLocaleString('es-CL')}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {days.length > 1 && (
                                  <div className="space-y-1 pt-1 border-t border-white/5">
                                    <div className="text-[9px] font-bold text-gray-400 uppercase tracking-wide">Turnos asignados a este trabajador:</div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {days.map((day, dayIdx) => {
                                        const isAssigned = assignedDaysList.includes(dayIdx);
                                        const shiftName = day.notes || `Jornada ${dayIdx + 1}`;
                                        const timeStr = day.time ? `${day.time}-${day.end_time || ''}` : '';
                                        const isFull = isFullDayShift(day);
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
                                                }
                                                return updated;
                                              });
                                            }}
                                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all border flex items-center gap-1 ${
                                              isAssigned
                                                ? isFull
                                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                                : 'bg-white/5 text-gray-500 border-white/5 hover:bg-white/10'
                                            }`}
                                            title={isAssigned ? "Asignado (Clic para desasignar)" : "No asignado (Clic para asignar)"}
                                          >
                                            <span>{isAssigned ? "✓" : "+"}</span>
                                            <span>{shiftName}</span>
                                            <span className="opacity-70 text-[9px]">({timeStr})</span>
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
                      </div>
                    )}
                  </div>

                <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-800">
                  <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmittingForm}>Cancelar</Button>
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

              </form>

            </GlassCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}