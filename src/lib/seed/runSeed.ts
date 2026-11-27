import { seedDatabase } from "./seedDatabase";

async function main() {
  console.log("🌱 Initializing FinPilot AI Demo Scenario...");
  const result = await seedDatabase();
  console.log("✅ Result:", result.message);
  console.log("📊 Summary:", result.counts);
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seeding error:", err);
  process.exit(1);
});
