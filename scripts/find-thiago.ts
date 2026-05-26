import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: "Thiago", mode: "insensitive" } },
        { email: { contains: "thiago", mode: "insensitive" } },
        { username: { contains: "thiago", mode: "insensitive" } },
        { name: { contains: "Guimaraes", mode: "insensitive" } },
        { name: { contains: "Guimarães", mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      createdAt: true,
      settings: { select: { whatsappPhone: true, whatsappVerified: true, whatsappOptIn: true } },
      _count: { select: { luMessages: true } },
    },
  });
  console.log("Usuarios encontrados:", users.length);
  console.log(JSON.stringify(users, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
