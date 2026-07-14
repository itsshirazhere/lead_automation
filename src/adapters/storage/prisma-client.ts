import { PrismaClient } from "@prisma/client";

// Single shared client for the process — fine for a local single-user app (D8).
export const prisma = new PrismaClient();
