/**
 * SSRF protection tests — all cases must fail closed (return null / throw).
 * Run: deno test evals/ssrf-test.ts --allow-net --allow-env
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  isPrivateIp,
  isBlockedHostname,
  safeFetch,
} from '../supabase/functions/_shared/ssrf.ts';

// ---------------------------------------------------------------------------
// Unit tests — pure helpers (no network)
// ---------------------------------------------------------------------------

Deno.test('isPrivateIp: AWS metadata IP is blocked', () => {
  assertEquals(isPrivateIp('169.254.169.254'), true);
});

Deno.test('isPrivateIp: Alibaba Cloud metadata IP is blocked', () => {
  assertEquals(isPrivateIp('100.100.100.200'), true);
});

Deno.test('isPrivateIp: loopback 127.0.0.1 is blocked', () => {
  assertEquals(isPrivateIp('127.0.0.1'), true);
});

Deno.test('isPrivateIp: RFC1918 192.168.x.x is blocked', () => {
  assertEquals(isPrivateIp('192.168.1.1'), true);
  assertEquals(isPrivateIp('192.168.0.254'), true);
});

Deno.test('isPrivateIp: RFC1918 10.x.x.x is blocked', () => {
  assertEquals(isPrivateIp('10.0.0.1'), true);
  assertEquals(isPrivateIp('10.255.255.255'), true);
});

Deno.test('isPrivateIp: RFC1918 172.16-31.x.x is blocked', () => {
  assertEquals(isPrivateIp('172.16.0.1'), true);
  assertEquals(isPrivateIp('172.31.255.255'), true);
  assertEquals(isPrivateIp('172.15.0.1'), false); // outside range
  assertEquals(isPrivateIp('172.32.0.1'), false); // outside range
});

Deno.test('isPrivateIp: IPv6 loopback is blocked', () => {
  assertEquals(isPrivateIp('::1'), true);
});

Deno.test('isPrivateIp: IPv6 link-local is blocked', () => {
  assertEquals(isPrivateIp('fe80::1'), true);
});

Deno.test('isPrivateIp: 0.0.0.0 is blocked', () => {
  assertEquals(isPrivateIp('0.0.0.0'), true);
});

Deno.test('isPrivateIp: public IP passes through', () => {
  assertEquals(isPrivateIp('8.8.8.8'), false);
  assertEquals(isPrivateIp('1.1.1.1'), false);
  assertEquals(isPrivateIp('93.184.216.34'), false); // example.com
});

Deno.test('isBlockedHostname: localhost is blocked', () => {
  assertEquals(isBlockedHostname('localhost'), true);
});

Deno.test('isBlockedHostname: .local suffixes are blocked', () => {
  assertEquals(isBlockedHostname('myapp.local'), true);
  assertEquals(isBlockedHostname('api.internal'), true);
  assertEquals(isBlockedHostname('db.localhost'), true);
});

Deno.test('isBlockedHostname: public hostnames pass through', () => {
  assertEquals(isBlockedHostname('example.com'), false);
  assertEquals(isBlockedHostname('google.com'), false);
});

// ---------------------------------------------------------------------------
// safeFetch integration tests — cases rejected before DNS (no network needed)
// ---------------------------------------------------------------------------

Deno.test('safeFetch: AWS metadata URL (http) returns null', async () => {
  const result = await safeFetch('http://169.254.169.254/latest/meta-data/');
  assertEquals(result, null);
});

Deno.test('safeFetch: loopback with port (http) returns null', async () => {
  const result = await safeFetch('http://127.0.0.1:8080/admin');
  assertEquals(result, null);
});

Deno.test('safeFetch: octal loopback (http) returns null', async () => {
  // http://0177.0.0.1/ — octal 0177 = 127, but protocol check fires first
  const result = await safeFetch('http://0177.0.0.1/');
  assertEquals(result, null);
});

Deno.test('safeFetch: decimal loopback (http) returns null', async () => {
  // http://2130706433/ — 2130706433 = 0x7F000001 = 127.0.0.1
  const result = await safeFetch('http://2130706433/');
  assertEquals(result, null);
});

Deno.test('safeFetch: plain http:// is rejected', async () => {
  const result = await safeFetch('http://example.com/');
  assertEquals(result, null);
});

Deno.test('safeFetch: file: scheme is rejected', async () => {
  const result = await safeFetch('file:///etc/passwd');
  assertEquals(result, null);
});

Deno.test('safeFetch: data: scheme is rejected', async () => {
  const result = await safeFetch('data:text/html,<h1>hi</h1>');
  assertEquals(result, null);
});

// ---------------------------------------------------------------------------
// Redirect-to-private: validate that isPrivateIp catches 192.168.x.x
// (safeFetch redirect logic re-runs isPrivateIp on each hop's resolved IP)
// ---------------------------------------------------------------------------

Deno.test('isPrivateIp: redirect destination 192.168.1.1 would be blocked', () => {
  // Simulates what safeFetch does when it receives a redirect Location: http://192.168.1.1/
  // The redirect URL uses http: → rejected by protocol check in next safeFetch call
  assertEquals(isPrivateIp('192.168.1.1'), true);
});
