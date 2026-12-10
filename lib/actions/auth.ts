import { clientAction, redirect } from "@/lib/client-actions";
import { findUserByEmail } from "@/lib/db";
import { createSession, deleteSession } from "@/lib/session";
import { burnPasswordCheck, checkPassword } from "@/lib/password";
import { clearFailures, isLockedOut, recordFailure } from "@/lib/rate-limit";

export type LoginState = { error?: string } | undefined;

// One message for every failure, so the form never reveals which emails have accounts.
const BAD_LOGIN = "Email or password is incorrect.";

async function loginImpl(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const keys = [`email:${email}`];

  if (isLockedOut(keys)) {
    return { error: "Too many failed attempts. Wait 15 minutes and try again." };
  }

  const user = findUserByEmail(email);
  let ok = false;
  if (user?.active) ok = checkPassword(user.id, password);
  else burnPasswordCheck(password);
  if (!user || !ok) {
    recordFailure(keys);
    return { error: BAD_LOGIN };
  }

  // Only the account's own count resets; the address count must not be wiped by one good login.
  clearFailures([`email:${email}`]);
  createSession(user.id);
  redirect(user.opensOnSafety ? "/dashboard?view=safety" : "/dashboard");
}

async function logoutImpl() {
  deleteSession();
  redirect("/login");
}

export const login = clientAction(loginImpl);
export const logout = clientAction(logoutImpl);
