"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import * as XLSX from 'xlsx';

export default function DashboardPage() {
  const [registros, setRegistros] = useState<any[]>([]);
  const [filtro, setFiltro] = useState("");
  const [cargando, setCargando] = useState(true);
  const [registroSeleccionado, setRegistroSeleccionado] = useState<any>(null); // Para el Modal

  useEffect(() => {
    obtenerDatos();
  }, []);

  async function obtenerDatos() {
    setCargando(true);
    const { data, error } = await supabase
      .from("levantamientos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) console.error("Error:", error);
    else setRegistros(data || []);
    setCargando(false);
  }

  async function eliminarRegistro(id: string, urlFoto: string) {
    if (!confirm("¿Estás seguro de que deseas eliminar este registro?")) return;
    try {
      if (urlFoto) {
        const nombreArchivo = urlFoto.split('/').pop();
        if (nombreArchivo) await supabase.storage.from('fotos-levantamientos').remove([nombreArchivo]);
      }
      const { error } = await supabase.from("levantamientos").delete().eq("id", id);
      if (error) throw error;
      setRegistros(registros.filter(r => r.id !== id));
      alert("Eliminado.");
    } catch (error: any) {
      alert("Error: " + error.message);
    }
  }

  const exportarExcel = () => {
    const hoja = XLSX.utils.json_to_sheet(registros);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Levantamientos");
    XLSX.writeFile(libro, "Reporte_Dreieck.xlsx");
  };

  const filtrados = registros.filter((r) =>
    `${r.empresa_cliente} ${r.tecnico_nombre} ${r.folio}`
      .toLowerCase().includes(filtro.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-black text-blue-500 italic">DREIECK ADMIN</h1>
            <p className="text-slate-500 text-sm">Panel de Control de Levantamientos</p>
          </div>
          <div className="flex gap-3 w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Buscar..." 
              className="bg-slate-900 border border-slate-800 p-2 rounded-lg flex-1 md:w-64 outline-none focus:border-blue-500"
              onChange={(e) => setFiltro(e.target.value)}
            />
            <button onClick={exportarExcel} className="bg-green-700 hover:bg-green-600 px-4 py-2 rounded-lg font-bold text-sm transition-all">EXCEL</button>
            <button onClick={obtenerDatos} className="bg-slate-800 p-2 rounded-lg">🔄</button>
          </div>
        </div>

        {/* Tabla */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-800/50 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="p-4">Folio/Ticket</th>
                  <th className="p-4">Cliente</th>
                  <th className="p-4">Técnico</th>
                  <th className="p-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filtrados.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-800/30 transition-all cursor-pointer" onClick={() => setRegistroSeleccionado(reg)}>
                    <td className="p-4">
                      <div className="text-blue-400 font-bold">{reg.folio}</div>
                      <div className="text-[10px] text-slate-500">{reg.ticket}</div>
                    </td>
                    <td className="p-4 text-sm font-medium">{reg.empresa_cliente}</td>
                    <td className="p-4 text-sm text-slate-400">{reg.tecnico_nombre}</td>
                    <td className="p-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-4">
                        <button onClick={() => setRegistroSeleccionado(reg)} className="text-xs text-blue-400 font-bold hover:text-blue-300">Detalles</button>
                        <button onClick={() => eliminarRegistro(reg.id, reg.url_foto_original)} className="text-xs text-red-500 font-bold">Borrar</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* --- MODAL DE DETALLES --- */}
      {registroSeleccionado && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col shadow-2xl">
            
            {/* Header Modal */}
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
              <div>
                <h2 className="text-2xl font-black text-blue-500 italic uppercase">Levantamiento Técnico</h2>
                <p className="text-xs text-slate-500 font-mono">Folio: {registroSeleccionado.folio} | Ticket: {registroSeleccionado.ticket}</p>
              </div>
              <button onClick={() => setRegistroSeleccionado(null)} className="bg-slate-800 hover:bg-red-500/20 hover:text-red-500 transition-colors p-2 rounded-full text-xl w-10 h-10 flex items-center justify-center">✕</button>
            </div>

            {/* Contenido Modal */}
            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Columna Izquierda: Clientes y Datos */}
              <div className="space-y-6">
                
                {/* SECCIÓN NUEVA: DATOS DEL CLIENTE */}
                <section>
                  <h3 className="text-blue-400 text-xs font-black uppercase tracking-widest mb-3">Datos del Cliente</h3>
                  <div className="bg-blue-600/5 border border-blue-500/20 p-4 rounded-2xl space-y-3">
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase font-bold">Empresa / Cliente</p>
                      <p className="text-lg font-bold text-white">{registroSeleccionado.empresa_cliente || "No especificado"}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase font-bold">Responsable</p>
                      <p className="text-md text-slate-300 font-semibold">{registroSeleccionado.responsable_cliente || "No especificado"}</p>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-slate-400 text-xs font-black uppercase tracking-widest mb-3">Información del Reporte</h3>
                  <div className="grid grid-cols-2 gap-4 bg-slate-950 p-4 rounded-2xl border border-slate-800">
                    <div><p className="text-slate-500 text-[10px] uppercase">Técnico</p><p className="font-bold text-sm">{registroSeleccionado.tecnico_nombre}</p></div>
                    <div><p className="text-slate-500 text-[10px] uppercase">Fecha</p><p className="font-bold text-sm">{registroSeleccionado.fecha_reporte}</p></div>
                  </div>
                </section>

                <section>
                  <h3 className="text-slate-400 text-xs font-black uppercase tracking-widest mb-3">Especificaciones del Sitio</h3>
                  <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 grid grid-cols-3 gap-2">
                    <div><p className="text-slate-500 text-[10px] uppercase">Plafón</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.plafon || "-"}</p></div>
                    <div><p className="text-slate-500 text-[10px] uppercase">Altura</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.altura || "-"}</p></div>
                    <div><p className="text-slate-500 text-[10px] uppercase">Muro</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.muro || "-"}</p></div>
                  </div>
                </section>

                <section>
                  <h3 className="text-slate-400 text-xs font-black uppercase tracking-widest mb-3">Observaciones de Campo</h3>
                  <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800">
                    <p className="text-sm italic text-slate-400 leading-relaxed">
                      {registroSeleccionado.observaciones ? `"${registroSeleccionado.observaciones}"` : "Sin observaciones adicionales."}
                    </p>
                  </div>
                </section>
              </div>

              {/* Columna Derecha: Materiales y Foto */}
              <div className="space-y-6">
                <section>
                  <h3 className="text-green-500 text-xs font-black uppercase tracking-widest mb-3">Lista de Materiales</h3>
                  <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-800/50 text-slate-500">
                        <tr>
                          <th className="p-3 text-left">Descripción</th>
                          <th className="p-3 text-center">Cant.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {registroSeleccionado.materiales_json?.map((m: any, idx: number) => (
                          <tr key={idx} className="hover:bg-white/5">
                            <td className="p-3 font-medium">{m.nombre}</td>
                            <td className="p-3 text-center font-black text-blue-400 bg-blue-500/5">{m.cantidad} <span className="text-[10px] font-normal text-slate-500">{m.unidad}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section>
                    <h3 className="text-amber-500 text-xs font-black uppercase tracking-widest mb-3">Respaldo Fotográfico (Original)</h3>
                    <a href={registroSeleccionado.url_foto_original} target="_blank" rel="noreferrer" className="block relative group rounded-2xl overflow-hidden border-2 border-slate-800">
                        <img src={registroSeleccionado.url_foto_original} alt="Evidencia" className="w-full h-56 object-cover group-hover:scale-110 transition-transform duration-500" />
                        <div className="absolute inset-0 bg-blue-600/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                           <span className="bg-white text-blue-600 px-4 py-2 rounded-full font-bold text-xs shadow-xl">AMPLIAR IMAGEN</span>
                        </div>
                    </a>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}