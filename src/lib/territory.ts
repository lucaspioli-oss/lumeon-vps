import { prisma } from "@/lib/db";
import {
  latLngToCell,
  cellToBoundary,
  cellToParent,
  gridDisk,
} from "h3-js";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const polyline = require("@mapbox/polyline") as {
  decode: (str: string) => [number, number][];
  encode: (coords: [number, number][]) => string;
};

const H3_RESOLUTION = 10; // ~100m cells
const H3_PARENT_RESOLUTION = 6; // ~22km for viewport queries
const CAPTURE_BATCH_SIZE = 200;

// ==================== TYPES ====================

export interface HexDisplayData {
  h3Index: string;
  ownerId: string;
  ownerName?: string;
  capturedAt: string;
  boundary: [number, number][]; // polygon points for rendering
  isCurrentUser: boolean;
  isFriend: boolean;
}

// ==================== POLYLINE / H3 CONVERSION ====================

/**
 * Decode a Google encoded polyline to an array of [lat, lng] coordinate pairs.
 */
export function decodePolyline(encoded: string): [number, number][] {
  return polyline.decode(encoded) as [number, number][];
}

/**
 * Convert an encoded polyline to a set of H3 cell indices at resolution 10.
 * For each decoded point, converts to an H3 cell, then expands with a 1-ring
 * buffer via gridDisk to cover the area around the path. Returns deduplicated cells.
 */
export function polylineToH3Cells(encodedPolyline: string): string[] {
  const points = decodePolyline(encodedPolyline);
  const cellSet = new Set<string>();

  for (const [lat, lng] of points) {
    const cell = latLngToCell(lat, lng, H3_RESOLUTION);
    // Add the cell itself plus 1-ring neighbors for area coverage
    const ring = gridDisk(cell, 1);
    for (const c of ring) {
      cellSet.add(c);
    }
  }

  return Array.from(cellSet);
}

// ==================== CAPTURE ====================

/**
 * Capture hexes for a user with competitive friend mechanics.
 *
 * Rules:
 * - Unowned hex -> capture it
 * - Owned by a friend -> steal it (latest timestamp wins)
 * - Owned by self or non-friend -> skip
 *
 * Processes cells in batches within transactions for atomicity.
 */
export async function captureHexes(
  userId: string,
  sessionId: string,
  h3Cells: string[],
  friendIds: string[]
): Promise<{ captured: number; stolen: number; totalOwned: number; victims: Record<string, number> }> {
  const friendIdSet = new Set(friendIds);
  let captured = 0;
  let stolen = 0;
  // Track how many hexes each friend lost so we can update their stats
  const friendLosses = new Map<string, number>();

  // Process in batches to avoid overwhelming the DB
  for (let i = 0; i < h3Cells.length; i += CAPTURE_BATCH_SIZE) {
    const batch = h3Cells.slice(i, i + CAPTURE_BATCH_SIZE);

    const result = await prisma.$transaction(async (tx) => {
      let batchCaptured = 0;
      let batchStolen = 0;
      const batchFriendLosses = new Map<string, number>();

      // Fetch all existing hexes in this batch at once
      const existing = await tx.hexTerritory.findMany({
        where: { h3Index: { in: batch } },
        select: { h3Index: true, ownerId: true },
      });

      const existingMap = new Map(
        existing.map((hex) => [hex.h3Index, hex.ownerId])
      );

      const toCreate: { h3Index: string; ownerId: string; sessionId: string }[] = [];
      const toSteal: string[] = [];

      for (const cell of batch) {
        const currentOwner = existingMap.get(cell);

        if (!currentOwner) {
          // Unowned hex -> capture
          toCreate.push({ h3Index: cell, ownerId: userId, sessionId });
          batchCaptured++;
        } else if (currentOwner === userId) {
          // Already owned by self -> skip
          continue;
        } else if (friendIdSet.has(currentOwner)) {
          // Owned by friend -> steal
          toSteal.push(cell);
          batchStolen++;
          batchFriendLosses.set(
            currentOwner,
            (batchFriendLosses.get(currentOwner) ?? 0) + 1
          );
        }
        // Owned by non-friend -> skip
      }

      // Bulk create new hexes
      if (toCreate.length > 0) {
        await tx.hexTerritory.createMany({
          data: toCreate,
          skipDuplicates: true,
        });
      }

      // Steal hexes from friends (update owner + timestamp)
      if (toSteal.length > 0) {
        await tx.hexTerritory.updateMany({
          where: { h3Index: { in: toSteal } },
          data: {
            ownerId: userId,
            sessionId,
            capturedAt: new Date(),
          },
        });
      }

      return { batchCaptured, batchStolen, batchFriendLosses };
    });

    captured += result.batchCaptured;
    stolen += result.batchStolen;

    // Accumulate friend losses across batches
    for (const [friendId, count] of result.batchFriendLosses) {
      friendLosses.set(friendId, (friendLosses.get(friendId) ?? 0) + count);
    }
  }

  // Update territory stats for the capturing user
  await prisma.territoryStats.upsert({
    where: { userId },
    create: {
      userId,
      totalHexes: captured + stolen,
      hexesStolen: stolen,
    },
    update: {
      totalHexes: { increment: captured + stolen },
      hexesStolen: { increment: stolen },
    },
  });

  // Update hexesLost and totalHexes for each friend who lost hexes
  if (friendLosses.size > 0) {
    await Promise.all(
      Array.from(friendLosses.entries()).map(([friendId, lostCount]) =>
        prisma.territoryStats.upsert({
          where: { userId: friendId },
          create: {
            userId: friendId,
            totalHexes: 0,
            hexesLost: lostCount,
          },
          update: {
            totalHexes: { decrement: lostCount },
            hexesLost: { increment: lostCount },
          },
        })
      )
    );
  }

  const totalOwned = await prisma.hexTerritory.count({
    where: { ownerId: userId },
  });

  // Convert Map to plain object for easier consumption
  const victimsObj: Record<string, number> = {};
  for (const [victimId, count] of friendLosses) {
    victimsObj[victimId] = count;
  }

  return { captured, stolen, totalOwned, victims: victimsObj };
}

// ==================== VIEWPORT QUERY ====================

/**
 * Get hexes visible in a map viewport for display.
 * Uses H3 parent cells at resolution 6 for efficient querying via prefix matching.
 *
 * Calculates an approximate bounding box from center + zoom level,
 * converts the corners to H3 parent cells, and queries all HexTerritory
 * records whose h3Index starts with those parent prefixes.
 */
export async function getHexesInViewport(
  centerLat: number,
  centerLng: number,
  zoomLevel: number,
  userId: string,
  friendIds: string[]
): Promise<HexDisplayData[]> {
  // Calculate approximate viewport size based on zoom level
  // At zoom 15, viewport is ~1km. Each zoom level doubles/halves the area.
  const baseKmAtZoom15 = 1;
  const viewportKm = baseKmAtZoom15 * Math.pow(2, 15 - zoomLevel);

  // Convert km to approximate degrees (1 degree latitude ~ 111km)
  const latDelta = viewportKm / 111;
  const lngDelta = viewportKm / (111 * Math.cos((centerLat * Math.PI) / 180));

  // Get corner coordinates of the bounding box
  const corners: [number, number][] = [
    [centerLat + latDelta, centerLng + lngDelta], // NE
    [centerLat + latDelta, centerLng - lngDelta], // NW
    [centerLat - latDelta, centerLng + lngDelta], // SE
    [centerLat - latDelta, centerLng - lngDelta], // SW
    [centerLat, centerLng], // Center
  ];

  // Convert each corner to an H3 parent cell at resolution 6
  const parentCells = new Set<string>();
  for (const [lat, lng] of corners) {
    const cell = latLngToCell(lat, lng, H3_RESOLUTION);
    const parent = cellToParent(cell, H3_PARENT_RESOLUTION);
    parentCells.add(parent);

    // Also add neighboring parent cells to cover edges
    const parentNeighbors = gridDisk(parent, 1);
    for (const n of parentNeighbors) {
      parentCells.add(n);
    }
  }

  // Query HexTerritory where h3Index starts with any parent prefix
  const parentPrefixes = Array.from(parentCells);

  // Build OR conditions for prefix matching
  const hexes = await prisma.hexTerritory.findMany({
    where: {
      OR: parentPrefixes.map((prefix) => ({
        h3Index: { startsWith: prefix.slice(0, 10) },
      })),
    },
    include: {
      owner: {
        select: { id: true, name: true },
      },
    },
  });

  const friendIdSet = new Set(friendIds);

  return hexes.map((hex) => ({
    h3Index: hex.h3Index,
    ownerId: hex.ownerId,
    ownerName: hex.owner.name ?? undefined,
    capturedAt: hex.capturedAt.toISOString(),
    boundary: cellToBoundary(hex.h3Index) as [number, number][],
    isCurrentUser: hex.ownerId === userId,
    isFriend: friendIdSet.has(hex.ownerId),
  }));
}

// ==================== USER STATS ====================

/**
 * Get total hex count for a user.
 */
export async function getUserHexCount(userId: string): Promise<number> {
  return prisma.hexTerritory.count({
    where: { ownerId: userId },
  });
}

// ==================== HEX BOUNDARY ====================

/**
 * Get hex boundary polygon for rendering on map.
 * Returns an array of [lat, lng] coordinate pairs forming the hexagon polygon.
 */
export function getHexBoundary(h3Index: string): [number, number][] {
  return cellToBoundary(h3Index) as [number, number][];
}
