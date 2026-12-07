import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

export interface ExportColumn {
  header: string;
  key: string;
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  columns: ExportColumn[],
  rows: Record<string, string | number>[]
): void {
  const formatted = rows.map((row) => {
    const out: Record<string, string | number> = {};
    for (const col of columns) {
      out[col.header] = row[col.key] ?? '';
    }
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(formatted);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * Renders structured report tables to a high-DPI canvas using the browser's
 * loaded Noto Sans Sinhala & Plus Jakarta Sans fonts so Sinhala Unicode
 * exports cleanly inside downloadable PDFs without glyph corruption.
 */
export function exportReportToPdf(options: {
  filename: string;
  instituteName: string;
  title: string;
  subtitle?: string;
  columns: ExportColumn[];
  rows: Record<string, string | number>[];
  summaryItems?: { label: string; value: string }[];
}): void {
  const pageWidth = 1240;
  const pageHeight = 1754;
  const margin = 64;
  const contentWidth = pageWidth - margin * 2;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: [pageWidth, pageHeight] });

  const renderPage = (startRowIndex: number, isFirstPage: boolean): number => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidth;
    canvas.height = pageHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return options.rows.length;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidth, pageHeight);

    let y = margin;

    // Header band
    ctx.fillStyle = '#0b1f3a';
    ctx.fillRect(margin, y, contentWidth, isFirstPage ? 120 : 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
    ctx.fillText(options.instituteName, margin + 28, y + 46);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
    ctx.fillText(options.title, margin + 28, y + (isFirstPage ? 82 : 52));

    if (isFirstPage && options.subtitle) {
      ctx.font = '400 14px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
      ctx.fillText(options.subtitle, margin + 28, y + 104);
    }

    y += isFirstPage ? 148 : 96;

    // Summary row on first page
    if (isFirstPage && options.summaryItems && options.summaryItems.length > 0) {
      const boxW = (contentWidth - (options.summaryItems.length - 1) * 16) / options.summaryItems.length;
      options.summaryItems.forEach((item, idx) => {
        const bx = margin + idx * (boxW + 16);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx, y, boxW, 74);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, y, boxW, 74);

        ctx.fillStyle = '#64748b';
        ctx.font = '500 14px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
        ctx.fillText(item.label, bx + 16, y + 28);

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 22px "JetBrains Mono", "Noto Sans Sinhala", sans-serif';
        ctx.fillText(item.value, bx + 16, y + 56);
      });
      y += 98;
    }

    // Table header
    const colCount = Math.max(1, options.columns.length);
    const colWidth = contentWidth / colCount;
    ctx.fillStyle = '#0f294d';
    ctx.fillRect(margin, y, contentWidth, 44);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
    options.columns.forEach((col, i) => {
      const cellText = wrapLines(ctx, col.header, colWidth - 16)[0] ?? '';
      ctx.fillText(cellText, margin + i * colWidth + 10, y + 28);
    });
    y += 44;

    let idx = startRowIndex;
    ctx.font = '400 14px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
    while (idx < options.rows.length && y + 40 < pageHeight - margin - 30) {
      const row = options.rows[idx];
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(margin, y, contentWidth, 38);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, y + 38);
      ctx.lineTo(margin + contentWidth, y + 38);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      options.columns.forEach((col, cIdx) => {
        const val = String(row[col.key] ?? '');
        const line = wrapLines(ctx, val, colWidth - 16)[0] ?? '';
        ctx.fillText(line, margin + cIdx * colWidth + 10, y + 24);
      });
      y += 38;
      idx += 1;
    }

    // Footer timestamp
    ctx.fillStyle = '#64748b';
    ctx.font = '400 12px "Plus Jakarta Sans", "Noto Sans Sinhala", sans-serif';
    ctx.fillText(
      `${options.instituteName} · ${new Date().toLocaleDateString()}`,
      margin,
      pageHeight - 28
    );

    const imgData = canvas.toDataURL('image/png');
    if (!isFirstPage) {
      pdf.addPage([pageWidth, pageHeight], 'portrait');
    }
    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight);
    return idx;
  };

  let cursor = 0;
  let first = true;
  if (options.rows.length === 0) {
    renderPage(0, true);
  } else {
    while (cursor < options.rows.length) {
      cursor = renderPage(cursor, first);
      first = false;
    }
  }

  pdf.save(`${options.filename}.pdf`);
}
