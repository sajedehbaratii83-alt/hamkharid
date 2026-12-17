import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

/** Sign-up and sign-in are one flow (phone + code), so /register just goes to /login. */
export default function RegisterPage() {
  redirect(routes.login);
}
