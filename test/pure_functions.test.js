import { test } from "node:test";
import assert from "node:assert/strict";

import { buildQueryFromUrl, validateVintedUrl } from "../src/services/query_service.js";
import { keywordsMatch, cleanDescription } from "../src/services/description_service.js";
import {
    detectColors,
    parseSecondLine,
    parseListing,
    buildQueryVariants,
    median,
    trimOutliers,
    criteriaLevels,
    matches,
    referenceOf,
    buildResult,
} from "../src/services/profit_service.js";

test("buildQueryFromUrl parses a catalog URL", () => {
    const q = buildQueryFromUrl("https://www.vinted.fr/catalog?search_text=shoes&price_to=50", "nike");
    assert.ok(q);
    assert.equal(q.domain, "fr");
    assert.equal(q.params.search_text, "shoes nike");
    assert.equal(q.params.price_to, "50");
    assert.ok(q.key.includes("fr|"));
});

test("validateVintedUrl accepts filtered catalog", () => {
    assert.equal(validateVintedUrl("https://www.vinted.fr/catalog?search_text=shoes"), true);
    assert.equal(validateVintedUrl("https://www.vinted.fr/catalog"), "must-have-query-params");
});

test("keywordsMatch is accent/case insensitive", () => {
    assert.equal(keywordsMatch("sac noir", "Sac à bandoulière", "Noir"), true);
    assert.equal(keywordsMatch("sac noir", "Sac à bandoulière", "Bleu"), false);
    assert.equal(keywordsMatch("", "anything"), true);
});

test("cleanDescription normalizes and truncates", () => {
    const out = cleanDescription("a   b\n\n\nc", 5);
    assert.ok(out.endsWith("…") || out.length <= 5);
});

test("detectColors maps variants", () => {
    assert.deepEqual(detectColors("Chaussures noires et bleu marine"), ["noir", "bleu"]);
});

test("parseSecondLine handles size and condition", () => {
    assert.deepEqual(parseSecondLine("42 · Bon état"), { size: "42", status: "Bon état" });
    assert.deepEqual(parseSecondLine("Bon état"), { size: "", status: "Bon état" });
});

test("buildQueryVariants always keeps brand first", () => {
    const v = buildQueryVariants({ brand: "Nike", title: "Air Max shoes", size: "42" });
    assert.ok(v.length > 0);
    for (const q of v) assert.ok(q.startsWith("nike"));
});

test("median works", () => {
    assert.equal(median([1, 2, 3, 4]), 2.5);
    assert.equal(median([1, 2, 3]), 2);
    assert.equal(median([]), null);
});

test("criteriaLevels requires brand when known, drops color/condition before size", () => {
    const ref = { brand: "Nike", size: "42", condition: "Bon état", colors: ["noir"] };
    const levels = criteriaLevels(ref);
    assert.ok(levels.every((l) => l.includes("brand")));
    assert.deepEqual(levels[0], ["brand", "size", "condition", "color"]);
    assert.deepEqual(levels.at(-1), ["brand"]);
});

test("referenceOf exposes the item's condition", () => {
    const ref = referenceOf({ brand: "Nike", size: "42", status: "Très bon état", title: "Air Max noires" });
    assert.equal(ref.condition, "Très bon état");
    const noCondition = referenceOf({ brand: "Nike", size: "42", status: "N/A", title: "Air Max" });
    assert.equal(noCondition.condition, "");
});

test("matches filters by criteria, including condition", () => {
    const ref = { brand: "Nike", size: "42", condition: "Bon état", colors: ["noir"] };
    const entry = { brand: "Nike", size: "42", condition: "Bon état", colors: ["noir"] };
    assert.equal(matches(entry, ref, ["brand", "size", "condition", "color"]), true);
    const other = { brand: "Adidas", size: "42", condition: "Bon état", colors: ["noir"] };
    assert.equal(matches(other, ref, ["brand"]), false);
    const wornOut = { brand: "Nike", size: "42", condition: "Satisfaisant", colors: ["noir"] };
    assert.equal(matches(wornOut, ref, ["brand", "condition"]), false);
    assert.equal(matches(wornOut, ref, ["brand"]), true);
});

test("trimOutliers leaves small samples untouched", () => {
    assert.deepEqual(trimOutliers([10, 12, 11, 500]), [10, 12, 11, 500]);
});

test("trimOutliers removes a far-off price once the sample is large enough", () => {
    const prices = [10, 11, 12, 10, 11, 12, 10, 11, 1000];
    const cleaned = trimOutliers(prices);
    assert.ok(!cleaned.includes(1000));
    assert.equal(cleaned.length, prices.length - 1);
});

test("buildResult computes profit badge", () => {
    const s = {
        enabled: true, decote: 15, green: 30, orange: 10, minComparables: 2, maxPct: 200,
        ttlMs: 1000, timeoutMs: 1000,
    };
    const p = buildResult({ cost: 50, prices: [60, 70, 80], s, query: "q", criteria: ["brand"] });
    assert.ok(p);
    assert.ok(typeof p.pct === "number");
    assert.equal(p.n, 3);
    assert.equal(p.outliersRemoved, 0);
});

test("buildResult keeps n as the raw comparable count but computes stats on the cleaned sample", () => {
    const s = {
        enabled: true, decote: 15, green: 30, orange: 10, minComparables: 2, maxPct: 200,
        ttlMs: 1000, timeoutMs: 1000,
    };
    const prices = [10, 11, 12, 10, 11, 12, 10, 11, 1000];
    const p = buildResult({ cost: 50, prices, s, query: "q", criteria: ["brand"] });
    assert.equal(p.n, prices.length); // sufficiency check uses the raw count
    assert.equal(p.outliersRemoved, 1);
    assert.ok(p.max < 1000); // but the market stats ignore the outlier
});
