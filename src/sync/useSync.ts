import { useEffect, useRef, useState } from 'react';
import { SyncController, type LocalData, type SyncState } from './controller';

/** Wire Google sync to the app's settings, stats and notes. `apply` receives data merged from the cloud. */
export function useSync(data: LocalData, apply: (data: LocalData) => void): { state: SyncState; sync: SyncController } {
  const latest = useRef({ data, apply });
  latest.current = { data, apply };
  const controller = useRef<SyncController | null>(null);
  const [state, setState] = useState<SyncState>(() => {
    controller.current ??= new SyncController(
      () => latest.current.data,
      (d) => latest.current.apply(d),
      (s) => setState(s),
    );
    return controller.current.state;
  });
  useEffect(() => {
    const c = controller.current!;
    void c.start();
    return () => c.stop();
  }, []);
  return { state, sync: controller.current! };
}
