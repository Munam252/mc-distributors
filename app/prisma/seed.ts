// M&C Distributors — seed script
// Populates the database with realistic Pakistani pharma distribution demo data.
// Safe to re-run: uses upserts on stable IDs and deleteMany on transactional tables.
//
// Run with: npx prisma db seed
// Full wipe + reseed: npx prisma migrate reset --force

import {
  PrismaClient, UserRole, PartyType, PaymentMode, RecoveryMode,
  InvoiceStatus, LedgerRefType, OrderStatus, ExpiryEventType,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const hash = (pw: string) => bcrypt.hashSync(pw, 12);

// Withholding tax rate (236H) — kept in sync with src/lib/company.ts
const WHT_PCT = 0.5;

// Pad helper for sequential numbers
const pad4 = (n: number) => String(n).padStart(4, "0");

// Reference "today" — keeps seeded dates consistent during demo. CLAUDE.md says today is 2026-05-30.
const NOW = new Date("2026-05-30T10:00:00Z");
const day = (offsetDays: number, hour = 11, min = 0) => {
  const d = new Date(NOW);
  d.setUTCDate(d.getUTCDate() - offsetDays);
  d.setUTCHours(hour, min, 0, 0);
  return d;
};

async function main() {
  console.log("Seeding M&C Distributors database...");

  // ───────────────────────────────────────────
  // 1. Wipe transactional tables (keep master data flexible)
  // ───────────────────────────────────────────
  // Order matters: FKs cascade in this order.
  await prisma.ledgerEntry.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.salesReturnItem.deleteMany();
  await prisma.salesReturn.deleteMany();
  await prisma.expiryLog.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.counter.deleteMany();
  await prisma.product.deleteMany();
  await prisma.manufacturer.deleteMany();
  await prisma.party.deleteMany();
  // Users: keep accounts but re-upsert to refresh hashes.

  // ───────────────────────────────────────────
  // 2. Users
  // ───────────────────────────────────────────
  const userSeed = [
    { id: "u0000000-0000-0000-0000-00000000001a", name: "Owner Admin",  email: "admin@mcdistributors.com",  password: "admin123",  roles: [UserRole.ADMIN, UserRole.ACCOUNTANT], route: null as string | null, monthlyTarget: null as number | null },
    { id: "u0000000-0000-0000-0000-00000000002a", name: "Asad Khan",    email: "asad@mcdistributors.com",   password: "asad123",   roles: [UserRole.SALESMAN, UserRole.ACCOUNTANT], route: "Hazro City",  monthlyTarget: 600000 },
    { id: "u0000000-0000-0000-0000-00000000003a", name: "Bilal Ahmed",  email: "bilal@mcdistributors.com",  password: "bilal123",  roles: [UserRole.SALESMAN], route: "Attock Road", monthlyTarget: 500000 },
    { id: "u0000000-0000-0000-0000-00000000004a", name: "Faisal Iqbal", email: "faisal@mcdistributors.com", password: "faisal123", roles: [UserRole.ACCOUNTANT], route: null, monthlyTarget: null },
    { id: "u0000000-0000-0000-0000-00000000005a", name: "Imran Shah",   email: "imran@mcdistributors.com",  password: "imran123",  roles: [UserRole.WAREHOUSE], route: null, monthlyTarget: null },
    { id: "u0000000-0000-0000-0000-00000000006a", name: "Kamran Ali",   email: "kamran@mcdistributors.com", password: "kamran123", roles: [UserRole.SALESMAN], route: "Kamra",       monthlyTarget: 450000 },
  ] as const;

  for (const u of userSeed) {
    await prisma.user.upsert({
      where:  { email: u.email },
      update: { name: u.name, passwordHash: hash(u.password), roles: [...u.roles], route: u.route, monthlyTarget: u.monthlyTarget ?? null },
      create: { id: u.id, name: u.name, email: u.email, passwordHash: hash(u.password), roles: [...u.roles], route: u.route, monthlyTarget: u.monthlyTarget ?? null },
    });
  }

  // Re-fetch users to capture IDs (in case upsert hit "update" branch for an existing row with different id)
  const usersByEmail = Object.fromEntries(
    (await prisma.user.findMany({ select: { id: true, email: true } })).map((u) => [u.email, u.id]),
  );
  const U = {
    admin:  usersByEmail["admin@mcdistributors.com"]!,
    asad:   usersByEmail["asad@mcdistributors.com"]!,
    bilal:  usersByEmail["bilal@mcdistributors.com"]!,
    faisal: usersByEmail["faisal@mcdistributors.com"]!,
    imran:  usersByEmail["imran@mcdistributors.com"]!,
    kamran: usersByEmail["kamran@mcdistributors.com"]!,
  };

  // Singleton commission config
  await prisma.commissionConfig.upsert({
    where:  { id: 1 },
    update: {},
    create: { id: 1 },
  });

  // ───────────────────────────────────────────
  // 3. Manufacturers (real Pakistani pharma names)
  // ───────────────────────────────────────────
  const mfgSeed = [
    { id: "22222222-0000-0000-0000-000000000001", name: "GETZ PHARMA",         code: "42", phone: "021-111-555-000", email: "info@getzpharma.com",   ntn: "1111111-1", stn: "S-1111111", licenseNo: "DRP-GP-001", licenseExpiry: new Date("2029-06-30"), paymentTermsDays: 45, address: "Plot 29-30, Korangi Industrial Area, Karachi" },
    { id: "22222222-0000-0000-0000-000000000002", name: "GSK PAKISTAN",        code: "01", phone: "021-111-475-475", email: "pk.info@gsk.com",       ntn: "2222222-2", stn: "S-2222222", licenseNo: "DRP-GSK-002", licenseExpiry: new Date("2030-03-31"), paymentTermsDays: 30, address: "35-Dockyard Road, West Wharf, Karachi" },
    { id: "22222222-0000-0000-0000-000000000003", name: "HIGHNOON LABS",       code: "14", phone: "042-111-708-708", email: "info@highnoonlabs.com", ntn: "3333333-3", stn: "S-3333333", licenseNo: "DRP-HN-003", licenseExpiry: new Date("2028-12-31"), paymentTermsDays: 30, address: "17.5 KM Multan Road, Lahore" },
    { id: "22222222-0000-0000-0000-000000000004", name: "THE SEARLE COMPANY",  code: "25", phone: "021-111-732-753", email: "info@searlecompany.com",ntn: "4444444-4", stn: "S-4444444", licenseNo: "DRP-SE-004", licenseExpiry: new Date("2029-09-30"), paymentTermsDays: 45, address: "F/319, S.I.T.E., Karachi" },
    { id: "22222222-0000-0000-0000-000000000005", name: "MARTIN DOW",          code: "17", phone: "021-111-771-772", email: "info@martindow.com",    ntn: "5555555-5", stn: "S-5555555", licenseNo: "DRP-MD-005", licenseExpiry: new Date("2030-01-31"), paymentTermsDays: 30, address: "Plot No. 32, Sector 19, Korangi Industrial Area, Karachi" },
    { id: "22222222-0000-0000-0000-000000000006", name: "HILTON PHARMA",       code: "22", phone: "021-111-008-009", email: "info@hiltonpharma.com", ntn: "6666666-6", stn: "S-6666666", licenseNo: "DRP-HP-006", licenseExpiry: new Date("2029-07-31"), paymentTermsDays: 30, address: "Plot # 23, Sector 22, Korangi Industrial Area, Karachi" },
  ];
  for (const m of mfgSeed) {
    await prisma.manufacturer.create({ data: m });
  }

  // ───────────────────────────────────────────
  // 4. Products (realistic Pakistani pharma SKUs)
  // ───────────────────────────────────────────
  type ProdSeed = {
    id: string; name: string; unit: string; code: string; pack: string;
    tradePrice: number; manufacturerId: string; groupName: string; groupCode: string;
    retailPrice: number; wholesalePrice: number; reorderLevel: number;
  };
  const productSeed: ProdSeed[] = [
    // GSK
    { id: "p1111111-0000-0000-0000-000000000001", name: "Panadol 500mg",        unit: "tablet",  code: "001", pack: "10x10'S",  tradePrice: 230, manufacturerId: mfgSeed[1].id, groupName: "ANALGESIC",     groupCode: "010001", retailPrice: 2.5,  wholesalePrice: 2.30, reorderLevel: 2000 },
    { id: "p1111111-0000-0000-0000-000000000002", name: "Panadol Extra",        unit: "tablet",  code: "002", pack: "20x10'S",  tradePrice: 580, manufacturerId: mfgSeed[1].id, groupName: "ANALGESIC",     groupCode: "010001", retailPrice: 3.5,  wholesalePrice: 2.90, reorderLevel: 1000 },
    { id: "p1111111-0000-0000-0000-000000000003", name: "Calpol Syrup 60ml",    unit: "bottle",  code: "003", pack: "1'S",      tradePrice: 95,  manufacturerId: mfgSeed[1].id, groupName: "PEDIATRIC",     groupCode: "010002", retailPrice: 110,  wholesalePrice: 95,   reorderLevel: 200 },
    { id: "p1111111-0000-0000-0000-000000000004", name: "Augmentin 625mg",      unit: "tablet",  code: "004", pack: "2x7'S",    tradePrice: 720, manufacturerId: mfgSeed[1].id, groupName: "ANTIBIOTIC",    groupCode: "010003", retailPrice: 65,   wholesalePrice: 55,   reorderLevel: 400 },
    // Getz
    { id: "p1111111-0000-0000-0000-000000000005", name: "Risek 20mg",           unit: "capsule", code: "020", pack: "2x10'S",   tradePrice: 280, manufacturerId: mfgSeed[0].id, groupName: "GASTRO",        groupCode: "420001", retailPrice: 18,   wholesalePrice: 15,   reorderLevel: 500 },
    { id: "p1111111-0000-0000-0000-000000000006", name: "Velosef 500mg",        unit: "capsule", code: "021", pack: "1x12'S",   tradePrice: 420, manufacturerId: mfgSeed[0].id, groupName: "ANTIBIOTIC",    groupCode: "420002", retailPrice: 45,   wholesalePrice: 38,   reorderLevel: 300 },
    { id: "p1111111-0000-0000-0000-000000000007", name: "ORS Sachet",           unit: "sachet",  code: "022", pack: "25'S",     tradePrice: 145, manufacturerId: mfgSeed[0].id, groupName: "ORAL THERAPY",  groupCode: "420003", retailPrice: 8,    wholesalePrice: 7,    reorderLevel: 600 },
    { id: "p1111111-0000-0000-0000-000000000008", name: "Polyfax Ointment 15g", unit: "tube",    code: "023", pack: "1'S",      tradePrice: 165, manufacturerId: mfgSeed[0].id, groupName: "DERMA",         groupCode: "420004", retailPrice: 195,  wholesalePrice: 165,  reorderLevel: 150 },
    // Highnoon
    { id: "p1111111-0000-0000-0000-000000000009", name: "Concor 5mg",           unit: "tablet",  code: "030", pack: "2x14'S",   tradePrice: 380, manufacturerId: mfgSeed[2].id, groupName: "CARDIO",        groupCode: "140001", retailPrice: 22,   wholesalePrice: 19,   reorderLevel: 300 },
    { id: "p1111111-0000-0000-0000-000000000010", name: "Glucophage 850mg",     unit: "tablet",  code: "031", pack: "3x10'S",   tradePrice: 320, manufacturerId: mfgSeed[2].id, groupName: "DIABETES",      groupCode: "140002", retailPrice: 16,   wholesalePrice: 13,   reorderLevel: 800 },
    { id: "p1111111-0000-0000-0000-000000000011", name: "Calcium D3",           unit: "tablet",  code: "032", pack: "3x10'S",   tradePrice: 285, manufacturerId: mfgSeed[2].id, groupName: "SUPPLEMENT",    groupCode: "140003", retailPrice: 14,   wholesalePrice: 12,   reorderLevel: 400 },
    // Searle
    { id: "p1111111-0000-0000-0000-000000000012", name: "Brufen 400mg",         unit: "tablet",  code: "040", pack: "10x10'S",  tradePrice: 410, manufacturerId: mfgSeed[3].id, groupName: "ANALGESIC",     groupCode: "250001", retailPrice: 6,    wholesalePrice: 5,    reorderLevel: 1500 },
    { id: "p1111111-0000-0000-0000-000000000013", name: "Ponstan 500mg",        unit: "tablet",  code: "041", pack: "10x10'S",  tradePrice: 390, manufacturerId: mfgSeed[3].id, groupName: "ANALGESIC",     groupCode: "250001", retailPrice: 5,    wholesalePrice: 4.5,  reorderLevel: 1200 },
    { id: "p1111111-0000-0000-0000-000000000014", name: "Hydryllin Cough Syrup",unit: "bottle",  code: "042", pack: "120ML",    tradePrice: 110, manufacturerId: mfgSeed[3].id, groupName: "RESPIRATORY",   groupCode: "250002", retailPrice: 130,  wholesalePrice: 110,  reorderLevel: 200 },
    // Martin Dow
    { id: "p1111111-0000-0000-0000-000000000015", name: "Risperidone 2mg",      unit: "tablet",  code: "050", pack: "2x10'S",   tradePrice: 240, manufacturerId: mfgSeed[4].id, groupName: "NEURO",         groupCode: "170001", retailPrice: 14,   wholesalePrice: 12,   reorderLevel: 250 },
    { id: "p1111111-0000-0000-0000-000000000016", name: "Loprin 75mg",          unit: "tablet",  code: "051", pack: "3x10'S",   tradePrice: 195, manufacturerId: mfgSeed[4].id, groupName: "CARDIO",        groupCode: "170002", retailPrice: 9,    wholesalePrice: 7.5,  reorderLevel: 800 },
    // Hilton
    { id: "p1111111-0000-0000-0000-000000000017", name: "Surbex-Z",             unit: "tablet",  code: "060", pack: "3x10'S",   tradePrice: 340, manufacturerId: mfgSeed[5].id, groupName: "SUPPLEMENT",    groupCode: "220001", retailPrice: 18,   wholesalePrice: 15,   reorderLevel: 500 },
    { id: "p1111111-0000-0000-0000-000000000018", name: "Spiriva Inhaler",      unit: "inhaler", code: "061", pack: "1'S",      tradePrice: 1850,manufacturerId: mfgSeed[5].id, groupName: "RESPIRATORY",   groupCode: "220002", retailPrice: 2150, wholesalePrice: 1850, reorderLevel: 50 },
  ];
  for (const p of productSeed) {
    await prisma.product.create({ data: p });
  }

  // ───────────────────────────────────────────
  // 5. Batches
  // ───────────────────────────────────────────
  type BatchSeed = { id: string; productId: string; batchNo: string; expiryDate: Date; qtyInStock: number; costPrice: number };
  const batchSeed: BatchSeed[] = [];
  let batchN = 1;
  const makeBatch = (productId: string, batchNo: string, expiry: string, qty: number, cost: number) => {
    batchSeed.push({
      id: `b1111111-0000-0000-0000-${pad4(batchN).padStart(12, "0")}`,
      productId, batchNo, expiryDate: new Date(expiry), qtyInStock: qty, costPrice: cost,
    });
    batchN++;
  };
  // Healthy stock for most products + one near-expiry per a few
  makeBatch(productSeed[0].id,  "PND-2025-A", "2026-09-30", 3500, 1.80);     // Panadol 500 — healthy
  makeBatch(productSeed[0].id,  "PND-2026-B", "2027-12-31", 5000, 1.85);
  makeBatch(productSeed[1].id,  "PNX-2025-C", "2026-11-30", 3500, 2.40);     // Panadol Extra
  makeBatch(productSeed[2].id,  "CAL-2025-D", "2026-08-15", 280,  78);       // Calpol — NEAR EXPIRY
  makeBatch(productSeed[3].id,  "AUG-2025-E", "2027-02-28", 600,  45);       // Augmentin
  makeBatch(productSeed[4].id,  "RIS-2025-F", "2027-06-30", 2500, 12);       // Risek
  makeBatch(productSeed[5].id,  "VEL-2025-G", "2026-12-15", 1000, 32);       // Velosef
  makeBatch(productSeed[6].id,  "ORS-2025-H", "2027-12-31", 1500, 6);        // ORS
  makeBatch(productSeed[7].id,  "POL-2025-I", "2027-04-30", 220,  140);      // Polyfax
  makeBatch(productSeed[8].id,  "CON-2025-J", "2028-01-31", 1500, 16);       // Concor
  makeBatch(productSeed[9].id,  "GLU-2025-K", "2027-08-31", 3000, 11);       // Glucophage
  makeBatch(productSeed[10].id, "CAL-2025-L", "2027-03-31", 2000, 10);       // Calcium D3
  makeBatch(productSeed[11].id, "BRU-2025-M", "2026-07-31", 2200, 4.50);     // Brufen — NEAR EXPIRY
  makeBatch(productSeed[11].id, "BRU-2026-N", "2028-04-30", 4000, 4.60);
  makeBatch(productSeed[12].id, "PON-2025-O", "2027-09-30", 1800, 3.90);     // Ponstan
  makeBatch(productSeed[13].id, "HYD-2025-P", "2026-10-31", 300,  92);       // Hydryllin
  makeBatch(productSeed[14].id, "RPD-2025-Q", "2027-05-31", 380,  10);       // Risperidone
  makeBatch(productSeed[15].id, "LOP-2025-R", "2027-11-30", 2500, 6.50);     // Loprin
  makeBatch(productSeed[16].id, "SBZ-2025-S", "2027-12-31", 2000, 13);       // Surbex-Z
  makeBatch(productSeed[17].id, "SPI-2025-T", "2026-08-31", 80,   1680);     // Spiriva — NEAR EXPIRY

  for (const b of batchSeed) {
    await prisma.batch.create({ data: { ...b, createdAt: day(45) } });
  }

  // ───────────────────────────────────────────
  // 6. Parties (Pakistani pharmacies + wholesalers)
  // ───────────────────────────────────────────
  type PartySeed = {
    id: string; name: string; phone: string | null; address: string; type: PartyType;
    route: string; region: string; licenseNo: string | null; ntn: string | null; nic: string | null;
    filer: boolean; licenseExpiry: Date | null; creditLimit: number; openingBalance: number;
  };
  const partySeed: PartySeed[] = [
    { id: "p2222222-0000-0000-0000-000000000001", name: "Walk-in Counter",          phone: null,           address: "Shop",                          type: PartyType.RETAIL,    route: "Counter",     region: "Counter",     licenseNo: null,   ntn: null,         nic: null,                  filer: false, licenseExpiry: null,                    creditLimit: 0,      openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000002", name: "Al-Shifa Medical",         phone: "03001234567",  address: "Main Bazaar, Hazro",            type: PartyType.WHOLESALE, route: "Hazro City",  region: "HAZRO",       licenseNo: "12",   ntn: "1234567-8",  nic: "37405-1234567-1",     filer: true,  licenseExpiry: new Date("2029-06-01"),  creditLimit: 150000, openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000003", name: "City Pharmacy",            phone: "03219876543",  address: "G.T. Road, Attock",             type: PartyType.WHOLESALE, route: "Attock Road", region: "ATTOCK",      licenseNo: "07",   ntn: "2345678-9",  nic: "37405-7654321-3",     filer: true,  licenseExpiry: new Date("2028-09-15"),  creditLimit: 200000, openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000004", name: "Kamra Medical Store",      phone: "03331122334",  address: "Kamra Bazaar",                  type: PartyType.WHOLESALE, route: "Kamra",       region: "KAMRA",       licenseNo: "23",   ntn: "3456789-0",  nic: "37405-9988776-5",     filer: false, licenseExpiry: new Date("2027-12-31"),  creditLimit: 100000, openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000005", name: "Lawrencepur Chemist",      phone: "03445566778",  address: "Lawrencepur Town",              type: PartyType.WHOLESALE, route: "Lawrencepur", region: "LAWRENCEPUR", licenseNo: "31",   ntn: "4567890-1",  nic: "37405-3344556-7",     filer: true,  licenseExpiry: new Date("2030-03-20"),  creditLimit: 80000,  openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000006", name: "Hassan Pharmacy",          phone: "03001112233",  address: "Liaqat Road, Hazro",            type: PartyType.WHOLESALE, route: "Hazro City",  region: "HAZRO",       licenseNo: "15",   ntn: "5678901-2",  nic: "37405-1122334-9",     filer: true,  licenseExpiry: new Date("2029-04-30"),  creditLimit: 120000, openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000007", name: "Ali Medical Centre",       phone: "03217788990",  address: "Pindi Road, Attock",            type: PartyType.WHOLESALE, route: "Attock Road", region: "ATTOCK",      licenseNo: "09",   ntn: "6789012-3",  nic: "37405-5566778-1",     filer: true,  licenseExpiry: new Date("2028-06-30"),  creditLimit: 175000, openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000008", name: "Faiz Chemist",             phone: "03334455667",  address: "Old Sabzi Mandi, Kamra",        type: PartyType.WHOLESALE, route: "Kamra",       region: "KAMRA",       licenseNo: "27",   ntn: "7890123-4",  nic: "37405-2233445-3",     filer: false, licenseExpiry: new Date("2027-10-31"),  creditLimit: 60000,  openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-000000000009", name: "Noor Medicos",             phone: "03338899001",  address: "Bypass Road, Lawrencepur",      type: PartyType.WHOLESALE, route: "Lawrencepur", region: "LAWRENCEPUR", licenseNo: "33",   ntn: "8901234-5",  nic: "37405-6677889-5",     filer: true,  licenseExpiry: new Date("2029-12-31"),  creditLimit: 90000,  openingBalance: 0 },
    { id: "p2222222-0000-0000-0000-00000000000a", name: "Counter Walk-in (Senior)", phone: null,           address: "Shop",                          type: PartyType.RETAIL,    route: "Counter",     region: "Counter",     licenseNo: null,   ntn: null,         nic: null,                  filer: false, licenseExpiry: null,                    creditLimit: 0,      openingBalance: 0 },
  ];
  for (const p of partySeed) {
    await prisma.party.create({ data: { ...p, balance: p.openingBalance } });
  }

  // Convenient look-ups
  const P = {
    counter:     partySeed[0].id,
    alShifa:     partySeed[1].id,
    city:        partySeed[2].id,
    kamra:       partySeed[3].id,
    lawrencepur: partySeed[4].id,
    hassan:      partySeed[5].id,
    ali:         partySeed[6].id,
    faiz:        partySeed[7].id,
    noor:        partySeed[8].id,
    counter2:    partySeed[9].id,
  };

  // ───────────────────────────────────────────
  // 7. Invoices — realistic spread across the last ~30 days
  // ───────────────────────────────────────────
  //
  // Conventions:
  //  - WHOLESALE / CREDIT  → creates ledger entry + bumps balance, has dueDate +30
  //  - RETAIL  / CASH      → settles immediately, no ledger
  //  - Withholding tax 0.5% on credit + wholesale; not on cash retail
  //  - FIFO batch consumption via the helper below
  // ───────────────────────────────────────────

  // Track remaining stock per batch so seed doesn't oversell
  const stockByBatch = new Map<string, number>(batchSeed.map((b) => [b.id, b.qtyInStock]));
  // Find oldest non-expired batch with enough stock for a given product
  function pickBatch(productId: string, qty: number, on: Date): string {
    const candidates = batchSeed
      .filter((b) => b.productId === productId && b.expiryDate > on && (stockByBatch.get(b.id) ?? 0) >= qty)
      .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime());
    if (!candidates[0]) throw new Error(`No batch with ${qty} stock for product ${productId} on ${on.toISOString()}`);
    return candidates[0].id;
  }

  type LineInput = { productId: string; qty: number; rate: number };
  type InvoiceInput = {
    partyId: string; salesmanId: string | null; createdById: string;
    paymentMode: PaymentMode; date: Date; discount?: number;
    lines: LineInput[]; status?: InvoiceStatus;
  };

  let invSeq = 1;
  const year = NOW.getUTCFullYear();
  await prisma.counter.upsert({
    where: { key: `invoice-${year}` }, create: { key: `invoice-${year}`, value: 0 }, update: { value: 0 },
  });

  const createdInvoices: { id: string; invoiceNo: string; partyId: string; total: number; date: Date; mode: PaymentMode }[] = [];
  // Track running ledger balance per party so entries are chronologically consistent
  const runningBalance = new Map<string, number>();
  for (const p of partySeed) runningBalance.set(p.id, Number(p.openingBalance));

  async function createInvoice(input: InvoiceInput) {
    const party = partySeed.find((p) => p.id === input.partyId)!;
    const type = party.type;
    const lines = input.lines.map((l) => {
      const batchId = pickBatch(l.productId, l.qty, input.date);
      const batch   = batchSeed.find((b) => b.id === batchId)!;
      stockByBatch.set(batchId, (stockByBatch.get(batchId) ?? 0) - l.qty);
      return { ...l, batchId, costPrice: batch.costPrice, amount: l.qty * l.rate };
    });
    const subtotal  = lines.reduce((s, l) => s + l.amount, 0);
    const discount  = input.discount ?? 0;
    const afterDisc = Math.max(0, subtotal - discount);
    // Tax only on credit/wholesale; cash retail = no WHT
    const taxAmount = input.paymentMode === PaymentMode.CREDIT
      ? Math.round(afterDisc * (WHT_PCT / 100) * 100) / 100
      : 0;
    const total = afterDisc + taxAmount;

    invSeq++;
    const invoiceNo = `INV-${year}-${pad4(invSeq - 1)}`;
    const dueDate = input.paymentMode === PaymentMode.CREDIT
      ? new Date(input.date.getTime() + 30 * 86400_000)
      : input.date;

    const inv = await prisma.invoice.create({
      data: {
        invoiceNo,
        partyId:     party.id,
        salesmanId:  input.salesmanId,
        createdById: input.createdById,
        type,
        paymentMode: input.paymentMode,
        subtotal,
        discount,
        taxAmount,
        total,
        date:        input.date,
        dueDate,
        status:      input.status ?? InvoiceStatus.POSTED,
        items: {
          create: lines.map((l) => ({
            productId:  l.productId,
            batchId:    l.batchId,
            salesmanId: input.salesmanId,
            qty:        l.qty,
            rate:       l.rate,
            costPrice:  l.costPrice,
            amount:     l.amount,
          })),
        },
      },
    });

    // Decrement batch stock in DB to match our in-memory tracker
    for (const l of lines) {
      await prisma.batch.update({
        where: { id: l.batchId },
        data:  { qtyInStock: { decrement: l.qty } },
      });
    }

    // Ledger + party balance for credit
    if (input.paymentMode === PaymentMode.CREDIT) {
      const newBal = (runningBalance.get(party.id) ?? 0) + total;
      runningBalance.set(party.id, newBal);
      await prisma.ledgerEntry.create({
        data: {
          partyId: party.id,
          refType: LedgerRefType.INVOICE,
          refId:   inv.id,
          debit:   total,
          credit:  0,
          balance: newBal,
          date:    input.date,
          notes:   `Invoice ${invoiceNo}`,
        },
      });
      await prisma.party.update({ where: { id: party.id }, data: { balance: newBal } });
    }

    createdInvoices.push({ id: inv.id, invoiceNo, partyId: party.id, total, date: input.date, mode: input.paymentMode });
    return inv;
  }

  // ── Counter cash invoices (RETAIL) — small spread across days ──
  await createInvoice({
    partyId: P.counter, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.CASH, date: day(28, 11, 30),
    lines: [{ productId: productSeed[0].id, qty: 10, rate: 2.5 }, { productId: productSeed[6].id, qty: 5, rate: 8 }],
  });
  await createInvoice({
    partyId: P.counter, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.CASH, date: day(20, 14, 10),
    lines: [{ productId: productSeed[11].id, qty: 30, rate: 6 }, { productId: productSeed[12].id, qty: 20, rate: 5 }],
  });
  await createInvoice({
    partyId: P.counter2, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.CASH, date: day(15, 10, 20),
    lines: [{ productId: productSeed[2].id, qty: 2, rate: 110 }, { productId: productSeed[16].id, qty: 1, rate: 18 }],
  });
  await createInvoice({
    partyId: P.counter, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.CASH, date: day(8, 12, 0),
    lines: [{ productId: productSeed[0].id, qty: 20, rate: 2.5 }],
  });
  await createInvoice({
    partyId: P.counter, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.CASH, date: day(2, 15, 30),
    lines: [{ productId: productSeed[6].id, qty: 10, rate: 8 }, { productId: productSeed[10].id, qty: 5, rate: 14 }],
  });

  // ── Wholesale credit invoices ──
  // Quantities are bulk-wholesale scale (strips/bottles/packs by the hundreds–thousands)
  // so invoice totals land in realistic Rs 15k–80k range per visit.
  await createInvoice({
    partyId: P.alShifa, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(27, 11, 0),
    lines: [
      { productId: productSeed[0].id,  qty: 2000, rate: 2.30 },    // Panadol 500   → 4,600
      { productId: productSeed[4].id,  qty: 600,  rate: 15.00 },   // Risek         → 9,000
      { productId: productSeed[11].id, qty: 800,  rate: 5.00 },    // Brufen        → 4,000
      { productId: productSeed[7].id,  qty: 30,   rate: 165.00 },  // Polyfax       → 4,950
    ],                                                              // Subtotal ~22,550
  });
  await createInvoice({
    partyId: P.city, salesmanId: U.bilal, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(25, 13, 30),
    lines: [
      { productId: productSeed[3].id,  qty: 200,  rate: 55.00 },   // Augmentin     → 11,000
      { productId: productSeed[1].id,  qty: 1000, rate: 2.90 },    // Panadol Extra → 2,900
      { productId: productSeed[8].id,  qty: 300,  rate: 19.00 },   // Concor        → 5,700
      { productId: productSeed[10].id, qty: 400,  rate: 12.00 },   // Calcium D3    → 4,800
    ], discount: 500,                                                // Subtotal ~24,400 - 500
  });
  await createInvoice({
    partyId: P.kamra, salesmanId: U.kamran, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(22, 10, 45),
    lines: [
      { productId: productSeed[9].id,  qty: 800,  rate: 13.00 },   // Glucophage    → 10,400
      { productId: productSeed[6].id,  qty: 500,  rate: 7.00 },    // ORS           → 3,500
      { productId: productSeed[15].id, qty: 600,  rate: 7.50 },    // Loprin        → 4,500
    ],                                                              // Subtotal ~18,400
  });
  await createInvoice({
    partyId: P.lawrencepur, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(20, 9, 0),
    lines: [
      { productId: productSeed[15].id, qty: 500,  rate: 7.50 },    // Loprin        → 3,750
      { productId: productSeed[14].id, qty: 200,  rate: 12.00 },   // Risperidone   → 2,400
      { productId: productSeed[16].id, qty: 400,  rate: 15.00 },   // Surbex-Z      → 6,000
    ],                                                              // Subtotal ~12,150
  });
  await createInvoice({
    partyId: P.hassan, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(18, 14, 0),
    lines: [
      { productId: productSeed[0].id,  qty: 1500, rate: 2.30 },    // Panadol       → 3,450
      { productId: productSeed[16].id, qty: 500,  rate: 15.00 },   // Surbex-Z      → 7,500
      { productId: productSeed[7].id,  qty: 50,   rate: 165.00 },  // Polyfax       → 8,250
      { productId: productSeed[4].id,  qty: 400,  rate: 15.00 },   // Risek         → 6,000
    ],                                                              // Subtotal ~25,200
  });
  await createInvoice({
    partyId: P.ali, salesmanId: U.bilal, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(15, 11, 15),
    lines: [
      { productId: productSeed[5].id,  qty: 250,  rate: 38.00 },   // Velosef       → 9,500
      { productId: productSeed[17].id, qty: 20,   rate: 1850.00 }, // Spiriva       → 37,000
      { productId: productSeed[10].id, qty: 500,  rate: 12.00 },   // Calcium D3    → 6,000
    ],                                                              // Subtotal ~52,500
  });
  await createInvoice({
    partyId: P.faiz, salesmanId: U.kamran, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(12, 13, 0),
    lines: [
      { productId: productSeed[12].id, qty: 800,  rate: 4.50 },    // Ponstan       → 3,600
      { productId: productSeed[13].id, qty: 80,   rate: 110.00 },  // Hydryllin     → 8,800
      { productId: productSeed[1].id,  qty: 500,  rate: 2.90 },    // Panadol Extra → 1,450
    ],                                                              // Subtotal ~13,850
  });
  await createInvoice({
    partyId: P.noor, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(10, 10, 30),
    lines: [
      { productId: productSeed[0].id,  qty: 1800, rate: 2.30 },    // Panadol       → 4,140
      { productId: productSeed[4].id,  qty: 500,  rate: 15.00 },   // Risek         → 7,500
      { productId: productSeed[8].id,  qty: 200,  rate: 19.00 },   // Concor        → 3,800
    ],                                                              // Subtotal ~15,440
  });
  await createInvoice({
    partyId: P.alShifa, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(7, 11, 0),
    lines: [
      { productId: productSeed[8].id,  qty: 250,  rate: 19.00 },   // Concor        → 4,750
      { productId: productSeed[9].id,  qty: 700,  rate: 13.00 },   // Glucophage    → 9,100
      { productId: productSeed[11].id, qty: 600,  rate: 5.00 },    // Brufen        → 3,000
    ],                                                              // Subtotal ~16,850
  });
  await createInvoice({
    partyId: P.city, salesmanId: U.bilal, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(5, 12, 0),
    lines: [
      { productId: productSeed[3].id,  qty: 100,  rate: 55.00 },   // Augmentin     → 5,500
      { productId: productSeed[16].id, qty: 300,  rate: 15.00 },   // Surbex-Z      → 4,500
      { productId: productSeed[12].id, qty: 400,  rate: 4.50 },    // Ponstan       → 1,800
    ],                                                              // Subtotal ~11,800
  });
  await createInvoice({
    partyId: P.hassan, salesmanId: U.asad, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(3, 11, 30),
    lines: [
      { productId: productSeed[11].id, qty: 1000, rate: 5.00 },    // Brufen        → 5,000
      { productId: productSeed[1].id,  qty: 800,  rate: 2.90 },    // Panadol Extra → 2,320
      { productId: productSeed[5].id,  qty: 150,  rate: 38.00 },   // Velosef       → 5,700
    ],                                                              // Subtotal ~13,020
  });
  // Yesterday + today
  await createInvoice({
    partyId: P.ali, salesmanId: U.bilal, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(1, 14, 0),
    lines: [
      { productId: productSeed[5].id,  qty: 150,  rate: 38.00 },   // Velosef       → 5,700
      { productId: productSeed[10].id, qty: 400,  rate: 12.00 },   // Calcium D3    → 4,800
      { productId: productSeed[9].id,  qty: 600,  rate: 13.00 },   // Glucophage    → 7,800
    ],                                                              // Subtotal ~18,300
  });
  await createInvoice({
    partyId: P.kamra, salesmanId: U.kamran, createdById: U.faisal, paymentMode: PaymentMode.CREDIT, date: day(0, 9, 30),
    lines: [
      { productId: productSeed[6].id,  qty: 400,  rate: 7.00 },    // ORS           → 2,800
      { productId: productSeed[15].id, qty: 400,  rate: 7.50 },    // Loprin        → 3,000
      { productId: productSeed[0].id,  qty: 1000, rate: 2.30 },    // Panadol       → 2,300
    ],                                                              // Subtotal ~8,100
  });

  // ── One ONLINE retail-ish sale ──
  await createInvoice({
    partyId: P.counter2, salesmanId: null, createdById: U.admin, paymentMode: PaymentMode.ONLINE, date: day(4, 16, 0),
    lines: [{ productId: productSeed[17].id, qty: 2, rate: 2150 }],
  });

  // ───────────────────────────────────────────
  // 8. Payments (recovery)
  // ───────────────────────────────────────────
  type PaySeed = { partyId: string; amount: number; mode: RecoveryMode; chequeNo?: string; daysAgo: number; recordedById: string };
  const paySeed: PaySeed[] = [
    { partyId: P.alShifa,     amount: 20000, mode: RecoveryMode.CASH,   daysAgo: 24, recordedById: U.asad },
    { partyId: P.city,        amount: 18000, mode: RecoveryMode.ONLINE, daysAgo: 18, recordedById: U.bilal },
    { partyId: P.kamra,       amount: 15000, mode: RecoveryMode.CHEQUE, chequeNo: "MCB-114523", daysAgo: 14, recordedById: U.kamran },
    { partyId: P.lawrencepur, amount: 5000,  mode: RecoveryMode.CASH,   daysAgo: 12, recordedById: U.asad },
    { partyId: P.hassan,      amount: 25000, mode: RecoveryMode.ONLINE, daysAgo: 9,  recordedById: U.asad },
    { partyId: P.ali,         amount: 40000, mode: RecoveryMode.CHEQUE, chequeNo: "HBL-882011", daysAgo: 7, recordedById: U.bilal },
    { partyId: P.faiz,        amount: 8000,  mode: RecoveryMode.CASH,   daysAgo: 5,  recordedById: U.kamran },
    { partyId: P.noor,        amount: 10000, mode: RecoveryMode.ONLINE, daysAgo: 3,  recordedById: U.asad },
    // Today
    { partyId: P.alShifa,     amount: 15000, mode: RecoveryMode.CASH,   daysAgo: 0,  recordedById: U.asad },
    { partyId: P.city,        amount: 12000, mode: RecoveryMode.ONLINE, daysAgo: 0,  recordedById: U.bilal },
  ];
  for (const p of paySeed) {
    const date = day(p.daysAgo, 12, 0);
    const newBal = (runningBalance.get(p.partyId) ?? 0) - p.amount;
    runningBalance.set(p.partyId, newBal);
    const payment = await prisma.payment.create({
      data: {
        partyId:      p.partyId,
        recordedById: p.recordedById,
        amount:       p.amount,
        mode:         p.mode,
        chequeNo:     p.chequeNo ?? null,
        date,
      },
    });
    await prisma.ledgerEntry.create({
      data: {
        partyId: p.partyId,
        refType: LedgerRefType.PAYMENT,
        refId:   payment.id,
        debit:   0,
        credit:  p.amount,
        balance: newBal,
        date,
        notes:   p.mode === RecoveryMode.CHEQUE ? `Cheque ${p.chequeNo}` : `${p.mode} payment`,
      },
    });
    await prisma.party.update({ where: { id: p.partyId }, data: { balance: newBal } });
  }

  // ───────────────────────────────────────────
  // 9. Sales Returns (one against an older credit invoice)
  // ───────────────────────────────────────────
  const returnTargetInv = createdInvoices.find((i) => i.mode === PaymentMode.CREDIT && i.partyId === P.alShifa)!;
  const targetItems = await prisma.invoiceItem.findMany({
    where: { invoiceId: returnTargetInv.id },
    orderBy: { amount: "desc" },
    take: 1,
  });
  if (targetItems[0]) {
    const it = targetItems[0];
    const returnQty = Math.min(20, it.qty);
    const amount = returnQty * Number(it.rate);
    const retNo = `RET-${year}-0001`;
    await prisma.counter.upsert({
      where: { key: `return-${year}` }, create: { key: `return-${year}`, value: 1 }, update: { value: 1 },
    });
    const date = day(21, 15, 0);
    const ret = await prisma.salesReturn.create({
      data: {
        returnNo:    retNo,
        invoiceId:   returnTargetInv.id,
        partyId:     returnTargetInv.partyId,
        createdById: U.faisal,
        total:       amount,
        date,
        notes:       "Customer reported short expiry — partial return.",
        items: {
          create: [{
            productId: it.productId, batchId: it.batchId,
            qty: returnQty, rate: Number(it.rate),
            costPrice: Number(it.costPrice), amount,
          }],
        },
      },
    });
    // Add stock back to batch
    await prisma.batch.update({ where: { id: it.batchId }, data: { qtyInStock: { increment: returnQty } } });
    stockByBatch.set(it.batchId, (stockByBatch.get(it.batchId) ?? 0) + returnQty);
    // Credit the party
    const newBal = (runningBalance.get(returnTargetInv.partyId) ?? 0) - amount;
    runningBalance.set(returnTargetInv.partyId, newBal);
    await prisma.ledgerEntry.create({
      data: {
        partyId: returnTargetInv.partyId,
        refType: LedgerRefType.RETURN,
        refId:   ret.id,
        debit:   0,
        credit:  amount,
        balance: newBal,
        date,
        notes:   `Return ${retNo} against ${returnTargetInv.invoiceNo}`,
      },
    });
    await prisma.party.update({ where: { id: returnTargetInv.partyId }, data: { balance: newBal } });
  }

  // ───────────────────────────────────────────
  // 10. Expiry / damage events
  // ───────────────────────────────────────────
  const calpolBatch = batchSeed.find((b) => b.batchNo === "CAL-2025-D")!;
  const hydryllinBatch = batchSeed.find((b) => b.batchNo === "HYD-2025-P")!;
  const spiBatch = batchSeed.find((b) => b.batchNo === "SPI-2025-T")!;
  await prisma.expiryLog.createMany({
    data: [
      { batchId: calpolBatch.id,     recordedById: U.imran, type: ExpiryEventType.DAMAGED,             qty: 5,  value: 5  * calpolBatch.costPrice,    date: day(16) },
      { batchId: hydryllinBatch.id,  recordedById: U.imran, type: ExpiryEventType.RETURNED_TO_COMPANY, qty: 20, value: 20 * hydryllinBatch.costPrice, date: day(11), notes: "Returned to Searle for credit" },
      { batchId: spiBatch.id,        recordedById: U.imran, type: ExpiryEventType.LOSS,                qty: 1,  value: 1  * spiBatch.costPrice,       date: day(6), notes: "Expired in storage" },
    ],
  });
  // Decrement stock for damage/loss/return-to-company
  await prisma.batch.update({ where: { id: calpolBatch.id    }, data: { qtyInStock: { decrement: 5  } } });
  await prisma.batch.update({ where: { id: hydryllinBatch.id }, data: { qtyInStock: { decrement: 20 } } });
  await prisma.batch.update({ where: { id: spiBatch.id       }, data: { qtyInStock: { decrement: 1  } } });

  // ───────────────────────────────────────────
  // 11. Orders (salesman pipeline)
  // ───────────────────────────────────────────
  let ordSeq = 0;
  await prisma.counter.upsert({
    where: { key: `order-${year}` }, create: { key: `order-${year}`, value: 0 }, update: { value: 0 },
  });
  type OrderSeed = {
    partyId: string; salesmanId: string; status: OrderStatus; bookedDaysAgo: number;
    lines: { productId: string; qty: number; rate: number }[];
    notes?: string;
  };
  const orderSeed: OrderSeed[] = [
    { partyId: P.alShifa, salesmanId: U.asad,   status: OrderStatus.BOOKED,   bookedDaysAgo: 0,  lines: [{ productId: productSeed[0].id, qty: 200, rate: 2.30 }, { productId: productSeed[6].id, qty: 50, rate: 7.00 }], notes: "Owner asked for fast delivery." },
    { partyId: P.city,    salesmanId: U.bilal,  status: OrderStatus.BOOKED,   bookedDaysAgo: 1,  lines: [{ productId: productSeed[3].id, qty: 25, rate: 55.00 }] },
    { partyId: P.kamra,   salesmanId: U.kamran, status: OrderStatus.APPROVED, bookedDaysAgo: 2,  lines: [{ productId: productSeed[9].id, qty: 150, rate: 13.00 }, { productId: productSeed[8].id, qty: 60, rate: 19.00 }] },
    { partyId: P.hassan,  salesmanId: U.asad,   status: OrderStatus.DELIVERED, bookedDaysAgo: 12, lines: [{ productId: productSeed[15].id, qty: 200, rate: 7.50 }] },
  ];
  for (const o of orderSeed) {
    ordSeq++;
    const orderNo = `ORD-${year}-${pad4(ordSeq)}`;
    const bookedAt = day(o.bookedDaysAgo, 10, 30);
    await prisma.order.create({
      data: {
        orderNo,
        partyId:    o.partyId,
        salesmanId: o.salesmanId,
        status:     o.status,
        notes:      o.notes,
        bookedAt,
        approvedAt: o.status === OrderStatus.APPROVED || o.status === OrderStatus.DELIVERED
          ? new Date(bookedAt.getTime() + 2 * 3600_000) : null,
        approvedById: o.status === OrderStatus.APPROVED || o.status === OrderStatus.DELIVERED ? U.admin : null,
        items: {
          create: o.lines.map((l) => ({ productId: l.productId, qty: l.qty, rate: l.rate })),
        },
      },
    });
  }
  // Bump the order counter to match
  await prisma.counter.update({ where: { key: `order-${year}` }, data: { value: ordSeq } });

  // Bump the invoice counter so the next live invoice picks up after our seeded ones.
  // `invSeq` is post-incremented, so the last issued number = invSeq - 1.
  await prisma.counter.update({ where: { key: `invoice-${year}` }, data: { value: invSeq - 1 } });

  // ───────────────────────────────────────────
  // 12. Summary
  // ───────────────────────────────────────────
  const counts = {
    users:        await prisma.user.count(),
    parties:      await prisma.party.count(),
    manufacturers:await prisma.manufacturer.count(),
    products:     await prisma.product.count(),
    batches:      await prisma.batch.count(),
    invoices:     await prisma.invoice.count(),
    invoiceItems: await prisma.invoiceItem.count(),
    payments:     await prisma.payment.count(),
    returns:      await prisma.salesReturn.count(),
    expiryEvents: await prisma.expiryLog.count(),
    orders:       await prisma.order.count(),
    ledgerRows:   await prisma.ledgerEntry.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
