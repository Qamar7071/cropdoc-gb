/* React access to My Farm (see lib/farmStore.ts): records from the phone, saved at once, synced when online. */
import { useCallback, useEffect, useState } from "react";

import {
  allRecords,
  deleteRecord,
  putRecord,
  syncNow,
  type ActivityData,
  type FarmKind,
  type FarmRecord,
  type FieldData,
  type Profile,
  type SyncState,
} from "../lib/farmStore";

export function useFarm() {
  const [records, setRecords] = useState<FarmRecord[] | null>(null);
  const [sync, setSync] = useState<SyncState>(navigator.onLine ? "syncing" : "offline");
  const [failed, setFailed] = useState(false); // IndexedDB blocked (private window or storage turned off)

  const reload = useCallback(async () => {
    try {
      setRecords(await allRecords());
    } catch {
      setFailed(true);
      setRecords([]);
    }
  }, []);

  const runSync = useCallback(async () => {
    setSync("syncing");
    const state = await syncNow();
    setSync(state);
    await reload();
  }, [reload]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      // first show what is on the phone, then sync (state changes only after each await)
      let list: FarmRecord[] = [];
      try {
        list = await allRecords();
      } catch {
        if (alive) setFailed(true);
      }
      if (!alive) return;
      setRecords(list);
      const state = await syncNow();
      if (!alive) return;
      setSync(state);
      setRecords(await allRecords().catch(() => list));
    })();
    const online = () => void runSync();
    const offline = () => setSync("offline");
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      alive = false;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [runSync]);

  const save = useCallback(
    async <T,>(kind: FarmKind, data: T, id?: string) => {
      const record = await putRecord(kind, data, id);
      await reload();
      void runSync();
      return record;
    },
    [reload, runSync],
  );

  const remove = useCallback(
    async (record: FarmRecord) => {
      await deleteRecord(record);
      await reload();
      void runSync();
    },
    [reload, runSync],
  );

  const live = (records ?? []).filter((r) => !r.deleted);
  return {
    ready: records !== null,
    failed,
    profile: live.find((r) => r.kind === "profile") as FarmRecord<Profile> | undefined,
    fields: live.filter((r) => r.kind === "field") as FarmRecord<FieldData>[],
    activities: (live.filter((r) => r.kind === "activity") as FarmRecord<ActivityData>[]).sort(
      (a, b) => b.data.date.localeCompare(a.data.date) || b.updated_at.localeCompare(a.updated_at),
    ),
    sync,
    save,
    remove,
    runSync,
    reload,
  };
}
