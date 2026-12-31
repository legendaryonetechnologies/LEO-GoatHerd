import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { downloadBlob } from '@/lib/utils';

export function exportToCSV(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportToExcel(filename: string, sheetName: string, headers: string[], rows: Array<Array<string | number>>): void {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPDF(options: {
  filename: string;
  title: string;
  subtitle?: string;
  companyName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  footerNote?: string;
}): void {
  const doc = new jsPDF({ orientation: options.headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(35, 36, 30);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 22, 'F');
  doc.setTextColor(237, 230, 214);
  doc.setFontSize(13);
  doc.text(`LEO GoatHerd — ${options.title}`, 14, 10);
  doc.setFontSize(8.5);
  doc.setTextColor(200, 192, 174);
  doc.text(`${options.companyName} | Powered by Legendary One | Demo Export`, 14, 16);

  if (options.subtitle) {
    doc.setTextColor(70, 65, 55);
    doc.setFontSize(9);
    doc.text(options.subtitle, 14, 30);
  }

  autoTable(doc, {
    startY: options.subtitle ? 35 : 28,
    head: [options.headers],
    body: options.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [91, 103, 61], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [247, 243, 236] },
    didDrawPage: (data) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(120, 113, 97);
      const footer = options.footerNote ?? 'Synthetic demo data — not an official certificate, medical record, or tax invoice.';
      doc.text(footer, 14, pageHeight - 8);
      doc.text(`Page ${data.pageNumber}`, doc.internal.pageSize.getWidth() - 25, pageHeight - 8);
    },
  });

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}

export async function parseSpreadsheetFile(file: File): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<Array<string | number>>(sheet, { header: 1, defval: '' });
  if (aoa.length < 2) {
    return { headers: [], rows: [] };
  }
  const headers = aoa[0].map((h) => String(h).trim()).filter(Boolean);
  const rows = aoa.slice(1)
    .filter((r) => r.some((cell) => String(cell).trim() !== ''))
    .map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = String(r[i] ?? '').trim();
      });
      return obj;
    });
  return { headers, rows };
}
