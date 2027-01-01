import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function DeadlinesRedirectPage() {
  redirect("/calendar?view=deadlines");
}
