import { LoginForm } from "./login-form";
import { Card } from "@/components/ui";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <h1 className="mb-1 text-xl font-semibold">Manutenzione</h1>
        <p className="mb-6 text-sm text-slate-500">Accedi con le credenziali ricevute dal responsabile.</p>
        <LoginForm next={typeof next === "string" ? next : "/"} />
      </Card>
    </main>
  );
}
