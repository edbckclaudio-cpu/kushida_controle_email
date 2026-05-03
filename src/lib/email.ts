import "server-only";

import {
  ImapFlow,
  type FetchMessageObject,
  type ListResponse,
  type MessageEnvelopeObject,
} from "imapflow";
import { z } from "zod";

import { getAccounts } from "@/lib/accounts";
import { EmailCleanupResult, EmailHeaderRecord, EmailScanResult } from "@/lib/types";

const cleanupSchema = z.object({
  keywords: z.array(z.string().trim().min(1)).min(1, "Informe ao menos uma palavra-chave."),
});

function normalizeAddressList(
  addresses?: MessageEnvelopeObject["from"] | MessageEnvelopeObject["sender"],
) {
  return (addresses ?? [])
    .map((item) => {
      const parts = [item.name, item.address].filter(Boolean);
      return parts.join(" <") + (item.name && item.address ? ">" : "");
    })
    .filter(Boolean)
    .join(", ");
}

function toHeader(accountLabel: string, accountEmail: string, message: FetchMessageObject) {
  return {
    accountLabel,
    accountEmail,
    uid: message.uid,
    messageId: message.envelope?.messageId ?? undefined,
    subject: message.envelope?.subject?.trim() || "(Sem assunto)",
    from:
      normalizeAddressList(message.envelope?.from) ||
      normalizeAddressList(message.envelope?.sender) ||
      "(Remetente desconhecido)",
    date: message.envelope?.date
      ? new Date(message.envelope.date).toISOString()
      : undefined,
  } satisfies EmailHeaderRecord;
}

function matchesKeywords(header: EmailHeaderRecord, keywords: string[]) {
  const haystack = `${header.subject} ${header.from}`.toLowerCase();
  return keywords.some((keyword) => haystack.includes(keyword.toLowerCase()));
}

function findTrashMailbox(mailboxes: ListResponse[]) {
  const bySpecialUse = mailboxes.find((mailbox) => mailbox.specialUse === "\\Trash");
  if (bySpecialUse) {
    return bySpecialUse.path;
  }

  const byName = mailboxes.find((mailbox) =>
    /trash|lixeira|deleted items|deleted messages/i.test(mailbox.path),
  );

  return byName?.path;
}

export class EmailService {
  private async withClient<T>(
    account: Awaited<ReturnType<typeof getAccounts>>["accounts"][number],
    handler: (client: ImapFlow) => Promise<T>,
  ) {
    const client = new ImapFlow({
      host: account.imapHost,
      port: account.imapPort,
      secure: account.imapSecure,
      auth: {
        user: account.imapUsername,
        pass: account.appPassword,
      },
      logger: false,
    });

    try {
      await client.connect();
      await client.mailboxOpen("INBOX");
      return await handler(client);
    } finally {
      try {
        await client.logout();
      } catch {
        // Ignora erros de encerramento de conexao.
      }
    }
  }

  private async getActiveAccounts() {
    const { accounts } = await getAccounts();
    return accounts.filter((account) => account.isActive);
  }

  private async fetchLatestHeadersForAccount(
    account: Awaited<ReturnType<typeof getAccounts>>["accounts"][number],
    limit = 20,
  ) {
    return this.withClient(account, async (client) => {
      const found = await client.search({ all: true });
      const uids = found || [];
      const selected = uids.slice(-limit);
      const headers: EmailHeaderRecord[] = [];

      if (selected.length === 0) {
        return headers;
      }

      for await (const message of client.fetch(selected, {
        uid: true,
        envelope: true,
      })) {
        headers.push(toHeader(account.label, account.email, message));
      }

      return headers.sort(
        (left, right) =>
          new Date(right.date ?? 0).getTime() - new Date(left.date ?? 0).getTime(),
      );
    });
  }

  async scanAllAccounts(limitPerAccount = 20) {
    const accounts = await this.getActiveAccounts();

    if (accounts.length === 0) {
      return [] as EmailScanResult[];
    }

    const results = await Promise.all(
      accounts.map(async (account) => {
        try {
          const emails = await this.fetchLatestHeadersForAccount(account, limitPerAccount);
          return {
            accountLabel: account.label,
            accountEmail: account.email,
            totalFetched: emails.length,
            emails,
          } satisfies EmailScanResult;
        } catch (error) {
          return {
            accountLabel: account.label,
            accountEmail: account.email,
            totalFetched: 0,
            emails: [],
            error:
              error instanceof Error
                ? error.message
                : "Falha ao consultar a conta IMAP.",
          } satisfies EmailScanResult;
        }
      }),
    );

    return results;
  }

  async nuclearCleanup(rawKeywords: string[], scanWindow = 500) {
    const { keywords } = cleanupSchema.parse({ keywords: rawKeywords });
    const accounts = await this.getActiveAccounts();

    if (accounts.length === 0) {
      return [] as EmailCleanupResult[];
    }

    const results = await Promise.all(
      accounts.map(async (account) => {
        try {
          const matched = await this.withClient(account, async (client) => {
            const searchResult = await client.search({ all: true });
            const uids = searchResult || [];
            const selected = uids.slice(-scanWindow);
            const matches: EmailHeaderRecord[] = [];
            const matchedUids: number[] = [];

            if (selected.length === 0) {
              return matches;
            }

            for await (const message of client.fetch(selected, {
              uid: true,
              envelope: true,
            })) {
              const header = toHeader(account.label, account.email, message);
              if (matchesKeywords(header, keywords)) {
                matches.push(header);
                matchedUids.push(message.uid);
              }
            }

            if (matchedUids.length > 0) {
              const trashMailbox = findTrashMailbox(await client.list());

              if (trashMailbox) {
                await client.messageMove(matchedUids, trashMailbox, { uid: true });
              } else {
                await client.messageDelete(matchedUids, { uid: true });
              }
            }

            return matches;
          });

          return {
            accountLabel: account.label,
            accountEmail: account.email,
            deletedCount: matched.length,
            matched,
          } satisfies EmailCleanupResult;
        } catch (error) {
          return {
            accountLabel: account.label,
            accountEmail: account.email,
            deletedCount: 0,
            matched: [],
            error:
              error instanceof Error
                ? error.message
                : "Falha ao executar a limpeza nuclear.",
          } satisfies EmailCleanupResult;
        }
      }),
    );

    return results;
  }
}

export const emailService = new EmailService();
