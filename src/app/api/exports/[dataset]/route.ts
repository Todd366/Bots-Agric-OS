import { getWorkspaceContext } from "@/lib/workspace";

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

function failed(message: string, status = 400) {
  return new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(
  _request: Request,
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

  return csvResponse(dataset, headers, rows);
}
