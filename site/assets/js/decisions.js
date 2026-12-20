/* Switches. Each one changes what a slot holds, never the layout around it. */
export const DECISIONS = Object.freeze({
  signIn: 'passkey-first',        // 'passkey-first' | 'passkey-only' | 'email-first'
  passportCreation: 'registrar',  // 'registrar' (a review step after intake) | 'self'
  proofsMade: 'device',           // 'device' | 'fallback-server'
  ownersRegister: 'on',           // 'on' | 'off'
  vinShown: 'partial',            // 'full' | 'partial' | 'none'
  liveReads: 'on',                // 'on' | 'off'
  batteries: 'off'                // 'on' | 'off'. Off since 20 Dec 2026: the battery screens stay, but no menu, card or filter leads to them
});
