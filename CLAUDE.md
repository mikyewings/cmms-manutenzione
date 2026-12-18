# CMMS interno

Applicazione Next.js 16 (App Router, Server Actions) + Supabase per la manutenzione degli asset aziendali.
Documento di riferimento del perimetro MVP: "CMMS interno: definizione MVP" (Claude Doc nel progetto).

- Lo schema del database è in `supabase/migrations/`. Ogni modifica allo schema va in una nuova migrazione numerata.
- I permessi si applicano con Row Level Security nel database; le Server Actions chiamano comunque `requireRole()`.
- `createAdminClient()` (chiave di servizio) solo lato server e solo dopo `requireRole("responsabile")`.
- Interfaccia in italiano, pensata prima per il telefono (target dei tocchi almeno 44 px).
- `cacheComponents` è disattivato: le pagine sono dinamiche e leggono i cookie della sessione.
- In questa versione di Next.js il middleware si chiama `src/proxy.ts`. Consulta `node_modules/next/dist/docs/` prima di usare API che non conosci.
