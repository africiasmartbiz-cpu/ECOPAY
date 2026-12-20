import { normalizeTogoPhone } from "./formatters";

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

const BLOCKED_FAKE_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "example.tg",
  "test.com",
  "test.org",
  "test.net",
  "test.tg",
  "fake.com",
  "fakemail.com",
  "domain.com",
  "email.com",
  "mail.test",
  "nomail.com",
  "none.com",
  "invalid.com",
  "localhost",
  "sample.com",
  "demo.com",
  "azerty.com",
  "qwerty.com",
  "aaa.com",
  "abc.com",
  "xyz.com"
]);

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "cool.fr.nf",
  "jetable.fr.nf",
  "nospam.ze.tc",
  "nomail.xl.cx",
  "mega.zik.dj",
  "speed.1s.fr",
  "courriel.fr.nf",
  "moncourrier.fr.nf",
  "monemail.fr.nf",
  "monmail.fr.nf",
  "mailinator.com",
  "mailinator.net",
  "mailinator.org",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamail.de",
  "guerrillamailblock.com",
  "sharklasers.com",
  "grr.la",
  "pokemail.net",
  "spam4.me",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "tempmail.net",
  "temp-mail.org",
  "temp-mail.io",
  "tempail.com",
  "trashmail.com",
  "trashmail.net",
  "trashmail.de",
  "trashmail.me",
  "throwawaymail.com",
  "throwaway.email",
  "getnada.com",
  "nada.email",
  "dispostable.com",
  "maildrop.cc",
  "fakeinbox.com",
  "mintemail.com",
  "mytemp.email",
  "mohmal.com",
  "emailondeck.com",
  "mailnesia.com",
  "mailcatch.com",
  "inboxbear.com",
  "burner.kiwi",
  "harakirimail.com",
  "dropmail.me",
  "crazymailing.com"
]);

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  "gmal.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.fr": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "yaho.fr": "yahoo.fr",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "iclould.com": "icloud.com",
  "icoud.com": "icloud.com"
};

export function validateEmail(emailInput: unknown): {
  valid: boolean;
  value: string;
  domain?: string;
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
      error: "Adresse e-mail invalide (exemple attendu : nom@gmail.com ou direction@ecole.tg)."
    };
  }

  const parts = value.split("@");
  if (parts.length !== 2) {
    return { valid: false, value, error: "Adresse e-mail invalide." };
  }

  const [localPart, domain] = parts;
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..")
  ) {
    return {
      valid: false,
      value,
      error: "Adresse e-mail invalide (vérifiez la partie avant le @)."
    };
  }

  const labels = domain.split(".");
  if (
    labels.length < 2 ||
    domain.length > 253 ||
    labels.some(l => !l || l.length > 63 || l.startsWith("-") || l.endsWith("-"))
  ) {
    return {
      valid: false,
      value,
      error: `Nom de domaine e-mail invalide (« @${domain} »).`
    };
  }

  const suggestedDomain = COMMON_DOMAIN_TYPOS[domain];
  if (suggestedDomain) {
    return {
      valid: false,
      value,
      domain,
      error: `Faute de frappe détectée sur « @${domain} ». Voulez-vous dire « ${localPart}@${suggestedDomain} » ?`
    };
  }

  if (BLOCKED_FAKE_DOMAINS.has(domain)) {
    return {
      valid: false,
      value,
      domain,
      error: `L'adresse « ${value} » n'est pas autorisée. Veuillez saisir une vraie adresse e-mail active.`
    };
  }

  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      valid: false,
      value,
      domain,
      error: `Les adresses e-mail jetables ou temporaires (« @${domain} ») ne sont pas acceptées. Utilisez une vraie adresse e-mail.`
    };
  }

  return { valid: true, value, domain };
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
