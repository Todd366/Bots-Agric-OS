import Link from "next/link";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordStock } from "./actions";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) return <main className="module-page"><Link href="/setup">Set up your workspace</Link></main>;
  const { data: stock, error: loadError } = await workspace.supabase.from("stock_on_hand")
    .select("farm_id, item, unit, on_hand").eq("organization_id", workspace.organization.id).order("item").limit(500);
  if (loadError) throw new Error("Could not load stock.");
  const farmName = new Map(workspace.farms.map((f) => [f.id, f.name]));

  return (
    <main className="module-page">
      <Link href="/" className="back-link">Back to overview</Link>
      <h1>Feed, medicine & supplies</h1>
      {error && <p role="alert">That could not be saved. Check the details and your role.</p>}
      <section className="module-panel">
        <form action={recordStock} className="simple-form">
          <select name="farmId" required aria-label="Farm">{workspace.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <select name="direction" aria-label="Direction"><option value="in">Stock in</option><option value="out">Stock used</option></select>
          <input name="item" required minLength={2} maxLength={120} placeholder="Item, e.g. Layer mash" aria-label="Item" />
          <input name="quantity" type="number" step="0.01" min="0.01" required placeholder="Quantity" aria-label="Quantity" />
          <input name="unit" required maxLength={20} placeholder="Unit: kg, bags, ml" aria-label="Unit" />
          <input name="notes" maxLength={500} placeholder="Notes" aria-label="Notes" />
          <button type="submit">Record</button>
        </form>
        <ul className="capability-list">
          {stock?.map((s) => <li key={s.farm_id + s.item + s.unit}><b>{s.item}</b> · {farmName.get(s.farm_id)} · {Number(s.on_hand)} {s.unit}</li>)}
          {!stock?.length && <li>No stock recorded.</li>}
        </ul>
      </section>
    </main>
  );
}
