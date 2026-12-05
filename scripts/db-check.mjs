// Direct runtime verification of the Review model against Neon.
import "dotenv/config";
import prisma from "../lib/prisma.js";

async function main() {
  console.log("DATABASE_URL host:", new URL(process.env.DATABASE_URL).host);

  const testVisitor1 = `test-visitor-1-${Date.now()}`;
  const testVisitor2 = `test-visitor-2-${Date.now()}`;

  // 1. Create
  const created = await prisma.review.create({
    data: {
      name: "Runtime Test",
      role: "QA",
      company: "ScriptCheck",
      message: "Automated runtime verification row.",
      rating: 4,
      visitorId: testVisitor1,
    },
  });
  console.log("CREATE ok — id:", created.id);

  // 2. List newest first
  const list = await prisma.review.findMany({ orderBy: { createdAt: "desc" }, take: 3 });
  console.log("LIST ok — newest count:", list.length, "first id:", list[0]?.id);

  // 3. Second create
  const second = await prisma.review.create({
    data: {
      name: "Runtime Test 2",
      message: "Second row.",
      rating: 5,
      visitorId: testVisitor2,
    },
  });
  console.log("SECOND CREATE ok — id:", second.id);

  // 4. Delete both
  await prisma.review.delete({ where: { id: created.id } });
  await prisma.review.delete({ where: { id: second.id } });
  console.log("DELETE ok — both removed");

  console.log("ALL DATABASE RUNTIME CHECKS PASSED ✔");
}

main()
  .catch((e) => {
    console.error("FAILED:", e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
