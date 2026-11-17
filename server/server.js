import "dotenv/config";
import express from "express";
import cors from "cors";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "./firebaseAdmin.js";
import {
    buildQuizAttemptResponse,
    buildAnswerReviewResponse,
    getStudyMaterialsForProfile,
} from "./securityHelpers.js";
import { createQuizOperations, QuizOperationError } from "./quizOperations.js";
import {
    isSupportedClass,
    sanitizeQuizForStudent,
} from "./quizPolicy.js";
import { studyMaterials } from "./studyMaterials.js";

const app = express();
const quizOperations = createQuizOperations(adminDb);

const PORT = process.env.PORT || 3001;

const allowedOrigins = (
    process.env.FRONTEND_ORIGIN || "http://localhost:5173"
)
    .split(",")
    .map((origin) => origin.trim());

app.use(
    cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            return callback(new Error("CORS not allowed."));
        },
    })
);

app.use(express.json());

app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "Student Portal API is running.",
    });
});

const authenticateRequest = async (req, res, next) => {
      const authorization = req.headers.authorization || "";
      if (!authorization.startsWith("Bearer ")) {
          return res.status(401).json({ error: "Authentication token is required." });
      }

      try {
          const decodedToken = await adminAuth.verifyIdToken(authorization.substring(7));
          const profileSnapshot = await adminDb.collection("users").doc(decodedToken.uid).get();
          if (!profileSnapshot.exists) {
              return res.status(403).json({ error: "User profile not found." });
          }

          const profile = profileSnapshot.data();
          if (profile?.isApproved !== true) {
              return res.status(403).json({ error: "Approved account access is required." });
          }

          req.authenticatedUser = {
              uid: decodedToken.uid,
              email: decodedToken.email || profile.email || "",
              profile,
          };
          return next();
      } catch (error) {
          if (
              error.code === "auth/id-token-expired" ||
              error.code === "auth/invalid-id-token" ||
              error.code === "auth/argument-error"
          ) {
              return res.status(401).json({ error: "Your login session is invalid or expired." });
          }
          return next(error);
      }
};

const requireApprovedAdmin = (req, res, next) => {
      if (req.authenticatedUser?.profile?.role !== "admin") {
          return res.status(403).json({ error: "Approved admin access is required." });
      }
      return next();
};

const requireApprovedStudent = (req, res, next) => {
      const profile = req.authenticatedUser?.profile;
      if (
          profile?.role !== "student" ||
          typeof profile.classId !== "string" ||
          profile.classId.length === 0
      ) {
          return res.status(403).json({ error: "Approved student access with a class assignment is required." });
      }
      return next();
};

app.get("/api/study-materials", authenticateRequest, async (req, res, next) => {
      try {
          const classesSnapshot = await adminDb.collection("classes").get();
          const classes = classesSnapshot.docs.map((classDoc) => ({
              id: classDoc.id,
              grade: classDoc.data().grade,
          }));
          const materials = getStudyMaterialsForProfile(
              studyMaterials,
              req.authenticatedUser.profile,
              classes
          );
          if (!materials) {
              return res.status(403).json({ error: "Approved student or Admin access is required." });
          }

          return res.json({ materials });
      } catch (error) {
          return next(error);
      }
});

app.post(
      "/api/admin/seed-initial-physics-quiz",
      authenticateRequest,
      requireApprovedAdmin,
      async (req, res, next) => {
          try {
              const { classId, subjectId, chapterId } = req.body || {};
              if (
                  typeof classId !== "string" ||
                  typeof subjectId !== "string" ||
                  typeof chapterId !== "string" ||
                  !classId ||
                  !subjectId ||
                  !chapterId
              ) {
                  return res.status(400).json({ error: "Class, subject, and chapter IDs are required." });
              }

              const [classSnapshot, subjectSnapshot, chapterSnapshot] = await Promise.all([
                  adminDb.collection("classes").doc(classId).get(),
                  adminDb.collection("subjects").doc(subjectId).get(),
                  adminDb.collection("chapters").doc(chapterId).get(),
              ]);
              if (
                  !classSnapshot.exists ||
                  !subjectSnapshot.exists ||
                  !chapterSnapshot.exists ||
                  String(classSnapshot.data().grade) !== "9" ||
                  subjectSnapshot.data().name !== "Physics" ||
                  subjectSnapshot.data().classId !== classId ||
                  chapterSnapshot.data().classId !== classId ||
                  chapterSnapshot.data().subjectId !== subjectId ||
                  Number(chapterSnapshot.data().chapterNumber) !== 1
              ) {
                  return res.status(400).json({ error: "The selected curriculum items cannot seed the sample quiz." });
              }

              const title = "Physics Ch 1: Physical Quantities Self-Assessment";
              const existing = await adminDb
                  .collection("quizzes")
                  .where("chapterId", "==", chapterId)
                  .get();
              const existingQuiz = existing.docs.find((quizDoc) => {
                  const quiz = quizDoc.data();
                  return quiz.classId === classId && quiz.title === title;
              });
              if (existingQuiz) {
                  return res.json({ id: existingQuiz.id, created: false });
              }

              const quizRef = await adminDb.collection("quizzes").add({
                  classId,
                  subjectId,
                  chapterId,
                  title,
                  timeLimitMinutes: 15,
                  totalMarks: 5,
                  passingScore: 60,
                  questions: [
                      {
                          id: "q1",
                          question: "Which of the following is a base SI quantity in the Sindh Board curriculum?",
                          options: ["Speed", "Electric Current", "Force", "Volume"],
                          correctAnswer: 1,
                          explanation: "Electric current is one of the seven fundamental SI base quantities (Unit: Ampere).",
                      },
                      {
                          id: "q2",
                          question: "The least count of a standard Vernier Calipers is typically:",
                          options: ["0.1 mm", "0.01 mm", "1 mm", "0.001 mm"],
                          correctAnswer: 0,
                          explanation: "Standard vernier calipers have a least count of 0.1 mm (or 0.01 cm).",
                      },
                      {
                          id: "q3",
                          question: "Which instrument is most suitable to measure the internal diameter of a test tube?",
                          options: ["Meter rule", "Vernier Calipers", "Screw Gauge", "Measuring Cylinder"],
                          correctAnswer: 1,
                          explanation: "The upper jaws of Vernier Calipers are designed to measure internal diameters.",
                      },
                      {
                          id: "q4",
                          question: "What is the SI unit of mass?",
                          options: ["Gram", "Kilogram", "Milligram", "Newton"],
                          correctAnswer: 1,
                          explanation: "The base SI unit of mass is the Kilogram (kg).",
                      },
                      {
                          id: "q5",
                          question: "How many significant figures are in 0.00450?",
                          options: ["2", "3", "5", "6"],
                          correctAnswer: 1,
                          explanation: "Leading zeros are not significant; trailing zeros after a decimal point are significant (4, 5, 0 = 3 sig figs).",
                      },
                  ],
                  createdAt: FieldValue.serverTimestamp(),
              });
              return res.status(201).json({ id: quizRef.id, created: true });
          } catch (error) {
              return next(error);
          }
      }
);

app.get(
      "/api/student/quizzes",
      authenticateRequest,
      requireApprovedStudent,
      async (req, res, next) => {
          try {
              const { uid, profile } = req.authenticatedUser;
              const classSnapshot = await adminDb
                  .collection("classes")
                  .doc(profile.classId)
                  .get();
              if (
                  !classSnapshot.exists ||
                  !isSupportedClass({ id: classSnapshot.id, ...classSnapshot.data() })
              ) {
                  return res.status(403).json({ error: "Your assigned class is unavailable." });
              }

              const [quizSnapshot, attemptSnapshot] = await Promise.all([
                  adminDb
                  .collection("quizzes")
                      .where("classId", "==", profile.classId)
                      .get(),
                  adminDb
                      .collection("quiz_attempts")
                      .where("userId", "==", uid)
                      .get(),
              ]);
              const submittedQuizIds = new Set(
                  attemptSnapshot.docs
                      .filter((attemptDoc) => attemptDoc.data().attemptType !== "deadline_zero")
                      .map((attemptDoc) => attemptDoc.data().quizId)
              );
              const quizzes = quizSnapshot.docs.map((quizDoc) => {
                  const quiz = quizDoc.data();
                  const safeQuiz = sanitizeQuizForStudent(
                      quiz,
                      quizDoc.id,
                      profile,
                      { id: classSnapshot.id, ...classSnapshot.data() }
                  );
                  return safeQuiz
                      ? { ...safeQuiz, hasSubmitted: submittedQuizIds.has(quizDoc.id) }
                      : null;
              }).filter(Boolean);
              return res.json({ quizzes });
          } catch (error) {
              return next(error);
          }
      }
);

app.post(
      "/api/student/quiz-attempts/start",
      authenticateRequest,
      requireApprovedStudent,
      async (req, res) => {
          try {
              const { quizId } = req.body || {};
              if (typeof quizId !== "string" || !quizId) {
                  return res.status(400).json({ error: "Quiz ID is required." });
              }

              const { uid } = req.authenticatedUser;
              const session = await quizOperations.startStudentQuiz({ uid, quizId });
              return res.json({ session });
          } catch (error) {
              if (error instanceof QuizOperationError) {
                  return res.status(error.status).json({ error: error.message });
              }
              console.error("Quiz attempt start failed:", error);
              return res.status(500).json({ error: "Unable to start quiz attempt." });
          }
      }
);

app.get(
      "/api/student/quiz-attempts/:quizId/answer-review",
      authenticateRequest,
      requireApprovedStudent,
      async (req, res) => {
          try {
              const { uid } = req.authenticatedUser;
              const result = await quizOperations.getStudentAnswerReview({
                  uid,
                  quizId: req.params.quizId,
              });
              return res.json(buildAnswerReviewResponse(result));
          } catch (error) {
              if (error instanceof QuizOperationError) {
                  return res.status(error.status).json({ error: error.message });
              }
              console.error("Quiz answer review failed:", error);
              return res.status(500).json({ error: "Unable to load quiz answer review." });
          }
      }
);

app.post(
      "/api/student/quiz-attempts",
      authenticateRequest,
      requireApprovedStudent,
      async (req, res) => {
          try {
              const { quizId, selectedAnswers } = req.body || {};
              if (
                  typeof quizId !== "string" ||
                  !quizId ||
                  !selectedAnswers ||
                  typeof selectedAnswers !== "object" ||
                  Array.isArray(selectedAnswers)
              ) {
                  return res.status(400).json({ error: "Quiz submission data is invalid." });
              }

              const { uid, email } = req.authenticatedUser;
              const result = await quizOperations.submitStudentAttempt({
                  uid,
                  email,
                  quizId,
                  selectedAnswers,
              });
              return res.status(201).json(buildQuizAttemptResponse(result));
          } catch (error) {
              if (error instanceof QuizOperationError) {
                  return res.status(error.status).json({ error: error.message });
              }
              console.error("Quiz attempt submission failed:", error);
              return res.status(500).json({ error: "Unable to submit quiz attempt." });
          }
      }
);

app.post("/api/admin/delete-student", async (req, res) => {
    try {
        const authorization = req.headers.authorization || "";

        if (!authorization.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "Authentication token is required.",
            });
        }

        const idToken = authorization.substring(7);

        const decodedToken = await adminAuth.verifyIdToken(idToken);

        const adminUid = decodedToken.uid;

        const adminDoc = await adminDb
            .collection("users")
            .doc(adminUid)
            .get();

        if (!adminDoc.exists) {
            return res.status(403).json({
                error: "Admin profile not found.",
            });
        }

        const adminData = adminDoc.data();

        if (adminData?.role !== "admin" || adminData?.isApproved !== true) {
            return res.status(403).json({
                error: "Approved admin access is required.",
            });
        }

        const { uid } = req.body;

        if (!uid || typeof uid !== "string") {
            return res.status(400).json({
                error: "Student UID is required.",
            });
        }

        if (uid === adminUid) {
            return res.status(400).json({
                error: "You cannot delete your own admin account.",
            });
        }

        const studentDoc = await adminDb
            .collection("users")
            .doc(uid)
            .get();

        if (studentDoc.exists && studentDoc.data()?.role === "admin") {
            return res.status(403).json({
                error: "Admin accounts cannot be deleted.",
            });
        }

        try {
            await adminAuth.deleteUser(uid);
        } catch (error) {
            if (error.code !== "auth/user-not-found") {
                throw error;
            }
        }

        await adminDb.collection("users").doc(uid).delete();

        return res.json({
            success: true,
            message: "Student Auth account and Firestore profile deleted.",
        });
    } catch (error) {
        console.error("Delete student error:", error);

        if (
            error.code === "auth/id-token-expired" ||
            error.code === "auth/invalid-id-token" ||
            error.code === "auth/argument-error"
        ) {
            return res.status(401).json({
                error: "Your login session is invalid or expired.",
            });
        }

        return res.status(500).json({
            error: "Failed to remove student account.",
        });
    }
});

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    return res.status(500).json({
        error: error.message || "Server error.",
    });
});

const startQuizDeadlineScheduler = () => {
    let running = false;
    const processDeadlines = async () => {
        if (running) return;
        running = true;
        try {
            const result = await quizOperations.processExpiredQuizDeadlines();
            if (result.zeroResultsCreated > 0) {
                console.info(
                    `Created ${result.zeroResultsCreated} expired-quiz zero results.`
                );
            }
        } catch (error) {
            console.error("Expired-quiz processing failed:", error);
        } finally {
            running = false;
        }
    };

    void processDeadlines();
    const interval = setInterval(() => {
        void processDeadlines();
    }, 60_000);
    interval.unref();
};

app.listen(PORT, () => {
    console.log(`Student Portal API running on port ${PORT}`);
    startQuizDeadlineScheduler();
});