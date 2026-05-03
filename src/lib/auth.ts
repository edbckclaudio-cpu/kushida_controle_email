import "server-only";

import crypto from "node:crypto";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE_NAME } from "@/lib/constants";

const ADMIN_USER = process.env.ADMIN_USER ?? "kushida";
const ADMIN_PASS = process.env.ADMIN_PASS ?? "casa4915020";
const AUTH_SECRET = process.env.AUTH_SECRET ?? "kmcc-dev-secret";

function createSessionToken() {
  return crypto
    .createHash("sha256")
    .update(`${ADMIN_USER}:${ADMIN_PASS}:${AUTH_SECRET}`)
    .digest("hex");
}

function safeEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

export function validateAdminCredentials(username: string, password: string) {
  return safeEquals(username, ADMIN_USER) && safeEquals(password, ADMIN_PASS);
}

export async function isAuthenticated() {
  const cookieStore = await cookies();
  const currentValue = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!currentValue) {
    return false;
  }

  return safeEquals(currentValue, createSessionToken());
}

export async function requireAuth() {
  if (!(await isAuthenticated())) {
    redirect("/login");
  }
}

export async function createAuthSession() {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAuthSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
