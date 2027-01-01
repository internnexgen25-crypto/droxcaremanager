import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isFirebaseConfigured,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getFirestoreDb } from "@/lib/firebase/admin";
import { verifyScryptPassword } from "@/lib/firebase/password";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPostAuthRedirect } from "@/lib/auth/redirects";
import type { UserRole } from "@/types/database";

export const runtime = "nodejs";

const hybridLoginSchema = z.object({
  email: z.string().trim().min(2, "Enter your email or Firebase ID.").max(200),
  password: z.string().min(1, "Password is required.").max(200),
  next: z.string().optional(),
});

interface FirestoreUserRecord {
  email?: string;
  name?: string;
  fullName?: string;
  full_name?: string;
  role?: string;
  portalRole?: string;
  designation?: string;
  jobTitle?: string;
  position?: string;
  phone?: string;
  mobile?: string;
  password?: string;
  passwordHash?: string;
  hashedPassword?: string;
  isExEmployee?: boolean;
  offerSigned?: boolean;
  isActive?: boolean;
  disabled?: boolean;
  isSuperAdmin?: boolean;
}

function mapFirestoreRole(
  user: FirestoreUserRecord,
  existingPortalRole?: UserRole | null
): UserRole {
  if (user.isSuperAdmin === true) return "super_admin";

  const rawRole = String(user.portalRole ?? user.role ?? "")
    .trim()
    .toLowerCase();

  if (rawRole === "super_admin" || rawRole === "superadmin" || rawRole === "founder") {
    return "super_admin";
  }
  if (
    rawRole === "admin" ||
    rawRole === "hr" ||
    rawRole === "hr_admin" ||
    rawRole === "manager"
  ) {
    return existingPortalRole === "super_admin" ? "super_admin" : "admin";
  }
  if (rawRole === "team_lead" || rawRole === "lead") {
    return existingPortalRole === "super_admin" ? "super_admin" : "team_lead";
  }
  return "member";
}

async function findFirestoreUser(rawIdentifier: string) {
  const db = getFirestoreDb();
  if (!db) return null;

  const trimmed = rawIdentifier.trim();
  const normalized = trimmed.toLowerCase();

  const byLowerEmail = await db
    .collection("users")
    .where("email", "==", normalized)
    .limit(1)
    .get();
  if (!byLowerEmail.empty) return byLowerEmail.docs[0];

  if (trimmed !== normalized) {
    const byExactEmail = await db
      .collection("users")
      .where("email", "==", trimmed)
      .limit(1)
      .get();
    if (!byExactEmail.empty) return byExactEmail.docs[0];
  }

  // Allow connecting directly via Firebase document ID / UID / Employee ID
  if (!trimmed.includes("/")) {
    const byDocId = await db.collection("users").doc(trimmed).get();
    if (byDocId.exists) return byDocId;
  }

  const byEmployeeId = await db
    .collection("users")
    .where("employeeId", "==", trimmed)
    .limit(1)
    .get();
  if (!byEmployeeId.empty) return byEmployeeId.docs[0];

  const byUid = await db
    .collection("users")
    .where("uid", "==", trimmed)
    .limit(1)
    .get();
  if (!byUid.empty) return byUid.docs[0];

  return null;
}

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
      next?: string;
    };

    const parsed = hybridLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          message: "Please enter your email or Firebase ID and password.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const rawIdentifier = parsed.data.email.trim();
    const password = parsed.data.password;

    const supabaseSSR = await createServerSupabaseClient();
    if (!supabaseSSR) {
      return NextResponse.json(
        { ok: false, message: "Supabase authentication client unavailable." },
        { status: 500 }
      );
    }

    // 1. Try Firebase Firestore HR database if configured
    if (isFirebaseConfigured()) {
      const userDoc = await findFirestoreUser(rawIdentifier);
      if (userDoc) {
        const firestoreUser = userDoc.data() as FirestoreUserRecord;

        if (firestoreUser.isExEmployee === true) {
          return NextResponse.json(
            {
              ok: false,
              message:
                "Your account is marked as an ex-employee and cannot access the portal.",
            },
            { status: 403 }
          );
        }

        if (firestoreUser.offerSigned === false) {
          return NextResponse.json(
            {
              ok: false,
              message:
                "Please complete your offer letter onboarding before signing in.",
            },
            { status: 403 }
          );
        }

        if (firestoreUser.isActive === false || firestoreUser.disabled === true) {
          return NextResponse.json(
            {
              ok: false,
              message:
                "Your account has been disabled. Please contact your workspace administrator.",
            },
            { status: 403 }
          );
        }

        const storedHash =
          firestoreUser.passwordHash ??
          firestoreUser.password ??
          firestoreUser.hashedPassword;

        if (!verifyScryptPassword(password, storedHash)) {
          return NextResponse.json(
            { ok: false, message: "Invalid email/Firebase ID or password." },
            { status: 401 }
          );
        }

        if (!isServiceRoleConfigured()) {
          return NextResponse.json(
            {
              ok: false,
              message: "SUPABASE_SERVICE_ROLE_KEY is required to sync Firebase accounts.",
            },
            { status: 503 }
          );
        }

        const supabaseAdmin = createAdminSupabaseClient();
        if (!supabaseAdmin) {
          return NextResponse.json(
            { ok: false, message: "Admin service unavailable." },
            { status: 500 }
          );
        }

        const normalizedEmail = String(
          firestoreUser.email ||
            (rawIdentifier.includes("@")
              ? rawIdentifier
              : `${userDoc.id}@droxcare.local`)
        )
          .trim()
          .toLowerCase();

        const fullName = String(
          firestoreUser.fullName ??
            firestoreUser.full_name ??
            firestoreUser.name ??
            normalizedEmail.split("@")[0] ??
            "Employee"
        ).trim();

        const designation =
          firestoreUser.designation ??
          firestoreUser.jobTitle ??
          firestoreUser.position ??
          null;
        const phone = firestoreUser.phone ?? firestoreUser.mobile ?? null;

        const { data: existingProfile } = await supabaseAdmin
          .from("profiles")
          .select("id, role")
          .ilike("email", normalizedEmail)
          .maybeSingle();

        let supabaseUserId = existingProfile?.id ?? null;
        const resolvedRole = mapFirestoreRole(
          firestoreUser,
          (existingProfile?.role as UserRole | undefined) ?? null
        );

        if (!supabaseUserId) {
          const { data: created, error: createError } =
            await supabaseAdmin.auth.admin.createUser({
              email: normalizedEmail,
              email_confirm: true,
              user_metadata: {
                full_name: fullName,
                firestore_uid: userDoc.id,
              },
            });

          if (createError) {
            const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
              page: 1,
              perPage: 1000,
            });
            const matched = listData?.users?.find(
              (u) => (u.email ?? "").toLowerCase() === normalizedEmail
            );
            if (!matched) {
              return NextResponse.json(
                {
                  ok: false,
                  message:
                    createError.message || "Unable to provision workspace session.",
                },
                { status: 500 }
              );
            }
            supabaseUserId = matched.id;
          } else {
            supabaseUserId = created.user.id;
          }
        }

        const { error: upsertError } = await supabaseAdmin.from("profiles").upsert(
          {
            id: supabaseUserId,
            email: normalizedEmail,
            full_name: fullName,
            designation,
            phone,
            role: resolvedRole,
            is_active: true,
            deleted_at: null,
          },
          { onConflict: "id" }
        );

        if (upsertError) {
          return NextResponse.json(
            {
              ok: false,
              message: upsertError.message || "Unable to sync employee profile.",
            },
            { status: 500 }
          );
        }

        const { data: linkData, error: linkError } =
          await supabaseAdmin.auth.admin.generateLink({
            type: "magiclink",
            email: normalizedEmail,
          });

        const tokenHash = linkData?.properties?.hashed_token;
        if (linkError || !tokenHash) {
          return NextResponse.json(
            {
              ok: false,
              message:
                linkError?.message || "Unable to establish workspace session.",
            },
            { status: 500 }
          );
        }

        const { error: otpError } = await supabaseSSR.auth.verifyOtp({
          token_hash: tokenHash,
          type: "magiclink",
        });

        if (otpError) {
          return NextResponse.json(
            {
              ok: false,
              message: otpError.message || "Unable to verify workspace session.",
            },
            { status: 500 }
          );
        }

        return NextResponse.json({
          ok: true,
          redirectTo: getPostAuthRedirect(resolvedRole, body.next),
        });
      }
    }

    // 2. Fallback to Local Portal DB Authentication (Admin-created employee IDs)
    const loginEmail = rawIdentifier.toLowerCase();
    if (!loginEmail.includes("@")) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Firebase ID not found. Enter your portal email address or check your Firebase ID.",
        },
        { status: 401 }
      );
    }

    const { data: localAuth, error: localError } =
      await supabaseSSR.auth.signInWithPassword({
        email: loginEmail,
        password,
      });

    if (localError || !localAuth.user) {
      return NextResponse.json(
        { ok: false, message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const { data: localProfile } = await supabaseSSR
      .from("profiles")
      .select("role, is_active, deleted_at")
      .eq("id", localAuth.user.id)
      .maybeSingle();

    if (!localProfile || localProfile.deleted_at || !localProfile.is_active) {
      await supabaseSSR.auth.signOut();
      return NextResponse.json(
        {
          ok: false,
          message:
            "Your account is inactive or disabled. Please contact your workspace administrator.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ok: true,
      redirectTo: getPostAuthRedirect(localProfile.role as UserRole, body.next),
    });
  } catch (error) {
    console.error("[hybrid-login] Unexpected error:", error);
    return NextResponse.json(
      {
        ok: false,
        message: "An unexpected error occurred while signing in.",
      },
      { status: 500 }
    );
  }
}
