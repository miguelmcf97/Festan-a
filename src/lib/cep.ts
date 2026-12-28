/** CEP: guardado só com os 8 dígitos; exibido como 00000-000. */
export const onlyCepDigits = (s: string) => s.replace(/\D/g, "").slice(0, 8);
export const isValidCep = (s: string) => /^\d{8}$/.test(onlyCepDigits(s)) && !/^0{8}$/.test(onlyCepDigits(s));
export const formatCep = (s: string | null | undefined) => {
  const d = onlyCepDigits(s ?? "");
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};
