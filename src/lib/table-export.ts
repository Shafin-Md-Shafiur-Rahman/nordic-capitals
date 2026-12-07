// PDF and Excel downloads of a simple table (player list, due report).
// The libraries load only when someone downloads, so pages stay light.

export type ExportTable = {
  /** Shown under the club name, e.g. "Active players". Also names the file. */
  title: string;
  /** Short count line, e.g. "12 players". */
  summary: string;
  head: string[];
  rows: string[][];
  foot?: string[];
  /** Columns (by index) lined up to the right, e.g. money. */
  alignRight?: number[];
  /** Relative column widths for Excel (characters). */
  widths?: number[];
};

const NAVY: [number, number, number] = [4, 16, 46];

/** The built-in PDF font has no narrow or non-breaking spaces (used in Finnish money). */
export const pdfSafe = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

function fileName(title: string, extension: string) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `nordic-capitals-${slug}-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function printedOn() {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Helsinki",
  }).format(new Date());
}

export async function downloadTablePdf(table: ExportTable) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    // The browser build by path: the package's "." entry has no match for the
    // server (workerd) build, which fails to resolve it.
    import("jspdf/dist/jspdf.es.min.js"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...NAVY);
  doc.text("Nordic Capitals", 40, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(90, 100, 120);
  doc.text(pdfSafe(`${table.title}, ${table.summary}`), 40, 68);
  doc.text(`Printed ${printedOn()}`, 555, 68, { align: "right" });

  const right = new Set(table.alignRight ?? []);
  autoTable(doc, {
    startY: 84,
    head: [["#", ...table.head]],
    body: table.rows.map((row, i) => [String(i + 1), ...row.map(pdfSafe)]),
    foot: table.foot ? [["", ...table.foot.map(pdfSafe)]] : undefined,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [232, 240, 247], textColor: NAVY, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { cellWidth: 24, textColor: [120, 130, 150] } },
    didParseCell: (cell) => {
      if (right.has(cell.column.index - 1)) cell.cell.styles.halign = "right";
    },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(140, 150, 165);
      doc.text(`Page ${page}`, 555, 820, { align: "right" });
    },
  });

  doc.save(fileName(table.title, "pdf"));
}

export async function downloadTableExcel(table: ExportTable) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const header = table.head.map((value) => ({
    value,
    type: String,
    fontWeight: "bold" as const,
    color: "#ffffff",
    backgroundColor: "#04102e",
  }));
  // Every cell is text, so IDs and phone numbers keep their leading zeros and "+".
  const rows = table.rows.map((row) => row.map((value) => ({ value, type: String })));
  await writeXlsxFile([header, ...rows], {
    sheet: table.title.slice(0, 31),
    stickyRowsCount: 1,
    columns: table.head.map((h, i) => ({ width: table.widths?.[i] ?? Math.max(h.length + 2, 14) })),
  }).toFile(fileName(table.title, "xlsx"));
}
