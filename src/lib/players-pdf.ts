// PDF list of players for the dashboard's Players page. jsPDF is loaded only
// when someone downloads, so it doesn't slow the page down.

import { formatMoney, formatReference } from "@/lib/admin";

export type PdfPlayer = {
  first_name: string;
  last_name: string;
  reference_number: string;
  phone: string | null;
  is_active: boolean;
  planName: string | null;
  monthly: number;
  owes: number;
};

const NAVY: [number, number, number] = [4, 16, 46];

// The built-in PDF font has no narrow or non-breaking spaces (used in Finnish money).
const money = (value: number) => formatMoney(value).replace(/[\u00a0\u202f]/g, " ");

export async function downloadPlayersPdf(players: PdfPlayer[], title: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    // The browser build by path: the package's "." entry has no match for the
    // server (workerd) build, which fails to resolve it.
    import("jspdf/dist/jspdf.es.min.js"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const today = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Helsinki",
  }).format(new Date());

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...NAVY);
  doc.text("Nordic Capitals", 40, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(90, 100, 120);
  doc.text(`${title}, ${players.length} ${players.length === 1 ? "player" : "players"}`, 40, 68);
  doc.text(`Printed ${today}`, 555, 68, { align: "right" });

  const monthly = players.reduce((sum, p) => sum + p.monthly, 0);
  const owed = players.reduce((sum, p) => sum + Math.max(p.owes, 0), 0);

  autoTable(doc, {
    startY: 84,
    head: [["#", "Name", "Reference", "Phone", "Plan", "Monthly", "Owes"]],
    body: players.map((p, i) => [
      String(i + 1),
      `${p.last_name}, ${p.first_name}${p.is_active ? "" : " (inactive)"}`,
      formatReference(p.reference_number),
      p.phone ?? "",
      p.planName ?? "No plan",
      p.monthly ? money(p.monthly) : "",
      p.owes < 0 ? `${money(-p.owes)} credit` : money(p.owes),
    ]),
    foot: [["", "Total", "", "", "", money(monthly), money(owed)]],
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [232, 240, 247], textColor: NAVY, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 24, textColor: [120, 130, 150] },
      5: { halign: "right" },
      6: { halign: "right" },
    },
    // Money headings and totals line up with their numbers.
    didParseCell: (cell) => {
      if (cell.section !== "body" && cell.column.index >= 5) cell.cell.styles.halign = "right";
    },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(140, 150, 165);
      doc.text(`Page ${page}`, 555, 820, { align: "right" });
    },
  });

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  doc.save(`nordic-capitals-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
