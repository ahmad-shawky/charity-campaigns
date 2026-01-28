(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CampaignLogic = factory();
  }
})(typeof self !== "undefined" ? self : typeof global !== "undefined" ? global : this, function () {
  "use strict";

  function toNumber(value) {
    if (typeof value === "number" && isFinite(value)) {
      return value;
    }
    var parsed = Number(value);
    return isFinite(parsed) ? parsed : 0;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function calculateProgress(raised, target) {
    var safeTarget = toNumber(target);
    var safeRaised = toNumber(raised);
    if (safeTarget <= 0) {
      return 0;
    }
    return clamp(safeRaised / safeTarget, 0, 1);
  }

  function getRemaining(raised, target) {
    var safeTarget = toNumber(target);
    var safeRaised = toNumber(raised);
    return Math.max(safeTarget - safeRaised, 0);
  }

  function getProgressPercent(raised, target) {
    return Math.round(calculateProgress(raised, target) * 100);
  }

  function formatAmount(amount, lang, currency, fallbackCurrency) {
    var locale = lang === "ar" ? "ar-EG" : "en-US";
    var chosenCurrency = currency || fallbackCurrency || "EGP";
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: chosenCurrency,
        maximumFractionDigits: 0,
      }).format(toNumber(amount));
    } catch (error) {
      var numeric = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(toNumber(amount));
      return numeric + " " + chosenCurrency;
    }
  }

  function cloneCampaigns(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    return list.map(function (campaign) {
      var clone = Object.assign({}, campaign);
      if (campaign && campaign.name && typeof campaign.name === "object") {
        clone.name = Object.assign({}, campaign.name);
      }
      return clone;
    });
  }

  return {
    calculateProgress: calculateProgress,
    getRemaining: getRemaining,
    getProgressPercent: getProgressPercent,
    formatAmount: formatAmount,
    cloneCampaigns: cloneCampaigns,
  };
});
