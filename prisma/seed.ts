import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import "dotenv/config";
import { PrismaClient, ServiceTypeCode, UserRole } from "@prisma/client";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

function requiredSeedValue(name: string) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is required for database seeding`);
  }

  return value;
}

function requiredSeedPassword(name: string) {
  const password = requiredSeedValue(name);

  if (password.length < 8) {
    throw new Error(`${name} must be at least 8 characters`);
  }

  return password;
}

const adapter = new PrismaPg(new Pool({ connectionString }));
const prisma = new PrismaClient({ adapter });

async function main() {
  const adminEmail = requiredSeedValue("SEED_ADMIN_EMAIL").toLowerCase();
  const staffEmail = requiredSeedValue("SEED_STAFF_EMAIL").toLowerCase();
  const adminPasswordHash = await hash(requiredSeedPassword("SEED_ADMIN_PASSWORD"), 12);
  const staffPasswordHash = await hash(requiredSeedPassword("SEED_STAFF_PASSWORD"), 12);

  const teller = await prisma.serviceType.upsert({
    where: { code: ServiceTypeCode.TELLER },
    update: { name: "Teller", isActive: true },
    create: { code: ServiceTypeCode.TELLER, name: "Teller", isActive: true },
  });

  const cs = await prisma.serviceType.upsert({
    where: { code: ServiceTypeCode.CS },
    update: { name: "Customer Service", isActive: true },
    create: { code: ServiceTypeCode.CS, name: "Customer Service", isActive: true },
  });

  const tellerCounter = await prisma.counter.upsert({
    where: { code: "T1" },
    update: { name: "Loket Teller 1", isOpen: true, serviceTypeId: teller.id },
    create: {
      code: "T1",
      name: "Loket Teller 1",
      isOpen: true,
      serviceTypeId: teller.id,
    },
  });

  await prisma.counter.upsert({
    where: { code: "C1" },
    update: { name: "Loket CS 1", isOpen: true, serviceTypeId: cs.id },
    create: {
      code: "C1",
      name: "Loket CS 1",
      isOpen: true,
      serviceTypeId: cs.id,
    },
  });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      fullName: "System Admin",
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash: adminPasswordHash,
      counterId: null,
    },
    create: {
      email: adminEmail,
      fullName: "System Admin",
      role: UserRole.ADMIN,
      isActive: true,
      passwordHash: adminPasswordHash,
    },
  });

  await prisma.user.upsert({
    where: { email: staffEmail },
    update: {
      fullName: "Petugas Teller",
      role: UserRole.STAFF,
      isActive: true,
      passwordHash: staffPasswordHash,
      counterId: tellerCounter.id,
    },
    create: {
      email: staffEmail,
      fullName: "Petugas Teller",
      role: UserRole.STAFF,
      isActive: true,
      passwordHash: staffPasswordHash,
      counterId: tellerCounter.id,
    },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
