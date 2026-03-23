import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getConnectionState } from "@/lib/whatsapp"

// Simple in-memory rate limiter: max 1 request per second
let lastRequestTime = 0

export async function GET() {
  const now = Date.now()
  if (now - lastRequestTime < 1000) {
    return NextResponse.json(
      { error: "Rate limited. Max 1 request per second." },
      { status: 429 }
    )
  }
  lastRequestTime = now

  // Database check
  let dbStatus: "ok" | "error" = "ok"
  let dbLatencyMs = 0
  try {
    const start = performance.now()
    await prisma.$queryRaw`SELECT 1`
    dbLatencyMs = Math.round(performance.now() - start)
  } catch {
    dbStatus = "error"
  }

  // WhatsApp check
  let waStatus: "connected" | "disconnected" | "connecting" = "disconnected"
  try {
    const state = getConnectionState()
    if (state === "open") {
      waStatus = "connected"
    } else if (state === "connecting") {
      waStatus = "connecting"
    } else {
      waStatus = "disconnected"
    }
  } catch {
    waStatus = "disconnected"
  }

  // Memory usage
  const mem = process.memoryUsage()
  const memory = {
    heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
    rssMB: Math.round(mem.rss / 1024 / 1024),
  }

  // Overall status
  let status: "healthy" | "degraded" | "unhealthy"
  if (dbStatus === "error") {
    status = "unhealthy"
  } else if (waStatus !== "connected") {
    status = "degraded"
  } else {
    status = "healthy"
  }

  return NextResponse.json({
    status,
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
    checks: {
      database: { status: dbStatus, latencyMs: dbLatencyMs },
      whatsapp: { status: waStatus },
      memory,
    },
  })
}
