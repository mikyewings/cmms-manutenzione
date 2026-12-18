import { requireRole, type Profile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Button, Card, PageTitle, Select } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/labels";
import { CreateUserForm } from "./create-user-form";
import { updateUser } from "./actions";

export default async function UsersPage() {
  const me = await requireRole("responsabile");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, role, active").order("full_name");
  const users = (data ?? []) as Profile[];
  return (
    <>
      <PageTitle>Utenti</PageTitle>
      <Card className="mb-4">
        <h2 className="mb-3 font-semibold">Nuovo utente</h2>
        <CreateUserForm />
      </Card>
      <Card>
        <ul className="divide-y divide-slate-100">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{u.full_name || u.email}</p>
                <p className="text-xs text-slate-500">{u.email}</p>
              </div>
              {u.id === me.id ? (
                <span className="text-sm text-slate-500">{ROLE_LABEL[u.role]} (tu)</span>
              ) : (
                <form action={updateUser} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <Select name="role" defaultValue={u.role}>
                    <option value="tecnico">Tecnico</option>
                    <option value="richiedente">Richiedente</option>
                    <option value="responsabile">Responsabile</option>
                  </Select>
                  <label className="flex items-center gap-1 text-sm">
                    <input type="checkbox" name="active" defaultChecked={u.active} /> attivo
                  </label>
                  <Button variant="secondary">Salva</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
