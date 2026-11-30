import type { UserRole } from "@/types/database";

export function isUserRole(value: unknown): value is UserRole {
  return value === "super_admin" || value === "teacher" || value === "student";
}
export function roleHome(role: UserRole) {
  return role === "super_admin" ? "/admin" : role === "teacher" ? "/teacher" : "/student";
}
