/**
 * Identificação do controlador dos dados (LGPD art. 9º, II e III; art. 41) e versão dos termos.
 * Configure na Netlify antes do lançamento — sem elas, as páginas mostram "[a definir]" e
 * Administração → Lançamento aponta a pendência.
 */
export const TERMS_VERSION = "2026-12-04";

export type LegalInfo = {
  name: string | null; // razão social ou nome do empresário
  document: string | null; // CNPJ (ou CPF, se ainda sem empresa)
  address: string | null; // endereço para correspondência
  privacyEmail: string | null; // canal do encarregado / pedidos de titulares
  dpoName: string | null; // encarregado (pode ser o próprio fundador em agente de pequeno porte)
  supportEmail: string | null;
};

const v = (k: string) => process.env[k]?.trim() || null;

export function legalInfo(): LegalInfo {
  return {
    name: v("LEGAL_NAME"),
    document: v("LEGAL_DOCUMENT"),
    address: v("LEGAL_ADDRESS"),
    privacyEmail: v("PRIVACY_EMAIL"),
    dpoName: v("DPO_NAME"),
    supportEmail: v("SUPPORT_EMAIL") ?? v("PRIVACY_EMAIL"),
  };
}

export function legalComplete(i = legalInfo()): boolean {
  return Boolean(i.name && i.document && i.privacyEmail);
}
