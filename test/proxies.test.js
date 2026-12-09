import { test } from "node:test";
import assert from "node:assert/strict";

import { parseProxyLine } from "../src/utils/proxies.js";

test("parseProxyLine parses ip:port with no credentials", () => {
    const p = parseProxyLine("1.2.3.4:8080");
    assert.equal(p.ip, "1.2.3.4");
    assert.equal(p.port, "8080");
    assert.equal(p.username, "");
    assert.equal(p.method, "http"); // common HTTP port, no prefix
});

test("parseProxyLine parses ip:port:user:pass as socks (original behavior)", () => {
    const p = parseProxyLine("1.2.3.4:1080:bob:secret");
    assert.equal(p.ip, "1.2.3.4");
    assert.equal(p.port, "1080");
    assert.equal(p.username, "bob");
    assert.equal(p.password, "secret");
    assert.equal(p.method, "socks");
});

test("parseProxyLine parses user:pass@ip:port", () => {
    const p = parseProxyLine("bob:secret@1.2.3.4:1080");
    assert.equal(p.username, "bob");
    assert.equal(p.password, "secret");
    assert.equal(p.ip, "1.2.3.4");
    assert.equal(p.port, "1080");
});

test("parseProxyLine honors an explicit scheme prefix", () => {
    const p = parseProxyLine("socks5://1.2.3.4:1080");
    assert.equal(p.method, "socks5");
    assert.equal(p.ip, "1.2.3.4");
    assert.equal(p.port, "1080");
});

test("parseProxyLine falls back to defaultScheme for a plain host:port", () => {
    const p = parseProxyLine("1.2.3.4:9999", "socks5h");
    assert.equal(p.method, "socks5h");
});

test("parseProxyLine ignores empty lines and comments", () => {
    assert.equal(parseProxyLine(""), null);
    assert.equal(parseProxyLine("   "), null);
    assert.equal(parseProxyLine("# a comment"), null);
});

test("parseProxyLine rejects malformed lines", () => {
    assert.equal(parseProxyLine("not-a-proxy"), null);
    assert.equal(parseProxyLine("1.2.3.4:not-a-port"), null);
    assert.equal(parseProxyLine("1.2.3.4:99999"), null); // out of port range
    assert.equal(parseProxyLine("1.2.3.4:1080:onlyuser"), null); // 3 parts
});

test("Proxy#getProxyString builds the URL with encoded credentials", () => {
    const p = parseProxyLine("us er:pa:ss@1.2.3.4:1080");
    assert.equal(p.getProxyString(), "socks://us%20er:pa%3Ass@1.2.3.4:1080");
});
