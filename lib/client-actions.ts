/**
 * Browser only. What used to be server actions are now plain functions that run on
 * the device against the local database. `clientAction` wraps each one: when it
 * finishes it saves the database (which re-renders the screen), and a `redirect()`
 * inside it becomes a normal client-side navigation.
 */

import { saveDb } from "@/lib/local-db";

class RedirectSignal extends Error {
  constructor(public readonly to: string) {
    super(`Redirect to ${to}`);
  }
}

type Navigate = (to: string) => void;
let navigate: Navigate = (to) => window.location.assign(to);

/** Set once by the app shell (components/local-db-provider.tsx) to the Next router. */
export function setNavigator(fn: Navigate) {
  navigate = fn;
}

/** Ends the action and opens another page once the data is saved. */
export function redirect(to: string): never {
  throw new RedirectSignal(to);
}

/** Kept so the actions read as before: saving the database already refreshes every page. */
export function revalidatePath(_path: string, _type?: "layout" | "page") {}

/** Fired when an action refuses (e.g. "This category is used by a checklist item"). */
export const ACTION_ERROR_EVENT = "smartsafe:action-error";

type Action<A extends unknown[], R> = ((...args: A) => Promise<R>) & {
  /** The same action, but a refusal is thrown to the caller (for forms that show it inline). */
  orThrow: (...args: A) => Promise<R>;
};

export function clientAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>): Action<A, R> {
  const run = async (args: A, rethrow: boolean): Promise<R> => {
    try {
      const result = await fn(...args);
      await saveDb();
      return result;
    } catch (e) {
      await saveDb();
      if (e instanceof RedirectSignal) {
        navigate(e.to);
        return undefined as R;
      }
      if (rethrow) throw e;
      // A refusal is a message for the person, not a crash: show it and keep the page.
      const message = e instanceof Error && e.message ? e.message : "That didn't work. Try again.";
      window.dispatchEvent(new CustomEvent(ACTION_ERROR_EVENT, { detail: message }));
      return undefined as R;
    }
  };
  const action = ((...args: A) => run(args, false)) as Action<A, R>;
  action.orThrow = (...args: A) => run(args, true);
  return action;
}
