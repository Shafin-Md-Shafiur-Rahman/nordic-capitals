// A player's Performance page as an A4 PDF: header, totals, batting and bowling,
// and match by match. jsPDF loads only when someone downloads.

import { pdfSafe } from "@/lib/table-export";

export type PerformancePdf = {
  name: string;
  details: string;
  photoUrl: string | null;
  /** "All tournaments" or the chosen one. */
  scope: string;
  totals: [string, string][];
  batting: [string, string][];
  bowling: [string, string][];
  matches: string[][];
};

const NAVY: [number, number, number] = [4, 16, 46];
const GOLD: [number, number, number] = [212, 168, 47];
const MUTED: [number, number, number] = [100, 112, 135];
const MARGIN = 42; // about 15 mm
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const WIDTH = PAGE_W - MARGIN * 2;

/** A picture as a data URL for jsPDF, or null if it can't be loaded. */
async function imageData(url: string | null) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function initials(name: string) {
  return name
    .replace(/^(Md|Sk)\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();
}

export async function downloadPerformancePdf(p: PerformancePdf) {
  const [{ jsPDF }, { default: autoTable }, photo] = await Promise.all([
    import("jspdf/dist/jspdf.es.min.js"),
    import("jspdf-autotable"),
    imageData(p.photoUrl),
  ]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = MARGIN;

  // Header band, as on screen.
  const bandH = 92;
  doc.setFillColor(...NAVY);
  doc.roundedRect(MARGIN, y, WIDTH, bandH, 8, 8, "F");
  const cx = MARGIN + 18 + 28;
  const cy = y + bandH / 2;
  if (photo) {
    try {
      doc.addImage(photo, MARGIN + 18, cy - 28, 56, 56, undefined, "FAST");
    } catch {
      doc.setFillColor(...GOLD);
      doc.circle(cx, cy, 28, "F");
    }
  } else {
    doc.setFillColor(...GOLD);
    doc.circle(cx, cy, 28, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...NAVY);
    doc.text(initials(p.name), cx, cy + 7, { align: "center" });
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text(pdfSafe(p.name), MARGIN + 92, cy - 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(200, 210, 230);
  if (p.details) doc.text(pdfSafe(p.details), MARGIN + 92, cy + 14);
  doc.setFontSize(9);
  doc.text("Nordic Capitals", MARGIN + WIDTH - 16, y + 20, { align: "right" });
  y += bandH + 22;

  // Title line.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...NAVY);
  doc.text("Performance", MARGIN, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...MUTED);
  const printed = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Helsinki",
  }).format(new Date());
  doc.text(pdfSafe(`${p.scope} · printed ${printed}`), MARGIN + WIDTH, y, { align: "right" });
  y += 14;

  // Totals boxes.
  const gap = 10;
  const boxW = (WIDTH - gap * (p.totals.length - 1)) / p.totals.length;
  p.totals.forEach(([label, value], i) => {
    const x = MARGIN + i * (boxW + gap);
    doc.setDrawColor(222, 226, 234);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, boxW, 52, 5, 5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x + 10, y + 16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...NAVY);
    doc.text(value, x + 10, y + 41);
  });
  y += 52 + 18;

  // Batting and bowling side by side.
  const colW = (WIDTH - gap) / 2;
  const listTable = (title: string, rows: [string, string][], x: number) => {
    autoTable(doc, {
      startY: y,
      margin: { left: x, right: PAGE_W - x - colW },
      tableWidth: colW,
      head: [[title, ""]],
      body: rows.map(([k, v]) => [pdfSafe(k), pdfSafe(v)]),
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 9.5,
        cellPadding: { top: 4, bottom: 4, left: 6, right: 6 },
        textColor: [30, 41, 59],
      },
      headStyles: { fontSize: 12, fontStyle: "bold", textColor: NAVY, fillColor: [255, 255, 255] },
      columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
      didDrawCell: (c) => {
        if (c.section === "head" && c.column.index === 0) {
          doc.setFillColor(...GOLD);
          doc.rect(x, c.cell.y - 3, colW, 2.5, "F");
        }
        if (c.section === "body" && c.column.index === 1) {
          doc.setDrawColor(232, 235, 241);
          doc.line(x, c.cell.y + c.cell.height, x + colW, c.cell.y + c.cell.height);
        }
      },
    });
    return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  const end1 = listTable("Batting", p.batting, MARGIN);
  const end2 = listTable("Bowling", p.bowling, MARGIN + colW + gap);
  y = Math.max(end1, end2) + 22;

  // Match by match.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text("Match by match", MARGIN, y);
  autoTable(doc, {
    startY: y + 8,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 10 },
    head: [["Match", "Date", "Result", "Batting", "Bowling (O-M-R-W)", "Fielding"]],
    body: p.matches.map((r) => r.map(pdfSafe)),
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 4.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      1: { cellWidth: 62 },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
    },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(140, 150, 165);
    doc.text(pdfSafe(`${p.name} · Nordic Capitals`), MARGIN, PAGE_H - MARGIN / 2);
    doc.text(`Page ${i} of ${pages}`, PAGE_W - MARGIN, PAGE_H - MARGIN / 2, { align: "right" });
  }

  const slug = p.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  doc.save(`nordic-capitals-performance-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
