import { notFound } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";

type Role = "student" | "teacher" | "super_admin";

export default async function RoleLoginPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const expectedRole: Role | null = role === "student" ? "student"
    : role === "teacher" ? "teacher"
    : role === "admin" ? "super_admin"
    : null;
  if (!expectedRole) notFound();
  return <LoginForm expectedRole={expectedRole}/>;
}
