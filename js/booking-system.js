// The booking system at Supabase: its address, the public key that goes with every request, and identifiers that keep a
// request which is sent twice a single one.
window.checkautoBookingSystem = (function () {
  'use strict';

  const PUBLISHABLE_KEY = 'sb_publishable_E-TFw7kuSofnw-xDmBk54w_0Ld0HTyC';

  return {
    address: name => `https://ddhhhieitupjixynjrry.supabase.co/functions/v1/${name}`,
    headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${PUBLISHABLE_KEY}` },
    // A version 4 UUID, also where the browser cannot make one by itself (iOS before 15.4).
    newId() {
      if (crypto.randomUUID) return crypto.randomUUID();
      return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, digit =>
        (digit ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (digit / 4)))).toString(16)
      );
    }
  };
})();
