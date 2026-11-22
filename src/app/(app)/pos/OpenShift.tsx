"use client";
import { useActionState } from "react";
import { openShift } from "./actions";

export default function OpenShift({ locations, home }: { locations: { id: string; name: string }[]; home: string | null }) {
  const [result, action, pending] = useActionState(openShift, null);

  return (
    <form action={action} className="card row">
      <label className="fld">الفرع<select name="loc" defaultValue={home ?? ""} required>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label className="fld">الكاش في الدرج أول الوردية<input name="cash" inputMode="decimal" dir="ltr" defaultValue="0" required /></label>
      <button className="btn pri" style={{ height: 48 }} disabled={pending}>{pending ? "…" : "افتح الوردية"}</button>
      {result && !result.ok && <div className="badmsg" role="alert">{result.error}</div>}
    </form>
  );
}
