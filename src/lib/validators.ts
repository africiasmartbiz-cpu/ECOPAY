import { normalizeTogoPhone } from "./formatters";

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function validateEmail(emailInput: unknown): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const value = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  if (!value) {
    return { valid: false, value: "", error: "Veuillez renseigner une adresse e-mail." };
  }
  if (value.length > 150 || !EMAIL_REGEX.test(value)) {
    return {
      valid: false,
      value,
      error: "Adresse e-mail invalide (exemple attendu : nom@etablissement.tg)."
    };
  }
  return { valid: true, value };
}

export function validatePassword(
  passwordInput: unknown,
  options: { minLength?: number; isLogin?: boolean } = {}
): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const { minLength = 6, isLogin = false } = options;
  const value = typeof passwordInput === "string" ? passwordInput.trim() : "";

  if (!value) {
    return { valid: false, value: "", error: "Veuillez renseigner votre mot de passe." };
  }
  if (value.length > 128) {
    return { valid: false, value, error: "Le mot de passe est trop long (128 caractères maximum)." };
  }
  if (!isLogin && value.length < minLength) {
    return {
      valid: false,
      value,
      error: `Le mot de passe doit contenir au moins ${minLength} caractères pour sécuriser votre compte.`
    };
  }
  return { valid: true, value };
}

export function validatePhoneNumber(
  phoneInput: unknown,
  options: { required?: boolean } = {}
): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const { required = false } = options;
  const raw = typeof phoneInput === "string" ? phoneInput.trim() : "";

  if (!raw) {
    if (required) {
      return {
        valid: false,
        normalized: "",
        error: "Veuillez renseigner un numéro de téléphone valide (ex : +228 90 12 34 56)."
      };
    }
    return { valid: true, normalized: "" };
  }

  // Rejeter la présence de lettres
  if (/[a-zA-Z]/.test(raw)) {
    return {
      valid: false,
      normalized: "",
      error: `Numéro de téléphone invalide (« ${raw} ») : ne doit contenir que des chiffres.`
    };
  }

  const { normalized, cleanDigits, isValid } = normalizeTogoPhone(raw);

  // Rejeter les suites évidentes comme 00000000 ou moins de 8 chiffres / plus de 15 chiffres
  const localPart = cleanDigits.startsWith("228") ? cleanDigits.slice(3) : cleanDigits;
  const allSameDigit = /^(\d)\1+$/.test(localPart);

  if (cleanDigits.length < 8 || cleanDigits.length > 15 || allSameDigit) {
    return {
      valid: false,
      normalized: "",
      error: `Numéro de téléphone invalide (« ${raw} »). Saisissez au moins 8 chiffres valides (ex : 90 12 34 56).`
    };
  }

  // Si c'est un numéro togolais (+228), vérifier qu'il comporte exactement 11 chiffres (228 + 8 chiffres) et un préfixe valide ou 8 chiffres
  if (cleanDigits.startsWith("228") && !isValid) {
    return {
      valid: false,
      normalized: "",
      error: `Numéro togolais invalide (« ${raw} »). Format attendu : 8 chiffres valides (ex : +228 90 12 34 56).`
    };
  }

  return { valid: true, normalized };
}
