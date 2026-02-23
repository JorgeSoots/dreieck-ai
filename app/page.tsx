"use client";

import React, { useState, ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";
import { v4 as uuidv4 } from 'uuid';

export default function EscanerPage() {
  const [fotoFormato, setFotoFormato] = useState<string | null>(null);
  const [fotosEvidencia, setFotosEvidencia] = useState<string[]>([]);
  const [cargando, setCargando] = useState(false);

  // --- FUNCIÓN DE LIMPIEZA DE FECHA PARA EVITAR EL ERROR ---
  const limpiarFecha = (fechaSucia: string) => {
    if (!fechaSucia) return null;
    try {
      // Si la fecha viene como DD-MM-YY o DD/MM/YY
      const partes = fechaSucia.split(/[-/]/);
      if (partes.length === 3) {
        let dia = partes[0].padStart(2, '0');
        let mes = partes[1].padStart(2, '0');
        let anio = partes[2];
        
        // Si el año viene de 2 dígitos (ej. 26), lo pasamos a 2026
        if (anio.length === 2) anio = `20${anio}`;
        
        // Si el formato detectado parece ser DD-MM-YYYY, lo invertimos a YYYY-MM-DD
        if (parseInt(dia) <= 31 && parseInt(mes) <= 12) {
          return `${anio}-${mes}-${dia}`;
        }
      }
      return fechaSucia; // Si ya viene bien, se queda igual
    } catch (e) {
      return null;
    }
  };

  // --- 1. Lógica de IA ---
  const procesarConIA = async (base64Image: string) => {
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const prompt = `Analiza este formulario de Dreieck.
    Extrae los datos y devuelve UNICAMENTE un objeto JSON puro.
    Estructura:
    {
      "folio": "", 
      "ticket": "", 
      "fecha": "", 
      "tecnico": "",
      "tipo_levantamiento": "",
      "cliente": {
        "empresa": "", 
        "responsable": "",
        "direccion": ""
      },
      "materiales": [{"nombre": "", "cantidad": "", "unidad": ""}],
      "inmueble": {"plafon": "", "altura": "", "muro": ""},
      "observaciones": ""
    }`;

    const body = {
      contents: [{
        parts: [{ text: prompt }, {
          inline_data: { mime_type: "image/jpeg", data: base64Image.split(",")[1] }
        }]
      }],
      generationConfig: { temperature: 0.1 }
    };

    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    const textoRespuesta = data.candidates[0].content.parts[0].text;
    const jsonLimpio = textoRespuesta.replace(/```json/g, "").replace(/```/g, "").trim();
    return JSON.parse(jsonLimpio);
  };

  // --- 2. Manejo de Fotos de Evidencia ---
  const manejarEvidencias = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const filesArray = Array.from(e.target.files);
      filesArray.forEach(file => {
        const reader = new FileReader();
        reader.onloadend = () => {
          setFotosEvidencia(prev => [...prev, reader.result as string]);
        };
        reader.readAsDataURL(file);
      });
    }
  };

  // --- 3. Guardado Completo ---
  const guardarTodo = async () => {
    if (!fotoFormato) return;
    setCargando(true);
    
    try {
      const datos = await procesarConIA(fotoFormato);

      const resF = await fetch(fotoFormato);
      const blobF = await resF.blob();
      const nameF = `formato_${uuidv4()}.jpg`;
      await supabase.storage.from('fotos-levantamientos').upload(nameF, blobF);
      const { data: { publicUrl: urlFormato } } = supabase.storage.from('fotos-levantamientos').getPublicUrl(nameF);

      const urlsEvidencia = await Promise.all(fotosEvidencia.map(async (base64) => {
        const res = await fetch(base64);
        const blob = await res.blob();
        const name = `evidencia_${uuidv4()}.jpg`;
        await supabase.storage.from('fotos-levantamientos').upload(name, blob);
        return supabase.storage.from('fotos-levantamientos').getPublicUrl(name).data.publicUrl;
      }));

      // --- CAMBIO AQUÍ: Limpieza de la fecha antes de insertar ---
      const fechaLimpia = limpiarFecha(datos.fecha);

      const { error } = await supabase.from('levantamientos').insert([{
        folio: datos.folio || "S/F",
        ticket: datos.ticket || "S/T",
        fecha_reporte: fechaLimpia, // Usamos la fecha corregida
        tecnico_nombre: datos.tecnico || "Desconocido",
        tipo_levantamiento: datos.tipo_levantamiento || "",
        empresa_cliente: datos.cliente?.empresa || "Desconocido",
        direccion_empresa: datos.cliente?.direccion || "",
        responsable_cliente: datos.cliente?.responsable || "",
        materiales_json: datos.materiales || [],
        detalles_inmueble: datos.inmueble || {},
        observaciones: datos.observaciones || "",
        url_foto_original: urlFormato,
        fotos_evidencia: urlsEvidencia,
        estatus: "pendiente"
      }]);

      if (error) throw error;
      
      alert("✅ Reporte completo guardado exitosamente");
      setFotoFormato(null); 
      setFotosEvidencia([]);

    } catch (e: any) { 
      alert("Error: " + e.message); 
    } finally { 
      setCargando(false); 
    }
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-slate-950 text-white p-4 font-sans">
      <header className="py-8">
        <h1 className="text-4xl font-black text-blue-500 italic">DREIECK AI</h1>
      </header>
      
      <main className="w-full max-w-md space-y-6">
        <div className="p-5 border-2 border-slate-800 rounded-[2rem] bg-slate-900 shadow-xl">
          <p className="text-sm font-black text-blue-400 mb-3 tracking-widest">1. FOTO DEL FORMATO</p>
          <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-700 rounded-2xl cursor-pointer hover:bg-slate-800 transition-all">
            <div className="flex flex-col items-center justify-center pt-5 pb-6">
              <p className="text-xs text-slate-400">Tocar para escanear papel</p>
            </div>
            <input type="file" accept="image/*" capture="environment" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onloadend = () => setFotoFormato(reader.result as string);
                reader.readAsDataURL(file);
              }
            }} className="hidden" />
          </label>
          {fotoFormato && <img src={fotoFormato} className="mt-4 w-full h-32 object-cover rounded-xl border-2 border-blue-500" />}
        </div>

        <div className="p-5 border-2 border-slate-800 rounded-[2rem] bg-slate-900 shadow-xl">
          <p className="text-sm font-black text-green-400 mb-3 tracking-widest">2. FOTOS DE EVIDENCIA</p>
          <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-700 rounded-2xl cursor-pointer hover:bg-slate-800 transition-all">
            <div className="flex flex-col items-center justify-center pt-5 pb-6">
              <p className="text-xs text-slate-400">Tocar para subir fotos del lugar</p>
            </div>
            <input type="file" accept="image/*" multiple onChange={manejarEvidencias} className="hidden" />
          </label>
          <div className="flex gap-2 mt-4 overflow-x-auto pb-2">
            {fotosEvidencia.map((img, i) => (
              <img key={i} src={img} className="h-16 w-16 flex-shrink-0 object-cover rounded-lg border border-slate-700" />
            ))}
          </div>
        </div>

        <button 
          disabled={cargando || !fotoFormato} 
          onClick={guardarTodo}
          className="w-full bg-blue-600 hover:bg-blue-500 p-6 rounded-[1.5rem] font-black text-lg shadow-2xl transition-all disabled:opacity-30 disabled:grayscale"
        >
          {cargando ? "PROCESANDO REPORTE..." : "SUBIR TODO A SISTEMA ✨"}
        </button>
      </main>
    </div>
  );
}