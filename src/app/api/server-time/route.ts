import { NextResponse } from "next/server";
import { getServerDate } from "@/lib/server-date";

// Endpoint público - retorna data/hora do servidor
// Usado pelo cliente para exibir a data correta independente do relógio do dispositivo
export async function GET() {
  return NextResponse.json({
    date: getServerDate(),
    timestamp: Date.now(),
  });
}
