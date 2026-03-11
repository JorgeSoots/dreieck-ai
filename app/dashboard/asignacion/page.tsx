"use client";

import React, { useState, useEffect } from 'react';
import { GoogleMap, useJsApiLoader, Marker } from '@react-google-maps/api';
import { supabase } from '@/lib/supabase';

const mapContainerStyle = { width: '100%', height: '500px' };
const center = { lat: 19.4326, lng: -99.1332 }; // CDMX

export default function AsignacionPage() {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: "AIzaSyDmT2KTVr1Fi_v2QiAaVGaTPW3ZNRWuyfQ"
  });

  const [pendientes, setPendientes] = useState<any[]>([]);
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    // 1. Obtener sitios sin asignar
    const { data: serv } = await supabase.from('levantamientos').select('*').eq('estatus', 'programado');
    // 2. Obtener técnicos y su carga (esto asume que tienes una tabla 'tecnicos')
    const { data: tecs } = await supabase.from('tecnicos').select('*');
    
    if (serv) setPendientes(serv);
    if (tecs) setTecnicos(tecs);
  };

  const ejecutarAsignacion = async (tecnicoId: string, tecnicoNombre: string) => {
    if (!selectedTicket) return alert("Selecciona un pin en el mapa o un ticket del buzón");

    const { error } = await supabase
      .from('levantamientos')
      .update({ 
        tecnico_id: tecnicoId, 
        tecnico_nombre: tecnicoNombre, 
        estatus: 'asignado' 
      })
      .eq('id', selectedTicket.id);

    if (!error) {
      alert(`✅ Asignado a ${tecnicoNombre}`);
      setSelectedTicket(null);
      fetchData();
    }
  };

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-white font-sans">
      <div className="grid grid-cols-12 gap-6">
        
        {/* COLUMNA IZQUIERDA: BUZÓN */}
        <div className="col-span-12 lg:col-span-3">
          <h2 className="text-xl font-black text-blue-500 mb-4 italic uppercase">📥 Buzón de Entrada</h2>
          <div className="space-y-3 h-[600px] overflow-y-auto pr-2">
            {pendientes.map(p => (
              <div 
                key={p.id}
                onClick={() => setSelectedTicket(p)}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${selectedTicket?.id === p.id ? 'border-blue-500 bg-blue-500/10' : 'border-slate-800 bg-slate-900'}`}
              >
                <p className="text-xs font-black uppercase tracking-tighter">{p.empresa_cliente}</p>
                <p className="text-[10px] text-slate-500 truncate">{p.direccion_empresa}</p>
              </div>
            ))}
          </div>
        </div>

        {/* COLUMNA CENTRAL: MAPA */}
        <div className="col-span-12 lg:col-span-6">
          <div className="rounded-[2.5rem] overflow-hidden border-4 border-slate-900 shadow-2xl">
            {isLoaded ? (
              <GoogleMap mapContainerStyle={mapContainerStyle} center={center} zoom={11}>
                {pendientes.map(p => (
                  p.latitud && <Marker 
                    key={p.id} 
                    position={{ lat: p.latitud, lng: p.longitud }} 
                    onClick={() => setSelectedTicket(p)}
                    label={p.empresa_cliente[0]}
                  />
                ))}
              </GoogleMap>
            ) : <div className="h-[500px] bg-slate-900 animate-pulse rounded-[2.5rem]" />}
          </div>
        </div>

        {/* COLUMNA DERECHA: TÉCNICOS */}
        <div className="col-span-12 lg:col-span-3">
          <h2 className="text-xl font-black text-green-500 mb-4 italic uppercase">🔧 Asignar a...</h2>
          <div className="space-y-4">
            {tecnicos.map(t => (
              <div key={t.id} className="p-4 bg-slate-900 border border-slate-800 rounded-3xl">
                <p className="font-bold text-sm">{t.nombre}</p>
                <button 
                  onClick={() => ejecutarAsignacion(t.id, t.nombre)}
                  disabled={!selectedTicket}
                  className="w-full mt-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 py-2 rounded-xl text-[10px] font-black uppercase transition-all"
                >
                  Confirmar Envío
                </button>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}