import { isUnauthorized } from '../api/api-error';
import { api, onSessionEnded } from '../api/client';
import type { Me } from '../api/models';

export interface SessionState {
  /** Null for a guest. Undefined until the API has answered for the first time. */
  user: Me | null | undefined;
  /** True when the first question to the API failed, so nothing is known about the user. */
  unavailable: boolean;
  /** Why there is no user any more. The login page resets it. */
  endedBy: 'logout' | 'expiry' | null;
}

/** Who is logged in, as far as the web app knows. The API decides again on every request. */
class Session {
  private state: SessionState = { user: undefined, unavailable: false, endedBy: null };
  private readonly listeners = new Set<() => void>();

  readonly getState = (): SessionState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** For the start of the app. Never rejects, because the app must start in any case. */
  async start(): Promise<void> {
    try {
      await this.load();
    } catch {
      this.update({ unavailable: true });
    }
  }

  /** Asks the API who is logged in. */
  async load(): Promise<void> {
    try {
      this.update({ user: await api.get<Me>('/api/auth/me'), endedBy: null });
    } catch (error) {
      if (!isUnauthorized(error)) throw error;
      this.update({ user: null });
    }
  }

  /** Like `load`, but expects that the session may be gone. */
  async recheck(): Promise<void> {
    this.update({ user: null });
    await this.load();
  }

  async login(credentials: { email: string; password: string }): Promise<void> {
    await api.post('/api/auth/login', credentials, { skipRefresh: true });
    await this.load();
  }

  async logout(): Promise<void> {
    await api.post('/api/auth/logout');
    this.update({ user: null, endedBy: 'logout' });
  }

  /** The API refused to refresh the session. The guard of the open page asks for a login. */
  ended(): void {
    if (this.state.user) this.update({ user: null, endedBy: 'expiry' });
  }

  forgetEnd(): void {
    if (this.state.endedBy) this.update({ endedBy: null });
  }

  private update(change: Partial<SessionState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}

export const session = new Session();
onSessionEnded(() => {
  session.ended();
});
