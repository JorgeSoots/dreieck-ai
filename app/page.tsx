"use client";

import React, { useRef, useState } from "react";
import Webcam from "react-webcam";
import { supabase } from "@/lib/supabase";
import { v4 as uuidv4 } from 'uuid';

export default function EscanerPage() {
  const webcamRef = useRef<Webcam>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  // --- 1. Lógica de IA (Gemini 2.5 Flash) ---
  const procesarConIA = async (base64Image: string) => {
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    const url = `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const prompt = `Analiza la imagen de este formulario de levantamiento de Dreieck.
    Extrae los datos y devuelve UNICAMENTE un objeto JSON puro, sin bloques de código Markdown.
    Si un campo está vacío en el papel, pon "".
    Estructura:
    {
      "folio": "texto",
      "ticket": "texto",
      "fecha": "YYYY-MM-DD",
      "tecnico": "nombre",
      "cliente": {"empresa": "nombre", "responsable": "nombre"},
      "materiales": [{"nombre": "material", "cantidad": "valor", "unidad": "mts/pza"}],
      "inmueble": {"plafon": "tipo", "altura": "valor", "muro": "tipo"},
      "observaciones": "texto"
    }`;

    const body = {
      contents: [{
        parts: [{ text: prompt }, {
          inline_data: {
            mime_type: "image/jpeg",
            data: base64Image.split(",")[1]
          }
        }]
      }],
      generationConfig: {
        temperature: 0.1
      }
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error.message);

      const textoRespuesta = data.candidates[0].content.parts[0].text;
      
      // Limpiamos por si la IA agrega ```json ... ```
      const jsonLimpio = textoRespuesta
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();
        
      return JSON.parse(jsonLimpio);
    } catch (error: any) {
      console.error("Error en IA:", error);
      throw new Error("Error al leer documento: " + error.message);
    }
  };

  // --- 2. Captura y Guardado ---
  const capturarFoto = () => {
    const imagenSrc = webcamRef.current?.getScreenshot();
    if (imagenSrc) setFoto(imagenSrc);
  };

  const guardarLevantamiento = async () => {
    if (!foto) return;
    setCargando(true);
    
    try {
      // A. Digitalizar
      const datos = await procesarConIA(foto);
      // si la IA no encuentra informacion no sube la imagen 
      if ((!datos.folio || datos.folio === "No disponible") &&
        (!datos.cliente?.empresa || datos.cliente?.empresa === "No disponible")) {
        throw new Error("No se detectó información válida en la imagen. Por favor, toma una foto más clara del documento.");
      }
      // B. Subir Imagen
      const res = await fetch(foto);
      const blob = await res.blob();
      const fileName = `scan_${uuidv4()}.jpg`;

      const { error: storageError } = await supabase.storage
        .from('fotos-levantamientos')
        .upload(fileName, blob);

      if (storageError) throw storageError;

      const { data: { publicUrl } } = supabase.storage
        .from('fotos-levantamientos')
        .getPublicUrl(fileName);

      // C. Guardar en Base de Datos
      const { error: dbError } = await supabase
        .from('levantamientos')
        .insert([{
          folio: datos.folio || "S/F",
          ticket: datos.ticket || "S/T",
          fecha_reporte: datos.fecha || null,
          tecnico_nombre: datos.tecnico || "Desconocido",
          empresa_cliente: datos.cliente?.empresa || "Desconocido",
          responsable_cliente: datos.cliente?.responsable || "",
          materiales_json: datos.materiales || [],
          detalles_inmueble: datos.inmueble || {},
          observaciones: datos.observaciones || "",
          url_foto_original: publicUrl,
          estatus: "pendiente"
        }]);

      if (dbError) throw dbError;

      alert("✅ ¡Guardado en Supabase y digitalizado!");
      setFoto(null);

    } catch (error: any) {
      alert("Error: " + error.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-slate-950 text-white p-4 font-sans">
      <header className="py-8">
        <h1 className="text-4xl font-black text-blue-500 italic">DREIECK AI</h1>
      </header>

      <main className="w-full max-w-md">
        {!foto ? (
          <div className="relative aspect-[3/4] rounded-[2.5rem] overflow-hidden border-4 border-slate-900 bg-black shadow-2xl">
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: "environment" }}
              className="w-full h-full object-cover opacity-80"
            />
            <button 
              onClick={capturarFoto}
              className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-blue-600 p-6 rounded-full border-4 border-slate-950 shadow-2xl"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
            </button>
          </div>
        ) : (
          <div className="animate-in fade-in duration-500">
            <div className="relative rounded-3xl overflow-hidden border-2 border-blue-500 shadow-2xl">
              <img src={foto} alt="Captura" className="w-full h-auto" />
              {cargando && (
                <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                  <p className="text-blue-400 font-bold animate-pulse text-lg">Digitalizando...</p>
                  <p className="text-slate-400 text-sm mt-2">Enviando a Supabase y Gemini 2.5</p>
                </div>
              )}
            </div>
            <div className="flex gap-4 mt-8">
              <button disabled={cargando} onClick={() => setFoto(null)} className="flex-1 bg-slate-900 p-5 rounded-2xl font-bold text-slate-400">CANCELAR</button>
              <button disabled={cargando} onClick={guardarLevantamiento} className="flex-1 bg-blue-600 p-5 rounded-2xl font-black shadow-lg">
                {cargando ? "ESPERE..." : "CONFIRMAR ✨"}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}