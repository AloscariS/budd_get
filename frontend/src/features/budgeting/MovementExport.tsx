import { useRef, useState } from "react";
import { Download } from "lucide-react";
import type { Category, Movement } from "../../lib/api";
import { periodLabel, type Period } from "./overviewPeriods";
import { useDismissible } from "./useDismissible";

const columns = ["Nome", "Importo (€)", "Gruppo", "Categoria", "Data"];

function csvCell(value: string, index: number) {
  // Keep user text literal in spreadsheets, including names starting with "=".
  const prefix =
    index !== 1 && /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? "'" : "";
  return '"' + prefix + value.replaceAll('"', '""') + '"';
}

function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    [columns, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n") +
    "\r\n"
  );
}

function escapeText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function html(rows: string[][], period: Period) {
  return `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><title>Movimenti</title>
<style>
body{font:1rem system-ui;color:#172e35;max-width:70rem;margin:3rem auto;padding:0 1rem}
table{width:100%;border-collapse:collapse;text-align:left}
th,td{padding:.75rem;border-bottom:1px solid #d5e0dc;overflow-wrap:anywhere}
th{background:#e8f5f0}tr>:nth-child(2){text-align:right;font-variant-numeric:tabular-nums}
tr>:last-child{white-space:nowrap}
</style></head>
<body><h1>Movimenti</h1><p>${periodLabel(period)}</p>
<table><thead><tr>${columns.map((name) => "<th>" + name + "</th>").join("")}</tr></thead>
<tbody>${rows.map((row) => "<tr>" + row.map((cell) => "<td>" + escapeText(cell) + "</td>").join("") + "</tr>").join("\n")}</tbody></table>
</body></html>`;
}

type Props = {
  items: Movement[];
  categories: Map<number, Category>;
  period?: Period | null;
};

export default function MovementExport({ items, categories, period }: Props) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismissible(open, panel, trigger, () => setOpen(false));
  const ready =
    period &&
    items.length > 0 &&
    items.every((item) => categories.has(item.category_id));

  function download(format: "csv" | "html") {
    if (!period || !ready) return;
    const rows = items.map((item) => {
      const category = categories.get(item.category_id)!;
      const sign = category.kind === "expense" ? "-" : "";
      const cents = String(item.amount_cents).padStart(3, "0");
      return [
        item.description,
        sign + cents.slice(0, -2) + "," + cents.slice(-2),
        category.group?.system ? "" : (category.group?.name ?? ""),
        category.name,
        item.date,
      ];
    });
    const blob = new Blob([format === "csv" ? csv(rows) : html(rows, period)], {
      type: "text/" + format + ";charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `movimenti_${period.start}_${period.end}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div className="movement-export">
      <button
        ref={trigger}
        type="button"
        className="icon-button"
        disabled={!ready}
        aria-expanded={open && !!ready}
        title="Esporta movimenti"
        aria-label="Esporta movimenti"
        onClick={() => setOpen(!open)}
      >
        <Download size={20} />
      </button>
      {open && ready && (
        <div
          ref={panel}
          className="card export-menu"
          role="group"
          aria-label="Formato di esportazione"
        >
          <small>{periodLabel(period)}</small>
          <button className="secondary" onClick={() => download("csv")}>
            CSV
          </button>
          <button className="secondary" onClick={() => download("html")}>
            HTML
          </button>
        </div>
      )}
    </div>
  );
}
