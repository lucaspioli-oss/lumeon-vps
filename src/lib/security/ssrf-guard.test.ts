import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedIp } from "./ssrf-guard";

test("bloqueia loopback e privados IPv4", () => {
  for (const ip of ["127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.5.4"]) {
    assert.equal(isBlockedIp(ip), true, `${ip} deveria ser bloqueado`);
  }
});

test("bloqueia link-local / metadata de cloud (169.254.169.254)", () => {
  assert.equal(isBlockedIp("169.254.169.254"), true);
});

test("bloqueia faixas reservadas extra: 0/8, 100.64/10 (CGNAT), multicast, reservado", () => {
  assert.equal(isBlockedIp("0.0.0.0"), true);
  assert.equal(isBlockedIp("100.64.0.1"), true);
  assert.equal(isBlockedIp("224.0.0.1"), true);
  assert.equal(isBlockedIp("240.0.0.1"), true);
});

test("bloqueia IPv6 loopback/unspecified e ULA/link-local", () => {
  assert.equal(isBlockedIp("::1"), true);
  assert.equal(isBlockedIp("::"), true);
  assert.equal(isBlockedIp("fc00::1"), true);
  assert.equal(isBlockedIp("fd12:3456::1"), true);
  assert.equal(isBlockedIp("fe80::1"), true);
});

test("CRÍTICO: bloqueia IPv4-mapped IPv6 (::ffff:127.0.0.1)", () => {
  assert.equal(isBlockedIp("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedIp("::ffff:169.254.169.254"), true);
  // forma hex equivalente a 127.0.0.1 = ::ffff:7f00:0001
  assert.equal(isBlockedIp("::ffff:7f00:1"), true);
});

test("permite IPs públicos e o range de documentação 2001:db8::/32", () => {
  assert.equal(isBlockedIp("8.8.8.8"), false);
  assert.equal(isBlockedIp("1.1.1.1"), false);
  assert.equal(isBlockedIp("2001:db8::1"), false);
});
