import { DeviceRecord } from "@/lib/types";

export const APP_NAME = "Kushida Multi-Command Center";
export const SESSION_COOKIE_NAME = "kmcc_session";

export const DEFAULT_DEVICES: DeviceRecord[] = [
  {
    deviceKey: "diligencego",
    label: "DiligenceGo",
    ipAddress: "192.168.0.114",
    port: 5555,
    isActive: true,
    notes: "Aparelho principal para CVM e diligencia corporativa.",
  },
  {
    deviceKey: "licitmasa",
    label: "LicitMASA",
    ipAddress: "192.168.0.183",
    port: 5555,
    isActive: true,
    notes: "Aparelho dedicado a licitacoes, SICAF e PNCP.",
  },
  {
    deviceKey: "lucraja",
    label: "LucraJa",
    ipAddress: "192.168.0.142",
    port: 5555,
    isActive: true,
    notes: "Aparelho dedicado a marketplaces e calculo de margem.",
  },
];

export const DASHBOARD_LINKS = [
  {
    href: "/",
    label: "Home",
    description: "Painel ADB e status dos celulares",
  },
  {
    href: "/settings/devices",
    label: "Dispositivos",
    description: "IPs dinamicos e conectividade ADB",
  },
  {
    href: "/settings/captions",
    label: "Captions",
    description: "Legendas padrao para os fluxos ADB",
  },
  {
    href: "/settings/accounts",
    label: "Contas",
    description: "Cadastro de contas IMAP",
  },
  {
    href: "#",
    label: "Automacoes",
    description: "Fluxos ADB em preparacao",
    disabled: true,
  },
];
