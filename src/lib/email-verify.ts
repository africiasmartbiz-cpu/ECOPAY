import dns from "node:dns/promises";
import { validateEmail } from "./validators";

const MX_LOOKUP_TIMEOUT_MS = 4000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err: NodeJS.ErrnoException = new Error("DNS_TIMEOUT");
      err.code = "ETIMEOUT";
      reject(err);
    }, ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Vérifie strictement côté serveur qu'une adresse e-mail est réelle et capable
 * de recevoir des messages :
 * 1. Syntaxe RFC stricte, blocage des fautes de frappe fréquentes
 * 2. Blocage des domaines fictifs, réservés et e-mails jetables / temporaires
 * 3. Vérification DNS réelle des enregistrements MX du domaine (rejet des domaines
 *    inexistants, sans serveur mail ou avec Null MX RFC 7505)
 */
export async function verifyEmailServerSide(emailInput: unknown): Promise<{
  valid: boolean;
  value: string;
  domain?: string;
  mxVerified?: boolean;
  error?: string;
}> {
  const syntaxCheck = validateEmail(emailInput);
  if (!syntaxCheck.valid || !syntaxCheck.domain) {
    return syntaxCheck;
  }

  const { value, domain } = syntaxCheck;

  try {
    const mxRecords = await withTimeout(dns.resolveMx(domain), MX_LOOKUP_TIMEOUT_MS);

    // Filtrer les enregistrements Null MX (RFC 7505 : exchange === "" ou ".")
    const validMx = (mxRecords || []).filter(
      r => r && typeof r.exchange === "string" && r.exchange.trim() !== "" && r.exchange.trim() !== "."
    );

    if (validMx.length === 0) {
      return {
        valid: false,
        value,
        domain,
        mxVerified: false,
        error: `Le domaine « @${domain} » ne dispose d'aucun serveur de messagerie actif (MX). Veuillez utiliser une vraie adresse e-mail.`
      };
    }

    return { valid: true, value, domain, mxVerified: true };
  } catch (err: any) {
    const code = err?.code || "";

    // Domaines réellement inexistants ou sans enregistrement MX
    if (
      code === "ENOTFOUND" ||
      code === "ENODATA" ||
      code === "NXDOMAIN" ||
      code === "ESERVFAIL" ||
      code === "EBADNAME"
    ) {
      return {
        valid: false,
        value,
        domain,
        mxVerified: false,
        error: `Le domaine e-mail « @${domain} » n'existe pas ou ne peut pas recevoir d'e-mails. Veuillez saisir une vraie adresse e-mail valide.`
      };
    }

    // Erreur réseau / timeout DNS transitoire : ne pas bloquer à tort un vrai domaine, mais journaliser
    console.warn(`[email-verify] DNS MX check skipped due to transient error (${code}) for @${domain}`);
    return { valid: true, value, domain, mxVerified: false };
  }
}
