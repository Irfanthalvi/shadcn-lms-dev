
import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  type QueryConstraint,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import {
  sindhBoardClasses,
  sindhBoardSubjects,
  sindhBoardBooks,
  sindhBoardChapters,
} from "@/data/sindhBoardCurriculum";

// ==========================================
// Types & Interfaces
// ==========================================

export interface ClassItem {
  id: string;
  name: string;
  grade: number;
  boardId?: string;
  boardName?: string;
  description?: string;
  createdAt?: any;
}

export interface SubjectItem {
  id: string;
  classId: string;
  boardId?: string;
  groupId?: string;
  medium?: string;
  name: string;
  code?: string;
  icon?: string;
  color?: string;
  description?: string;
  createdAt?: any;
}

export interface BookItem {
  id: string;
  classId: string;
  subjectId: string;
  boardId?: string;
  groupId?: string;
  medium?: string;
  title: string;
  author?: string;
  board?: string;
  edition?: string;
  description?: string;
  coverUrl?: string;
  totalChapters?: number;
  pdfUrl?: string;
  createdAt?: any;
}

export interface ChapterItem {
  id: string;
  subjectId: string;
  classId: string;
  bookId?: string;
  chapterNumber: number;
  title: string;
  description?: string;
  learningObjectives?: string[];
  theoryNotes?: string;
  keyFormulas?: string;
  resourceLink?: string;
  videoUrl?: string;
  textbookContent?: string;
  createdAt?: any;
}

export interface QuestionItem {
  id: string;
  question: string;
  options: string[];
  correctAnswer?: number;
  explanation?: string;
}

export interface QuizAttemptSubmission {
  quizId: string;
  selectedAnswers: Record<number, number>;
}

export interface QuizAttemptSession {
  quizId: string;
  startedAt: string;
  expiresAt: string;
  remainingSeconds: number;
}

export interface GradedQuizAttempt {
  attemptId: string;
  attempt: QuizAttempt;
  answerReview?: {
    correctAnswers: number[];
    explanations: string[];
  };
}

export interface QuizItem {
  id: string;
  chapterId: string;
  subjectId: string;
  classId: string;
  title: string;
  timeLimitMinutes: number;
  totalMarks: number;
  passingScore: number;
  questions: QuestionItem[];
  description?: string;
  startDate?: any;
  endDate?: any;
  availability?: "open" | "upcoming" | "expired" | "unscheduled";
  hasSubmitted?: boolean;
  createdAt?: any;
}

export interface QuizAttempt {
  id?: string;
  userId: string;
  userEmail: string;
  userName: string;
  quizId: string;
  quizTitle: string;
  chapterId: string;
  subjectId: string;
  classId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  selectedAnswers: Record<number, number>;
  submittedAt?: any;
  autoSubmitted?: boolean;
  timeTakenSeconds?: number;
  attemptType?: "student_submission" | "deadline_zero";
  isCurrentResult?: boolean;
  deadlineAt?: any;
  supersededAt?: any;
  supersededByAttemptId?: string;
}

export interface AssignmentItem {
  id: string;
  classId: string;
  className?: string;
  boardId?: string;
  groupId?: string;
  medium?: string;
  subjectId?: string;
  subjectName?: string;
  chapterId?: string;
  chapterName?: string;
  title: string;
  description: string;
  instructions?: string;
  dueDate?: string;
  dueTime?: string;
  totalMarks: number;
  passingMarks: number;
  attachmentUrl?: string;
  createdAt?: any;
}

export interface AssignmentSubmission {
  id?: string;
  assignmentId: string;
  userId: string;
  userName: string;
  userEmail: string;
  classId: string;
  response: string;
  submittedAt?: any;
}

export interface StudyMaterialItem {
  id: string;
  title: string;
  classId: string;
  className: string;
  subject: string;
  type: string;
  size: string;
  downloads: number;
  updated: string;
}

export interface StudentUser {
  uid: string;
  name: string;
  email: string;
  role: string;
  isApproved: boolean;
  classId?: string;
  className?: string;
  boardId?: string;
  groupId?: string;
  medium?: string;
  createdAt?: any;
  photoURL?: string;
}

// ==========================================
// Authenticated API
// ==========================================

const authenticatedApiRequest = async <T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown
): Promise<T> => {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("You must be signed in to access this resource.");
  }

  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("The LMS API URL is not configured.");
  }

  const idToken = await currentUser.getIdToken();

  const response = await fetch(
    `${apiBaseUrl.replace(/\/$/, "")}${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }
  );

  let payload: T & { error?: string };

  try {
    payload = (await response.json()) as T & { error?: string };
  } catch {
    throw new Error("The LMS API returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(payload.error || "The LMS API request failed.");
  }

  return payload;
};

// ==========================================
// 1. Classes Operations
// ==========================================

export const subscribeToClasses = (
  callback: (classes: ClassItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe => {
  const q = query(collection(db, "classes"));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ClassItem[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          name:
            typeof d.data().name === "string"
              ? d.data().name.trim()
              : "",
          grade: Number(d.data().grade) || 0,
          boardId: d.data().boardId || "",
          boardName: d.data().boardName || "",
          description: d.data().description || "",
          createdAt: d.data().createdAt,
        }))
        .filter((item) => item.name.length > 0)
        .sort((a, b) => {
          if (a.grade && b.grade) return a.grade - b.grade;
          if (a.grade) return -1;
          if (b.grade) return 1;
          return a.name.localeCompare(b.name);
        });

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to classes:", err);
      callback([]);
      onError?.(err);
    }
  );
};

export const getClasses = async (): Promise<ClassItem[]> => {
  try {
    const q = query(
      collection(db, "classes"),
      orderBy("grade", "asc")
    );

    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      id: d.id,
      name: d.data().name || "",
      grade: Number(d.data().grade) || 0,
      boardId: d.data().boardId || "",
      boardName: d.data().boardName || "",
      description: d.data().description || "",
      createdAt: d.data().createdAt,
    }));
  } catch (error) {
    console.error("Error fetching classes:", error);
    return [];
  }
};

export const addClass = async (
  data: Omit<ClassItem, "id">
): Promise<string> => {
  const payload: Record<string, any> = {
    name: data.name.trim(),
    grade: Number(data.grade) || 0,
    boardId: data.boardId || "",
    boardName: data.boardName || "",
    description: data.description?.trim() || "",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "classes"), payload);
  return docRef.id;
};

export const updateClass = async (
  classId: string,
  data: Partial<ClassItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.name !== undefined) payload.name = data.name.trim();
  if (data.grade !== undefined) payload.grade = Number(data.grade) || 0;

  if (data.boardId !== undefined) {
    payload.boardId = data.boardId || "";
  }

  if (data.boardName !== undefined) {
    payload.boardName = data.boardName || "";
  }

  if (data.description !== undefined) {
    payload.description = data.description.trim();
  }

  await updateDoc(doc(db, "classes", classId), payload);
};

export const deleteClass = async (classId: string): Promise<void> => {
  const subSnap = await getDocs(
    query(collection(db, "subjects"), where("classId", "==", classId))
  );

  for (const subjectDoc of subSnap.docs) {
    await deleteSubject(subjectDoc.id);
  }

  await deleteDoc(doc(db, "classes", classId));
};

// ==========================================
// 2. Subjects Operations
// ==========================================

export const subscribeToSubjects = (
  classId: string | null | undefined,
  callback: (subjects: SubjectItem[]) => void
): Unsubscribe => {
  const col = collection(db, "subjects");

  const q = classId
    ? query(col, where("classId", "==", classId))
    : query(col);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SubjectItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        classId: d.data().classId || "",
        boardId: d.data().boardId || "",
        groupId: d.data().groupId || "",
        medium: d.data().medium || "",
        name: d.data().name || "",
        code: d.data().code || "SUB",
        icon: d.data().icon || "",
        color: d.data().color || "blue",
        description: d.data().description || "",
        createdAt: d.data().createdAt,
      }));

      list.sort((a, b) => a.name.localeCompare(b.name));
      callback(list);
    },
    (err) => {
      console.error("Error subscribing to subjects:", err);
      callback([]);
    }
  );
};

export const getSubjects = async (
  classId?: string
): Promise<SubjectItem[]> => {
  try {
    const col = collection(db, "subjects");

    const q = classId
      ? query(col, where("classId", "==", classId))
      : query(col);

    const snap = await getDocs(q);

    const list: SubjectItem[] = snap.docs.map((d) => ({
      id: d.id,
      classId: d.data().classId || "",
      boardId: d.data().boardId || "",
      groupId: d.data().groupId || "",
      medium: d.data().medium || "",
      name: d.data().name || "",
      code: d.data().code || "SUB",
      icon: d.data().icon || "",
      color: d.data().color || "blue",
      description: d.data().description || "",
      createdAt: d.data().createdAt,
    }));

    list.sort((a, b) => a.name.localeCompare(b.name));

    return list;
  } catch (error) {
    console.error("Error fetching subjects:", error);
    return [];
  }
};

export const addSubject = async (
  data: Omit<SubjectItem, "id">
): Promise<string> => {
  const payload: Record<string, any> = {
    classId: String(data.classId),
    boardId: data.boardId || "",
    groupId: data.groupId || "",
    medium: data.medium || "",
    name: data.name.trim(),
    code: data.code?.trim().toUpperCase() || "SUB",
    icon: data.icon || "",
    color: data.color || "blue",
    description: data.description?.trim() || "",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "subjects"), payload);

  return docRef.id;
};

export const updateSubject = async (
  subjectId: string,
  data: Partial<SubjectItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.classId !== undefined) payload.classId = String(data.classId);
  if (data.boardId !== undefined) payload.boardId = data.boardId || "";
  if (data.groupId !== undefined) payload.groupId = data.groupId || "";
  if (data.medium !== undefined) payload.medium = data.medium || "";
  if (data.name !== undefined) payload.name = data.name.trim();
  if (data.code !== undefined) {
    payload.code = data.code.trim().toUpperCase();
  }
  if (data.icon !== undefined) payload.icon = data.icon;
  if (data.color !== undefined) payload.color = data.color;
  if (data.description !== undefined) {
    payload.description = data.description.trim();
  }

  await updateDoc(doc(db, "subjects", subjectId), payload);
};

export const deleteSubject = async (
  subjectId: string
): Promise<void> => {
  const chapSnap = await getDocs(
    query(collection(db, "chapters"), where("subjectId", "==", subjectId))
  );

  for (const chapterDoc of chapSnap.docs) {
    await deleteChapter(chapterDoc.id);
  }

  await deleteDoc(doc(db, "subjects", subjectId));
};

// ==========================================
// 3. Books Operations
// ==========================================

export const subscribeToBooks = (
  subjectId: string | null | undefined,
  callback: (books: BookItem[]) => void,
  classId?: string | null
): Unsubscribe => {
  const col = collection(db, "books");
  const filters: QueryConstraint[] = [];

  if (subjectId) filters.push(where("subjectId", "==", subjectId));
  if (classId) filters.push(where("classId", "==", classId));

  const q = filters.length ? query(col, ...filters) : query(col);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: BookItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        classId: d.data().classId || "",
        subjectId: d.data().subjectId || "",
        boardId: d.data().boardId || "",
        groupId: d.data().groupId || "",
        medium: d.data().medium || "",
        title: d.data().title || "",
        author: d.data().author || "",
        board: d.data().board || "",
        edition: d.data().edition || "",
        description: d.data().description || "",
        coverUrl: d.data().coverUrl || "",
        totalChapters: Number(d.data().totalChapters) || 0,
        pdfUrl: d.data().pdfUrl || "",
        createdAt: d.data().createdAt,
      }));

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to books:", err);
      callback([]);
    }
  );
};

export const getBooks = async (
  subjectId?: string
): Promise<BookItem[]> => {
  try {
    const col = collection(db, "books");

    const q = subjectId
      ? query(col, where("subjectId", "==", subjectId))
      : query(col);

    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      id: d.id,
      classId: d.data().classId || "",
      subjectId: d.data().subjectId || "",
      boardId: d.data().boardId || "",
      groupId: d.data().groupId || "",
      medium: d.data().medium || "",
      title: d.data().title || "",
      author: d.data().author || "",
      board: d.data().board || "",
      edition: d.data().edition || "",
      description: d.data().description || "",
      coverUrl: d.data().coverUrl || "",
      totalChapters: Number(d.data().totalChapters) || 0,
      pdfUrl: d.data().pdfUrl || "",
      createdAt: d.data().createdAt,
    }));
  } catch (error) {
    console.error("Error fetching books:", error);
    return [];
  }
};

export const addBook = async (
  data: Omit<BookItem, "id">
): Promise<string> => {
  const payload: Record<string, any> = {
    classId: String(data.classId),
    subjectId: String(data.subjectId),
    boardId: data.boardId || "",
    groupId: data.groupId || "",
    medium: data.medium || "",
    title: data.title.trim(),
    author: data.author?.trim() || "",
    board: data.board?.trim() || "",
    edition: data.edition?.trim() || "",
    description: data.description?.trim() || "",
    coverUrl: data.coverUrl || "",
    totalChapters: Number(data.totalChapters) || 0,
    pdfUrl: data.pdfUrl || "",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "books"), payload);

  return docRef.id;
};

export const updateBook = async (
  bookId: string,
  data: Partial<BookItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.classId !== undefined) payload.classId = String(data.classId);
  if (data.subjectId !== undefined) payload.subjectId = String(data.subjectId);
  if (data.boardId !== undefined) payload.boardId = data.boardId || "";
  if (data.groupId !== undefined) payload.groupId = data.groupId || "";
  if (data.medium !== undefined) payload.medium = data.medium || "";
  if (data.title !== undefined) payload.title = data.title.trim();
  if (data.author !== undefined) payload.author = data.author.trim();
  if (data.board !== undefined) payload.board = data.board.trim();
  if (data.edition !== undefined) payload.edition = data.edition.trim();
  if (data.description !== undefined) {
    payload.description = data.description.trim();
  }
  if (data.coverUrl !== undefined) payload.coverUrl = data.coverUrl;
  if (data.totalChapters !== undefined) {
    payload.totalChapters = Number(data.totalChapters) || 0;
  }
  if (data.pdfUrl !== undefined) payload.pdfUrl = data.pdfUrl;

  await updateDoc(doc(db, "books", bookId), payload);
};

export const deleteBook = async (bookId: string): Promise<void> => {
  const chapterSnap = await getDocs(
    query(collection(db, "chapters"), where("bookId", "==", bookId))
  );

  for (const chapterDoc of chapterSnap.docs) {
    await deleteChapter(chapterDoc.id);
  }

  await deleteDoc(doc(db, "books", bookId));
};

// ==========================================
// 3.2 Chapters Operations
// ==========================================

export const subscribeToChapters = (
  subjectId: string | null | undefined,
  callback: (chapters: ChapterItem[]) => void,
  classId?: string | null
): Unsubscribe => {
  const col = collection(db, "chapters");
  const filters: QueryConstraint[] = [];

  if (subjectId) filters.push(where("subjectId", "==", subjectId));
  if (classId) filters.push(where("classId", "==", classId));

  const q = filters.length ? query(col, ...filters) : query(col);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChapterItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        subjectId: d.data().subjectId || "",
        classId: d.data().classId || "",
        bookId: d.data().bookId || "",
        chapterNumber: Number(d.data().chapterNumber) || 1,
        title: d.data().title || "",
        description: d.data().description || "",
        learningObjectives: d.data().learningObjectives || [],
        theoryNotes: d.data().theoryNotes || "",
        keyFormulas: d.data().keyFormulas || "",
        resourceLink: d.data().resourceLink || "",
        videoUrl: d.data().videoUrl || "",
        textbookContent: d.data().textbookContent || "",
        createdAt: d.data().createdAt,
      }));

      list.sort(
        (a, b) =>
          Number(a.chapterNumber || 0) - Number(b.chapterNumber || 0)
      );

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to chapters:", err);
      callback([]);
    }
  );
};

export const getChapters = async (
  subjectId?: string
): Promise<ChapterItem[]> => {
  try {
    const col = collection(db, "chapters");

    const q = subjectId
      ? query(col, where("subjectId", "==", subjectId))
      : query(col);

    const snap = await getDocs(q);

    const list: ChapterItem[] = snap.docs.map((d) => ({
      id: d.id,
      subjectId: d.data().subjectId || "",
      classId: d.data().classId || "",
      bookId: d.data().bookId || "",
      chapterNumber: Number(d.data().chapterNumber) || 1,
      title: d.data().title || "",
      description: d.data().description || "",
      learningObjectives: d.data().learningObjectives || [],
      theoryNotes: d.data().theoryNotes || "",
      keyFormulas: d.data().keyFormulas || "",
      resourceLink: d.data().resourceLink || "",
      videoUrl: d.data().videoUrl || "",
      textbookContent: d.data().textbookContent || "",
      createdAt: d.data().createdAt,
    }));

    list.sort(
      (a, b) =>
        Number(a.chapterNumber || 0) - Number(b.chapterNumber || 0)
    );

    return list;
  } catch (error) {
    console.error("Error fetching chapters:", error);
    return [];
  }
};

export const addChapter = async (
  data: Omit<ChapterItem, "id">
): Promise<string> => {
  const payload: Record<string, any> = {
    classId: String(data.classId),
    subjectId: String(data.subjectId),
    bookId: data.bookId ? String(data.bookId) : "",
    chapterNumber: Number(data.chapterNumber) || 1,
    title: data.title.trim(),
    description: data.description?.trim() || "",
    learningObjectives: data.learningObjectives || [],
    theoryNotes: data.theoryNotes || "",
    keyFormulas: data.keyFormulas || "",
    resourceLink: data.resourceLink || "",
    videoUrl: data.videoUrl || "",
    textbookContent: data.textbookContent || "",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "chapters"), payload);

  return docRef.id;
};

export const updateChapter = async (
  chapterId: string,
  data: Partial<ChapterItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.classId !== undefined) payload.classId = String(data.classId);
  if (data.subjectId !== undefined) payload.subjectId = String(data.subjectId);
  if (data.title !== undefined) payload.title = data.title.trim();
  if (data.chapterNumber !== undefined) {
    payload.chapterNumber = Number(data.chapterNumber) || 1;
  }
  if (data.description !== undefined) {
    payload.description = data.description.trim();
  }
  if (data.bookId !== undefined) {
    payload.bookId = data.bookId ? String(data.bookId) : "";
  }
  if (data.learningObjectives !== undefined) {
    payload.learningObjectives = data.learningObjectives;
  }
  if (data.theoryNotes !== undefined) payload.theoryNotes = data.theoryNotes;
  if (data.keyFormulas !== undefined) payload.keyFormulas = data.keyFormulas;
  if (data.resourceLink !== undefined) payload.resourceLink = data.resourceLink;
  if (data.videoUrl !== undefined) payload.videoUrl = data.videoUrl;
  if (data.textbookContent !== undefined) {
    payload.textbookContent = data.textbookContent;
  }

  await updateDoc(doc(db, "chapters", chapterId), payload);
};

export const deleteChapter = async (
  chapterId: string
): Promise<void> => {
  const quizSnap = await getDocs(
    query(collection(db, "quizzes"), where("chapterId", "==", chapterId))
  );

  for (const quizDoc of quizSnap.docs) {
    await deleteQuiz(quizDoc.id);
  }

  await deleteDoc(doc(db, "chapters", chapterId));
};

// ==========================================
// 4. Quizzes & Questions Operations
// ==========================================

const toQuizTimestamp = (
  value: unknown,
  fieldName: string
): Timestamp => {
  const date =
    value && typeof value === "object" && "toDate" in value
      ? (value as Timestamp).toDate()
      : value instanceof Date
        ? value
        : new Date(String(value ?? ""));

  if (!Number.isFinite(date.getTime())) {
    throw new Error(`A valid quiz ${fieldName} is required.`);
  }

  return Timestamp.fromDate(date);
};

export const subscribeToQuizzes = (
  chapterId: string | null | undefined,
  callback: (quizzes: QuizItem[]) => void
): Unsubscribe => {
  const col = collection(db, "quizzes");

  const q = chapterId
    ? query(col, where("chapterId", "==", chapterId))
    : query(col);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: QuizItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        chapterId: d.data().chapterId || "",
        subjectId: d.data().subjectId || "",
        classId: d.data().classId || "",
        title: d.data().title || "",
        description: d.data().description || "",
        timeLimitMinutes: Number(d.data().timeLimitMinutes) || 15,
        totalMarks: Number(d.data().totalMarks) || 10,
        passingScore: Number(d.data().passingScore) || 50,
        startDate: d.data().startDate,
        endDate: d.data().endDate,
        questions: d.data().questions || [],
        createdAt: d.data().createdAt,
      }));

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to quizzes:", err);
      callback([]);
    }
  );
};

export const getQuizzes = async (
  chapterId?: string
): Promise<QuizItem[]> => {
  try {
    const col = collection(db, "quizzes");

    const q = chapterId
      ? query(col, where("chapterId", "==", chapterId))
      : query(col);

    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      id: d.id,
      chapterId: d.data().chapterId || "",
      subjectId: d.data().subjectId || "",
      classId: d.data().classId || "",
      title: d.data().title || "",
      description: d.data().description || "",
      timeLimitMinutes: Number(d.data().timeLimitMinutes) || 15,
      totalMarks: Number(d.data().totalMarks) || 10,
      passingScore: Number(d.data().passingScore) || 50,
      startDate: d.data().startDate,
      endDate: d.data().endDate,
      questions: d.data().questions || [],
      createdAt: d.data().createdAt,
    }));
  } catch (error) {
    console.error("Error fetching quizzes:", error);
    return [];
  }
};

export const getQuizById = async (
  quizId: string
): Promise<QuizItem | null> => {
  try {
    const snap = await getDoc(doc(db, "quizzes", quizId));

    if (!snap.exists()) return null;

    return {
      id: snap.id,
      chapterId: snap.data().chapterId || "",
      subjectId: snap.data().subjectId || "",
      classId: snap.data().classId || "",
      title: snap.data().title || "",
      description: snap.data().description || "",
      timeLimitMinutes: Number(snap.data().timeLimitMinutes) || 15,
      totalMarks: Number(snap.data().totalMarks) || 10,
      passingScore: Number(snap.data().passingScore) || 50,
      startDate: snap.data().startDate,
      endDate: snap.data().endDate,
      questions: snap.data().questions || [],
      createdAt: snap.data().createdAt,
    } as QuizItem;
  } catch (error) {
    console.error("Error fetching quiz:", error);
    return null;
  }
};

export const getStudentQuizzes = async (): Promise<QuizItem[]> => {
  const response = await authenticatedApiRequest<{
    quizzes: QuizItem[];
  }>("/api/student/quizzes", "GET");

  return response.quizzes;
};

export const addQuiz = async (
  data: Omit<QuizItem, "id">
): Promise<string> => {
  const cleanQuestions = (data.questions || []).map((q, idx) => ({
    id: q.id || `q_${Date.now()}_${idx}`,
    question: q.question.trim(),
    options: (q.options || []).map((opt) => opt.trim()),
    correctAnswer: Number(q.correctAnswer) || 0,
    explanation: q.explanation?.trim() || "",
  }));

  const payload: Record<string, any> = {
    classId: String(data.classId),
    subjectId: String(data.subjectId),
    chapterId: String(data.chapterId),
    title: data.title.trim(),
    timeLimitMinutes: Number(data.timeLimitMinutes) || 15,
    totalMarks: Number(data.totalMarks) || cleanQuestions.length || 10,
    passingScore: Number(data.passingScore) || 50,
    startDate: toQuizTimestamp(data.startDate, "start date"),
    endDate: toQuizTimestamp(data.endDate, "end date"),
    questions: cleanQuestions,
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "quizzes"), payload);

  return docRef.id;
};

export const updateQuiz = async (
  quizId: string,
  data: Partial<QuizItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.title !== undefined) payload.title = data.title.trim();
  if (data.classId !== undefined) payload.classId = String(data.classId);
  if (data.subjectId !== undefined) payload.subjectId = String(data.subjectId);
  if (data.chapterId !== undefined) payload.chapterId = String(data.chapterId);
  if (data.description !== undefined) {
    payload.description = data.description.trim();
  }
  if (data.timeLimitMinutes !== undefined) {
    payload.timeLimitMinutes = Number(data.timeLimitMinutes) || 15;
  }
  if (data.totalMarks !== undefined) {
    payload.totalMarks = Number(data.totalMarks) || 10;
  }
  if (data.passingScore !== undefined) {
    payload.passingScore = Number(data.passingScore) || 50;
  }
  if (data.startDate !== undefined) {
    payload.startDate = toQuizTimestamp(data.startDate, "start date");
  }
  if (data.endDate !== undefined) {
    payload.endDate = toQuizTimestamp(data.endDate, "end date");
  }

  if (data.questions !== undefined) {
    payload.questions = data.questions.map((q, idx) => ({
      id: q.id || `q_${Date.now()}_${idx}`,
      question: q.question.trim(),
      options: (q.options || []).map((opt) => opt.trim()),
      correctAnswer: Number(q.correctAnswer) || 0,
      explanation: q.explanation?.trim() || "",
    }));
  }

  await updateDoc(doc(db, "quizzes", quizId), payload);
};

export const deleteQuiz = async (quizId: string): Promise<void> => {
  await deleteDoc(doc(db, "quizzes", quizId));
};

// ==========================================
// 5. Quiz Attempts / Results
// ==========================================

export const submitQuizAttempt = async (
  attempt: QuizAttemptSubmission
): Promise<GradedQuizAttempt> => {
  return authenticatedApiRequest<GradedQuizAttempt>(
    "/api/student/quiz-attempts",
    "POST",
    attempt
  );
};

export const startQuizAttempt = async (
  quizId: string
): Promise<QuizAttemptSession> => {
  const response = await authenticatedApiRequest<{
    session: QuizAttemptSession;
  }>("/api/student/quiz-attempts/start", "POST", { quizId });

  return response.session;
};

export const getQuizAnswerReview = async (
  quizId: string
): Promise<NonNullable<GradedQuizAttempt["answerReview"]>> => {
  const response = await authenticatedApiRequest<{
    answerReview: NonNullable<GradedQuizAttempt["answerReview"]>;
  }>(
    `/api/student/quiz-attempts/${encodeURIComponent(quizId)}/answer-review`,
    "GET"
  );

  return response.answerReview;
};

export const getStudyMaterials = async (): Promise<StudyMaterialItem[]> => {
  const response = await authenticatedApiRequest<{
    materials: StudyMaterialItem[];
  }>("/api/study-materials", "GET");

  return response.materials;
};

export const getStudentAttempts = async (
  userId: string
): Promise<QuizAttempt[]> => {
  try {
    const q = query(
      collection(db, "quiz_attempts"),
      where("userId", "==", userId)
    );

    const snap = await getDocs(q);

    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as QuizAttempt[];
  } catch (error) {
    console.error("Error fetching student attempts:", error);
    return [];
  }
};

export const getAllQuizAttempts = async (): Promise<QuizAttempt[]> => {
  try {
    const snap = await getDocs(collection(db, "quiz_attempts"));

    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as QuizAttempt[];
  } catch (error) {
    console.error("Error fetching all attempts:", error);
    return [];
  }
};

export const subscribeToQuizAttempts = (
  callback: (attempts: QuizAttempt[]) => void,
  userId?: string
): Unsubscribe => {
  const col = collection(db, "quiz_attempts");

  const q = userId
    ? query(col, where("userId", "==", userId))
    : query(col);

  return onSnapshot(
    q,
    (snapshot) => {
      const list: QuizAttempt[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as QuizAttempt[];

      list.sort((a, b) => {
        const tA = a.submittedAt?.seconds || 0;
        const tB = b.submittedAt?.seconds || 0;
        return tB - tA;
      });

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to quiz attempts:", err);
      callback([]);
    }
  );
};

// ==========================================
// 6. Students Directory (Admin)
// ==========================================

export const subscribeToStudents = (
  callback: (students: StudentUser[]) => void
): Unsubscribe => {
  const q = query(collection(db, "users"));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudentUser[] = snapshot.docs
        .map((d) => ({
          uid: d.id,
          name: d.data().name || "",
          email: d.data().email || "",
          role: d.data().role || "student",
          isApproved: Boolean(d.data().isApproved),
          classId: d.data().classId || "",
          className: d.data().className || "",
          boardId: d.data().boardId || "",
          groupId: d.data().groupId || "",
          medium: d.data().medium || "",
          createdAt: d.data().createdAt,
          photoURL: d.data().photoURL,
        }))
        .filter((u) => u.role !== "admin");

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to students:", err);
      callback([]);
    }
  );
};

export const updateStudentApproval = async (
  uid: string,
  isApproved: boolean
): Promise<void> => {
  if (!uid) {
    throw new Error("Student UID is required to update approval.");
  }

  await updateDoc(doc(db, "users", uid), {
    isApproved: Boolean(isApproved),
    updatedAt: serverTimestamp(),
  });
};

export const updateStudentClass = async (
  uid: string,
  classId: string,
  className: string
): Promise<void> => {
  if (!uid) throw new Error("Student UID is required.");
  if (!classId) throw new Error("Class is required.");

  await updateDoc(doc(db, "users", uid), {
    classId: String(classId),
    className: String(className || ""),
    updatedAt: serverTimestamp(),
  });
};

export const deleteStudentAccount = async (
  uid: string
): Promise<void> => {
  if (!uid) {
    throw new Error("Student UID is required to delete account.");
  }

  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("You must be logged in.");
  }

  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("The LMS API URL is not configured.");
  }

  const idToken = await currentUser.getIdToken();

  const response = await fetch(
    `${apiBaseUrl.replace(/\/$/, "")}/api/admin/delete-student`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ uid }),
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Failed to remove student account.");
  }
};


// ==========================================
// 7. Initial Seeder
// ==========================================

export const seedInitialLmsDataIfEmpty = async (): Promise<void> => {
  try {
    console.log("[LMS Seeder] Starting curriculum initialization...");

    // ------------------------------------------
    // 1. Classes
    // ------------------------------------------

    const classSnap = await getDocs(collection(db, "classes"));

    const existingClassesMap = new Map<string, string>();

    const knownSindhClasses = new Map<
      string,
      { grade: number; name: string }
    >([
      ["uy2EIa6YriEmZPhg27cB", { grade: 8, name: "Class 8" }],
      ["f55bJav7h3IDTNKQ57CY", { grade: 9, name: "Class 9" }],
      ["KPz2iRBO0iVI9B28iyGh", { grade: 10, name: "Class 10" }],
      ["ivcvpmbzZyn9AY3yPcvH", { grade: 11, name: "Class 11" }],
      ["bbrXM2GDRHftSdg61BFC", { grade: 12, name: "Class 12" }],
    ]);

    // Only verified Sindh class document IDs are eligible
    // for the existing-curriculum migration.
    const confirmedSindhClassIds = new Set<string>();

    if (classSnap.empty) {
      console.log("[LMS Seeder] Seeding Sindh Board Classes...");

      for (const c of sindhBoardClasses) {
        const docRef = await addDoc(collection(db, "classes"), {
          name: c.name,
          grade: c.grade,
          boardId: "sindh",
          boardName: "Sindh Board",
          description: c.description || "",
          createdAt: serverTimestamp(),
        });

        confirmedSindhClassIds.add(docRef.id);

        existingClassesMap.set(`sindh_${c.grade}`, docRef.id);
        existingClassesMap.set(`sindh_${c.name}`, docRef.id);

        // Legacy Sindh-only keys
        existingClassesMap.set(String(c.grade), docRef.id);
        existingClassesMap.set(c.name, docRef.id);
      }
    } else {
      for (const d of classSnap.docs) {
        const data = d.data();
        const knownClass = knownSindhClasses.get(d.id);

const existingBoardId = String(data.boardId || "")
  .trim()
  .toLowerCase();

const isConfirmedSindhClass =
  Boolean(knownClass) &&
  Number(data.grade) === knownClass?.grade &&
  String(data.name || "").trim() === knownClass?.name &&
  (!existingBoardId || existingBoardId === "sindh");

        if (isConfirmedSindhClass) {
          confirmedSindhClassIds.add(d.id);

          const updates: Record<string, any> = {};

         if (!existingBoardId) {
            updates.boardId = "sindh";
          }

          if (!data.boardName) {
            updates.boardName = "Sindh Board";
          }

          if (Object.keys(updates).length > 0) {
            await updateDoc(doc(db, "classes", d.id), updates);

            console.log(
              `[LMS Seeder] Migrated ${knownClass?.name}.`
            );
          }
        }

   const boardId =
  existingBoardId ||
  (isConfirmedSindhClass ? "sindh" : "");

        const grade = Number(data.grade) || 0;
        const name = String(data.name || "").trim();

        if (!boardId || !grade || !name) continue;

        existingClassesMap.set(`${boardId}_${grade}`, d.id);
        existingClassesMap.set(`${boardId}_${name}`, d.id);

        // Legacy keys only for verified Sindh classes.
        if (isConfirmedSindhClass && boardId === "sindh") {
          existingClassesMap.set(String(grade), d.id);
          existingClassesMap.set(name, d.id);
        }
      }
    }

    // ------------------------------------------
    // 1.5 Safe migration of existing Sindh data
    // ------------------------------------------

    console.log("[LMS Seeder] Checking existing Sindh curriculum...");

    const curriculumCollections = [
      "subjects",
      "books",
      "chapters",
    ] as const;

    for (const collectionName of curriculumCollections) {
      const snapshot = await getDocs(
        collection(db, collectionName)
      );

      let migratedCount = 0;

      for (const item of snapshot.docs) {
        const data = item.data();
        const linkedClassId = String(data.classId || "");

        if (
          confirmedSindhClassIds.has(linkedClassId) &&
          !data.boardId
        ) {
          await updateDoc(
            doc(db, collectionName, item.id),
            {
              boardId: "sindh",
            }
          );

          migratedCount++;
        }
      }

      console.log(
        `[LMS Seeder] ${collectionName}: ${migratedCount} documents migrated.`
      );
    }

    // ------------------------------------------
    // 2. Subjects
    // ------------------------------------------

    const subSnap = await getDocs(collection(db, "subjects"));
    const existingSubjectsMap = new Map<string, string>();

    if (subSnap.empty) {
      console.log("[LMS Seeder] Seeding Sindh Board Subjects...");

      for (const s of sindhBoardSubjects) {
        const targetClass = sindhBoardClasses.find(
          (c) => c.id === s.classId
        );

        if (!targetClass) {
          throw new Error(
            `Subject class mapping failed: ${s.name}`
          );
        }

        const realClassDocId = existingClassesMap.get(
          `sindh_${targetClass.grade}`
        );

        if (!realClassDocId) {
          throw new Error(
            `Class not found for subject: ${s.name}`
          );
        }

        const subjectName = String(s.name || "")
          .trim()
          .toLowerCase();

        const docRef = await addDoc(collection(db, "subjects"), {
          classId: realClassDocId,
          boardId: "sindh",
          groupId: "",
          medium: "",
          name: s.name,
          code: s.code || "SUB",
          icon: s.icon || "",
          color: s.color || "blue",
          description: s.description || "",
          createdAt: serverTimestamp(),
        });

        existingSubjectsMap.set(
          `${realClassDocId}_${subjectName}`,
          docRef.id
        );
      }
    } else {
      for (const d of subSnap.docs) {
        const data = d.data();

        const name = String(data.name || "")
          .trim()
          .toLowerCase();

        const classId = String(data.classId || "");
        const boardId = String(data.boardId || "");

        const isConfirmedSindhSubject =
          confirmedSindhClassIds.has(classId) &&
          boardId === "sindh";

        if (isConfirmedSindhSubject && name) {
          existingSubjectsMap.set(
            `${classId}_${name}`,
            d.id
          );
        }
      }
    }

    // ------------------------------------------
    // 3. Books
    // ------------------------------------------

    const bookSnap = await getDocs(collection(db, "books"));
    const existingBooksMap = new Map<string, string>();

    if (bookSnap.empty) {
      console.log("[LMS Seeder] Seeding Sindh Board Books...");

      // Validate all relationships before writing any books.
      const preparedBooks = sindhBoardBooks.map((b) => {
        const targetClass = sindhBoardClasses.find(
          (c) => c.id === b.classId
        );

        const targetSubject = sindhBoardSubjects.find(
          (s) => s.id === b.subjectId
        );

        if (!targetClass || !targetSubject) {
          throw new Error(
            `Book curriculum mapping failed: ${b.title}`
          );
        }

        const realClassDocId = existingClassesMap.get(
          `sindh_${targetClass.grade}`
        );

        if (!realClassDocId) {
          throw new Error(
            `Class mapping missing for book: ${b.title}`
          );
        }

        const subjectName = String(targetSubject.name || "")
          .trim()
          .toLowerCase();

        const realSubjectDocId = existingSubjectsMap.get(
          `${realClassDocId}_${subjectName}`
        );

        if (!realSubjectDocId) {
          throw new Error(
            `Subject mapping missing for book: ${b.title}`
          );
        }

        return {
          curriculumId: b.id,
          classId: realClassDocId,
          subjectId: realSubjectDocId,
          title: b.title,
          author: b.author || "",
          board: b.board || "",
          edition: b.edition || "",
          description: b.description || "",
          coverUrl: b.coverUrl || "",
          totalChapters: Number(b.totalChapters) || 0,
        };
      });

      console.log(
        `[LMS Seeder] Validated ${preparedBooks.length} book mappings.`
      );

      for (const b of preparedBooks) {
        const docRef = await addDoc(collection(db, "books"), {
          classId: b.classId,
          subjectId: b.subjectId,
          boardId: "sindh",
          groupId: "",
          medium: "",
          title: b.title,
          author: b.author,
          board: b.board,
          edition: b.edition,
          description: b.description,
          coverUrl: b.coverUrl,
          totalChapters: b.totalChapters,
          createdAt: serverTimestamp(),
        });

        existingBooksMap.set(b.curriculumId, docRef.id);
      }
    } else {
      // Preserve every existing Firestore document ID.
      for (const d of bookSnap.docs) {
        existingBooksMap.set(d.id, d.id);
      }

      // Match each curriculum book using title + class + subject.
      for (const curriculumBook of sindhBoardBooks) {
        const targetClass = sindhBoardClasses.find(
          (c) => c.id === curriculumBook.classId
        );

        const targetSubject = sindhBoardSubjects.find(
          (s) => s.id === curriculumBook.subjectId
        );

        if (!targetClass || !targetSubject) continue;

        const realClassDocId = existingClassesMap.get(
          `sindh_${targetClass.grade}`
        );

        if (!realClassDocId) continue;

        const subjectName = String(targetSubject.name || "")
          .trim()
          .toLowerCase();

        const realSubjectDocId = existingSubjectsMap.get(
          `${realClassDocId}_${subjectName}`
        );

        if (!realSubjectDocId) continue;

        const curriculumTitle = String(
          curriculumBook.title || ""
        )
          .trim()
          .toLowerCase();

const matchingBook = bookSnap.docs.find((d) => {
  const data = d.data();

  const existingBoardId = String(data.boardId || "")
    .trim()
    .toLowerCase();

  return (
    String(data.title || "").trim().toLowerCase() ===
      curriculumTitle &&
    String(data.classId || "") === realClassDocId &&
    String(data.subjectId || "") === realSubjectDocId &&
    (!existingBoardId || existingBoardId === "sindh")
  );
});

        if (matchingBook) {
          existingBooksMap.set(
            curriculumBook.id,
            matchingBook.id
          );
        }
      }
    }


    // ------------------------------------------
    // 4. Chapters
    // ------------------------------------------

    const chapSnap = await getDocs(collection(db, "chapters"));

    console.log("[LMS Seeder] Preparing Sindh Board Chapters...");

    // Resolve and validate all relationships before writing.
    const preparedChapters = sindhBoardChapters.map((ch) => {
      const targetClass = sindhBoardClasses.find(
        (c) => c.id === ch.classId
      );

      const targetSubject = sindhBoardSubjects.find(
        (s) => s.id === ch.subjectId
      );

      if (!targetClass || !targetSubject) {
        throw new Error(
          `Chapter curriculum mapping failed: ${ch.title}`
        );
      }

      const realClassDocId = existingClassesMap.get(
        `sindh_${targetClass.grade}`
      );

      if (!realClassDocId) {
        throw new Error(
          `Class mapping missing for chapter: ${ch.title}`
        );
      }

      const subjectName = String(targetSubject.name || "")
        .trim()
        .toLowerCase();

      const realSubjectDocId = existingSubjectsMap.get(
        `${realClassDocId}_${subjectName}`
      );

      const realBookDocId = existingBooksMap.get(ch.bookId);

      if (!realSubjectDocId || !realBookDocId) {
        throw new Error(
          `Chapter mapping failed: ${ch.title}. ` +
            `Subject: ${realSubjectDocId || "MISSING"}, ` +
            `Book: ${realBookDocId || "MISSING"}`
        );
      }

      return {
        classId: realClassDocId,
        subjectId: realSubjectDocId,
        bookId: realBookDocId,
        chapterNumber: Number(ch.chapterNumber) || 1,
        title: ch.title,
        description: ch.description || "",
        learningObjectives: ch.learningObjectives || [],
        theoryNotes: ch.theoryNotes || "",
        keyFormulas: ch.keyFormulas || "",
        resourceLink: ch.resourceLink || "",
        videoUrl: ch.videoUrl || "",
        textbookContent: ch.textbookContent || "",
        boardId: "sindh",
        createdAt: serverTimestamp(),
      };
    });

    console.log(
      `[LMS Seeder] Validated ${preparedChapters.length} chapter mappings.`
    );

    let addedChapters = 0;
    let existingChapters = 0;

    for (const chapter of preparedChapters) {
const matchingChapter = chapSnap.docs.find((d) => {
  const data = d.data();

  const existingBoardId = String(data.boardId || "")
    .trim()
    .toLowerCase();

  return (
    existingBoardId === "sindh" &&
    String(data.classId || "") === chapter.classId &&
    String(data.subjectId || "") === chapter.subjectId &&
    String(data.bookId || "") === chapter.bookId &&
    Number(data.chapterNumber) === chapter.chapterNumber &&
    String(data.title || "").trim().toLowerCase() ===
      String(chapter.title || "").trim().toLowerCase()
  );
});

      if (matchingChapter) {
        existingChapters++;
        continue;
      }

      await addDoc(collection(db, "chapters"), chapter);
      addedChapters++;
    }

    console.log(
      `[LMS Seeder] Chapters completed. Added: ${addedChapters}, Existing: ${existingChapters}.`
    );


    // ------------------------------------------
    // 5. Initial Physics Quiz
    // ------------------------------------------

    const gradeNineClassId = existingClassesMap.get(
      "sindh_9"
    );

    const gradeNinePhysicsSubjectId = gradeNineClassId
      ? existingSubjectsMap.get(
          `${gradeNineClassId}_physics`
        )
      : undefined;

    if (gradeNineClassId && gradeNinePhysicsSubjectId) {
      const gradeNineChapters = await getDocs(
        query(
          collection(db, "chapters"),
          where("classId", "==", gradeNineClassId)
        )
      );

      const physicsChapterOne = gradeNineChapters.docs.find(
        (chapterDoc) => {
          const chapter = chapterDoc.data();

          return (
            chapter.subjectId === gradeNinePhysicsSubjectId &&
            Number(chapter.chapterNumber) === 1
          );
        }
      );

      if (physicsChapterOne) {
        await authenticatedApiRequest<{
          id: string;
          created: boolean;
        }>(
          "/api/admin/seed-initial-physics-quiz",
          "POST",
          {
            classId: gradeNineClassId,
            subjectId: gradeNinePhysicsSubjectId,
            chapterId: physicsChapterOne.id,
          }
        );
      }
    }

    console.log(
      "[LMS Seeder] Curriculum initialization completed."
    );
  } catch (error) {
    console.error("[LMS Seeder] Seeding error:", error);
  }
};


// ==========================================
// 8. Assignment Operations
// ==========================================

export const subscribeToAssignments = (
  callback: (assignments: AssignmentItem[]) => void,
  classId?: string
): Unsubscribe => {
  const q = classId
    ? query(
        collection(db, "assignments"),
        where("classId", "==", classId),
        orderBy("createdAt", "desc")
      )
    : query(
        collection(db, "assignments"),
        orderBy("createdAt", "desc")
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: AssignmentItem[] = snapshot.docs.map((d) => ({
        id: d.id,
        classId: d.data().classId || "",
        className: d.data().className || "",
        boardId: d.data().boardId || "",
        groupId: d.data().groupId || "",
        medium: d.data().medium || "",
        subjectId: d.data().subjectId || "",
        subjectName: d.data().subjectName || "",
        chapterId: d.data().chapterId || "",
        chapterName: d.data().chapterName || "",
        title: d.data().title || "",
        description: d.data().description || "",
        instructions: d.data().instructions || "",
        dueDate: d.data().dueDate || "",
        dueTime: d.data().dueTime || "",
        totalMarks: Number(d.data().totalMarks) || 0,
        passingMarks: Number(d.data().passingMarks) || 0,
        attachmentUrl: d.data().attachmentUrl || "",
        createdAt: d.data().createdAt,
      }));

      callback(list);
    },
    (err) => {
      console.error("Error subscribing to assignments:", err);
      callback([]);
    }
  );
};

export const addAssignment = async (
  data: Omit<AssignmentItem, "id">
): Promise<string> => {
  const payload: Record<string, any> = {
    classId: String(data.classId),
    className: data.className || "",
    boardId: data.boardId || "",
    groupId: data.groupId || "",
    medium: data.medium || "",
    subjectId: data.subjectId || "",
    subjectName: data.subjectName || "",
    chapterId: data.chapterId || "",
    chapterName: data.chapterName || "",
    title: data.title.trim(),
    description: data.description?.trim() || "",
    instructions: data.instructions?.trim() || "",
    dueDate: data.dueDate || "",
    dueTime: data.dueTime || "",
    totalMarks: Number(data.totalMarks) || 0,
    passingMarks: Number(data.passingMarks) || 0,
    attachmentUrl: data.attachmentUrl || "",
    createdAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "assignments"), payload);

  return docRef.id;
};

export const updateAssignment = async (
  id: string,
  data: Partial<AssignmentItem>
): Promise<void> => {
  const payload: Record<string, any> = {
    updatedAt: serverTimestamp(),
  };

  if (data.classId !== undefined) payload.classId = String(data.classId);
  if (data.className !== undefined) payload.className = data.className || "";
  if (data.boardId !== undefined) payload.boardId = data.boardId || "";
  if (data.groupId !== undefined) payload.groupId = data.groupId || "";
  if (data.medium !== undefined) payload.medium = data.medium || "";
  if (data.subjectId !== undefined) payload.subjectId = data.subjectId || "";
  if (data.subjectName !== undefined) payload.subjectName = data.subjectName || "";
  if (data.chapterId !== undefined) payload.chapterId = data.chapterId || "";
  if (data.chapterName !== undefined) payload.chapterName = data.chapterName || "";
  if (data.title !== undefined) payload.title = data.title.trim();
  if (data.description !== undefined) payload.description = data.description.trim();
  if (data.instructions !== undefined) payload.instructions = data.instructions.trim();
  if (data.dueDate !== undefined) payload.dueDate = data.dueDate || "";
  if (data.dueTime !== undefined) payload.dueTime = data.dueTime || "";
  if (data.totalMarks !== undefined) payload.totalMarks = Number(data.totalMarks) || 0;
  if (data.passingMarks !== undefined) payload.passingMarks = Number(data.passingMarks) || 0;
  if (data.attachmentUrl !== undefined) payload.attachmentUrl = data.attachmentUrl || "";

  await updateDoc(doc(db, "assignments", id), payload);
};

export const deleteAssignment = async (id: string): Promise<void> => {
  await deleteDoc(doc(db, "assignments", id));
};

export const submitAssignment = async (
  data: Omit<AssignmentSubmission, "id">
): Promise<string> => {
  const docRef = await addDoc(
    collection(db, "assignment_submissions"),
    {
      ...data,
      submittedAt: serverTimestamp(),
    }
  );

  return docRef.id;
};

export const getAssignmentSubmissions = async (
  assignmentId: string
): Promise<AssignmentSubmission[]> => {
  const q = query(
    collection(db, "assignment_submissions"),
    where("assignmentId", "==", assignmentId)
  );

  const snap = await getDocs(q);

  return snap.docs.map((d) => ({
    id: d.id,
    assignmentId: d.data().assignmentId,
    userId: d.data().userId,
    userName: d.data().userName,
    userEmail: d.data().userEmail,
    classId: d.data().classId,
    response: d.data().response || "",
    submittedAt: d.data().submittedAt,
  }));
};

export const getUserAssignmentSubmission = async (
  assignmentId: string,
  userId: string,
  classId?: string
): Promise<AssignmentSubmission | null> => {
  const filters: QueryConstraint[] = [
    where("assignmentId", "==", assignmentId),
    where("userId", "==", userId),
  ];

  if (classId) {
    filters.push(where("classId", "==", classId));
  }

  const q = query(
    collection(db, "assignment_submissions"),
    ...filters
  );

  const snap = await getDocs(q);

  if (snap.empty) return null;

  const d = snap.docs[0];

  return {
    id: d.id,
    assignmentId: d.data().assignmentId,
    userId: d.data().userId,
    userName: d.data().userName,
    userEmail: d.data().userEmail,
    classId: d.data().classId,
    response: d.data().response || "",
    submittedAt: d.data().submittedAt,
  };
};

// ==========================================
// 9. Quiz Attempt Helpers
// ==========================================

export const getQuizAttemptByUser = async (
  quizId: string,
  userId: string
): Promise<QuizAttempt | null> => {
  const q = query(
    collection(db, "quiz_attempts"),
    where("quizId", "==", quizId),
    where("userId", "==", userId)
  );

  const snap = await getDocs(q);

  if (snap.empty) return null;

  const d = snap.docs[0];

  return {
    id: d.id,
    ...d.data(),
  } as QuizAttempt;
};
