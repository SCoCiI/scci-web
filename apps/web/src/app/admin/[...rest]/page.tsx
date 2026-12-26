import { notFound } from "next/navigation";

// Unknown back-office paths render app/admin/not-found.tsx inside the back-office layout.
export default function UnknownAdminPage() {
  notFound();
}
