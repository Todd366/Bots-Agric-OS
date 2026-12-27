import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Camera, Clock3, FileClock, HeartPulse, Pencil, ShieldCheck } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { recordAnimalEvent, updateAnimalProfile, uploadAnimalPhoto } from "./actions";

const errorMessages: Record<string, string> = {
  profile: "The profile could not be updated. Check your role and try again.",
  event: "The lifecycle event was rejected. Check the current animal status and event details.",
  "event-date": "Enter a valid event date and time.",
  status: "Choose the new status for this status-change event.",
  farm: "Choose an active destination farm in this organisation.",
  photo: "Choose a supported image file.",
  "photo-size": "The image must be smaller than 10 MB.",
  "photo-type": "Only JPEG, PNG and WebP images are accepted.",
  "photo-upload": "The image could not be uploaded to private storage.",
  "photo-save": "The image uploaded but its database record failed. The uploaded object was rolled back.",
};

const eventLabels: Record<string, string> = {
  birth: "Birth recorded",
  purchase: "Animal acquired",
  sale: "Sale recorded",
  transfer_in: "Transferred into farm",
  transfer_out: "Transferred out",
  death: "Death recorded",
  slaughter: "Slaughter recorded",
  status_change: "Status changed",
  note: "Note added",
};

export default async function AnimalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ animalId: string }>;
  searchParams: Promise<{ error?: string; saved?: string; event?: string; photo?: string }>;
}) {
  const { animalId } = await params;
  const { error, saved, event, photo } = await searchParams;
  const workspace = await getWorkspaceContext();

  if (!workspace) {
    return <main className="module-page"><Link href="/livestock" className="back-link"><ArrowLeft size={16} /> Back to register</Link><section className="module-panel"><h1>Animal profile</h1><p>Connect Supabase to view animal records.</p></section></main>;
  }

  const { data: animal, error: animalError } = await workspace.supabase
    .from("animals")
    .select("id, organization_id, farm_id, tag_number, name, species, breed, sex, date_of_birth, acquired_at, acquisition_price, status, mother_id, father_id, notes, created_at, updated_at")
    .eq("id", animalId)
    .eq("organization_id", workspace.organization.id)
    .maybeSingle();

  if (animalError || !animal) notFound();

  const [{ data: events }, { data: media }, { data: parents }, { data: healthRecords }] = await Promise.all([
    workspace.supabase.from("animal_events").select("id, event_type, occurred_at, details, notes, created_at").eq("organization_id", workspace.organization.id).eq("animal_id", animal.id).order("occurred_at", { ascending: false }).limit(100),
    workspace.supabase.from("animal_media").select("id, storage_path, created_at").eq("organization_id", workspace.organization.id).eq("animal_id", animal.id).order("created_at", { ascending: false }),
    animal.mother_id || animal.father_id
      ? workspace.supabase.from("animals").select("id, tag_number, name").eq("organization_id", workspace.organization.id).in("id", [animal.mother_id, animal.father_id].filter(Boolean))
      : Promise.resolve({ data: [] }),
    workspace.supabase.from("health_records").select("id, record_type, treatment_name, medicine, dosage, administered_at, next_due_at, veterinarian, notes").eq("organization_id", workspace.organization.id).eq("animal_id", animal.id).order("administered_at", { ascending: false }).limit(100),
  ]);

  const signedMedia = await Promise.all((media ?? []).map(async (item) => {
    const { data } = await workspace.supabase.storage.from("animal-media").createSignedUrl(item.storage_path, 3600);
    return { ...item, url: data?.signedUrl ?? null };
  }));
  const parentNames = new Map((parents ?? []).map((parent) => [parent.id, parent.name ? parent.tag_number + " · " + parent.name : parent.tag_number]));
  const farmName = workspace.farms.find((farm) => farm.id === animal.farm_id)?.name ?? "Unknown farm";
  const canManage = ["owner", "admin", "farm_manager", "worker"].includes(workspace.membership.role);
  const canUpload = ["owner", "admin", "farm_manager", "veterinarian", "worker"].includes(workspace.membership.role);
  const dateFormatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium" });
  const dateTimeFormatter = new Intl.DateTimeFormat("en-BW", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Gaborone" });
  const localNow = new Date(animal.created_at).toISOString().slice(0, 16);

  return <main className="module-page animal-detail-page">
    <Link href="/livestock" className="back-link"><ArrowLeft size={16} /> Back to livestock register</Link>
    <div className="animal-detail-heading">
      <div><div className="eyebrow">{workspace.organization.name.toUpperCase()} / ANIMAL PROFILE</div><h1>{animal.tag_number}</h1><p>{animal.name || animal.species} · {farmName}</p></div>
      <span className={"animal-status " + animal.status}>{animal.status}</span>
    </div>

    {saved && <div className="success-banner" role="status">Animal profile updated. The previous values are retained in the audit history.</div>}
    {event && <div className="success-banner" role="status">Lifecycle event recorded and animal status recalculated.</div>}
    {photo && <div className="success-banner" role="status">Photo uploaded to private animal storage.</div>}
    {error && <div className="auth-error" role="alert">{errorMessages[error] ?? "The requested operation could not be completed."}</div>}

    <div className="animal-detail-grid">
      <section className="module-panel">
        <div className="panel-title"><div><h2>Animal information</h2><p>Current profile · changes are audited</p></div><span className="panel-icon"><Pencil size={17} /></span></div>
        <dl className="animal-facts">
          <div><dt>Species</dt><dd>{animal.species}</dd></div>
          <div><dt>Breed</dt><dd>{animal.breed || "Not recorded"}</dd></div>
          <div><dt>Sex</dt><dd className="capitalize">{animal.sex}</dd></div>
          <div><dt>Date of birth</dt><dd>{animal.date_of_birth ? dateFormatter.format(new Date(animal.date_of_birth + "T00:00:00")) : "Not recorded"}</dd></div>
          <div><dt>Acquired</dt><dd>{animal.acquired_at ? dateFormatter.format(new Date(animal.acquired_at + "T00:00:00")) : "Not recorded"}</dd></div>
          <div><dt>Purchase price</dt><dd>{animal.acquisition_price == null ? "Not recorded" : new Intl.NumberFormat("en-BW", { style: "currency", currency: workspace.organization.currency_code }).format(Number(animal.acquisition_price))}</dd></div>
          <div><dt>Mother</dt><dd>{animal.mother_id ? parentNames.get(animal.mother_id) ?? "Parent unavailable" : "Not recorded"}</dd></div>
          <div><dt>Father</dt><dd>{animal.father_id ? parentNames.get(animal.father_id) ?? "Parent unavailable" : "Not recorded"}</dd></div>
          <div><dt>Registered</dt><dd>{dateTimeFormatter.format(new Date(animal.created_at))}</dd></div>
        </dl>
        {animal.notes && <div className="animal-notes"><b>Notes</b><p>{animal.notes}</p></div>}
      </section>

      {canManage && <section className="module-panel">
        <div className="panel-title"><div><h2>Edit profile</h2><p>Identity and descriptive fields only</p></div><span className="panel-icon"><Pencil size={17} /></span></div>
        <form action={updateAnimalProfile} className="detail-form">
          <input type="hidden" name="animalId" value={animal.id} />
          <label>Name<input name="name" defaultValue={animal.name ?? ""} maxLength={120} /></label>
          <label>Breed<input name="breed" defaultValue={animal.breed ?? ""} maxLength={100} /></label>
          <label>Sex<select name="sex" defaultValue={animal.sex}><option value="unknown">Unknown</option><option value="female">Female</option><option value="male">Male</option></select></label>
          <label>Date of birth<input name="dateOfBirth" type="date" defaultValue={animal.date_of_birth ?? ""} /></label>
          <label className="full-field">Notes<textarea name="notes" rows={3} defaultValue={animal.notes ?? ""} maxLength={2000} /></label>
          <button type="submit">Save profile changes</button>
        </form>
      </section>}
    </div>

    <section className="module-panel media-panel">
      <div className="panel-title"><div><h2>Animal photographs</h2><p>Private files accessible only to organisation members with permission.</p></div><span className="panel-icon"><Camera size={17} /></span></div>
      {canUpload && <form action={uploadAnimalPhoto} className="photo-upload-form">
        <input type="hidden" name="animalId" value={animal.id} />
        <label>Upload photo<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
        <button type="submit">Upload photo <Camera size={15} /></button>
      </form>}
      {signedMedia.length > 0 ? <div className="animal-photo-grid">{signedMedia.map((item) => <div className="animal-photo" key={item.id}>{item.url ? <Image src={item.url} alt={"Photo of animal " + animal.tag_number} width={220} height={160} unoptimized /> : <div className="photo-unavailable">Photo unavailable</div>}<small>{dateTimeFormatter.format(new Date(item.created_at))}</small></div>)}</div> : <div className="empty-state"><Camera size={24} /><b>No photographs attached</b><span>Upload clear identification photographs for this animal.</span></div>}
    </section>

    {canManage && <section className="module-panel event-form-panel">
      <div className="panel-title"><div><h2>Record lifecycle event</h2><p>Sale, transfer, death and status changes update the animal&apos;s current status atomically.</p></div><span className="panel-icon"><FileClock size={17} /></span></div>
      <form action={recordAnimalEvent} className="detail-form event-form">
        <input type="hidden" name="animalId" value={animal.id} />
        <label>Event type<select name="eventType" defaultValue="note"><option value="note">General note</option><option value="sale">Sale</option><option value="transfer_out">Transfer out</option><option value="transfer_in">Transfer in</option><option value="death">Death</option><option value="slaughter">Slaughter</option><option value="status_change">Mark missing / return active</option></select></label>
        <label>Date and time<input name="occurredAt" type="datetime-local" defaultValue={localNow} required /></label>
        <label>New status (status-change only)<select name="newStatus" defaultValue=""><option value="">Not applicable</option><option value="missing">Missing</option><option value="active">Active</option></select></label>
        <label>Destination farm (transfer-in only)<select name="newFarmId" defaultValue=""><option value="">Select farm</option>{workspace.farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
        <label className="full-field">Event notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Reason, buyer, destination, medicine, outcome or supporting details..." /></label>
        <button type="submit">Record lifecycle event <Clock3 size={15} /></button>
      </form>
    </section>}

    <section className="module-panel timeline-panel">
      <div className="panel-title"><div><h2>Lifecycle history</h2><p>Chronological record of animal events.</p></div><span className="panel-icon"><Clock3 size={17} /></span></div>
      {!events?.length ? <div className="empty-state"><FileClock size={24} /><b>No lifecycle events recorded</b><span>New events will appear here as they are recorded.</span></div> : <ol className="event-timeline">{events.map((item) => <li key={item.id}><span className="timeline-dot" /><div className="event-content"><div className="event-top"><b>{eventLabels[item.event_type] ?? item.event_type}</b><time>{dateTimeFormatter.format(new Date(item.occurred_at))}</time></div>{item.notes && <p>{item.notes}</p>}{item.details && Object.keys(item.details).length > 0 && <small>{Object.entries(item.details).filter(([key]) => !["previous_status","new_status","farm_id"].includes(key)).map(([key, value]) => key.replaceAll("_", " ") + ": " + String(value)).join(" · ")}</small>}</div></li>)}</ol>}
    </section>

    <section className="module-panel timeline-panel">
      <div className="panel-title"><div><h2>Health & vaccination history</h2><p>Individual treatments, medicines and follow-up dates.</p></div><span className="panel-icon"><HeartPulse size={17} /></span></div>
      {!healthRecords?.length ? <div className="empty-state"><HeartPulse size={24} /><b>No health events recorded</b><span>Health records for this animal will appear here.</span><Link href="/health" className="primary-link">Open health register</Link></div> : <ol className="event-timeline">{healthRecords.map((item) => <li key={item.id}><span className="timeline-dot" /><div className="event-content"><div className="event-top"><b>{item.record_type.replaceAll("_", " ")}</b><time>{dateTimeFormatter.format(new Date(item.administered_at))}</time></div>{item.treatment_name && <p>{item.treatment_name}</p>}{item.medicine && <small>Medicine: {item.medicine}{item.dosage ? " · Dosage: " + item.dosage : ""}</small>}{item.veterinarian && <small> · Administered by: {item.veterinarian}</small>}{item.next_due_at && <small>Next due: {dateTimeFormatter.format(new Date(item.next_due_at))}</small>}{item.notes && <p>{item.notes}</p>}</div></li>)}</ol>}
    </section>
    <div className="livestock-footnote"><ShieldCheck size={15} /> Profile edits create audit records. Lifecycle and finance ledgers are append-only; corrections must be recorded as new events.</div>
  </main>;
}
