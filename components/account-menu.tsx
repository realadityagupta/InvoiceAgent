import { getUser } from "@/lib/auth/user";
import { AccountSlot } from "./site-nav";

/** Right side of the nav bar: the signed-in user's avatar, or a Sign in button. */
export async function AccountMenu() {
  const user = await getUser();
  return <AccountSlot user={user && { name: user.name, email: user.email }} />;
}
