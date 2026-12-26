import { useSyncExternalStore } from 'react';
import type { Permission } from '../api/models';
import { session, type SessionState } from './session';

export interface CurrentSession extends SessionState {
  can: (permission: Permission) => boolean;
}

/** Who is logged in, and what they may do. */
export function useSession(): CurrentSession {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  return { ...state, can: (permission) => state.user?.permissions.includes(permission) ?? false };
}
