import { describe, expect, it } from "vitest";
import { hasPermission, PERMISSIONS, ROLE_PERMISSIONS, ROLES } from "./permissions";

describe("role permissions (PRD README §2)", () => {
  it("volunteers manage events and record incidents but cannot delete them", () => {
    expect(hasPermission("volunteer", "incident:write")).toBe(true);
    expect(hasPermission("volunteer", "incident:delete")).toBe(false);
    expect(hasPermission("volunteer", "user:invite")).toBe(false);
  });

  it("volunteers write event drafts; publishing needs an admin (PRD-0005 §2)", () => {
    expect(hasPermission("volunteer", "event:manage")).toBe(true);
    expect(hasPermission("volunteer", "event:publish")).toBe(false);
    expect(hasPermission("admin", "event:publish")).toBe(true);
  });

  it("admins can invite and disable volunteers but cannot appoint admins", () => {
    expect(hasPermission("admin", "user:invite")).toBe(true);
    expect(hasPermission("admin", "audit:read")).toBe(true);
    expect(hasPermission("admin", "admin:appoint")).toBe(false);
  });

  it("super admins have every permission", () => {
    expect([...ROLE_PERMISSIONS.super_admin].sort()).toEqual([...PERMISSIONS].sort());
  });

  it("each role includes the previous one", () => {
    for (const p of ROLE_PERMISSIONS.volunteer) expect(ROLE_PERMISSIONS.admin).toContain(p);
    for (const p of ROLE_PERMISSIONS.admin) expect(ROLE_PERMISSIONS.super_admin).toContain(p);
  });

  it("unknown roles have no permissions", () => {
    expect(hasPermission("owner", "dashboard:view")).toBe(false);
    expect(hasPermission(undefined, "dashboard:view")).toBe(false);
    expect(ROLES).not.toContain("owner");
  });
});
