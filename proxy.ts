import { auth } from "@/lib/auth/server";

// Signed-out visitors to the app's pages go to sign-in. API routes check the session themselves
// and answer 401, so they are not listed here.
export default auth.middleware({ loginUrl: "/auth/sign-in" });

export const config = {
  matcher: ["/invoices/:path*", "/orders/:path*", "/audit/:path*"],
};
