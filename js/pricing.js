/* ==========================================================================
   pricing.js - The only place the public prices are calculated.

   The homepage price comparison, the services and about pages and the booking page all read from here.
   The values below are what visitors see until something sends newer ones:
   call checkautoPricing.update({ full_inspection: 110, computer_diagnostics: 25,
   travelPerKm: 0.6 }) with any of the fields, and every price on the page follows.
   ========================================================================== */

(function () {
  'use strict';

  /* Starting prices in EUR, by the booking system's service codes. */
  var services = { full_inspection: 100, computer_diagnostics: 20 };

  /* EUR per km, charged both ways. */
  var travelPerKm = 0.5;

  /* Approximate road distance in km from the Kaunas city limit, one way. */
  var towns = {
    'Kaunas': 0,
    'Vilnius': 95,
    'Klaipėda': 205,
    'Šiauliai': 150,
    'Panevėžys': 100,
    'Alytus': 65,
    'Marijampolė': 55
  };

  function isPrice(value) {
    return value !== null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
  }

  window.checkautoPricing = {
    base: function (serviceCode) {
      return services[serviceCode];
    },

    /* The towns with a known distance. */
    towns: function () {
      return Object.keys(towns);
    },

    /* EUR per km, one way. */
    perKm: function () {
      return travelPerKm;
    },

    /* The price of a visit: exact in Kaunas, approximate in the other listed towns,
       and only a starting price when the town is unknown. */
    visit: function (serviceCode, town) {
      var known = Object.prototype.hasOwnProperty.call(towns, town);
      var travel = known ? towns[town] * 2 * travelPerKm : 0;
      return {
        amount: services[serviceCode] + travel,
        kind: !known ? 'from' : (travel ? 'about' : 'exact')
      };
    },

    /* Values that are missing or are not prices leave the current ones in place. */
    update: function (prices) {
      if (!prices) return;
      Object.keys(services).forEach(function (code) {
        if (isPrice(prices[code])) services[code] = Number(prices[code]);
      });
      if (isPrice(prices.travelPerKm)) travelPerKm = Number(prices.travelPerKm);
      window.dispatchEvent(new CustomEvent('checkauto:pricechange'));
    }
  };
})();
