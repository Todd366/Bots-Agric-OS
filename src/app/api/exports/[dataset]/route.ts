import { getWorkspaceContext } from "@/lib/workspace";
import ExcelJS from "exceljs";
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

async function xlsxResponse(dataset: string, headers: string[], rows: CsvRow[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bots Agric OS";
  workbook.created = new Date();
  workbook.subject = `Organisation report: ${dataset}`;
  workbook.company = "Bots Agric OS";
  const sheet = workbook.addWorksheet(dataset.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
    properties: { defaultRowHeight: 18 },
  });
  sheet.columns = headers.map((header, index) => ({
    key: `column_${index + 1}`,
    width: Math.min(34, Math.max(13, header.length + 3)),
  }));
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF173B32" } };
  sheet.getRow(1).alignment = { vertical: "middle", wrapText: true };
  sheet.getRow(1).height = 32;
  for (const row of rows) sheet.addRow(row.map((value) => value == null ? "" : value));
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
  for (let rowIndex = 2; rowIndex <= sheet.rowCount; rowIndex += 1) {
    if (rowIndex % 2 === 0) {
      sheet.getRow(rowIndex).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F6F4" } };
    }
    sheet.getRow(rowIndex).alignment = { vertical: "top", wrapText: true };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${exportFilename(dataset, "xlsx")}"`,
      "Cache-Control": "private, no-store",
      "X-Exported-Rows": String(rows.length),
      "X-Export-Row-Limit": String(MAX_ROWS),
    },
  });
}

async function pdfResponse(dataset: string, headers: string[], rows: CsvRow[]) {
  const document = await PDFDocument.create();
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
    page.drawText(`${dataset.toUpperCase()} REPORT | ${new Date().toISOString().slice(0, 10)}`, {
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
  const workspace = await getWorkspaceContext();
  if (!workspace) return failed("Supabase is not configured for this deployment.", 503);

  if (dataset === "finance" && !["owner", "admin", "farm_manager", "finance"].includes(workspace.membership.role)) {
    return failed("Your role does not have access to financial exports.", 403);
  }

  const rows: CsvRow[] = [];
  let headers: string[] = [];

  if (dataset === "animals") {
    headers = ["Animal tag", "Name", "Species", "Breed", "Sex", "Date of birth", "Acquired date", "Acquisition price", "Status", "Farm ID", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("animals")
        .select("tag_number, name, species, breed, sex, date_of_birth, acquired_at, acquisition_price, status, farm_id, notes")
        .eq("organization_id", workspace.organization.id).order("created_at").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export livestock records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.tag_number, item.name, item.species, item.breed, item.sex, item.date_of_birth, item.acquired_at, item.acquisition_price, item.status, item.farm_id, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "health") {
    headers = ["Animal ID", "Record type", "Treatment", "Medicine", "Dosage", "Administered at", "Next due at", "Veterinarian", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("health_records")
        .select("animal_id, record_type, treatment_name, medicine, dosage, administered_at, next_due_at, veterinarian, notes")
        .eq("organization_id", workspace.organization.id).order("administered_at").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export health records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.animal_id, item.record_type, item.treatment_name, item.medicine, item.dosage, item.administered_at, item.next_due_at, item.veterinarian, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "breeding") {
    headers = ["Farm ID", "Dam ID", "Sire ID", "Breeding date", "Expected check date", "Expected birth date", "Checked at", "Outcome", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("breeding_records")
        .select("farm_id, female_animal_id, male_animal_id, breeding_date, expected_check_date, expected_birth_date, checked_at, outcome, notes")
        .eq("organization_id", workspace.organization.id).order("breeding_date").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export breeding records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.farm_id, item.female_animal_id, item.male_animal_id, item.breeding_date, item.expected_check_date, item.expected_birth_date, item.checked_at, item.outcome, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "growth") {
    headers = ["Animal ID", "Measured at", "Weight kg", "Body condition score", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("weight_records")
        .select("animal_id, measured_at, weight_kg, body_condition_score, notes")
        .eq("organization_id", workspace.organization.id).order("measured_at").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export growth records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.animal_id, item.measured_at, item.weight_kg, item.body_condition_score, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "poultry-batches") {
    headers = ["Batch code", "Farm ID", "Production type", "Breed", "Placement date", "Initial birds", "Live birds", "Mortality", "Slaughter", "Feed cost", "Age days", "Status"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("poultry_batch_summary")
        .select("batch_code, farm_id, production_type, breed, placed_on, initial_count, live_count, mortality_count, slaughter_count, feed_cost_total, age_days, current_status")
        .eq("organization_id", workspace.organization.id).order("placed_on").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export poultry batches.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.batch_code, item.farm_id, item.production_type, item.breed, item.placed_on, item.initial_count, item.live_count, item.mortality_count, item.slaughter_count, item.feed_cost_total, item.age_days, item.current_status]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "poultry-events") {
    headers = ["Batch code", "Event type", "Event date", "Day number", "Bird quantity", "Cost", "Average weight kg", "Medicine", "Dosage", "Notes"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("poultry_batch_event_timeline")
        .select("batch_code, event_type, event_date, day_number, quantity, cost, average_weight_kg, medicine, dosage, notes")
        .eq("organization_id", workspace.organization.id).order("event_date").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export poultry events.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.batch_code, item.event_type, item.event_date, item.day_number, item.quantity, item.cost, item.average_weight_kg, item.medicine, item.dosage, item.notes]));
      if (page.length < PAGE_SIZE) break;
    }
  } else if (dataset === "finance") {
    headers = ["Farm ID", "Entry type", "Category", "Description", "Amount", "Currency", "Transaction date", "Reference"];
    for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
      const { data, error } = await workspace.supabase.from("finance_entries")
        .select("farm_id, entry_type, category, description, amount, currency_code, occurred_on, reference")
        .eq("organization_id", workspace.organization.id).order("occurred_on").range(offset, offset + PAGE_SIZE - 1);
      if (error) return failed("Could not export financial records.", 500);
      const page = data ?? [];
      rows.push(...page.map((item) => [item.farm_id, item.entry_type, item.category, item.description, item.amount, item.currency_code, item.occurred_on, item.reference]));
      if (page.length < PAGE_SIZE) break;
    }
  } else {
    return failed("Unknown export dataset.", 404);
  }

  const format = new URL(request.url).searchParams.get("format") ?? "csv";
  if (format === "xlsx") return xlsxResponse(dataset, headers, rows);
  if (format === "pdf") return pdfResponse(dataset, headers, rows);
  if (format !== "csv") return failed("Unsupported export format. Use csv, xlsx or pdf.");
  return csvResponse(dataset, headers, rows);
}
