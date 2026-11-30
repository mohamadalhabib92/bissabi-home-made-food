# Supabase — Passe 1

Projet food : `qizhprlzeiqrngwpxjnd` (Zurich). Projet CRM : `ppeovmfuhtidavdnrwxu`.

Déjà appliqués sur le projet food : passe 1, `stripe_connect_ledger`, `accounts_couriers_rls`, `live_marketplace`. Déjà appliqué sur le CRM : `bissabi_food_sync`.

Pas encore appliqués : les migrations food après `live_marketplace`, dont `migrations/20261130120000_accounting_ledger.sql`, et côté CRM `crm-migrations/20261127170000_expose_bissabi_food.sql` puis `crm-migrations/20261130120000_erp_partners.sql`. Les fonctions dans `functions/` sont déployables (`Deno.serve`) et ne sont pas encore déployées. La clé `service_role` n’est pas lue par l’app. Les commandes sont dans `docs/go-live.md`.
