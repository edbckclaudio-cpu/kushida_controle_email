"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { createAuthSession, validateAdminCredentials } from "@/lib/auth";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Informe o usuario."),
  password: z.string().trim().min(1, "Informe a senha."),
});

export type LoginActionState = {
  error?: string;
};

export async function loginAction(
  _previousState: LoginActionState | undefined,
  formData: FormData,
) {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.flatten().fieldErrors.username?.[0] ??
        parsed.error.flatten().fieldErrors.password?.[0] ??
        "Credenciais invalidas.",
    };
  }

  if (
    !validateAdminCredentials(parsed.data.username, parsed.data.password)
  ) {
    return {
      error: "Usuario ou senha invalidos.",
    };
  }

  await createAuthSession();
  redirect("/");
}
