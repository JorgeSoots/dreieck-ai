"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import * as XLSX from 'xlsx';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function DashboardPage() {
  const [registros, setRegistros] = useState<any[]>([]);
  const [filtro, setFiltro] = useState("");
  const [cargando, setCargando] = useState(true);
  const [registroSeleccionado, setRegistroSeleccionado] = useState<any>(null);

  useEffect(() => {
    obtenerDatos();
  }, []);

  async function obtenerDatos() {
    setCargando(true);
    try {
      const { data, error } = await supabase
        .from("levantamientos")
        .select("*")
        // Filtramos para mostrar solo lo que ya fue asignado o terminado
        .neq("estatus", "programado") 
        .order("created_at", { ascending: false });

      if (error) throw error;
      setRegistros(data || []);
    } catch (error: any) {
      console.error("Error cargando datos:", error.message);
    } finally {
      setCargando(false);
    }
  }

  async function eliminarRegistro(id: string, urlFoto: string) {
    if (!confirm("¿Estás seguro de que deseas eliminar este registro permanentemente?")) return;
    try {
      if (urlFoto) {
        const nombreArchivo = urlFoto.split('/').pop();
        if (nombreArchivo) {
          await supabase.storage.from('fotos-levantamientos').remove([nombreArchivo]);
        }
      }
      const { error } = await supabase.from("levantamientos").delete().eq("id", id);
      if (error) throw error;
      
      setRegistros(registros.filter(r => r.id !== id));
      setRegistroSeleccionado(null);
      alert("Registro eliminado con éxito.");
    } catch (error: any) {
      alert("Error al eliminar: " + error.message);
    }
  }

  // Filtrado en tiempo real
  const filtrados = registros.filter((r) =>
    `${r.empresa_cliente} ${r.tecnico_nombre} ${r.folio} ${r.ticket}`
      .toLowerCase().includes(filtro.toLowerCase())
  );

  const exportarExcel = () => {
    const datosFormateados = filtrados.map(reg => ({
      Folio: reg.folio,
      Ticket: reg.ticket,
      Fecha: reg.fecha_reporte,
      Empresa: reg.empresa_cliente,
      Responsable: reg.responsable_cliente,
      Direccion: reg.direccion_empresa,
      Tecnico: reg.tecnico_nombre,
      Tipo: reg.tipo_levantamiento,
      Materiales: reg.materiales_json?.map((m: any) => `${m.cantidad} ${m.unidad} ${m.nombre}`).join(", "),
      Observaciones: reg.observaciones
    }));

    const hoja = XLSX.utils.json_to_sheet(datosFormateados);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, "Levantamientos");
    XLSX.writeFile(libro, `Reporte_Dreieck_${new Date().toLocaleDateString()}.xlsx`);
  };

  // --- LÓGICA DE PDF ---
  const generarPDF = async (reg: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const loadAndFixImage = (url: string): Promise<HTMLCanvasElement | null> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.src = url;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          canvas.width = img.width;
          canvas.height = img.height;
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas);
          } else resolve(null);
        };
        img.onerror = () => resolve(null);
      });
    };

    // Header del PDF
    doc.setFillColor(15, 23, 42); 
    doc.rect(0, 0, 210, 35, 'F');
    doc.setTextColor(59, 130, 246); 
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("DREIECK SISTEMAS", 15, 22);
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.text(`FOLIO: ${reg.folio || 'N/A'}`, 195, 18, { align: 'right' });
    doc.text(`TICKET: ${reg.ticket || 'N/A'}`, 195, 25, { align: 'right' });

    autoTable(doc, {
      startY: 45,
      head: [['CONCEPTO', 'DETALLE']],
      body: [
        ['CLIENTE / EMPRESA', reg.empresa_cliente || 'N/A'],
        ['RESPONSABLE', reg.responsable_cliente || 'N/A'],
        ['DIRECCIÓN', reg.direccion_empresa || 'N/A'],
        ['TÉCNICO', reg.tecnico_nombre || 'No asignado'],
        ['FECHA', reg.fecha_reporte || 'N/A'],
        ['TIPO DE SERVICIO', reg.tipo_levantamiento || 'N/A'],
      ],
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] }
    });

    if (reg.materiales_json && reg.materiales_json.length > 0) {
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [['CANTIDAD', 'UNIDAD', 'MATERIAL / DESCRIPCIÓN']],
        body: reg.materiales_json.map((m: any) => [m.cantidad, m.unidad, m.nombre]),
        headStyles: { fillColor: [16, 185, 129] }
      });
    }

    const finalY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(12);
    doc.setTextColor(30);
    doc.text("OBSERVACIONES:", 15, finalY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const splitObs = doc.splitTextToSize(reg.observaciones || "Sin observaciones adicionales.", 180);
    doc.text(splitObs, 15, finalY + 7);

    // Foto Principal
    if (reg.url_foto_original) {
      doc.addPage();
      const fixedImg = await loadAndFixImage(reg.url_foto_original);
      if (fixedImg) {
        const ratio = fixedImg.width / fixedImg.height;
        let imgW = pageWidth - 20;
        let imgH = imgW / ratio;
        if (imgH > pageHeight - 40) {
          imgH = pageHeight - 40;
          imgW = imgH * ratio;
        }
        doc.addImage(fixedImg, 'JPEG', (pageWidth - imgW) / 2, 25, imgW, imgH);
        doc.text("DOCUMENTO DE RESPALDO", pageWidth / 2, 15, { align: 'center' });
      }
    }

    doc.save(`Reporte_${reg.folio || 'S-F'}.pdf`);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-black text-blue-500 italic uppercase tracking-tighter">DREIECK ADMIN</h1>
            <p className="text-slate-500 text-xs font-bold tracking-widest">SISTEMA DE GESTIÓN LOGÍSTICA</p>
          </div>
          <div className="flex gap-3 w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Buscar por folio, cliente o técnico..." 
              className="bg-slate-900 border border-slate-800 p-2.5 rounded-xl flex-1 md:w-80 text-sm outline-none focus:border-blue-500 transition-all"
              onChange={(e) => setFiltro(e.target.value)}
            />
            <button onClick={exportarExcel} className="bg-green-600 hover:bg-green-500 px-5 py-2.5 rounded-xl font-black text-xs transition-all shadow-lg uppercase">Excel</button>
            <button onClick={obtenerDatos} className="bg-slate-800 p-2.5 rounded-xl hover:bg-slate-700 transition-colors">🔄</button>
          </div>
        </div>

        {/* Tabla Principal */}
        <div className="bg-slate-900 border border-slate-800 rounded-[2rem] overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-800/50 text-slate-500 text-[10px] uppercase font-black tracking-widest">
                <tr>
                  <th className="p-5">Folio / Ticket</th>
                  <th className="p-5">Cliente / Servicio</th>
                  <th className="p-5">Técnico Asignado</th>
                  <th className="p-5 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {cargando ? (
                  <tr><td colSpan={4} className="p-10 text-center animate-pulse text-slate-500">Cargando base de datos...</td></tr>
                ) : filtrados.map((reg) => (
                  <tr key={reg.id} className="hover:bg-blue-500/5 transition-all cursor-pointer group" onClick={() => setRegistroSeleccionado(reg)}>
                    <td className="p-5">
                      <div className="text-blue-500 font-black text-sm">{reg.folio}</div>
                      <div className="text-[10px] text-slate-600 font-mono">{reg.ticket}</div>
                    </td>
                    <td className="p-5">
                      <div className="text-sm font-bold text-slate-200">{reg.empresa_cliente}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-bold">{reg.tipo_levantamiento}</div>
                    </td>
                    <td className="p-5 text-sm text-slate-400 font-medium">
                      {reg.tecnico_nombre || "Sin Técnico"}
                    </td>
                    <td className="p-5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-4">
                        <button onClick={() => setRegistroSeleccionado(reg)} className="text-[10px] bg-blue-500/10 text-blue-500 px-3 py-1 rounded-lg font-black hover:bg-blue-500 hover:text-white transition-all">VER</button>
                        <button onClick={() => eliminarRegistro(reg.id, reg.url_foto_original)} className="text-[10px] bg-red-500/10 text-red-500 px-3 py-1 rounded-lg font-black hover:bg-red-500 hover:text-white transition-all">BORRAR</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtrados.length === 0 && !cargando && (
              <div className="p-20 text-center">
                <p className="text-slate-700 font-black text-xs uppercase tracking-[0.4em]">No hay registros terminados</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal de Detalles Estilo Dreieck */}
      {registroSeleccionado && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-5xl max-h-[90vh] rounded-[3rem] overflow-hidden flex flex-col shadow-[0_0_50px_rgba(0,0,0,0.5)]">
            <div className="p-8 border-b border-slate-800 flex justify-between items-center bg-slate-900">
              <div>
                <h2 className="text-3xl font-black text-blue-500 italic uppercase leading-none">Detalles del Servicio</h2>
                <p className="text-[10px] text-slate-500 font-bold mt-2 tracking-widest">ID ÚNICO: {registroSeleccionado.id}</p>
              </div>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => generarPDF(registroSeleccionado)}
                  className="bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-2xl font-black text-xs transition-all transform hover:scale-105"
                >
                  GENERAR PDF
                </button>
                <button onClick={() => setRegistroSeleccionado(null)} className="text-slate-500 hover:text-white transition-colors">
                   <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>

            <div className="p-8 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Columna Info */}
                <div className="md:col-span-2 space-y-8">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800">
                      <p className="text-[10px] text-blue-500 font-black uppercase mb-1">Cliente</p>
                      <p className="text-xl font-bold">{registroSeleccionado.empresa_cliente}</p>
                      <p className="text-xs text-slate-500 mt-2">{registroSeleccionado.direccion_empresa}</p>
                    </div>
                    <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800">
                      <p className="text-[10px] text-green-500 font-black uppercase mb-1">Logística</p>
                      <p className="text-xl font-bold">{registroSeleccionado.tecnico_nombre}</p>
                      <p className="text-xs text-slate-500 mt-2">Fecha: {registroSeleccionado.fecha_reporte}</p>
                    </div>
                  </div>

                  <div className="bg-slate-950 p-6 rounded-[2rem] border border-slate-800">
                    <p className="text-[10px] text-slate-500 font-black uppercase mb-4">Materiales Utilizados</p>
                    <div className="space-y-2">
                      {registroSeleccionado.materiales_json?.map((m: any, i: number) => (
                        <div key={i} className="flex justify-between items-center text-sm border-b border-slate-900 pb-2">
                          <span className="text-slate-300">{m.nombre}</span>
                          <span className="font-black text-blue-400">{m.cantidad} {m.unidad}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Columna Fotos */}
                <div className="space-y-4">
                   <p className="text-[10px] text-slate-500 font-black uppercase">Evidencia Fotográfica</p>
                   {registroSeleccionado.url_foto_original && (
                     <img 
                        src={registroSeleccionado.url_foto_original} 
                        className="w-full h-48 object-cover rounded-3xl border border-slate-800 hover:scale-[1.02] transition-transform"
                        alt="Foto principal"
                     />
                   )}
                   <div className="grid grid-cols-2 gap-2">
                      {registroSeleccionado.fotos_evidencia?.map((url: string, i: number) => (
                        <img key={i} src={url} className="w-full h-24 object-cover rounded-2xl border border-slate-800" alt={`Evidencia ${i}`} />
                      ))}
                   </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}