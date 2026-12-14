import { PEER_PREFIX } from "./multi-config";

/**
 * A party's code: 6 characters a friend reads out or types, none of the ambiguous
 * ones (no O nor 0, no I nor 1). Also the end of the host's PeerJS id and of the
 * party's link (…/#/rejoindre/CODE).
 */

export const CODE_LENGTH = 6;
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A new code, at random (`random`: 0..1, Math.random by default) */
export function randomCode(random: () => number = Math.random): string {
  let code = "";
  for (let k = 0; k < CODE_LENGTH; k++) {
    const index = Math.min(
      CODE_ALPHABET.length - 1,
      Math.floor(random() * CODE_ALPHABET.length)
    );
    code += CODE_ALPHABET[index];
  }
  return code;
}

/** What was typed, as code characters: upper case, anything else dropped */
export function cleanCode(typed: string): string {
  let code = "";
  for (const char of typed.toUpperCase()) {
    if (CODE_ALPHABET.includes(char)) {
      code += char;
    }
  }
  return code.slice(0, CODE_LENGTH);
}

/** A whole, valid code? */
export function isCode(code: string): boolean {
  return (
    code.length === CODE_LENGTH &&
    [...code].every((char) => CODE_ALPHABET.includes(char))
  );
}

/** The host's PeerJS id for a code */
export function peerIdOf(code: string): string {
  return PEER_PREFIX + code;
}

/** The party's link: the game's address, its route to join (hash routing) */
export function joinLink(code: string, base: string): string {
  const root = base.split("#")[0];
  return `${root}#/rejoindre/${code}`;
}

/**
 * A code found in a pasted text: a link (…/rejoindre/CODE) or the code alone; null
 * when there is none
 */
export function codeFromText(text: string): string | null {
  const trimmed = text.trim();
  const link = /rejoindre\/([A-Za-z0-9]{6})(?![A-Za-z0-9])/.exec(trimmed);
  if (link) {
    const code = link[1].toUpperCase();
    return isCode(code) ? code : null;
  }
  const alone = trimmed.toUpperCase().replaceAll(/[\s-]/g, "");
  return isCode(alone) ? alone : null;
}
