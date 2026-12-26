import { ConfirmEmail } from "@/components/admin/confirm-email";

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  return <ConfirmEmail token={token} />;
}
