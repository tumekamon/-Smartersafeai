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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function clientAction<A extends any[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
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
      throw e;
    }
  };
}
