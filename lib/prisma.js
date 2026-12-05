import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

const globalForPrisma = globalThis;

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return new PrismaClient();
  }

  // When connecting to Neon, use the serverless WebSocket adapter over port 443 (HTTPS)
  // to bypass residential ISP and firewall blocks on PostgreSQL TCP port 5432.
  if (connectionString.includes("neon.tech")) {
    class IPv4WebSocket extends ws {
      constructor(address, protocols, options) {
        if (typeof protocols === "object" && !Array.isArray(protocols)) {
          options = protocols;
          protocols = undefined;
        }
        super(address, protocols, { ...options, family: 4 });
      }
    }
    neonConfig.webSocketConstructor = IPv4WebSocket;

    const adapter = new PrismaNeon({ connectionString });
    return new PrismaClient({ adapter });
  }

  return new PrismaClient({
    datasourceUrl: connectionString,
  });
}

globalForPrisma.prisma ??= createPrismaClient();

export default globalForPrisma.prisma;
