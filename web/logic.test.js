var assert = require("assert");
var logic = require("./logic.js");

var failures = 0;

function test(name, fn) {
  try {
    fn();
    console.log("✓", name);
  } catch (error) {
    failures += 1;
    console.error("✗", name);
    console.error(error && error.stack ? error.stack : error);
  }
}

test("calculateProgress clamps and handles edge cases", function () {
  assert.strictEqual(logic.calculateProgress(50, 100), 0.5);
  assert.strictEqual(logic.calculateProgress(150, 100), 1);
  assert.strictEqual(logic.calculateProgress(-5, 100), 0);
  assert.strictEqual(logic.calculateProgress(10, 0), 0);
});

test("getRemaining never returns negative", function () {
  assert.strictEqual(logic.getRemaining(50, 100), 50);
  assert.strictEqual(logic.getRemaining(120, 100), 0);
  assert.strictEqual(logic.getRemaining("80", "200"), 120);
});

test("getProgressPercent rounds correctly", function () {
  assert.strictEqual(logic.getProgressPercent(25, 100), 25);
  assert.strictEqual(logic.getProgressPercent(33, 100), 33);
  assert.strictEqual(logic.getProgressPercent(999, 1000), 100);
});

test("formatAmount returns formatted string", function () {
  var output = logic.formatAmount(1000, "en", "EGP", "EGP");
  assert.ok(typeof output === "string");
  assert.ok(output.length > 0);
  assert.ok(output.indexOf("1") !== -1);
});

test("cloneCampaigns deep clones name", function () {
  var list = [
    { id: "1", raised: 100, name: { en: "One", ar: "واحد" } },
    { id: "2", raised: 200, name: { en: "Two", ar: "اثنان" } },
  ];
  var clone = logic.cloneCampaigns(list);
  assert.strictEqual(clone.length, 2);
  clone[0].name.en = "Changed";
  assert.strictEqual(list[0].name.en, "One");
});

if (failures > 0) {
  console.error("\nJS tests failed:", failures);
  process.exit(1);
}

console.log("\nAll JS tests passed.");
