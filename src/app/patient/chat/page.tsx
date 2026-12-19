import { redirect } from "next/navigation";
import { PatientChatScreen } from "@/components/patient/patient-chat";
import { getCurrentPatient } from "@/lib/patient-auth";

export const dynamic = "force-dynamic";

export default async function PatientChatPage() {
  const patient = await getCurrentPatient();
  if (!patient) redirect("/patient/login");
  return <PatientChatScreen />;
}
