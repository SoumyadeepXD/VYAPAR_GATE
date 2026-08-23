import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { prisma } from "./client.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function seedDatabase() {
  console.log("Seeding database...");

  const catalogPath = path.join(__dirname, "../data/catalog.json");
  const catalogData = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));

  for (const item of catalogData) {
    await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        description: item.description,
        pricePaise: item.price_paise,
        currency: item.currency,
        stock: item.stock,
        maxQtyPerOrder: item.max_qty_per_order,
        policiesJson: JSON.stringify(item.policies),
      },
      create: {
        sku: item.sku,
        name: item.name,
        description: item.description,
        pricePaise: item.price_paise,
        currency: item.currency,
        stock: item.stock,
        maxQtyPerOrder: item.max_qty_per_order,
        policiesJson: JSON.stringify(item.policies),
      },
    });
  }

  await prisma.demoState.upsert({
    where: { id: "default" },
    update: { failureMode: false },
    create: { id: "default", failureMode: false },
  });

  console.log(`Successfully seeded ${catalogData.length} products and default DemoState.`);
}

if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  seedDatabase()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error(e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
