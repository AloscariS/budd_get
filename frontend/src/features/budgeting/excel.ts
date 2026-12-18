import type { CellValue } from "exceljs";
import { cents, today, type Category } from "../../lib/api";
import { categoryPath } from "./catalog";
import { categoryName } from "./categoryNames";
import { validPeriod } from "./overviewPeriods";

const headers = ["Nome", "Importo (€)", "Data", "Categoria", "Ricorrente"];
export type ImportRow = {
  row: number;
  description: string;
  amount_cents: number;
  date: string;
  category_id: number | null;
  kind: Category["kind"];
  recurring: boolean;
};
export type Preview = { rows: ImportRow[]; errors: string[] };

async function workbook() {
  const { default: Excel } = await import("exceljs");
  return new Excel.Workbook();
}

function excelCategory(c: Category) {
  return c.group ? categoryPath(c) : "Senza gruppo/" + c.name;
}

export async function downloadTemplate(categories: Category[]) {
  const book = await workbook();
  const sheet = book.addWorksheet("Movimenti", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  const guide = book.addWorksheet("Guida");
  function heading(row: import("exceljs").Row) {
    row.height = 26;
    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF106451" },
      };
      cell.alignment = { vertical: "middle", indent: 1 };
    });
  }
  heading(sheet.addRow(headers));
  [38, 20, 19, 48, 18].forEach(
    (width, i) => (sheet.getColumn(i + 1).width = width),
  );
  sheet.getColumn(2).numFmt = "0.00";
  sheet.getColumn(3).numFmt = "dd/mm/yyyy";
  guide.getColumn(1).width = 50;
  guide.getColumn(2).width = 80;
  heading(
    guide.addRow([
      "Campo",
      "Compila il foglio Movimenti · massimo 1.000 righe",
    ]),
  );
  guide.addRow([
    "Nome",
    "Obbligatorio, fino a 200 caratteri. Usa valori, senza formule.",
  ]);
  guide.addRow([
    "Importo (€)",
    "Obbligatorio. Entrate positive, uscite negative. Esempi: 1500 e -35,90.",
  ]);
  guide.addRow(["Data", "Giorno/mese/anno. Se vuota, si usa la data di oggi."]);
  guide.addRow([
    "Categoria",
    "Scegli dall’elenco oppure lascia vuoto per decidere all’importazione.",
  ]);
  guide.addRow(["Ricorrente", "Sì o No. Se vuoto, si usa No."]);
  heading(guide.addRow(["Categorie disponibili", "Tipo"]));
  categories.forEach((c) =>
    guide.addRow([
      excelCategory(c),
      c.kind === "income" ? "Entrata" : "Uscita",
    ]),
  );
  if (categories.length)
    book.definedNames.add(
      "Guida!$A$8:$A$" + (7 + categories.length),
      "ElencoCategorie",
    );
  for (let i = 2; i <= 1001; i++) {
    if (categories.length)
      sheet.getCell("D" + i).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: ["ElencoCategorie"],
      };
    sheet.getCell("E" + i).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"Sì,No"'],
    };
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  link.download = "modello-movimenti.xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function textValue(value: CellValue) {
  if (value instanceof Date)
    return Number.isNaN(value.valueOf())
      ? "?"
      : value.toISOString().slice(0, 10);
  if (value && typeof value === "object") {
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    if ("hyperlink" in value) return value.text.trim();
    return null;
  }
  return String(value ?? "").trim();
}

const normalize = (name: string) =>
  name.normalize("NFC").toLocaleLowerCase("it");
function categoryLookup(categories: Category[]) {
  const names = new Map<string, Category | null>();
  for (const c of categories) {
    const plain = categoryName(c.name).name;
    const aliases = [excelCategory(c), c.name, plain];
    if (c.group) aliases.push(c.group.name + "/" + plain);
    for (const key of new Set(aliases.map(normalize))) {
      names.set(key, names.has(key) ? null : c);
    }
  }
  return names;
}

function parseAmount(amount: string) {
  try {
    return cents(amount.replace(/^[+-]/, ""));
  } catch {
    return 0;
  }
}

export async function readTemplate(
  file: File,
  categories: Category[],
): Promise<Preview> {
  if (!/\.xlsx$/i.test(file.name) || file.size > 5242880)
    throw new Error("Scegli un file .xlsx fino a 5 MB.");
  const book = await workbook();
  try {
    await book.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error(
      "File Excel illeggibile. Salvalo come .xlsx senza password e riprova.",
    );
  }
  const sheet = book.getWorksheet("Movimenti");
  if (!sheet)
    throw new Error(
      "Manca il foglio Movimenti. Usa il modello scaricabile qui sopra.",
    );
  const rows: ImportRow[] = [],
    errors: string[] = [];
  headers.forEach((field, i) => {
    if (textValue(sheet.getCell(1, i + 1).value) !== field)
      errors.push(
        "Riga 1 · Colonna " +
          String.fromCharCode(65 + i) +
          ": inserisci “" +
          field +
          "”.",
      );
  });
  sheet.getRow(1).eachCell((cell, index) => {
    if (index > headers.length)
      errors.push(
        "Riga 1 · " + cell.address + ": rimuovi la colonna aggiuntiva.",
      );
  });
  if (errors.length) return { rows, errors };
  const lookup = categoryLookup(categories);
  const current = today();
  sheet.eachRow((row, n) => {
    if (n === 1) return;
    if (n > 1001)
      throw new Error(
        "Superato il limite di 1.000 movimenti. Dividi il file e riprova.",
      );
    const cells = headers.map((_, i) => textValue(row.getCell(i + 1).value));
    if (cells.every((v) => v === "") && row.cellCount <= headers.length) return;
    const before = errors.length;
    const issue = (field: string, msg: string) =>
      errors.push("Riga " + n + " · " + field + ": " + msg);
    row.eachCell((cell, index) => {
      if (index > headers.length)
        issue(cell.address, "sposta il valore in una colonna del modello.");
    });
    cells.forEach((v, i) => {
      if (v === null)
        issue(headers[i], "sostituisci la formula o l’errore con un valore.");
    });
    const [description, amount, rawDate, label, repeat] = cells.map(
      (v) => v ?? "",
    );
    if (cells[0] !== null && (!description || description.length > 200))
      issue("Nome", "inserisci il nome del movimento (1–200 caratteri).");
    const amount_cents = parseAmount(amount);
    if (cells[1] !== null && (!amount_cents || amount_cents > 999999999999))
      issue(
        "Importo",
        "inserisci un valore diverso da zero fino a 9.999.999.999,99 €, con massimo due decimali.",
      );
    const kind = amount.startsWith("-") ? "expense" : "income";
    const date =
      rawDate.replace(
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
        (_, d, m, y) => y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"),
      ) || current;
    if (!validPeriod({ start: date, end: date }))
      issue("Data", "usa una data valida nel formato gg/mm/aaaa.");
    const category = lookup.get(normalize(label));
    if (label && !category)
      issue(
        "Categoria",
        category === null
          ? "nome ambiguo. Scegli il percorso completo dal modello."
          : "categoria sconosciuta. Verifica il nome nel foglio Guida.",
      );
    if (label && category && amount_cents && category.kind !== kind)
      issue(
        "Importo",
        "usa un valore " +
          (category.kind === "income" ? "positivo" : "negativo") +
          " per " +
          label +
          ".",
      );
    const recurring = ["sì", "si", "true", "1"].includes(normalize(repeat));
    if (!recurring && !["", "no", "false", "0"].includes(normalize(repeat)))
      issue("Ricorrente", "inserisci Sì o No.");
    if (errors.length === before)
      rows.push({
        row: n,
        description,
        amount_cents,
        kind,
        date,
        category_id: label ? category!.id : null,
        recurring,
      });
  });
  if (!rows.length && !errors.length)
    errors.push(
      "Il foglio Movimenti è vuoto. Inserisci un movimento dalla riga 2.",
    );
  return { rows, errors };
}
