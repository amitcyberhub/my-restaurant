import { redirect } from "next/navigation";

export default function AdminCompatibilityRedirect() {
  redirect("/operations");
}
