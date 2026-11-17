import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import process from "node:process";
import { after, before, beforeEach, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";
import { createQuizOperations } from "../server/quizOperations.js";

const PROJECT_ID = "demo-lms-stage2-test";
const AUTH_EMULATOR = "127.0.0.1:9099";
const FIRESTORE_EMULATOR = "127.0.0.1:8080";
const TEST_RUN_ID = randomUUID();
const ADMIN = `admin-${TEST_RUN_ID}`;
const STUDENT_8_EMAIL = `student-8-${TEST_RUN_ID}@example.test`;
const STUDENT_9_EMAIL = `student-9-${TEST_RUN_ID}@example.test`;
const ADMIN_EMAIL = `admin-${TEST_RUN_ID}@example.test`;
const classes = Array.from({ length: 5 }, (_, index) => ({
    id: `class-${index + 8}`,
    name: `Class ${index + 8}`,
    grade: index + 8,
}));

let testEnvironment;
let adminApp;
let adminDb;
let apiProcess;
let apiPort;
let apiLogs = "";
let student8Token;
let student9Token;
let STUDENT_8;
let STUDENT_9;

const quizData = (classId, overrides = {}) => ({
    classId,
    subjectId: `subject-${classId}`,
    chapterId: `chapter-${classId}`,
    title: `Quiz ${classId}`,
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 10 * 60_000),
    timeLimitMinutes: 5,
    passingScore: 50,
    questions: [{
        question: "Select the correct answer",
        options: ["Wrong", "Correct"],
        correctAnswer: 1,
        explanation: "The second option is correct.",
    }],
    ...overrides,
});

const studentProfile = (classRecord, email) => ({
    name: `Student ${classRecord.grade}`,
    email,
    role: "student",
    isApproved: true,
    classId: classRecord.id,
    className: classRecord.name,
});

const profilePath = (uid) => `users/${uid}`;

async function seedBaseData() {
    await testEnvironment.clearFirestore();
    const batch = adminDb.batch();

    for (const classRecord of classes) {
        batch.set(adminDb.doc(`classes/${classRecord.id}`), {
            name: classRecord.name,
            grade: classRecord.grade,
        });
        batch.set(adminDb.doc(`quizzes/quiz-${classRecord.id}`), quizData(classRecord.id));
        batch.set(adminDb.doc(`quiz_attempts/result-${classRecord.id}`), {
            userId: classRecord.grade === 9 ? STUDENT_9 : STUDENT_8,
            quizId: `result-quiz-${classRecord.id}`,
            classId: classRecord.id,
            score: classRecord.grade - 7,
            totalQuestions: 1,
            percentage: 100,
            attemptType: "student_submission",
            isCurrentResult: true,
        });
    }

    batch.set(adminDb.doc(profilePath(STUDENT_8)), studentProfile(classes[0], STUDENT_8_EMAIL));
    batch.set(adminDb.doc(profilePath(STUDENT_9)), studentProfile(classes[1], STUDENT_9_EMAIL));
    batch.set(adminDb.doc(profilePath(ADMIN)), {
        name: "Test Admin",
        email: `admin-${TEST_RUN_ID}@example.test`,
        role: "admin",
        isApproved: true,
    });
    await batch.commit();
}

async function createAuthAccount(email) {
    const response = await fetch(
        `http://${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
        {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                email,
                password: "Emulator-Test-Password-123!",
                returnSecureToken: true,
            }),
        }
    );
    const payload = await response.json();
    assert.equal(response.status, 200, JSON.stringify(payload));
    return { uid: payload.localId, token: payload.idToken };
}

const timestampMillis = (value) => {
    if (typeof value === "string") return Date.parse(value);
    const seconds = value.seconds ?? value._seconds;
    const nanoseconds = value.nanoseconds ?? value._nanoseconds ?? 0;
    return seconds * 1_000 + Math.floor(nanoseconds / 1_000_000);
};

async function findFreePort() {
    const listener = createServer();
    await new Promise((resolve, reject) => {
        listener.once("error", reject);
        listener.listen(0, "127.0.0.1", resolve);
    });
    const port = listener.address().port;
    await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
    return port;
}

async function waitForApi() {
    const deadline = Date.now() + 20_000;
    let lastError;
    while (Date.now() < deadline) {
        if (apiProcess.exitCode !== null) {
            throw new Error(`API process exited early.\n${apiLogs}`);
        }
        try {
            const response = await fetch(`http://127.0.0.1:${apiPort}/health`);
            if (response.ok) return;
        } catch (error) {
            lastError = error;
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`API did not become ready: ${lastError}\n${apiLogs}`);
}

async function apiRequest(path, token, { method = "GET", body } = {}) {
    const response = await fetch(`http://127.0.0.1:${apiPort}${path}`, {
        method,
        headers: {
            authorization: `Bearer ${token}`,
            ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
}

before(async () => {
    const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
    if (
        projectId !== PROJECT_ID ||
        process.env.FIRESTORE_EMULATOR_HOST !== FIRESTORE_EMULATOR ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST !== AUTH_EMULATOR
    ) {
        throw new Error(
            "Refusing to run: expected demo-lms-stage2-test with Firestore and Auth emulators."
        );
    }

    const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
    testEnvironment = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
            host: "127.0.0.1",
            port: 8080,
            rules,
        },
    });
    adminApp = initializeApp({ projectId: PROJECT_ID }, `emulator-test-${TEST_RUN_ID}`);
    adminDb = getFirestore(adminApp);

    const [student8, student9] = await Promise.all([
        createAuthAccount(STUDENT_8_EMAIL),
        createAuthAccount(STUDENT_9_EMAIL),
    ]);
    STUDENT_8 = student8.uid;
    STUDENT_9 = student9.uid;
    student8Token = student8.token;
    student9Token = student9.token;

    const { privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
        publicKeyEncoding: { type: "spki", format: "pem" },
    });
    apiPort = await findFreePort();
    apiProcess = spawn(process.execPath, ["server/server.js"], {
        cwd: process.cwd(),
        env: {
            ...process.env,
            PORT: String(apiPort),
            FIREBASE_PROJECT_ID: PROJECT_ID,
            FIREBASE_CLIENT_EMAIL: "emulator-test@example.test",
            FIREBASE_PRIVATE_KEY: privateKey.replace(/\n/g, "\\n"),
            FIREBASE_AUTH_EMULATOR_HOST: AUTH_EMULATOR,
            FIRESTORE_EMULATOR_HOST: FIRESTORE_EMULATOR,
            GOOGLE_CLOUD_PROJECT: PROJECT_ID,
        },
        stdio: ["ignore", "pipe", "pipe"],
    });
    apiProcess.stdout.setEncoding("utf8").on("data", (chunk) => { apiLogs += chunk; });
    apiProcess.stderr.setEncoding("utf8").on("data", (chunk) => { apiLogs += chunk; });
    await waitForApi();
});

beforeEach(seedBaseData);

after(async () => {
    if (apiProcess && apiProcess.exitCode === null) {
        await new Promise((resolve) => {
            apiProcess.once("exit", resolve);
            apiProcess.kill();
        });
    }
    if (testEnvironment) await testEnvironment.cleanup();
    if (adminApp) await deleteApp(adminApp);
});

test("students cannot change protected profile fields or write quiz results directly", async () => {
    const studentDb = testEnvironment.authenticatedContext(STUDENT_8, {
        email: STUDENT_8_EMAIL,
    }).firestore();
    const ownProfile = doc(studentDb, profilePath(STUDENT_8));

    for (const update of [
        { classId: "class-9" },
        { className: "Class 9" },
        { role: "admin" },
        { isApproved: false },
    ]) {
        await assertFails(updateDoc(ownProfile, update));
    }

    const ownAttempt = doc(studentDb, "quiz_attempts", "result-class-8");
    await assertFails(setDoc(doc(studentDb, "quiz_attempts", "student-created"), {
        userId: STUDENT_8,
        quizId: "quiz-class-8",
        classId: "class-8",
        score: 100,
    }));
    await assertFails(updateDoc(ownAttempt, { score: 999, percentage: 100 }));
    await assertFails(deleteDoc(ownAttempt));
    await assertFails(setDoc(doc(studentDb, "quiz_attempt_locks", "student-lock"), {
        userId: STUDENT_8,
        status: "submitted",
    }));
});

test("students read only their own attempts; Admin manages quizzes and results for Classes 8-12", async () => {
    const studentDb = testEnvironment.authenticatedContext(STUDENT_8, {
        email: STUDENT_8_EMAIL,
    }).firestore();
    const adminDbClient = testEnvironment.authenticatedContext(ADMIN, {
        email: ADMIN_EMAIL,
    }).firestore();

    await assertSucceeds(getDoc(doc(studentDb, "quiz_attempts", "result-class-8")));
    await assertFails(getDoc(doc(studentDb, "quiz_attempts", "result-class-9")));
    const ownResults = await assertSucceeds(getDocs(query(
        collection(studentDb, "quiz_attempts"),
        where("userId", "==", STUDENT_8)
    )));
    assert.equal(ownResults.size, 4);
    await assertFails(getDoc(doc(studentDb, "quizzes", "quiz-class-8")));

    for (const classRecord of classes) {
        const quizRef = doc(adminDbClient, "quizzes", `quiz-${classRecord.id}`);
        await assertSucceeds(getDoc(quizRef));
        await assertSucceeds(updateDoc(quizRef, { title: `Managed ${classRecord.name}` }));
        await assertSucceeds(setDoc(doc(adminDbClient, "quizzes", `admin-created-${classRecord.id}`), {
            ...quizData(classRecord.id),
            title: `Created ${classRecord.name}`,
        }));
        await assertSucceeds(deleteDoc(
            doc(adminDbClient, "quizzes", `admin-created-${classRecord.id}`)
        ));
    }

    const allResults = await assertSucceeds(getDocs(collection(adminDbClient, "quiz_attempts")));
    assert.equal(allResults.size, 5);
});

test("student quiz API is class-scoped and withholds answer keys until the latest deadline", async () => {
    const list = await apiRequest("/api/student/quizzes", student8Token);
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.quizzes.map((quiz) => quiz.classId), ["class-8"]);
    assert.equal("correctAnswer" in list.body.quizzes[0].questions[0], false);
    assert.equal("explanation" in list.body.quizzes[0].questions[0], false);
    const classNineList = await apiRequest("/api/student/quizzes", student9Token);
    assert.equal(classNineList.status, 200);
    assert.deepEqual(classNineList.body.quizzes.map((quiz) => quiz.classId), ["class-9"]);

    const forbiddenStart = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-9", classId: "class-9", userId: STUDENT_9 },
    });
    assert.equal(forbiddenStart.status, 403);

    const start = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8" },
    });
    assert.equal(start.status, 200);
    const repeatedStart = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8" },
    });
    assert.equal(repeatedStart.status, 200);
    assert.equal(
        timestampMillis(repeatedStart.body.session.startedAt),
        timestampMillis(start.body.session.startedAt)
    );

    const submission = await apiRequest("/api/student/quiz-attempts", student8Token, {
        method: "POST",
        body: {
            quizId: "quiz-class-8",
            selectedAnswers: { 0: 1 },
            userId: STUDENT_9,
            classId: "class-9",
            role: "admin",
            score: 999,
            percentage: 100,
            passed: true,
            timeTakenSeconds: 0,
            elapsedSeconds: 0,
        },
    });
    assert.equal(submission.status, 201);
    assert.equal(submission.body.attempt.score, 1);
    assert.equal(submission.body.attempt.userId, STUDENT_8);
    assert.equal("correctAnswer" in submission.body, false);

    const secondSubmission = await apiRequest("/api/student/quiz-attempts", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8", selectedAnswers: { 0: 1 } },
    });
    assert.equal(secondSubmission.status, 409);

    const earlyReview = await apiRequest(
        "/api/student/quiz-attempts/quiz-class-8/answer-review",
        student8Token
    );
    assert.equal(earlyReview.status, 403);

    await adminDb.doc("quizzes/quiz-class-8").update({
        endDate: new Date(Date.now() - 1_000),
    });
    const releasedReview = await apiRequest(
        "/api/student/quiz-attempts/quiz-class-8/answer-review",
        student8Token
    );
    assert.equal(releasedReview.status, 200);
    assert.equal(releasedReview.body.answerReview.correctAnswers[0], 1);
    assert.equal(
        releasedReview.body.answerReview.explanations[0],
        "The second option is correct."
    );
});

test("repeated starts and forged client timing cannot bypass the server timer", async () => {
    await adminDb.doc("quizzes/quiz-class-8").update({ timeLimitMinutes: 1 });
    const start = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8" },
    });
    assert.equal(start.status, 200);
    const repeated = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8", resetTimer: true, elapsedSeconds: 0 },
    });
    assert.equal(repeated.status, 200);
    assert.equal(
        timestampMillis(repeated.body.session.startedAt),
        timestampMillis(start.body.session.startedAt)
    );

    const lockSnapshot = await adminDb.collection("quiz_attempt_locks")
        .where("quizId", "==", "quiz-class-8")
        .where("userId", "==", STUDENT_8)
        .get();
    assert.equal(lockSnapshot.size, 1);
    await lockSnapshot.docs[0].ref.update({ expiresAt: new Date(Date.now() - 10_000) });

    const forgedSubmit = await apiRequest("/api/student/quiz-attempts", student8Token, {
        method: "POST",
        body: {
            quizId: "quiz-class-8",
            selectedAnswers: { 0: 1 },
            elapsedSeconds: 0,
            timeTakenSeconds: 0,
        },
    });
    assert.equal(forgedSubmit.status, 409);
    const expiredRestart = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8", resetTimer: true },
    });
    assert.equal(expiredRestart.status, 409);
});

test("concurrent submissions create exactly one successful attempt", async () => {
    const start = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "quiz-class-8" },
    });
    assert.equal(start.status, 200);

    const submissions = await Promise.all([
        apiRequest("/api/student/quiz-attempts", student8Token, {
            method: "POST",
            body: { quizId: "quiz-class-8", selectedAnswers: { 0: 1 } },
        }),
        apiRequest("/api/student/quiz-attempts", student8Token, {
            method: "POST",
            body: { quizId: "quiz-class-8", selectedAnswers: { 0: 0 } },
        }),
    ]);
    assert.deepEqual(submissions.map((result) => result.status).sort(), [201, 409]);
    const attempts = await adminDb.collection("quiz_attempts")
        .where("quizId", "==", "quiz-class-8")
        .where("userId", "==", STUDENT_8)
        .get();
    assert.equal(attempts.size, 1);
});

test("scheduler is idempotent and preserves results through deadline extensions", async () => {
    const expiredQuiz = quizData("class-8", {
        startDate: new Date(Date.now() - 20 * 60_000),
        endDate: new Date(Date.now() - 10_000),
    });
    await adminDb.doc("quizzes/expired-quiz").set(expiredQuiz);
    const operations = createQuizOperations(adminDb);

    const zeroRuns = await Promise.all([
        operations.processExpiredQuizDeadlines(),
        operations.processExpiredQuizDeadlines(),
    ]);
    assert.equal(zeroRuns.reduce((sum, result) => sum + result.zeroResultsCreated, 0), 1);

    const initialResults = await adminDb.collection("quiz_attempts")
        .where("quizId", "==", "expired-quiz")
        .where("userId", "==", STUDENT_8)
        .get();
    assert.equal(initialResults.size, 1);
    const historicalZero = initialResults.docs[0];
    assert.equal(historicalZero.data().score, 0);

    await adminDb.doc("quizzes/expired-quiz").update({
        endDate: new Date(Date.now() + 10 * 60_000),
    });
    const start = await apiRequest("/api/student/quiz-attempts/start", student8Token, {
        method: "POST",
        body: { quizId: "expired-quiz" },
    });
    assert.equal(start.status, 200);
    const successfulAttempt = await apiRequest("/api/student/quiz-attempts", student8Token, {
        method: "POST",
        body: { quizId: "expired-quiz", selectedAnswers: { 0: 1 } },
    });
    assert.equal(successfulAttempt.status, 201);
    assert.equal(successfulAttempt.body.attempt.score, 1);

    await adminDb.doc("quizzes/expired-quiz").update({
        endDate: new Date(Date.now() - 1_000),
    });
    const afterExpiry = await operations.processExpiredQuizDeadlines();
    assert.equal(afterExpiry.zeroResultsCreated, 0);

    const finalResults = await adminDb.collection("quiz_attempts")
        .where("quizId", "==", "expired-quiz")
        .where("userId", "==", STUDENT_8)
        .get();
    assert.equal(finalResults.size, 2);
    const storedZero = finalResults.docs.find((entry) => entry.data().attemptType === "deadline_zero");
    const storedSubmission = finalResults.docs.find(
        (entry) => entry.data().attemptType === "student_submission"
    );
    assert.ok(storedZero);
    assert.ok(storedSubmission);
    assert.equal(storedZero.data().isCurrentResult, false);
    assert.equal(storedSubmission.data().score, 1);
    assert.equal(storedSubmission.data().isCurrentResult, true);
});
