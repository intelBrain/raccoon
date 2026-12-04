// node scripts/verify-payments-mail.mjs (installed dependencies only)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as tcpServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
if (process.argv[2] !== "--fixture") {
  const dir = mkdtempSync(join(tmpdir(), "jobline-payment-mail-"));
  try {
    // Neither Next nor the database CLI gets a repository dotenv file or a provider credential.
    for (const path of ["src", "prisma/schema.prisma", "package.json", "tsconfig.json"]) {
      cpSync(join(root, path), join(dir, path), { recursive: true });
    }
    // Generate a private client: a concurrent production build may use a Postgres client.
    const deps = "node_modules";
    mkdirSync(join(dir, deps, "@prisma"), { recursive: true });
    for (const scope of [deps, join(deps, "@prisma")]) {
      for (const item of readdirSync(join(root, scope), { withFileTypes: true })) {
        if (item.name.startsWith(".") || item.name === "@prisma" || !item.isDirectory()) continue;
        const path = join(scope, item.name);
        if (path === join(deps, "@prisma", "client")) cpSync(join(root, path), join(dir, path), { recursive: true });
        else symlinkSync(join(root, path), join(dir, path), "junction");
      }
    }
    const schema = join(dir, "prisma/schema.prisma");
    writeFileSync(schema, readFileSync(schema, "utf8").replace('provider = "prisma-client-js"',
      'provider = "prisma-client-js"\n  output = "../node_modules/.prisma/client"'));
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      /^(path|systemroot|windir|comspec|temp|tmp|home|userprofile|localappdata|appdata)$/i.test(k)));
    Object.assign(env, {
      DATABASE_URL: `file:${join(dir, "fixture.db").replaceAll("\\", "/")}`,
      NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1", CHECKPOINT_DISABLE: "1",
      STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "", SMTP_HOST: "127.0.0.1",
      SMTP_USER: "local@example.test", SMTP_PASS: "fixture", SMTP_FROM: "local@example.test",
      RACCOON_EMAIL_DOMAIN: "example.test", INBOUND_EMAIL_SECRET: randomUUID(),
    });
    for (const args of [
      ["--import", "tsx", "-e", `process.env.NODE_ENV="production";process.env.SMTP_HOST="";
        require("node:assert/strict").rejects(require("./src/lib/email.ts").sendUserEmail({
          to:"seeker@example.test",subject:"Fixture",text:"Fixture"
        }),/Email delivery is not configured/).then(()=>console.log("PASS missing production SMTP configuration"));`],
      [require.resolve("prisma/build/index.js"), "generate", "--schema", "prisma/schema.prisma"],
      [require.resolve("prisma/build/index.js"), "db", "push", "--skip-generate", "--schema", "prisma/schema.prisma"],
      [fileURLToPath(import.meta.url), "--fixture"],
    ]) {
      const child = spawnSync(process.execPath, args, { cwd: dir, env, stdio: "inherit", timeout: 240_000 });
      if (child.error) throw child.error;
      assert.equal(child.status, 0, "Isolated fixture process failed");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
} else {
  assert.equal(resolve(process.cwd(), "fixture.db").replaceAll("\\", "/"), process.env.DATABASE_URL?.slice(5));
  assert.equal(process.env.STRIPE_SECRET_KEY, "");
  const { PrismaClient } = createRequire(join(process.cwd(), "package.json"))("@prisma/client");
  const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  const messages = [];
  let acceptMail = true;
  // Minimal loopback-only SMTP sink. Complete the wire protocol; never relay a message.
  const smtp = tcpServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 fixture ESMTP\r\n");
    let buffer = "", data = null;
    socket.on("data", (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\r\n")) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null && line !== ".") { data.push(line); continue; }
        if (data !== null) { messages.push(data.join("\n")); data = null; }
        if (line.startsWith("EHLO")) socket.write("250-fixture\r\n250 AUTH PLAIN\r\n");
        else if (line.startsWith("AUTH PLAIN ")) socket.write("235 OK\r\n");
        else if (line === "DATA" && !acceptMail) socket.write("451 temporary fixture outage\r\n");
        else if (line === "DATA") { data = []; socket.write("354 go ahead\r\n"); }
        else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  const listen = async server => { server.listen(0, "127.0.0.1"); await once(server, "listening"); return server.address().port; };
  process.env.SMTP_PORT = String(await listen(smtp));
  const next = require("next");
  const http = createServer();
  const port = await listen(http);
  const origin = `http://127.0.0.1:${port}`;
  const app = next({ dev: true, webpack: true, dir: process.cwd(), hostname: "127.0.0.1", port });
  http.on("request", app.getRequestHandler());
  process.env.APP_URL = origin;
  const request = (path, body, cookie = "", headers = {}, method = "POST") => fetch(origin + path, {
    method, redirect: "manual", headers: { origin, cookie, ...headers }, body,
  });
  const form = (path, values, cookie) => request(path, new URLSearchParams(values), cookie);
  const location = async response => {
    if (response.status !== 303) throw new Error(`Unexpected ${response.status}: ${(await response.text()).slice(0, 1000)}`);
    return new URL(response.headers.get("location"), origin);
  };
  const cookie = response => {
    const value = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(value?.startsWith("nexus_session=")); return value;
  };
  try {
    await app.prepare();
    const { hashPassword } = await import("../src/lib/crypto.ts");
    const password = "Local-fixture-Password!";
    const createUser = (role, extra) => db.user.create({ data: {
      email: `${role}@example.test`, role, name: role, passwordHash: hashPassword(password), ...extra,
    } });
    const balance = 50_000;
    const seeker = await createUser("seeker", { mfaEnabled: true, kycStatus: "verified", seeker: { create: {} },
      wallet: { create: { balance, ledger: { create: { amount: balance, kind: "fixture_credit" } } } } });
    const employer = await createUser("employer", {});
    const admin = await createUser("admin", {});
    const job = await db.job.create({ data: {
      employerId: employer.id, slug: "fixture-job", title: "Fixture role", descriptionMd: "Fixture", location: "US",
    } });
    const login = user => form("/api/auth/login", { email: user.email, password });
    assert.equal((await location(await login(seeker))).searchParams.get("mfa"), "1");
    const code = messages.at(-1)?.match(/sign-in code is (\d{6})/i)?.[1];
    assert.ok(code, "OTP must arrive at the loopback SMTP sink");
    const otp = () => form("/api/auth/otp", { userId: seeker.id, code });
    const attempts = await Promise.all([otp(), otp()]);
    const signedIn = attempts.find(result => result.headers.get("set-cookie"));
    assert.ok(signedIn);
    assert.equal(attempts.filter(result => result.headers.get("set-cookie")).length, 1);
    assert.equal((await location(signedIn)).pathname, "/seeker");
    const seekerCookie = cookie(signedIn), adminCookie = cookie(await login(admin));
    assert.equal((await location(await otp())).pathname, "/login");
    assert.equal(await db.session.count({ where: { userId: seeker.id } }), 1);
    console.log("PASS SMTP login OTP delivery, session creation, atomic one-time consumption");

    const connect = (method) => form("/api/connections", { jobId: job.id, method }, seekerCookie);
    await db.wallet.update({ where: { userId: seeker.id }, data: { currency: "KES" } });
    assert.match((await location(await connect("wallet"))).searchParams.get("connectError") || "", /currency/);
    await db.wallet.update({ where: { userId: seeker.id }, data: { currency: "USD" } });
    assert.equal(await db.connection.count(), 0);
    acceptMail = false;
    const id = (await location(await connect("wallet"))).searchParams.get("connected");
    acceptMail = true;
    assert.ok(id);
    assert.equal((await location(await connect("wallet"))).searchParams.get("connected"), id);
    const payment = await db.payment.findUniqueOrThrow({ where: { connectionId: id } });
    const wallet = () => db.wallet.findUniqueOrThrow({ where: { userId: seeker.id } });
    const profile = () => db.seekerProfile.findUniqueOrThrow({ where: { userId: seeker.id } });
    assert.equal((await wallet()).balance, balance - payment.amountMinor);
    assert.ok((await profile()).verifiedAt);
    assert.equal(await db.notification.count({ where: { channel: "in-app" } }), 3, "SMTP rejection must not roll back a paid introduction or its badge");
    const review = await form("/api/admin/payments/review", { paymentId: payment.id, reviewStatus: "suspended" }, adminCookie);
    assert.equal((await location(review)).searchParams.get("reviewUpdated"), "1");
    const exportResponse = await request("/api/admin/payments/export", undefined, adminCookie, {}, "GET");
    assert.equal(exportResponse.status, 200);
    const csv = await exportResponse.text();
    assert.ok(csv.includes(payment.id) && csv.includes("succeeded") && csv.includes("suspended"));
    const refund = userCookie => form("/api/admin/refund", { paymentId: payment.id }, userCookie);
    assert.equal((await refund(seekerCookie)).status, 403);
    assert.equal((await location(await refund(adminCookie))).searchParams.get("refund"), "success");
    assert.equal((await refund(adminCookie)).status, 409);
    assert.equal((await wallet()).balance, balance);
    assert.equal((await db.walletLedger.aggregate({ _sum: { amount: true } }))._sum.amount, balance);
    assert.equal(await db.walletLedger.count({ where: { kind: "refund" } }), 1);
    assert.equal((await profile()).verifiedAt, null);
    console.log("PASS wallet currency, debit, repeat checkout, refund permission, ledger, badge revocation, duplicate refund");

    const sandbox = await location(await connect("card"));
    assert.equal(sandbox.pathname, "/pay/sandbox");
    assert.equal((await location(await connect("card"))).href, sandbox.href);
    const complete = () => form("/api/payments/sandbox", Object.fromEntries(sandbox.searchParams), seekerCookie);
    assert.equal((await location(await complete())).searchParams.get("paid"), "1");
    const notifications = await db.notification.count();
    await location(await complete());
    assert.equal(await db.notification.count(), notifications);
    assert.equal((await db.payment.findUniqueOrThrow({ where: { connectionId: sandbox.searchParams.get("ref") } })).status, "succeeded");
    console.log("PASS sandbox checkout, resume, fulfillment and replay");

    const inbound = async (payload, signatureSecret = process.env.INBOUND_EMAIL_SECRET) => {
      const ts = String(Math.floor(Date.now()/1000));
      const raw = JSON.stringify(payload);
      return request("/api/inbound-email", raw, "", { "content-type": "application/json", "x-raccoon-timestamp": ts,
        "x-raccoon-signature": "sha256="+createHmac("sha256", signatureSecret).update(`${ts}.${raw}`).digest("hex") });
    };
    const mail = { to: "finance@example.test", from: seeker.email, subject: "Fixture", text: "Sample", providerMessageId: "fixture-1" };
    assert.equal((await inbound(null)).status, 400);
    assert.equal((await inbound(mail, "wrong")).status, 401);
    assert.equal((await inbound(mail)).status, 201);
    assert.equal((await (await inbound(mail)).json()).duplicate, true);
    const inbox = "/api/admin/departments/finance/inbox";
    assert.equal((await request(inbox, undefined, seekerCookie, {}, "GET")).status, 403);
    const finance = await createUser("admin", { department: "finance", email: "finance-staff@example.test" });
    const financeCookie = cookie(await login(finance));
    assert.equal((await request("/api/admin/departments/legal/inbox", undefined, financeCookie, {}, "GET")).status, 403);
    const [item] = (await (await request(inbox, undefined, financeCookie, {}, "GET")).json()).messages;
    assert.equal(item.subject, mail.subject);
    assert.equal((await request(inbox, JSON.stringify({ messageId: item.id }), adminCookie, { "content-type": "application/json" }, "PATCH")).status, 200);
    assert.ok((await db.departmentInboxMessage.findUniqueOrThrow({ where: { id: item.id } })).readAt);
    assert.equal(await db.departmentInboxMessage.count(), 1);
    console.log("PASS signed inbound, invalid payload/signature, deduplication, department inbox and read state");

    const hook = "/api/payments/webhooks/stripe";
    assert.equal((await request(hook, "{}")).status, 503);
    // A provider-originated session is represented by a fixture, never created over the network.
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_local_fixture";
    const stripe = new (require("stripe"))("sk_test_fixture");
    const webhook = (type, object) => {
      const payload = JSON.stringify({ id: "evt_fixture", type, object: "event", data: { object } });
      return request(hook, payload, "", { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET }) });
    };
    const pending = await db.connection.create({ data: {
      seekerId: seeker.id, employerId: employer.id, feeMinor: 3000, currency: "USD", pricingJson: "{}",
      payment: { create: { userId: seeker.id, provider: "stripe", method: "card", currency: "USD", amountMinor: 3000,
        providerRef: "cs_fixture", idempotencyKey: randomUUID() } },
    }, include: { payment: true } });
    const session = { id: "cs_fixture", mode: "payment", payment_status: "paid", amount_total: 3000, currency: "usd",
      client_reference_id: pending.id, metadata: { connectionId: pending.id, userId: seeker.id } };
    assert.equal((await request(hook, "{}")).status, 400);
    const paid = () => webhook("checkout.session.completed", session);
    assert.equal((await webhook("checkout.session.completed", { ...session, payment_status: "unpaid" })).status, 200);
    assert.equal((await db.payment.findUniqueOrThrow({ where: { id: pending.payment.id } })).status, "pending");
    assert.equal((await paid()).status, 200);
    assert.equal((await paid()).status, 200);
    const state = () => db.connection.findUniqueOrThrow({ where: { id: pending.id }, include: { payment: true } });
    assert.equal((await state()).payment.status, "succeeded");
    // Admin provider refund requires an API credential; exercise only its offline webhook half.
    assert.equal((await form("/api/admin/refund", { paymentId: pending.payment.id }, adminCookie)).status, 503);
    await db.payment.update({ where: { id: pending.payment.id }, data: { status: "refund_pending" } });
    const settled = () => webhook("refund.updated", { status: "succeeded", amount: 3000, currency: "usd",
      metadata: { paymentId: pending.payment.id } });
    assert.equal((await settled()).status, 200);
    assert.equal((await settled()).status, 200);
    assert.equal((await paid()).status, 200);
    assert.equal((await state()).payment.status, "refunded");
    assert.equal((await state()).status, "refunded");
    assert.ok((await profile()).verifiedAt, "Other active paid connection retains verification");
    for (const [event, expected] of [["checkout.session.expired", "expired"], ["checkout.session.async_payment_failed", "failed"]]) {
      const ref = `cs_fixture_${expected}`;
      const other = await db.connection.create({ data: {
        seekerId: seeker.id, employerId: employer.id, feeMinor: 3000, currency: "USD", pricingJson: "{}",
        payment: { create: { userId: seeker.id, provider: "stripe", method: "card", currency: "USD", amountMinor: 3000,
          providerRef: ref, idempotencyKey: randomUUID() } },
      } });
      assert.equal((await webhook(event, { id: ref })).status, 200);
      assert.equal((await webhook(event, { id: ref })).status, 200);
      assert.equal((await db.payment.findUniqueOrThrow({ where: { connectionId: other.id } })).status, expected);
      assert.equal((await db.connection.findUniqueOrThrow({ where: { id: other.id } })).status, `payment_${expected}`);
    }
    console.log("PASS signed Stripe checkout/refund and replay, retained badge, missing-provider readiness");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    http.closeAllConnections();
    await Promise.all([app.close(), db.$disconnect(), new Promise(r => http.close(r)), new Promise(r => smtp.close(r))]);
    process.exit(process.exitCode || 0);
  }
}
