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
    XLSX.writeFile(libro, "Reporte_Dreieck_Admin.xlsx");
  };

  // --- LÓGICA DE PDF CON CORRECCIÓN DE ROTACIÓN ---
  const generarPDF = async (reg: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Función interna para enderezar imágenes mediante Canvas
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

    // --- HOJA 1: DISEÑO DE DATOS ---
    doc.setFillColor(15, 23, 42); 
    doc.rect(0, 0, 210, 35, 'F');
    doc.setTextColor(59, 130, 246); 
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("DREIECK SISTEMAS", 15, 22);
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.text(`FOLIO: ${reg.folio}`, 195, 18, { align: 'right' });
    doc.text(`TICKET: ${reg.ticket}`, 195, 25, { align: 'right' });

    autoTable(doc, {
      startY: 45,
      head: [['CONCEPTO', 'DETALLE']],
      body: [
        ['CLIENTE / EMPRESA', reg.empresa_cliente],
        ['RESPONSABLE', reg.responsable_cliente],
        ['DIRECCIÓN', reg.direccion_empresa],
        ['TÉCNICO', reg.tecnico_nombre],
        ['FECHA', reg.fecha_reporte],
        ['TIPO DE SERVICIO', reg.tipo_levantamiento],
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

    // --- HOJA 2: FORMATO ORIGINAL (CORREGIDO) ---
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
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text("DOCUMENTO DE LEVANTAMIENTO", pageWidth / 2, 15, { align: 'center' });
      }
    }

    // --- HOJA 3+: EVIDENCIAS (CORREGIDAS) ---
    if (reg.fotos_evidencia && reg.fotos_evidencia.length > 0) {
      doc.addPage();
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30);
      doc.text("EVIDENCIAS FOTOGRÁFICAS DE SITIO", 15, 15);

      let xPos = [15, 110]; 
      let yPos = [25, 115, 205]; 
      let count = 0;

      for (const url of reg.fotos_evidencia) {
        if (count > 0 && count % 6 === 0) {
          doc.addPage();
          count = 0;
        }
        const fixedEvid = await loadAndFixImage(url);
        if (fixedEvid) {
          const col = count % 2;
          const row = Math.floor(count / 2) % 3;
          doc.addImage(fixedEvid, 'JPEG', xPos[col], yPos[row], 85, 80);
          count++;
        }
      }
    }

    doc.save(`Reporte_${reg.folio}.pdf`);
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
            <h1 className="text-3xl font-black text-blue-500 italic">MDREIECK ADMIN</h1>
            <p className="text-slate-500 text-sm">Panel de Control de Levantamientos</p>
          </div>
          <div className="flex gap-3 w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Buscar..." 
              className="bg-slate-900 border border-slate-800 p-2 rounded-lg flex-1 md:w-64 outline-none focus:border-blue-500"
              onChange={(e) => setFiltro(e.target.value)}
            />
            <button onClick={exportarExcel} className="bg-green-700 hover:bg-green-600 px-4 py-2 rounded-lg font-bold text-sm transition-all shadow-lg">EXCEL</button>
            <button onClick={obtenerDatos} className="bg-slate-800 p-2 rounded-lg hover:bg-slate-700 transition-colors">🔄</button>
          </div>
        </div>

        {/* Tabla Principal */}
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
                    <td className="p-4 text-sm font-medium">
                        {reg.empresa_cliente}
                        <div className="text-[10px] text-slate-500">{reg.tipo_levantamiento}</div>
                    </td>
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

      {/* Modal Detalles */}
      {registroSeleccionado && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col shadow-2xl">
            <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
              <div>
                <h2 className="text-2xl font-black text-blue-500 italic uppercase">Levantamiento Técnico</h2>
                <p className="text-xs text-slate-500 font-mono">Folio: {registroSeleccionado.folio} | Ticket: {registroSeleccionado.ticket}</p>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => generarPDF(registroSeleccionado)}
                  className="bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-xl font-bold text-xs transition-all shadow-lg"
                >
                  DESCARGAR PDF
                </button>
                <button onClick={() => setRegistroSeleccionado(null)} className="bg-slate-800 hover:text-red-500 p-2 rounded-full w-10 h-10 flex items-center justify-center">✕</button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-6">
                <section>
                  <h3 className="text-blue-400 text-xs font-black uppercase tracking-widest mb-3">Datos del Cliente</h3>
                  <div className="bg-blue-600/5 border border-blue-500/20 p-4 rounded-2xl space-y-3">
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase font-bold">Empresa</p>
                      <p className="text-lg font-bold text-white">{registroSeleccionado.empresa_cliente || "No especificado"}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase font-bold">Nombre del Cliente / Responsable</p>
                      <p className="text-md font-semibold text-slate-200">{registroSeleccionado.responsable_cliente || "No especificado"}</p>
                    </div>
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase font-bold">Dirección</p>
                      <p className="text-sm text-slate-300 font-medium">{registroSeleccionado.direccion_empresa || "No especificada"}</p>
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-slate-400 text-xs font-black uppercase tracking-widest mb-3">Especificaciones</h3>
                  <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 grid grid-cols-3 gap-2">
                    <div><p className="text-slate-500 text-[10px] uppercase">Plafón</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.plafon || "-"}</p></div>
                    <div><p className="text-slate-500 text-[10px] uppercase">Altura</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.altura || "-"}</p></div>
                    <div><p className="text-slate-500 text-[10px] uppercase">Muro</p><p className="text-sm">{registroSeleccionado.detalles_inmueble?.muro || "-"}</p></div>
                  </div>
                </section>

                <section>
                  <h3 className="text-slate-400 text-xs font-black uppercase tracking-widest mb-3">Observaciones</h3>
                  <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 italic text-sm text-slate-400">
                    {registroSeleccionado.observaciones || "Sin observaciones."}
                  </div>
                </section>
              </div>

              <div className="space-y-6">
                <section>
                  <h3 className="text-green-500 text-xs font-black uppercase tracking-widest mb-3">Materiales</h3>
                  <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-800/50 text-slate-500">
                        <tr><th className="p-3 text-left">Descripción</th><th className="p-3 text-center">Cant.</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {registroSeleccionado.materiales_json?.map((m: any, idx: number) => (
                          <tr key={idx}><td className="p-3">{m.nombre}</td><td className="p-3 text-center text-blue-400 font-black">{m.cantidad} {m.unidad}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="space-y-4">
                    <h3 className="text-amber-500 text-xs font-black uppercase tracking-widest mb-3">Respaldo</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <img src={registroSeleccionado.url_foto_original} className="rounded-xl h-24 w-full object-cover border border-slate-800" />
                        {registroSeleccionado.fotos_evidencia?.slice(0, 3).map((url: string, i: number) => (
                            <img key={i} src={url} className="rounded-xl h-24 w-full object-cover border border-slate-800" />
                        ))}
                    </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}