import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../lib/settings';
import type { Attempt } from '../lib/stats';
import { SyncController, type SyncState } from './controller';

/** Wire Google sync to the app's settings and stats. `apply` receives data merged from the cloud. */
export function useSync(
  settings: Settings,
  attempts: Attempt[],
  apply: (settings: Settings, attempts: Attempt[]) => void,
): { state: SyncState; sync: SyncController } {
  const latest = useRef({ settings, attempts, apply });
  latest.current = { settings, attempts, apply };
  const controller = useRef<SyncController | null>(null);
  const [state, setState] = useState<SyncState>(() => {
    controller.current ??= new SyncController(
      () => latest.current,
      (s, a) => latest.current.apply(s, a),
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
