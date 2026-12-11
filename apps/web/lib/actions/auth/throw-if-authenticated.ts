import { getSession } from "@/lib/auth";

export const throwIfAuthenticated = async ({ next, ctx }) => {
  const session = await getSession();

  // a session without a user (login past the 7-day limit) is not a login
  if (session?.user?.id) {
    throw new Error("You are already logged in.");
  }

  return next({ ctx });
};
