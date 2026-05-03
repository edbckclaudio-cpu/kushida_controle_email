import "server-only";

import { randomUUID } from "node:crypto";

import { z } from "zod";

import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase";
import { AccountEditorRecord, AccountRecord, EmailProvider } from "@/lib/types";

const providerSchema = z.enum(["gmail", "outlook", "yahoo", "custom"]);

const accountSchema = z.object({
  id: z.string().uuid().optional(),
  localId: z.string().min(1),
  label: z.string().trim().min(1, "Informe um label."),
  email: z.email("Informe um e-mail valido.").trim(),
  provider: providerSchema,
  imapHost: z.string().trim().min(1, "Informe o host IMAP."),
  imapPort: z.coerce.number().int().min(1).max(65535),
  imapSecure: z.boolean(),
  imapUsername: z.string().trim().min(1, "Informe o usuario IMAP."),
  appPassword: z.string().trim().min(1, "Informe a senha de app."),
  notes: z.string().trim().max(500).optional().default(""),
  isActive: z.boolean(),
});

export const accountListSchema = z.object({
  accounts: z.array(accountSchema),
});

function defaultProviderByHost(host: string): EmailProvider {
  const value = host.toLowerCase();
  if (value.includes("gmail")) {
    return "gmail";
  }
  if (value.includes("outlook") || value.includes("office365") || value.includes("hotmail")) {
    return "outlook";
  }
  if (value.includes("yahoo")) {
    return "yahoo";
  }
  return "custom";
}

function normalizeAccount(row: {
  id?: string;
  label: string;
  email: string;
  provider: string;
  imap_host: string;
  imap_port: number;
  imap_secure: boolean;
  imap_username: string;
  app_password: string;
  notes: string | null;
  is_active: boolean;
  updated_at?: string;
}): AccountRecord {
  return {
    id: row.id,
    label: row.label,
    email: row.email,
    provider: providerSchema.safeParse(row.provider).success
      ? (row.provider as EmailProvider)
      : defaultProviderByHost(row.imap_host),
    imapHost: row.imap_host,
    imapPort: row.imap_port,
    imapSecure: row.imap_secure,
    imapUsername: row.imap_username,
    appPassword: row.app_password,
    notes: row.notes ?? "",
    isActive: row.is_active,
    updatedAt: row.updated_at,
  };
}

function toEditor(record: AccountRecord): AccountEditorRecord {
  return {
    ...record,
    localId: record.id ?? randomUUID(),
  };
}

export async function getAccounts() {
  if (!isSupabaseConfigured()) {
    return {
      accounts: [] as AccountEditorRecord[],
      supabaseConfigured: false,
      usingFallback: true,
    };
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("accounts")
    .select(
      "id, label, email, provider, imap_host, imap_port, imap_secure, imap_username, app_password, notes, is_active, updated_at",
    )
    .order("updated_at", { ascending: false });

  if (error) {
    return {
      accounts: [] as AccountEditorRecord[],
      supabaseConfigured: true,
      usingFallback: true,
      error: error.message,
    };
  }

  return {
    accounts: (data ?? []).map(normalizeAccount).map(toEditor),
    supabaseConfigured: true,
    usingFallback: false,
  };
}

export async function saveAccounts(input: AccountEditorRecord[]) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase nao configurado. Preencha as variaveis de ambiente antes de salvar.",
    );
  }

  const parsed = accountListSchema.parse({ accounts: input });
  const supabase = getSupabaseAdminClient();
  const saved: AccountRecord[] = [];

  for (const account of parsed.accounts) {
    const payload = {
      label: account.label,
      email: account.email,
      provider: account.provider,
      imap_host: account.imapHost,
      imap_port: account.imapPort,
      imap_secure: account.imapSecure,
      imap_username: account.imapUsername,
      app_password: account.appPassword,
      notes: account.notes,
      is_active: account.isActive,
    };

    const query = account.id
      ? supabase.from("accounts").update(payload).eq("id", account.id)
      : supabase.from("accounts").upsert(payload, { onConflict: "email" });

    const { data, error } = await query
      .select(
        "id, label, email, provider, imap_host, imap_port, imap_secure, imap_username, app_password, notes, is_active, updated_at",
      )
      .single();

    if (error) {
      throw new Error(error.message);
    }

    saved.push(normalizeAccount(data));
  }

  return saved.map(toEditor);
}
