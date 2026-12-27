import { session } from './session';

/** Call it once, before the app is drawn. The guards wait for the answer. */
export function startSession(): void {
  syncTabs();
  void session.start();
}

/**
 * All tabs share the cookies. When someone logs in or out in one tab, the others would go on to
 * show the previous user while they act as the new one, so they ask the API again.
 *
 * Different from the template, which reloads the page: that would drop the undo history, open
 * dialogs and anything not saved in the editor of another tab.
 */
function syncTabs(): void {
  const channel = new BroadcastChannel('auth-user');
  /** Undefined until the API has answered, null for a guest. */
  const currentId = () => {
    const { user } = session.getState();
    return user === undefined ? undefined : (user?.id ?? null);
  };
  let announced: string | null | undefined;
  session.subscribe(() => {
    const userId = currentId();
    if (userId === announced) return;
    announced = userId;
    channel.postMessage(userId);
  });
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    const userId = currentId();
    if (userId !== undefined && data !== userId) void session.start();
  };
}
