import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes, scryptSync } from "node:crypto";

const prisma = new PrismaClient();

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo seed is disabled in production because it deletes existing database records.");
  }
  await prisma.analyticsEvent.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.savedJob.deleteMany();
  await prisma.application.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.connection.deleteMany();
  await prisma.job.deleteMany();
  await prisma.walletLedger.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.kycDocument.deleteMany();
  await prisma.seekerProfile.deleteMany();
  await prisma.employerProfile.deleteMany();
  await prisma.otpChallenge.deleteMany();
  await prisma.session.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.review.deleteMany();
  await prisma.featureFlag.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = hashPassword("NexusDemo!2026");

  const admin = await prisma.user.create({
    data: {
      email: "admin@raccoon.local",
      name: "Raccoon Admin",
      role: "admin",
      passwordHash,
      emailVerified: true,
      kycStatus: "verified",
      attributes: JSON.stringify({ permissions: ["*"] }),
      wallet: { create: { balance: 0, currency: "USD" } },
    },
  });

  const employer = await prisma.user.create({
    data: {
      email: "employer@raccoon.local",
      name: "Amina Otieno",
      role: "employer",
      passwordHash,
      emailVerified: true,
      phone: "+254700000001",
      kycStatus: "verified",
      currency: "KES",
      locale: "en",
      wallet: { create: { balance: 50000, currency: "USD" } },
      employer: {
        create: {
          companyName: "Nairobi Cloudworks",
          website: "https://raccoon.example.com",
          size: "51-200",
          industry: "Software",
          about: "We build payroll and hiring infrastructure for East Africa.",
          country: "KE",
          documents: {
            create: { kind: "business_registration", filename: "certificate.pdf", status: "approved" },
          },
        },
      },
    },
  });

  const seeker = await prisma.user.create({
    data: {
      email: "seeker@raccoon.local",
      name: "Daniel Mwangi",
      role: "seeker",
      passwordHash,
      emailVerified: true,
      phone: "+254700000002",
      wallet: { create: { balance: 8000, currency: "USD" } },
      seeker: {
        create: {
          headline: "Full-stack engineer · TypeScript, Postgres, payments",
          bio: "I ship hiring and payments products. Previously built wallet and M-Pesa reconciliation services for high-growth teams.",
          skills: JSON.stringify(["TypeScript", "React", "Node.js", "PostgreSQL", "M-Pesa", "Stripe"]),
          experienceJson: JSON.stringify([
            { title: "Software Engineer", company: "Fintech KE", years: "2022-2026" },
          ]),
          educationJson: JSON.stringify([{ school: "University of Nairobi", degree: "BSc Computer Science" }]),
          resumeText: "TypeScript React Node PostgreSQL Redis Stripe Daraja M-Pesa wallets matching systems",
          availability: "2 weeks",
          salaryMin: 400000,
          salaryMax: 650000,
          salaryCurrency: "KES",
          locations: JSON.stringify(["Nairobi", "Remote"]),
          remotePreference: "hybrid",
          completeness: 88,
          verifiedAt: new Date(),
        },
      },
    },
  });

  const jobs = [
    {
      title: "Senior Full-Stack Engineer",
      location: "Nairobi, KE",
      remote: "hybrid",
      skills: ["TypeScript", "React", "PostgreSQL", "Redis"],
      salaryMin: 450000,
      salaryMax: 720000,
      currency: "KES",
      experienceLevel: "senior",
      descriptionMd: "Own Raccoon matching, wallets, and Daraja callbacks. Strong TypeScript and Postgres required.",
    },
    {
      title: "Payments Specialist",
      location: "Remote",
      remote: "remote",
      skills: ["M-Pesa", "Stripe", "Reconciliation", "SQL"],
      salaryMin: 300000,
      salaryMax: 480000,
      currency: "KES",
      experienceLevel: "mid",
      descriptionMd: "Operate card, Binance Pay, and M-Pesa rails. Webhooks, retries, and dispute ops.",
    },
    {
      title: "Product Designer",
      location: "Lagos, NG",
      remote: "hybrid",
      skills: ["Figma", "UX", "Design systems"],
      salaryMin: 2500,
      salaryMax: 4000,
      currency: "USD",
      experienceLevel: "mid",
      descriptionMd: "Design seeker and employer journeys, including the Direct Connect checkout.",
    },
    {
      title: "Talent Partner",
      location: "London, GB",
      remote: "onsite",
      skills: ["Sourcing", "ATS", "Interviewing"],
      salaryMin: 45000,
      salaryMax: 62000,
      currency: "GBP",
      experienceLevel: "junior",
      descriptionMd: "Run pipelines for engineering roles and partner with hiring managers.",
    },
  ];

  const createdJobs = [];
  for (const job of jobs) {
    createdJobs.push(
      await prisma.job.create({
        data: {
          employerId: employer.id,
          title: job.title,
          slug: job.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.random().toString(36).slice(2, 6),
          descriptionMd: job.descriptionMd,
          skills: JSON.stringify(job.skills),
          location: job.location,
          remote: job.remote,
          salaryMin: job.salaryMin,
          salaryMax: job.salaryMax,
          currency: job.currency,
          experienceLevel: job.experienceLevel,
          benefits: JSON.stringify(["Medical", "Learning stipend", "Flexible hours"]),
          views: 12 + Math.floor(Math.random() * 90),
          status: "open",
        },
      }),
    );
  }

  await prisma.application.create({
    data: {
      jobId: createdJobs[0].id,
      seekerId: seeker.id,
      stage: "shortlisted",
      coverLetter: "I have shipped Daraja STK Push and Stripe Billing in production.",
      rankScore: 91,
    },
  });

  const connection = await prisma.connection.create({
    data: {
      seekerId: seeker.id,
      employerId: employer.id,
      jobId: createdJobs[0].id,
      status: "active",
      feeMinor: 2500,
      currency: "USD",
      pricingJson: JSON.stringify({ totalMinor: 2500, currency: "USD" }),
      paidAt: new Date(),
    },
  });

  await prisma.payment.create({
    data: {
      userId: seeker.id,
      connectionId: connection.id,
      provider: "wallet",
      method: "wallet",
      status: "succeeded",
      amountMinor: 2500,
      currency: "USD",
      idempotencyKey: `seed_${connection.id}`,
      providerRef: `wallet_${connection.id}`,
    },
  });

  await prisma.featureFlag.createMany({
    data: [
      { key: "ai_screening", enabled: true },
      { key: "whatsapp_alerts", enabled: true },
      { key: "success_fee", enabled: false },
      { key: "anonymized_apply", enabled: true },
    ],
  });

  await prisma.analyticsEvent.createMany({
    data: [
      { userId: seeker.id, name: "job_view", properties: JSON.stringify({ jobId: createdJobs[0].id }) },
      { userId: seeker.id, name: "apply", properties: JSON.stringify({ jobId: createdJobs[0].id }) },
      { userId: employer.id, name: "job_post", properties: JSON.stringify({ jobId: createdJobs[0].id }) },
      { name: "signup", properties: JSON.stringify({ role: "seeker" }) },
    ],
  });

  await prisma.notification.create({
    data: {
      userId: seeker.id,
      channel: "in-app",
      title: "You're shortlisted",
      body: "Nairobi Cloudworks moved you to Shortlisted for Senior Full-Stack Engineer.",
    },
  });

  console.log("Seeded Raccoon. Demo password: NexusDemo!2026");
  console.log({ admin: admin.email, employer: employer.email, seeker: seeker.email, checksum: sha("raccoon") });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
