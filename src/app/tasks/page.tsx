import Link from "next/link";
import { getWorkspaceContext } from "@/lib/workspace";
import { addTask, completeTask } from "./actions";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) return <main className="module-page"><Link href="/setup">Set up your workspace</Link></main>;
  const { data: tasks, error: loadError } = await workspace.supabase.from("farm_tasks")
    .select("id, farm_id, title, due_on").eq("organization_id", workspace.organization.id)
    .eq("status", "open").order("due_on").limit(200);
  if (loadError) throw new Error("Could not load tasks.");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Gaborone" }).format(new Date());
  const farmName = new Map(workspace.farms.map((f) => [f.id, f.name]));

  return (
    <main className="module-page">
      <Link href="/" className="back-link">Back to overview</Link>
      <h1>Tasks & reminders</h1>
      {error && <p role="alert">That could not be saved. Check the details and your role.</p>}
      <section className="module-panel">
        <form action={addTask} className="simple-form">
          <select name="farmId" required aria-label="Farm">{workspace.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <input name="title" required minLength={2} maxLength={160} placeholder="What needs doing?" aria-label="Task" />
          <input name="dueOn" type="date" required defaultValue={today} aria-label="Due date" />
          <button type="submit">Add task</button>
        </form>
        <ul className="capability-list">
          {tasks?.map((t) => <li key={t.id}>
            <span><b>{t.title}</b> · {farmName.get(t.farm_id)} · {t.due_on}{t.due_on < today ? " · OVERDUE" : ""}</span>
            <form action={completeTask}><input type="hidden" name="id" value={t.id} /><button type="submit">Done</button></form>
          </li>)}
          {!tasks?.length && <li>No open tasks.</li>}
        </ul>
      </section>
    </main>
  );
}
