import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/auth";
import { isAccountVerified } from "@/lib/verification-policy";

export async function GET() {
  const user = await currentAccount();
  if (!user) return NextResponse.json({ account: null });
  const platformAdmin = user.role === "admin" && !user.department;
  const home = user.role === "admin"
    ? platformAdmin
      ? "/admin"
      : user.department
        ? `/admin/departments/${user.department}`
        : "/admin/departments"
    : user.role === "employer"
      ? "/employer"
      : "/seeker";
  const firstName = user.name.trim().split(/\s+/)[0] || "Account";
  return NextResponse.json({
    account: {
      firstName,
      role: user.role,
      department: user.department,
      home,
      platformAdmin,
      verified: isAccountVerified(user),
    },
  });
}
