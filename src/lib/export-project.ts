import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { formatINR, formatDate } from "@/lib/format";

type Project = {
  name: string;
  status: string;
  location: string | null;
  client_name: string | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
};
type Item = {
  item_name: string;
  category: string | null;
  unit: string | null;
  quantity: number;
  unit_cost: number;
  line_total: number;
};
type Labour = {
  role_name: string;
  num_workers: number;
  duration: number;
  rate_type: string;
  rate: number;
  line_total: number;
};

function safeFile(name: string) {
  return name.replace(/[^a-z0-9-_]+/gi, "_").slice(0, 60) || "project";
}

export function exportProjectPDF(project: Project, items: Item[], labour: Labour[]) {
  const itemsTotal = items.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const labourTotal = labour.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const total = itemsTotal + labourTotal;

  const doc = new jsPDF();
  const marginX = 14;
  let y = 16;

  doc.setFontSize(16);
  doc.text(project.name, marginX, y);
  y += 6;
  doc.setFontSize(10);
  doc.setTextColor(100);
  const meta = [
    `Status: ${project.status}`,
    project.client_name ? `Client: ${project.client_name}` : null,
    project.location ? `Location: ${project.location}` : null,
    `Dates: ${formatDate(project.start_date)} - ${formatDate(project.end_date)}`,
    `Generated: ${new Date().toLocaleString("en-IN")}`,
  ].filter(Boolean) as string[];
  meta.forEach((line) => { doc.text(line, marginX, y); y += 5; });
  if (project.notes) {
    y += 1;
    doc.text(doc.splitTextToSize(`Notes: ${project.notes}`, 180), marginX, y);
    y += 6;
  }
  doc.setTextColor(0);

  autoTable(doc, {
    startY: y + 2,
    head: [["Item", "Category", "Unit", "Qty", "Unit cost", "Line total"]],
    body: items.length
      ? items.map((i) => [
          i.item_name,
          i.category ?? "-",
          i.unit ?? "-",
          Number(i.quantity),
          formatINR(i.unit_cost),
          formatINR(i.line_total),
        ])
      : [[{ content: "No materials added.", colSpan: 6, styles: { halign: "center", textColor: 120 } }]],
    foot: items.length
      ? [[
          { content: "Materials subtotal", colSpan: 5, styles: { halign: "right", fontStyle: "bold" } },
          { content: formatINR(itemsTotal), styles: { halign: "right", fontStyle: "bold" } },
        ]]
      : undefined,
    headStyles: { fillColor: [59, 130, 246] },
    styles: { fontSize: 9 },
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
  });

  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 8,
    head: [["Role", "Workers", "Duration", "Rate type", "Rate", "Line total"]],
    body: labour.length
      ? labour.map((l) => [
          l.role_name,
          l.num_workers,
          Number(l.duration),
          l.rate_type,
          formatINR(l.rate),
          formatINR(l.line_total),
        ])
      : [[{ content: "No labour entries.", colSpan: 6, styles: { halign: "center", textColor: 120 } }]],
    foot: labour.length
      ? [[
          { content: "Labour subtotal", colSpan: 5, styles: { halign: "right", fontStyle: "bold" } },
          { content: formatINR(labourTotal), styles: { halign: "right", fontStyle: "bold" } },
        ]]
      : undefined,
    headStyles: { fillColor: [59, 130, 246] },
    styles: { fontSize: 9 },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;
  autoTable(doc, {
    startY: finalY,
    body: [
      ["Materials", formatINR(itemsTotal)],
      ["Labour", formatINR(labourTotal)],
      [{ content: "Project total", styles: { fontStyle: "bold" } }, { content: formatINR(total), styles: { fontStyle: "bold" } }],
    ],
    theme: "plain",
    styles: { fontSize: 10 },
    columnStyles: { 0: { halign: "right", cellWidth: 140 }, 1: { halign: "right" } },
  });

  doc.save(`${safeFile(project.name)}.pdf`);
}

export function exportProjectXLSX(project: Project, items: Item[], labour: Labour[]) {
  const itemsTotal = items.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const labourTotal = labour.reduce((s, i) => s + Number(i.line_total ?? 0), 0);
  const total = itemsTotal + labourTotal;

  const wb = XLSX.utils.book_new();

  const summary = [
    ["Project", project.name],
    ["Status", project.status],
    ["Client", project.client_name ?? ""],
    ["Location", project.location ?? ""],
    ["Start date", formatDate(project.start_date)],
    ["End date", formatDate(project.end_date)],
    ["Notes", project.notes ?? ""],
    [],
    ["Materials total", itemsTotal],
    ["Labour total", labourTotal],
    ["Project total", total],
    [],
    ["Generated", new Date().toLocaleString("en-IN")],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summary);
  wsSummary["!cols"] = [{ wch: 18 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

  const itemsAoa = [
    ["Item", "Category", "Unit", "Quantity", "Unit cost", "Line total"],
    ...items.map((i) => [
      i.item_name,
      i.category ?? "",
      i.unit ?? "",
      Number(i.quantity),
      Number(i.unit_cost),
      Number(i.line_total),
    ]),
    [],
    ["", "", "", "", "Subtotal", itemsTotal],
  ];
  const wsItems = XLSX.utils.aoa_to_sheet(itemsAoa);
  wsItems["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsItems, "Materials");

  const labourAoa = [
    ["Role", "Workers", "Duration", "Rate type", "Rate", "Line total"],
    ...labour.map((l) => [
      l.role_name,
      Number(l.num_workers),
      Number(l.duration),
      l.rate_type,
      Number(l.rate),
      Number(l.line_total),
    ]),
    [],
    ["", "", "", "", "Subtotal", labourTotal],
  ];
  const wsLabour = XLSX.utils.aoa_to_sheet(labourAoa);
  wsLabour["!cols"] = [{ wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, wsLabour, "Labour");

  XLSX.writeFile(wb, `${safeFile(project.name)}.xlsx`);
}
