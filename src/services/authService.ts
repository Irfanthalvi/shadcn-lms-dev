
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  deleteUser,
  signOut,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  type User,
  type UserCredential,
} from "firebase/auth";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

// ==========================================
// Primary Admin Constants
// ==========================================
export const PRIMARY_ADMIN_UID = "sN5Ua7O0vobaxH69qqlbYMcYiwf1";
export const PRIMARY_ADMIN_EMAIL = "irfanthalvi@gmail.com";

// ==========================================
// Types & Interfaces
// ==========================================
export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: "admin" | "student" | "teacher";
  isApproved: boolean;
  createdAt?: any;
  photoURL?: string;
  phone?: string;
  bio?: string;

  // Admission Details
  boardId?: string;
  boardName?: string;
  classId?: string;
  className?: string;
  groupId?: string;
  groupName?: string;
  medium?: string;
}

/**
 * Validates whether a given UserProfile is an authorized
 * and approved Administrator.
 */
export const checkAdminStatus = (
  profile: UserProfile | null | undefined
): boolean => {
  if (!profile) return false;
  return profile.role === "admin" && profile.isApproved === true;
};

/**
 * Fetch user profile from Firestore.
 */
export const getUserProfile = async (
  uid: string
): Promise<UserProfile | null> => {
  if (!uid) return null;

  try {
    const userRef = doc(db, "users", uid);
    const docSnap = await getDoc(userRef);
    const currentUser = auth.currentUser;

    const isPrimaryAdmin = uid === PRIMARY_ADMIN_UID;

    if (docSnap.exists()) {
      const data = docSnap.data();

      if (isPrimaryAdmin) {
        if (data.role !== "admin" || data.isApproved !== true) {
          try {
            await setDoc(
              userRef,
              {
                role: "admin",
                isApproved: true,
                email: data.email || currentUser?.email || PRIMARY_ADMIN_EMAIL,
                name: data.name || currentUser?.displayName || "IRFAN ALI",
              },
              { merge: true }
            );
          } catch (syncErr) {
            console.error(
              "[Auth Service] Failed to sync admin document to Firestore:",
              syncErr
            );
          }
        }

        const adminProfile: UserProfile = {
          ...data,
          uid: docSnap.id,
          name: String(
            data.name || currentUser?.displayName || "IRFAN ALI"
          ),
          email: String(
            data.email || currentUser?.email || PRIMARY_ADMIN_EMAIL
          ),
          role: "admin",
          isApproved: true,
          createdAt: data.createdAt || serverTimestamp(),
          photoURL: data.photoURL
            ? String(data.photoURL)
            : undefined,
        };

        return adminProfile;
      }

      const standardProfile: UserProfile = {
        ...data,
        uid: docSnap.id,
        name: String(data.name || currentUser?.displayName || ""),
        email: String(data.email || currentUser?.email || ""),
        role:
          (data.role as "admin" | "student" | "teacher") || "student",
        isApproved: Boolean(data.isApproved),
        createdAt: data.createdAt || serverTimestamp(),
        photoURL: data.photoURL
          ? String(data.photoURL)
          : undefined,
      };

      return standardProfile;
    }

    // Document does not exist yet in Firestore
    if (isPrimaryAdmin) {
      const adminData = {
        name: currentUser?.displayName || "IRFAN ALI",
        email: currentUser?.email || PRIMARY_ADMIN_EMAIL,
        role: "admin",
        isApproved: true,
        createdAt: serverTimestamp(),
      };

      await setDoc(userRef, adminData, { merge: true });

      const adminProfile: UserProfile = {
        uid,
        name: adminData.name,
        email: adminData.email,
        role: "admin",
        isApproved: true,
        createdAt: adminData.createdAt,
      };

      return adminProfile;
    }

    return null;
  } catch (error) {
    console.error(
      "Error fetching user profile from Firestore:",
      error
    );
    throw error;
  }
};

/**
 * Login using Firebase Authentication and fetch Firestore profile.
 */
export const loginWithEmail = async (
  email: string,
  password: string
): Promise<{
  user: User;
  profile: UserProfile | null;
  isAdmin: boolean;
}> => {
  const userCredential: UserCredential =
    await signInWithEmailAndPassword(
      auth,
      email.trim(),
      password
    );

  const user = userCredential.user;
  const profile = await getUserProfile(user.uid);
  const isAdmin = checkAdminStatus(profile);

  return { user, profile, isAdmin };
};

/**
 * Register a new student and save complete admission details.
 */
export const registerWithEmail = async (
  name: string,
  email: string,
  password: string,
  classId: string,
  className: string,
  boardId: string,
  boardName: string,
  groupId: string,
  groupName: string,
  medium: string
): Promise<{ user: User; profile: UserProfile }> => {
  // Validate required admission fields
  if (!boardId.trim()) {
    throw new Error("Please select a board before registering.");
  }

  if (!classId.trim()) {
    throw new Error("Please select a class before registering.");
  }

  if (!medium.trim()) {
    throw new Error("Please select a medium before registering.");
  }

  const userCredential: UserCredential =
    await createUserWithEmailAndPassword(
      auth,
      email.trim(),
      password
    );

  const user = userCredential.user;

  if (name.trim()) {
    try {
      await updateFirebaseProfile(user, {
        displayName: name.trim(),
      });
    } catch (e) {
      console.warn(
        "Failed to update auth display name:",
        e
      );
    }
  }

  const profileData = {
    name: name.trim(),
    email: user.email || email.trim(),

    role: "student" as const,
    isApproved: false,
    createdAt: serverTimestamp(),

    // Board Details
    boardId: boardId.trim(),
    boardName: boardName.trim(),

    // Class Details
    classId: classId.trim(),
    className: className.trim(),

    // Group Details
    groupId: groupId?.trim() || "",
    groupName: groupName?.trim() || "",

    // Medium Details
    medium: medium.trim(),
  };

  const userRef = doc(db, "users", user.uid);

  try {
    await setDoc(userRef, profileData);
  } catch (profileError) {
    console.error(
      "Failed to create the new student's Firestore profile:",
      profileError
    );

    try {
      await deleteUser(user);
    } catch (cleanupError) {
      console.error(
        "Failed to remove the Firebase Auth account after profile creation failed:",
        cleanupError
      );

      try {
        await signOut(auth);
      } catch (signOutError) {
        console.error(
          "Failed to sign out after registration rollback failed:",
          signOutError
        );
      }

      throw new Error(
        `Your sign-in account was created, but its student profile could not be saved and the incomplete account could not be removed. Please contact an administrator before trying again. ${getAuthErrorMessage(profileError)}`
      );
    }

    throw new Error(
      `Your student profile could not be saved, so the incomplete sign-in account was removed. ${getAuthErrorMessage(profileError)}`
    );
  }

  const profile: UserProfile = {
    uid: user.uid,
    name: profileData.name,
    email: profileData.email,
    role: "student",
    isApproved: false,
    createdAt: profileData.createdAt,

    boardId: profileData.boardId,
    boardName: profileData.boardName,

    classId: profileData.classId,
    className: profileData.className,

    groupId: profileData.groupId,
    groupName: profileData.groupName,

    medium: profileData.medium,
  };

  return { user, profile };
};

/**
 * Send password reset email.
 */
export const sendPasswordReset = async (
  email: string
): Promise<void> => {
  await sendPasswordResetEmail(auth, email.trim());
};

/**
 * Sign out current Firebase user.
 */
export const logoutUser = async (): Promise<void> => {
  await signOut(auth);
};

/**
 * Update user document fields in Firestore.
 */
export const updateUserProfileDoc = async (
  uid: string,
  data: Partial<UserProfile>
): Promise<void> => {
  const userRef = doc(db, "users", uid);

  await updateDoc(userRef, {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

/**
 * Friendly Firebase Authentication error messages.
 */
export const getAuthErrorMessage = (
  error: unknown
): string => {
  if (typeof error === "string") return error;

  if (!error || typeof error !== "object") {
    return "An unexpected authentication error occurred.";
  }

  const err = error as {
    code?: string;
    message?: string;
  };

  switch (err.code) {
    case "auth/api-key-not-valid":
    case "auth/invalid-api-key":
      return "Firebase API Key is invalid. Please make sure you have added your real Firebase API Key in .env.";

    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Please verify your credentials.";

    case "auth/email-already-in-use":
      return "An account with this email address already exists.";

    case "auth/invalid-email":
      return "Please enter a valid email address.";

    case "auth/weak-password":
      return "Password is too weak. Please use at least 6 characters.";

    case "auth/user-disabled":
      return "This account has been disabled. Please contact an administrator.";

    case "auth/too-many-requests":
      return "Too many failed attempts. Access to this account is temporarily disabled. Try again later.";

    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";

    case "auth/requires-recent-login":
      return "This operation requires recent authentication. Please sign in again.";

    case "permission-denied":
      return "Permission denied. You do not have access to this resource in Cloud Firestore.";

    default:
      return (
        err.message ||
        "Authentication failed. Please try again."
      );
  }
};
