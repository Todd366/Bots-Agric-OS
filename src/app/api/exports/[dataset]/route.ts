import { getWorkspaceContext } from "@/lib/workspace";
import { strToU8, zipSync } from "fflate";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type CsvValue = string | number | null | undefined;
type CsvRow = CsvValue[];
const PAGE_SIZE = 1000;
const MAX_ROWS = 10000;

function cell(value: CsvValue): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function csvResponse(dataset: string, headers: string[], rows: CsvRow[]) {
  const csv = [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bots-agric-' + dataset + "-" + date + '.csv"',
      "Cache-Control": "private, no-store",
      "X-Exported-Rows": String(rows.length),
      "X-Export-Row-Limit": String(MAX_ROWS),
    },
  });
}


export const runtime = "nodejs";

function exportFilename(dataset: string, format: string) {
  return `bots-agric-${dataset}-${new Date().toISOString().slice(0, 10)}.${format}`;
}


function xmlEscape(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function excelColumn(index: number): string {
  let number = index + 1;
  let label = "";
  while (number > 0) {
    const remainder = (number - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    number = Math.floor((number - 1) / 26);
  }
  return label;
}


function xlsxResponse(dataset: string, organizationName: string, headers: string[], rows: CsvRow[]) {
  const reportDate = new Date().toISOString().slice(0, 10);
  const title = `BOTS AGRIC OS | ${organizationName} | ${dataset.toUpperCase()} | ${reportDate}`;
  const allRows: CsvRow[] = [[title], headers, ...rows];
  const lastColumn = excelColumn(Math.max(headers.length - 1, 0));
  const lastRow = Math.max(2, allRows.length);
  const columnWidths = headers.map((header, index) =>
    `<col min="${index + 1}" max="${index + 1}" width="${Math.min(34, Math.max(13, header.length + 3))}" customWidth="1"/>`,
  ).join("");
  const sheetRows = allRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const reference = `${excelColumn(columnIndex)}${rowIndex + 1}`;
      const style = rowIndex === 0 ? 3 : rowIndex === 1 ? 1 : rowIndex % 2 === 0 ? 2 : 0;
      if (typeof value === "number" && Number.isFinite(value)) {
        return `<c r="${reference}" s="${style}"><v>${value}</v></c>`;
      }
      const text = value == null ? "" : String(value);
      return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}"${rowIndex < 2 ? ' ht="24" customHeight="1"' : ""}>${cells}</row>`;
  }).join("");

  const safeSheetName = dataset.slice(0, 31) || "Report";
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>'),
    "_rels/.rels": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'),
    "xl/workbook.xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'),
    "xl/styles.xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Arial"/></font><font><b/><color rgb="FF173B32"/><sz val="14"/><name val="Arial"/></font></fonts>' +
      '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF173B32"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF3F6F4"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F0EA"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    "xl/worksheets/sheet1.xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<dimension ref="A1:${lastColumn}${lastRow}"/>` +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="18"/>' +
      `<cols>${columnWidths}</cols><sheetData>${sheetRows}</sheetData><mergeCells count="1"><mergeCell ref="A1:${lastColumn}1"/></mergeCells><autoFilter ref="A2:${lastColumn}${lastRow}"/></worksheet>`),
  };
  const zipped = zipSync(files, { level: 6 });
  const body = new ArrayBuffer(zipped.byteLength);
  new Uint8Array(body).set(zipped);
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${exportFilename(dataset, "xlsx")}"`,
      "Cache-Control": "private, no-store",
      "X-Exported-Rows": String(rows.length),
      "X-Export-Row-Limit": String(MAX_ROWS),
    },
  });
}

async function pdfResponse(dataset: string, organizationName: string, headers: string[], rows: CsvRow[]) {
  const document = await PDFDocument.create();
  document.setTitle(`${dataset} report - ${organizationName}`);
  document.setAuthor("Bots Agric OS");
  const pdfOrganizationName = organizationName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?");
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 842;
  const pageHeight = 595;
  const margin = 24;
  const tableWidth = pageWidth - margin * 2;
  const columnWidth = tableWidth / Math.max(headers.length, 1);
  const fontSize = headers.length > 9 ? 5.5 : headers.length > 6 ? 6.2 : 7.2;
  const rowHeight = 15;
  const rowsPerPage = 31;
  const pageCount = Math.max(1, Math.ceil(rows.length / rowsPerPage));

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    const page = document.addPage([pageWidth, pageHeight]);
    page.drawText("BOTS AGRIC OS", { x: margin, y: pageHeight - 30, size: 10, font: bold, color: rgb(0.09, 0.23, 0.19) });
    page.drawText(`${dataset.toUpperCase()} REPORT | ${pdfOrganizationName.slice(0, 72)} | ${new Date().toISOString().slice(0, 10)}`, {
      x: margin, y: pageHeight - 46, size: 8, font: regular, color: rgb(0.25, 0.29, 0.27),
    });
    page.drawText(`Rows: ${rows.length} | Page ${pageIndex + 1} of ${pageCount}`, {
      x: pageWidth - 170, y: pageHeight - 30, size: 7, font: regular, color: rgb(0.35, 0.38, 0.36),
    });
    const tableTop = pageHeight - 64;
    const drawRow = (values: CsvRow, rowNumber: number, isHeader = false) => {
      const y = tableTop - (rowNumber + 1) * rowHeight;
      page.drawRectangle({
        x: margin, y, width: tableWidth, height: rowHeight,
        color: isHeader ? rgb(0.09, 0.23, 0.19) : rowNumber % 2 === 0 ? rgb(0.95, 0.97, 0.96) : rgb(1, 1, 1),
        borderColor: rgb(0.82, 0.85, 0.83), borderWidth: 0.25,
      });
      values.forEach((value, index) => {
        const raw = value == null ? "" : String(value).normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "").replace(/[\\r\\n\\t]+/g, " ").replace(/[^\\x20-\\x7E]/g, "?");
        const maxChars = Math.max(5, Math.floor((columnWidth - 7) / (fontSize * 0.53)));
        const text = raw.length > maxChars ? raw.slice(0, maxChars - 3) + "..." : raw;
        page.drawText(text, {
          x: margin + index * columnWidth + 3,
          y: y + 4,
          size: fontSize,
          font: isHeader ? bold : regular,
          color: isHeader ? rgb(1, 1, 1) : rgb(0.13, 0.16, 0.14),
        });
        if (index > 0) {
          page.drawLine({
            start: { x: margin + index * columnWidth, y },
            end: { x: margin + index * columnWidth, y: y + rowHeight },
            thickness: 0.25,
            color: rgb(0.82, 0.85, 0.83),
          });
        }
      });
    };
    drawRow(headers, 0, true);
    const pageRows = rows.slice(pageIndex * rowsPerPage, (pageIndex + 1) * rowsPerPage);
    pageRows.forEach((row, index) => drawRow(row, index + 1));
    page.drawText("PDF cells are shortened to fit the page. Use XLSX or CSV for complete field values.", {
      x: margin, y: 16, size: 6.5, font: regular, color: rgb(0.38, 0.4, 0.39),
    });
  }
  const bytes = await document.save();
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${exportFilename(dataset, "pdf")}"`,
      "Cache-Control": "private, no-store",
      "X-Exported-Rows": String(rows.length),
      "X-Export-Row-Limit": String(MAX_ROWS),
    },
  });
}

function failed(message: string, status = 400) {
  return new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ dataset: string }> },
) {
  const { dataset } = await context.params;
  const search = new URL(request.url).searchParams;
  const fromDate = search.get("from") ?? "";
  const toDate = search.get("to") ?? "";
  const farmId = search.get("farm") ?? "";

  const isValidDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value + "T00:00:00.000Z");
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if ((fromDate && !isValidDate(fromDate)) || (toDate && !isValidDate(toDate)) || (fromDate && toDate && fromDate > toDate)) {
    return failed("Invalid date range. Use valid YYYY-MM-DD dates and ensure the start is not after the end.");
  }
  const workspace = await getWorkspaceContext();
  if (!workspace) return failed("Supabase is not configured for this deployment.", 503);

  if (dataset === "finance" && !["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role)) {
    return failed("Your role does not have access to financial exports.", 403);
  }

  let farmAnimalIds: string[] | null = null;
  let farmPoultryBatchIds: string[] | null = null;
  if (farmId) {
    const { data: farm, error: farmError } = await workspace.supabase
      .from("farms").select("id").eq("id", farmId)
      .eq("organization_id", workspace.organization.id).eq("is_active", true).maybeSingle();
    if (farmError) return failed("Could not validate the selected farm.", 500);
    if (!farm) return failed("The selected farm is not available in this organisation.", 404);
    if (["health", "growth", "animal-events"].includes(dataset)) {
      const ids: string[] = [];
      for (let offset = 0; offset <= MAX_ROWS; offset += PAGE_SIZE) {
        const { data: farmAnimals, error: animalError } = await workspace.supabase
          .from("animals").select("id").eq("organization_id", workspace.organization.id)
          .eq("farm_id", farmId).order("id").range(offset, offset + PAGE_SIZE - 1);
        if (animalError) return failed("Could not load animals for the selected farm.", 500);
        ids.push(...(farmAnimals ?? []).map((animal) => animal.id));
        if ((farmAnimals ?? []).length < PAGE_SIZE) break;
      }
      if (ids.length > MAX_ROWS) return failed("This farm has more than 10,000 linked animals. Narrow the date range or contact an administrator for a scheduled export.", 413);
      farmAnimalIds = ids;
    }
    if (dataset === "poultry-events") {
      const ids: string[] = [];
      for (let offset = 0; offset <= MAX_ROWS; offset += PAGE_SIZE) {
        const { data: farmBatches, error: batchError } = await workspace.supabase
          .from("poultry_batches").select("id").eq("organization_id", workspace.organization.id)
          .eq("farm_id", farmId).order("id").range(offset, offset + PAGE_SIZE - 1);
        if (batchError) return failed("Could not load poultry batches for the selected farm.", 500);
        ids.push(...(farmBatches ?? []).map((batch) => batch.id));
        if ((farmBatches ?? []).length < PAGE_SIZE) break;
      }
      if (ids.length > MAX_ROWS) return failed("This farm has more than 10,000 poultry batches. Narrow the date range or contact an administrator for a scheduled export.", 413);
      farmPoultryBatchIds = ids;
    }
  }

  const rows: CsvRow[] = [];
  let headers: string[] = [];

  if (dataset === "animals") {
    headers = ["Animal tag", "Name", "Species", "Breed", "Sex", "Date of birth", "Acquired date", "Acquisition price", "Status", "Farm ID", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("animals")
        .select("tag_number, name, species, breed, sex, date_of_birth, acquired_at, acquisition_price, status, farm_id, notes")
        .eq("organization_id", workspace.organization.id).order("created_at");
      if (farmId) query.eq("farm_id", farmId);
      if (fromDate) query.gte("acquired_at", fromDate);
      if (toDate) query.lte("acquired_at", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export livestock records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.tag_number, item.name, item.species, item.breed, item.sex, item.date_of_birth, item.acquired_at, item.acquisition_price, item.status, item.farm_id, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "animal-events") {
    headers = ["Animal ID", "Event type", "Occurred at", "Details", "Notes", "Recorded by"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("animal_events")
        .select("animal_id, event_type, occurred_at, details, notes, recorded_by")
        .eq("organization_id", workspace.organization.id).order("occurred_at");
      if (farmId) query.in("animal_id", farmAnimalIds ?? []);
      if (fromDate) query.gte("occurred_at", fromDate + "T00:00:00.000Z");
      if (toDate) query.lte("occurred_at", toDate + "T23:59:59.999Z");
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export animal history events.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.animal_id, item.event_type, item.occurred_at, JSON.stringify(item.details), item.notes, item.recorded_by]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "health") {
    headers = ["Animal ID", "Record type", "Treatment", "Medicine", "Dosage", "Administered at", "Next due at", "Veterinarian", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("health_records")
        .select("animal_id, record_type, treatment_name, medicine, dosage, administered_at, next_due_at, veterinarian, notes")
        .eq("organization_id", workspace.organization.id).order("administered_at");
      if (farmId) query.in("animal_id", farmAnimalIds ?? []);
      if (fromDate) query.gte("administered_at", fromDate);
      if (toDate) query.lte("administered_at", toDate + "T23:59:59.999Z");
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export health records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.animal_id, item.record_type, item.treatment_name, item.medicine, item.dosage, item.administered_at, item.next_due_at, item.veterinarian, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "breeding") {
    headers = ["Farm ID", "Dam ID", "Sire ID", "Breeding date", "Expected check date", "Expected birth date", "Checked at", "Outcome", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("breeding_records")
        .select("farm_id, female_animal_id, male_animal_id, breeding_date, expected_check_date, expected_birth_date, checked_at, outcome, notes")
        .eq("organization_id", workspace.organization.id).order("breeding_date");
      if (farmId) query.eq("farm_id", farmId);
      if (fromDate) query.gte("breeding_date", fromDate);
      if (toDate) query.lte("breeding_date", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export breeding records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.farm_id, item.female_animal_id, item.male_animal_id, item.breeding_date, item.expected_check_date, item.expected_birth_date, item.checked_at, item.outcome, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "growth") {
    headers = ["Animal ID", "Measured at", "Weight kg", "Body condition score", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("weight_records")
        .select("animal_id, measured_at, weight_kg, body_condition_score, notes")
        .eq("organization_id", workspace.organization.id).order("measured_at");
      if (farmId) query.in("animal_id", farmAnimalIds ?? []);
      if (fromDate) query.gte("measured_at", fromDate);
      if (toDate) query.lte("measured_at", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export growth records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.animal_id, item.measured_at, item.weight_kg, item.body_condition_score, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "poultry-batches") {
    headers = ["Batch code", "Farm ID", "Production type", "Breed", "Placement date", "Initial birds", "Live birds", "Mortality", "Slaughter", "Feed cost", "Age days", "Status"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("poultry_batch_summary")
        .select("batch_code, farm_id, production_type, breed, placed_on, initial_count, live_count, mortality_count, slaughter_count, feed_cost_total, age_days, current_status")
        .eq("organization_id", workspace.organization.id).order("placed_on");
      if (farmId) query.eq("farm_id", farmId);
      if (fromDate) query.gte("placed_on", fromDate);
      if (toDate) query.lte("placed_on", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export poultry batches.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.batch_code, item.farm_id, item.production_type, item.breed, item.placed_on, item.initial_count, item.live_count, item.mortality_count, item.slaughter_count, item.feed_cost_total, item.age_days, item.current_status]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "poultry-events") {
    headers = ["Batch code", "Event type", "Event date", "Day number", "Bird quantity", "Cost", "Average weight kg", "Medicine", "Dosage", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("poultry_batch_event_timeline")
        .select("batch_id, batch_code, event_type, event_date, day_number, quantity, cost, average_weight_kg, medicine, dosage, notes")
        .eq("organization_id", workspace.organization.id).order("event_date");
      if (farmId) query.in("batch_id", farmPoultryBatchIds ?? []);
      if (fromDate) query.gte("event_date", fromDate);
      if (toDate) query.lte("event_date", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export poultry events.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.batch_code, item.event_type, item.event_date, item.day_number, item.quantity, item.cost, item.average_weight_kg, item.medicine, item.dosage, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "finance") {
    headers = ["Farm ID", "Entry type", "Category", "Description", "Amount", "Currency", "Transaction date", "Reference"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const query = workspace.supabase.from("finance_entries")
        .select("farm_id, entry_type, category, description, amount, currency_code, occurred_on, reference")
        .eq("organization_id", workspace.organization.id).order("occurred_on");
      if (farmId) query.eq("farm_id", farmId);
      if (fromDate) query.gte("occurred_on", fromDate);
      if (toDate) query.lte("occurred_on", toDate);
      const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export financial records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.farm_id, item.entry_type, item.category, item.description, item.amount, item.currency_code, item.occurred_on, item.reference]));
      if (page.length < PAGE_SIZE) break;
    }
  } else {
    return failed("Unknown export dataset.", 404);
  }

  const format = search.get("format") ?? "csv";
  if (format === "xlsx") return xlsxResponse(dataset, workspace.organization.name, headers, rows);
  if (format === "pdf") return pdfResponse(dataset, workspace.organization.name, headers, rows);
  if (format !== "csv") return failed("Unsupported export format. Use csv, xlsx or pdf.");
  return csvResponse(dataset, headers, rows);
}
