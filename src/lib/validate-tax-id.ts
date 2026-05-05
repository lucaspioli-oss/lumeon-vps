/**
 * Validador de CPF/CNPJ — apenas algoritmo de dígitos verificadores.
 * Aceita entrada com ou sem formatação (pontos, traços, barras).
 * Retorna { valid, type, normalized } onde:
 *   - valid: true se algoritmo passou
 *   - type: "br_cpf" | "br_cnpj" | null
 *   - normalized: só dígitos
 */

type ValidationResult = {
  valid: boolean;
  type: "br_cpf" | "br_cnpj" | null;
  normalized: string;
};

function isCpfValid(cpf: string): boolean {
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // todos iguais

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  if (d1 !== parseInt(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d2 === parseInt(cpf[10]);
}

function isCnpjValid(cnpj: string): boolean {
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 12; i++) sum += parseInt(cnpj[i]) * w1[i];
  let d1 = sum % 11;
  d1 = d1 < 2 ? 0 : 11 - d1;
  if (d1 !== parseInt(cnpj[12])) return false;

  sum = 0;
  for (let i = 0; i < 13; i++) sum += parseInt(cnpj[i]) * w2[i];
  let d2 = sum % 11;
  d2 = d2 < 2 ? 0 : 11 - d2;
  return d2 === parseInt(cnpj[13]);
}

export function validateTaxId(input: string | null | undefined): ValidationResult {
  if (!input) return { valid: false, type: null, normalized: "" };
  const normalized = input.replace(/\D/g, "");

  if (normalized.length === 11) {
    return { valid: isCpfValid(normalized), type: "br_cpf", normalized };
  }
  if (normalized.length === 14) {
    return { valid: isCnpjValid(normalized), type: "br_cnpj", normalized };
  }
  return { valid: false, type: null, normalized };
}
