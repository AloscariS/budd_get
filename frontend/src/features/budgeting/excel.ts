import type { CellValue } from "exceljs";
import { cents, type Category } from "../../lib/api";
import { categoryPath } from "./catalog";
import { categoryName } from "./categoryNames";
import { validPeriod } from "./overviewPeriods";

const headers = ["Nome", "Importo (€)", "Data", "Categoria", "Ricorrente"];
const maxMovements = 1000;
const maxFileSize = 5 * 1024 * 1024;

export const duplicateWarning =
  "Importa ogni file una sola volta. Reimportarlo crea movimenti duplicati.";

export const importRules = [
  [
    "File",
    "Usa il foglio Movimenti del modello, con le intestazioni originali. File .xlsx fino a 5 MB.",
  ],
  [
    "Righe",
    "Un movimento per riga, fino a 1.000 movimenti. Le righe vuote vengono ignorate. Incolla solo valori, senza formule.",
  ],
  ["Nome", "Obbligatorio, fino a 200 caratteri."],
  [
    "Importo (€)",
    "Obbligatorio e diverso da zero. Entrate positive, uscite negative. Usa al massimo due decimali, senza simboli o separatori delle migliaia (es. -35,90).",
  ],
  [
    "Data",
    "Obbligatoria. Usa il formato GG/MM/AAAA (es. 05/03/2025) o una cella data di Excel. Controlla la data visualizzata nel foglio.",
  ],
  [
    "Categoria",
    "Scegli una categoria esistente dello stesso tipo del movimento. Se lasci vuoto, decidi in anteprima come assegnarla.",
  ],
  ["Ricorrente", "Scegli Sì o No. Se lasci vuoto, si usa No."],
];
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
  heading(guide.addRow(["Campo", "Come compilare il modello"]));
  for (const [label, instruction] of [
    ...importRules,
    ["Duplicati", duplicateWarning],
  ]) {
    const row = guide.addRow([label, instruction]);
    row.height = 34;
    row.getCell(2).alignment = { vertical: "middle", wrapText: true };
  }
  guide.addRow([]);
  const categoryHeading = guide.addRow(["Categorie disponibili", "Tipo"]);
  heading(categoryHeading);
  categories.forEach((c) =>
    guide.addRow([
      excelCategory(c),
      c.kind === "income" ? "Entrata" : "Uscita",
    ]),
  );
  if (categories.length)
    book.definedNames.add(
      `Guida!$A${categoryHeading.number + 1}:$A${categoryHeading.number + categories.length}`,
      "ElencoCategorie",
    );
  for (let i = 2; i <= maxMovements + 1; i++) {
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
  if (!/\.xlsx$/i.test(file.name) || file.size > maxFileSize)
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
  let filledRows = 0;
  sheet.eachRow((row, n) => {
    if (n === 1) return;
    const cells = headers.map((_, i) => textValue(row.getCell(i + 1).value));
    const extraCells: string[] = [];
    row.eachCell((cell, index) => {
      if (index > headers.length && textValue(cell.value) !== "")
        extraCells.push(cell.address);
    });
    if (cells.every((value) => value === "") && !extraCells.length) return;
    filledRows++;
    if (filledRows > maxMovements)
      throw new Error(
        "Il file contiene più di 1.000 movimenti. Dividilo in più file e riprova.",
      );
    const before = errors.length;
    const issue = (field: string, msg: string) =>
      errors.push("Riga " + n + " · " + field + ": " + msg);
    for (const address of extraCells)
      issue(address, "sposta il valore in una colonna del modello.");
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
        "usa un valore diverso da zero, fino a 9.999.999.999,99 €, con massimo due decimali. Scrivi ad esempio -35,90, senza simboli o separatori delle migliaia.",
      );
    const kind = amount.startsWith("-") ? "expense" : "income";
    const dateParts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rawDate);
    let date = "";
    if (row.getCell(3).value instanceof Date) date = rawDate;
    else if (dateParts) {
      const [, day, month, year] = dateParts;
      date = `${year}-${month}-${day}`;
    }
    if (cells[2] !== null && !validPeriod({ start: date, end: date }))
      issue(
        "Data",
        "inserisci una data valida in formato GG/MM/AAAA o usa una cella data di Excel.",
      );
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
