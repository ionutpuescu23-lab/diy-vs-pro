// src/app/api/admin/grant/route.js
// Sets/clears the is_admin flag on a device_access row. There's no login
// system in this app, so this is the only way to grant admin. Authorization
// checks the DB-stored admin password first (self-service changeable from
// the admin panel once logged in — see setAdminPassword), falling back to
// the ADMIN_SECRET env var only as a bootstrap/recovery credential for the
// very first login before any DB password has been set.
import { setAdminFlag, verifyAdminPassword } from "@/lib/access";

export async function POST(request) {
  const providedSecret = request.headers.get("x-admin-secret");
  const valid = await verifyAdminPassword(providedSecret);
  if (!valid) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { deviceId, isAdmin = true } = await request.json();
  if (!deviceId) {
    return Response.json({ error: "Missing deviceId" }, { status: 400 });
  }

  const result = await setAdminFlag(deviceId, !!isAdmin);
  if (!result.ok) {
    return Response.json({ error: "Admin storage isn't configured yet" }, { status: 500 });
  }
  return Response.json(result.state);
}
