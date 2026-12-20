import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/labels";
import { signOut } from "@/app/login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireRole();
  const links =
    me.role === "responsabile"
      ? [
          { href: "/", label: "Home" },
          { href: "/segnalazioni", label: "Segnalazioni" },
          { href: "/odl", label: "Ordini di lavoro" },
          { href: "/scadenzario", label: "Scadenzario" },
          { href: "/asset", label: "Asset" },
          { href: "/utenti", label: "Utenti" },
        ]
      : me.role === "tecnico"
        ? [
            { href: "/odl", label: "I miei OdL" },
            { href: "/asset", label: "Asset" },
          ]
        : [{ href: "/", label: "Home" }];
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link href="/" className="font-semibold text-blue-800">Manutenzione</Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-slate-500 sm:inline">
              {me.full_name || me.email} · {ROLE_LABEL[me.role]}
            </span>
            <form action={signOut}>
              <button className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100">Esci</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">{children}</main>
    </div>
  );
}
