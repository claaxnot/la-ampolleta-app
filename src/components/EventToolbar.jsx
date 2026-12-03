import React, { useState } from "react";
import { motion } from "framer-motion";
import { Search, Plus, Building2, ClockAlert, X } from "lucide-react";
import Button from "./Button.jsx";

/**
 * EventToolbar – search, filter, and add new event button.
 * Props:
 *   onSearch(term: string)
 *   onFilter(status: string)
 *   onAdd()
 *   canCreate(boolean)
 *   onManageClients()
 *   canManageClients(boolean)
 */
export default function EventToolbar({ 
  onSearch, 
  onFilter, 
  onAdd, 
  canCreate = true, 
  canManageClients = false,
  onManageClients,
  selectedYear,
  onYearChange,
  yearOptions = [],
  selectedMonth, 
  onMonthChange,
  monthOptions = [],
  pendingEventsCount = 0,
  pendingTurnsCount = 0,
  onlyPendingAttendance = false,
  onTogglePendingAttendance
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const handleSearch = (e) => {
    const val = e.target.value;
    setSearch(val);
    onSearch(val);
  };

  const handleFilter = (e) => {
    const val = e.target.value;
    setStatus(val);
    onFilter(val);
  };

  return (
    <motion.div
      className="flex flex-col xl:flex-row gap-4 items-center mb-6 w-full"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* Buscador */}
      <div className="relative w-full xl:max-w-md flex items-center space-x-2">
        <span className="text-gray-300 text-sm font-semibold shrink-0">Buscar:</span>
        <div className="relative w-full">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar eventos por nombre..."
            value={search}
            onChange={handleSearch}
            className="w-full pl-10 pr-4 py-2 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50 transition-all text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center w-full xl:w-auto xl:justify-end ml-auto">
        {/* Filtro rápido + contador de eventos con asistencia pendiente (oculto si es 0) */}
        {(pendingEventsCount > 0 || onlyPendingAttendance) && (
          <button
            type="button"
            onClick={() => onTogglePendingAttendance && onTogglePendingAttendance(!onlyPendingAttendance)}
            title={`${pendingEventsCount} evento(s) (${pendingTurnsCount} turno(s)) sin confirmar asistencia. Clic para ${onlyPendingAttendance ? 'mostrar todos' : 'filtrar pendientes'}.`}
            className={`w-full sm:w-auto px-3.5 py-2 rounded-xl text-xs font-bold transition-all border flex items-center justify-center gap-2 shrink-0 ${
              onlyPendingAttendance
                ? "bg-amber-500 text-gray-950 border-amber-400 shadow-lg shadow-amber-500/20"
                : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35"
            }`}
          >
            <ClockAlert className={`w-4 h-4 shrink-0 ${onlyPendingAttendance ? "text-gray-950" : "text-amber-400"}`} />
            <span>Sin confirmar</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold leading-none ${
                onlyPendingAttendance
                  ? "bg-gray-950/20 text-gray-950"
                  : "bg-amber-500/30 text-amber-200"
              }`}
            >
              {pendingEventsCount}
            </span>
            {onlyPendingAttendance && <X className="w-3.5 h-3.5 ml-0.5" />}
          </button>
        )}

        {/* Filtro por Año */}
        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-gray-300 text-sm font-semibold whitespace-nowrap shrink-0">Año:</span>
          <select
            value={selectedYear}
            onChange={(e) => onYearChange(e.target.value)}
            className="w-full sm:w-auto px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-white focus:outline-none focus:border-primary/50 transition-colors text-sm"
          >
            <option value="all">Todos</option>
            {yearOptions.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        {/* Filtro por Mes */}
        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-gray-300 text-sm font-semibold whitespace-nowrap shrink-0">Mes:</span>
          <select
            value={selectedMonth}
            onChange={(e) => onMonthChange(e.target.value)}
            className="w-full sm:w-auto px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-white focus:outline-none focus:border-primary/50 transition-colors text-sm"
          >
            <option value="all">Todos</option>
            {monthOptions.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {/* Filtro por Estado */}
        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-gray-300 text-sm font-semibold whitespace-nowrap shrink-0">Estado:</span>
          <select
            value={status}
            onChange={handleFilter}
            className="w-full sm:w-auto px-4 py-2 bg-black/40 border border-white/10 rounded-xl text-white focus:outline-none focus:border-primary/50 transition-colors text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="planificado">Planificado</option>
            <option value="confirmado">Confirmado</option>
            <option value="en progreso">En progreso</option>
            <option value="finalizado">Finalizado</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>

        {/* Botón Gestión de Clientes (Solo Admin) */}
        {canManageClients && (
          <Button 
            variant="secondary" 
            className="w-full sm:w-auto flex items-center justify-center gap-2 shrink-0 border border-amber-500/30 hover:border-amber-500/60 text-amber-300 hover:text-white"
            onClick={onManageClients}
            title="Administrar catálogo de clientes y recintos"
          >
            <Building2 className="w-4 h-4 text-amber-400" />
            <span>Clientes & Locaciones</span>
          </Button>
        )}

        {/* Botón Nuevo Evento */}
        <Button 
          variant="primary" 
          className={`w-full sm:w-auto flex items-center justify-center gap-2 shrink-0 ${!canCreate ? 'opacity-50 cursor-not-allowed' : ''}`} 
          onClick={(e) => {
            if (!canCreate) {
              e.preventDefault();
              return;
            }
            onAdd();
          }}
          title={!canCreate ? "Disponible solo para administradores" : ""}
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Evento</span>
        </Button>
      </div>
    </motion.div>
  );
}
