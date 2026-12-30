import { NextResponse } from "next/server";
import { loginSchema } from "@/lib/validation/auth";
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
  if (user.isSuperAdmin === true) {
    return "super_admin";
  }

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

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Supabase server configuration is incomplete. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
        },
        { status: 503 }
      );
    }

    if (!isFirebaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Firebase Firestore login is not configured yet. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY to environment variables.",
        },
        { status: 503 }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
      next?: string;
    };

    const parsed = loginSchema.safeParse({
      email: body.email ?? "",
      password: body.password ?? "",
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          message: "Please enter a valid work email and password.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const rawEmail = parsed.data.email.trim();
    const normalizedEmail = rawEmail.toLowerCase();
    const password = parsed.data.password;

    const db = getFirestoreDb();
    if (!db) {
      return NextResponse.json(
        { ok: false, message: "Unable to initialize Firestore client." },
        { status: 500 }
      );
    }

    let snapshot = await db
      .collection("users")
      .where("email", "==", normalizedEmail)
      .limit(1)
      .get();

    if (snapshot.empty && rawEmail !== normalizedEmail) {
      snapshot = await db
        .collection("users")
        .where("email", "==", rawEmail)
        .limit(1)
        .get();
    }

    if (snapshot.empty) {
      return NextResponse.json(
        { ok: false, message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const userDoc = snapshot.docs[0];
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
            "Please complete your offer onboarding in the HR portal before signing in.",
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

    const storedPasswordHash =
      firestoreUser.passwordHash ??
      firestoreUser.password ??
      firestoreUser.hashedPassword;

    if (!verifyScryptPassword(password, storedPasswordHash)) {
      return NextResponse.json(
        { ok: false, message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const supabaseAdmin = createAdminSupabaseClient();
    const supabaseSSR = await createServerSupabaseClient();
    if (!supabaseAdmin || !supabaseSSR) {
      return NextResponse.json(
        { ok: false, message: "Supabase authentication service unavailable." },
        { status: 500 }
      );
    }

    const fullName = String(
      firestoreUser.fullName ??
        firestoreUser.full_name ??
        firestoreUser.name ??
        normalizedEmail.split("@")[0] ??
        "Team Member"
    ).trim();

    const designation =
      firestoreUser.designation ??
      firestoreUser.jobTitle ??
      firestoreUser.position ??
      null;
    const phone = firestoreUser.phone ?? firestoreUser.mobile ?? null;

    // Look up existing profile by email first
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
        // Fallback: user may exist in auth.users without an active profile row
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

    // Sync profile metadata & ensure active status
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
          message: upsertError.message || "Unable to sync user profile.",
        },
        { status: 500 }
      );
    }

    // Issue verified Supabase SSR session cookies without altering Firestore password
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

    const redirectTo = getPostAuthRedirect(resolvedRole, body.next);
    return NextResponse.json({
      ok: true,
      redirectTo,
    });
  } catch (error) {
    console.error("[firestore-login] Unexpected error:", error);
    return NextResponse.json(
      {
        ok: false,
        message: "An unexpected error occurred while signing in.",
      },
      { status: 500 }
    );
  }
}
