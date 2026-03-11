"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export default function ProgramacionPage() {
  const [loading, setLoading] = useState(false);
  const [pendientes, setPendientes] = useState<any[]>([]);
  const [form, setForm] = useState({
    sitio: '',
    direccion: '',
    ticket: '',
    ejecutivo: '',
    responsable: '',
    correo: '',
    telefono: '',
    fecha: '',
    hora: '',
    actividad: 'LEVANTAMIENTO',
    referencias: ''
  });

  // Cargar SOLO los que están en estatus 'programado' (Buzón del coordinador)
  useEffect(() => {
    fetchPendientes();
  }, []);

  const fetchPendientes = async () => {
    const { data, error } = await supabase
      .from('levantamientos')
      .select('*')
      .eq('estatus', 'programado') // <--- CAMBIO CLAVE: Solo vemos lo que el coordinador sube aquí
      .order('created_at', { ascending: false });
    
    if (!error && data) setPendientes(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase
        .from('levantamientos')
        .insert([
          { 
            empresa_cliente: form.sitio, 
            direccion_empresa: form.direccion, 
            ticket_id: form.ticket,
            ejecutivo_nombre: form.ejecutivo,
            responsable_cliente: form.responsable,
            cliente_correo: form.correo,
            cliente_telefono: form.telefono,
            fecha_reporte: form.fecha,
            hora_cita: form.hora,
            tipo_levantamiento: form.actividad,
            observaciones: form.referencias,
            estatus: 'programado' // <--- Se guardan como programados, no como realizados
          }
        ]);

      if (error) throw error;

      alert("✅ Programación guardada en el buzón");
      setForm({
        sitio: '', direccion: '', ticket: '', ejecutivo: '',
        responsable: '', correo: '', telefono: '', 
        fecha: '', hora: '', actividad: 'LEVANTAMIENTO', referencias: ''
      });
      fetchPendientes(); 
    } catch (error: any) {
      alert("Error: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const eliminarServicio = async (id: string) => {
    if (confirm("¿Seguro que quieres eliminar esta programación pendiente?")) {
      const { error } = await supabase.from('levantamientos').delete().eq('id', id);
      if (!error) fetchPendientes();
    }
  };

  const inputStyle = "w-full bg-slate-950 border border-slate-800 p-3 rounded-xl text-sm outline-none focus:border-blue-500 transition-all text-white placeholder:text-slate-700";
  const labelStyle = "text-[10px] font-black text-slate-500 uppercase ml-2 mb-1 block tracking-wider";

  return (
    <div className="flex flex-col items-center min-h-screen bg-slate-950 text-white p-4 font-sans">
      <header className="py-6 w-full max-w-xl text-center">
        <h1 className="text-4xl font-black text-blue-500 italic uppercase tracking-tighter">
          MDREIECK AI
        </h1>
        <p className="text-xs font-bold text-slate-500 mt-2 tracking-[0.3em] uppercase">
          Buzón de Programación
        </p>
      </header>
      
      <main className="w-full max-w-xl space-y-10">
        {/* FORMULARIO DE REGISTRO */}
        <div className="p-6 border-2 border-slate-800 rounded-[2rem] bg-slate-900 shadow-2xl">
          <p className="text-sm font-black text-blue-400 mb-6 tracking-widest uppercase italic">
            ➕ Registrar para Asignar
          </p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className={labelStyle}>Sitio / Empresa</label>
                <input required className={inputStyle} placeholder="Nombre del lugar" value={form.sitio} onChange={(e)=>setForm({...form, sitio: e.target.value})}/>
              </div>
              <div className="md:col-span-2">
                <label className={labelStyle}>Dirección</label>
                <input required className={inputStyle} placeholder="Calle, Num, Col, CP, Estado" value={form.direccion} onChange={(e)=>setForm({...form, direccion: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>TKT (Ticket)</label>
                <input className={inputStyle} placeholder="Ej. 12345" value={form.ticket} onChange={(e)=>setForm({...form, ticket: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>Ejecutivo</label>
                <input className={inputStyle} placeholder="Nombre del ejecutivo" value={form.ejecutivo} onChange={(e)=>setForm({...form, ejecutivo: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>Cliente / Responsable</label>
                <input className={inputStyle} placeholder="Quién recibe" value={form.responsable} onChange={(e)=>setForm({...form, responsable: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>Teléfono Cliente</label>
                <input className={inputStyle} placeholder="10 dígitos" value={form.telefono} onChange={(e)=>setForm({...form, telefono: e.target.value})}/>
              </div>
              <div className="md:col-span-2">
                <label className={labelStyle}>Correo Cliente</label>
                <input type="email" className={inputStyle} placeholder="correo@ejemplo.com" value={form.correo} onChange={(e)=>setForm({...form, correo: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>Fecha de Cita</label>
                <input type="date" required className={inputStyle} value={form.fecha} onChange={(e)=>setForm({...form, fecha: e.target.value})}/>
              </div>
              <div>
                <label className={labelStyle}>Hora de Cita</label>
                <input type="time" required className={inputStyle} value={form.hora} onChange={(e)=>setForm({...form, hora: e.target.value})}/>
              </div>
              <div className="md:col-span-2">
                <label className={labelStyle}>Actividad</label>
                <select className={inputStyle} value={form.actividad} onChange={(e)=>setForm({...form, actividad: e.target.value})}>
                  <option value="LEVANTAMIENTO">LEVANTAMIENTO</option>
                  <option value="MANTENIMIENTO">MANTENIMIENTO</option>
                  <option value="INSTALACIÓN">INSTALACIÓN</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelStyle}>Referencias Adicionales</label>
              <textarea className={`${inputStyle} h-20 resize-none`} placeholder="Notas del sitio..." value={form.referencias} onChange={(e)=>setForm({...form, referencias: e.target.value})}/>
            </div>
            <button disabled={loading} className="w-full bg-blue-600 hover:bg-blue-500 p-4 rounded-[1.5rem] font-black text-md shadow-lg transition-all disabled:opacity-30 uppercase mt-2">
              {loading ? "GUARDANDO..." : "Subir al Buzón ✨"}
            </button>
          </form>
        </div>

        {/* LISTA DE PENDIENTES DEL BUZÓN */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <p className="text-sm font-black text-green-400 tracking-widest uppercase italic">
              📥 Sitios por Asignar ({pendientes.length})
            </p>
          </div>

          {pendientes.length === 0 ? (
            <div className="text-center p-10 border-2 border-dashed border-slate-800 rounded-[2rem]">
              <p className="text-slate-600 text-xs font-bold uppercase tracking-widest italic">El buzón está vacío</p>
            </div>
          ) : (
            pendientes.map((item) => (
              <div key={item.id} className="p-5 border border-slate-800 rounded-[2rem] bg-slate-900/50 flex flex-col gap-3 relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
                
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-black text-blue-500 text-lg leading-tight uppercase tracking-tighter">
                      {item.empresa_cliente}
                    </h3>
                    <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">
                      📍 {item.direccion_empresa}
                    </p>
                  </div>
                  <button 
                    onClick={() => eliminarServicio(item.id)}
                    className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-2">
                  <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/50">
                    <p className="text-[9px] text-slate-500 font-black uppercase mb-1">📅 Fecha Programada</p>
                    <p className="text-xs font-bold text-white italic">{item.fecha_reporte}</p>
                  </div>
                  <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/50">
                    <p className="text-[9px] text-slate-500 font-black uppercase mb-1">🎫 Ticket</p>
                    <p className="text-xs font-bold text-white">{item.ticket_id || "S/T"}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 bg-blue-500/10 border border-blue-500/30 text-blue-400 text-[10px] font-black rounded-full uppercase italic">
                    {item.tipo_levantamiento}
                  </span>
                  <span className="px-3 py-1 bg-slate-800 text-slate-400 text-[10px] font-black rounded-full uppercase">
                    🕒 {item.hora_cita} hrs
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}