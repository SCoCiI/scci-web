import { ActivateForm } from "@/components/admin/activate-form";

export default async function ActivatePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <ActivateForm token={token} />;
}
