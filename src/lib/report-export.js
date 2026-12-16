import { jsPDF } from "jspdf";

const slug = (value) => String(value || "report").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
const day = (value) => (value ? String(value).slice(0, 10) : "");

export function reportRows(report) {
  const rows = [["Metric", "Value"]];
  const summary = report.summary || {};
  rows.push(["Report", report.report_type || report.title]);
  rows.push(["Period start", day(report.period_start)]);
  rows.push(["Period end", day(report.period_end)]);
  rows.push(["Prepared by", report.created_by_name || ""]);
  rows.push(["Total feedback", summary.total_feedback ?? 0]);
  Object.entries(summary.sentiment || {}).forEach(([key, value]) => rows.push([`Sentiment: ${key}`, value]));
  Object.entries(summary.severity || {}).forEach(([key, value]) => rows.push([`Severity: ${key}`, value]));
  (summary.categories || []).forEach((row) => rows.push([`Complaint category: ${row.name}`, row.value]));
  (summary.locations || []).forEach((row) => rows.push([`Location: ${row.name}`, row.value]));
  rows.push(["Tickets total", summary.tickets?.total ?? 0]);
  rows.push(["Tickets open", summary.tickets?.open ?? 0]);
  rows.push(["Tickets resolved", summary.tickets?.resolved ?? 0]);
  rows.push(["Tickets overdue", summary.tickets?.overdue ?? 0]);
  rows.push(["Average rating", summary.average_rating ?? ""]);
  (summary.priority_actions || []).forEach((row) => rows.push([`Priority action: ${row.ticket}`, `${row.title} (${row.department})`]));
  (summary.emerging || []).forEach((row) => rows.push([`Emerging issue: ${row.category} · ${row.location}`, `${row.current} vs baseline ${row.baseline}`]));
  if (report.narrative) {
    rows.push([]);
    rows.push(["Executive summary", report.narrative]);
  }
  return rows;
}

export function downloadExcel(report) {
  const csv = reportRows(report)
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug(report.report_type || report.title)}-report.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadPdf(report, orgName) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = width - margin * 2;
  let y = margin;

  const ensure = (needed) => {
    if (y + needed > height - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const text = (value, { size = 10, style = "normal", color = [30, 41, 59], gap = 14 } = {}) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.splitTextToSize(String(value ?? ""), maxWidth).forEach((line) => {
      ensure(gap);
      doc.text(line, margin, y);
      y += gap;
    });
  };

  const section = (title) => {
    y += 14;
    ensure(28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(79, 70, 229);
    doc.text(String(title).toUpperCase(), margin, y);
    y += 6;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, width - margin, y);
    y += 14;
  };

  const pair = (label, value) => {
    ensure(14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(String(label), margin, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(String(value ?? "—"), width - margin, y, { align: "right" });
    y += 14;
  };

  const summary = report.summary || {};

  text(orgName || "POINTERS", { size: 9, style: "bold", color: [79, 70, 229], gap: 12 });
  y += 4;
  text(`${report.report_type || "Feedback"} report`, { size: 20, style: "bold", color: [15, 23, 42], gap: 24 });
  text(`${day(report.period_start)} to ${day(report.period_end)}${report.created_by_name ? ` · prepared by ${report.created_by_name}` : ""}`, {
    size: 9,
    color: [100, 116, 139],
    gap: 13,
  });

  section("Key metrics");
  pair("Total feedback", summary.total_feedback ?? 0);
  pair("Tickets total", summary.tickets?.total ?? 0);
  pair("Open tickets", summary.tickets?.open ?? 0);
  pair("Resolved tickets", summary.tickets?.resolved ?? 0);
  pair("Overdue tickets", summary.tickets?.overdue ?? 0);
  pair("Average rating", summary.average_rating ?? "—");

  if (report.narrative) {
    section("Executive summary");
    text(report.narrative, { size: 10, color: [51, 65, 85], gap: 15 });
  }

  if (Object.keys(summary.sentiment || {}).length) {
    section("Sentiment");
    Object.entries(summary.sentiment).forEach(([key, value]) => pair(key, value));
  }

  if (Object.keys(summary.severity || {}).length) {
    section("Severity");
    Object.entries(summary.severity).forEach(([key, value]) => pair(key, value));
  }

  if ((summary.categories || []).length) {
    section("Major complaints");
    summary.categories.forEach((row) => pair(row.name, row.value));
  }

  if ((summary.locations || []).length) {
    section("By location");
    summary.locations.forEach((row) => pair(row.name, row.value));
  }

  if ((summary.priority_actions || []).length) {
    section("Priority actions");
    summary.priority_actions.forEach((row) => {
      text(`${row.ticket} · ${row.title}`, { size: 10, style: "bold", color: [15, 23, 42], gap: 13 });
      text(row.department || "", { size: 9, color: [100, 116, 139], gap: 13 });
    });
  }

  if ((summary.emerging || []).length) {
    section("Emerging issues");
    summary.emerging.forEach((row) => {
      text(`${row.category} · ${row.location}`, { size: 10, style: "bold", color: [15, 23, 42], gap: 13 });
      text(`${row.current} this period vs ${row.baseline} baseline`, { size: 9, color: [100, 116, 139], gap: 13 });
    });
  }

  doc.save(`${slug(report.report_type || report.title)}-report.pdf`);
}