import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { requirePermission, verifiedUser, can } from "../middleware/access";
import { auditReq } from "../lib/audit";
import { isInsideZoo, metresOutsideZoo } from "../lib/zooBoundary";
import { FACILITY_STATUSES, FACILITY_TYPES } from "../lib/parkSeed";

/**
 * Facilities, managed in the admin dashboard and shown on the 3D map. Anyone can read them (the map
 * needs them); changes need the map permission and each one is written to the audit log with what it
 * was before and after. Table: facilities (migration 2026-11-12-01-facilities-park-areas).
 * The Park Areas feature (planting zones and trees) was removed on 2026-12-02; its tables
 * park_zones and zone_trees were left in the database, empty, and nothing reads them.
 */
const router = Router();
const mapWrite = requirePermission("map.write");

/**
 * Open maps poll GET /map/version and reload what changed, so facility edits bump it like
 * every other map edit (the maps also poll these lists every 30 seconds on their own).
 */
async function bumpMapVersion(): Promise<void> {
  await pool.query(`INSERT INTO map_layout_meta (id, version) VALUES (1, 1)
    ON CONFLICT (id) DO UPDATE SET version = map_layout_meta.version + 1, updated_at = now()`);
}
// Every successful write here (status < 400) bumps the map version
router.use(/^\/admin\/facilities/, (req, res, next) => {
  if (req.method !== "GET") res.on("finish", () => { if (res.statusCode < 400) bumpMapVersion().catch(() => {}); });
  next();
});

/** Staff also see unpublished facilities (to edit them); visitors only published ones. */
async function isStaff(req: Request): Promise<boolean> {
  if (!req.headers.authorization) return false;
  const user = await verifiedUser(req);
  return !!user && can(user, "dashboard.read");
}

type Body = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const optText = (v: unknown) => text(v) || null;
const isDuplicate = (err: unknown) => (err as { code?: string }).code === "23505";
const idParam = (req: Request) => { const id = Number(req.params["id"]); return Number.isInteger(id) && id > 0 ? id : null; };
const fail = (res: Response, status: number, error: string) => { res.status(status).json({ error }); };

/** A position must be a real latitude/longitude inside the zoo fence. */
function position(b: Body): { lat: number; lng: number } | string {
  const lat = Number(b["lat"]), lng = Number(b["lng"]);
  if (b["lat"] == null || b["lng"] == null || b["lat"] === "" || b["lng"] === "") return "Set the map position (click the map or type the coordinates)";
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return "The position isn't a valid latitude/longitude";
  if (!isInsideZoo(lat, lng)) return `That position is about ${Math.round(metresOutsideZoo(lat, lng))} m outside Manila Zoo. Place it inside the zoo grounds.`;
  return { lat, lng };
}

function photoUrl(v: unknown): string | null | false {
  const url = optText(v);
  if (!url) return null;
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" ? url : false; } catch { return false; }
}

// ─── Facilities ──────────────────────────────────────────────────────────────

type FacilityInput = { name: string; type: string; description: string | null; status: string; photo_url: string | null; lat: number; lng: number; is_active: boolean };

function facilityInput(b: Body): FacilityInput | string {
  const name = text(b["name"]);
  if (!name) return "Enter the facility's name";
  if (name.length > 120) return "The name is too long (120 characters at most)";
  const type = text(b["type"]);
  if (!(FACILITY_TYPES as readonly string[]).includes(type)) return `Type must be one of: ${FACILITY_TYPES.join(", ")}`;
  const status = text(b["status"]) || "open";
  if (!(FACILITY_STATUSES as readonly string[]).includes(status)) return "Status must be Open, Under Maintenance or Closed";
  const photo = photoUrl(b["photo_url"]);
  if (photo === false) return "The photo must be a web link (https://…)";
  const pos = position(b);
  if (typeof pos === "string") return pos;
  if (b["is_active"] !== undefined && typeof b["is_active"] !== "boolean") return "Published must be true or false";
  // Published unless the admin saves it as a draft
  return { name, type, description: optText(b["description"]), status, photo_url: photo, ...pos, is_active: b["is_active"] !== false };
}

router.get("/facilities", async (req, res): Promise<void> => {
  const staff = await isStaff(req);
  const { rows } = await pool.query(`SELECT * FROM facilities ${staff ? "" : "WHERE is_active"} ORDER BY name`);
  res.json(rows);
});

router.post("/admin/facilities", mapWrite, async (req, res): Promise<void> => {
  const f = facilityInput(req.body ?? {});
  if (typeof f === "string") return fail(res, 400, f);
  try {
    const { rows: [row] } = await pool.query(
      `INSERT INTO facilities (name, type, description, status, photo_url, lat, lng, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [f.name, f.type, f.description, f.status, f.photo_url, f.lat, f.lng, f.is_active]);
    await auditReq(req, res, { action: "facility.create", resource: "facilities", recordId: row.id, after: row });
    res.status(201).json(row);
  } catch (err) {
    if (isDuplicate(err)) return fail(res, 409, `A facility called "${f.name}" already exists. Use a different name.`);
    throw err;
  }
});

router.put("/admin/facilities/:id", mapWrite, async (req, res): Promise<void> => {
  const id = idParam(req);
  if (!id) return fail(res, 400, "Invalid facility");
  const f = facilityInput(req.body ?? {});
  if (typeof f === "string") return fail(res, 400, f);
  const { rows: [before] } = await pool.query("SELECT * FROM facilities WHERE id = $1", [id]);
  if (!before) return fail(res, 404, "Facility not found");
  try {
    const { rows: [row] } = await pool.query(
      // A form that doesn't send "is_active" (older pages) keeps the current setting
      `UPDATE facilities SET name=$1, type=$2, description=$3, status=$4, photo_url=$5, lat=$6, lng=$7, is_active=$9, updated_at=now() WHERE id=$8 RETURNING *`,
      [f.name, f.type, f.description, f.status, f.photo_url, f.lat, f.lng, id, req.body?.is_active === undefined ? before.is_active : f.is_active]);
    await auditReq(req, res, { action: "facility.update", resource: "facilities", recordId: id, before, after: row });
    res.json(row);
  } catch (err) {
    if (isDuplicate(err)) return fail(res, 409, `A facility called "${f.name}" already exists. Use a different name.`);
    throw err;
  }
});

router.delete("/admin/facilities/:id", mapWrite, async (req, res): Promise<void> => {
  const id = idParam(req);
  if (!id) return fail(res, 400, "Invalid facility");
  const { rows: [before] } = await pool.query("DELETE FROM facilities WHERE id = $1 RETURNING *", [id]);
  if (!before) return fail(res, 404, "Facility not found");
  await auditReq(req, res, { action: "facility.delete", resource: "facilities", recordId: id, before });
  res.sendStatus(204);
});

export default router;
