"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { FormState } from "@/lib/actions/forms";

/**
 * A form whose action may refuse with a message. Sent by hand rather than through
 * `action=`, which would clear everything typed (and the chosen files) on a refusal.
 */
export function useFormAction(fn: (state: FormState, fd: FormData) => Promise<FormState>) {
  const [state, action, pending] = useActionState<FormState, FormData>(fn, undefined);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };
  return { onSubmit, pending, error: state?.error };
}

export const FIELD = "w-full min-h-12 rounded-xl border border-border bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-sidebar-accent";
