import { redirect } from "next/navigation";

export default function LegacyRegisterRoute() {
  redirect("/authenticate/register");
}
