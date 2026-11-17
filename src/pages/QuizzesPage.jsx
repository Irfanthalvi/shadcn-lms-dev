
import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
} from "react";
import { useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  HelpCircle,
  Clock,
  PlayCircle,
  Search,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  GraduationCap,
  Sparkles,
  Trophy,
  Send,
  Flag,
  Check,
  Eye,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";
import {
  getQuizWindowStatus,
  hasStudentSubmitted,
  toDateTimeLocalValue,
  toIsoDateTime,
} from "@/lib/quizSchedule";

/* -------------------------------------------------------
   Helpers
------------------------------------------------------- */

const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

const isAllValue = (value) =>
  !value ||
  ["all", "all classes", "all groups", "all mediums", "any"].includes(
    normalize(value)
  );

const getEffectiveValue = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return value;
    }
  }
  return "";
};

const matchesStudentValue = (studentValue, contentValue) => {
  if (isAllValue(contentValue)) return true;
  if (!studentValue) return false;
  return normalize(studentValue) === normalize(contentValue);
};

const getQuestionDefaults = (id = `q_${Date.now()}`) => ({
  id,
  question: "",
  options: ["", "", "", ""],
  correctAnswer: 0,
  explanation: "",
});

const getInitialQuizForm = () => ({
  classId: "",
  subjectId: "",
  chapterId: "",
  title: "",
  description: "",
  timeLimitMinutes: 15,
  passingScore: 50,
  totalMarks: 5,
  startDate: "",
  endDate: "",
  questions: [getQuestionDefaults()],
});

export default function QuizzesPage() {
  const navigate = useNavigate();

  const {
    classes = [],
    subjects = [],
    chapters = [],
    quizzes = [],
    addQuiz,
    updateQuiz,
    deleteQuiz,
    studentAttempts = [],
    allQuizAttempts = [],
    startQuizAttempt,
    submitQuizAttempt,
    getQuizAnswerReview,
    loadingLms,
  } = useLms();

  const { user, userProfile, isAdmin } = useAuth();

  const studentClassId = !isAdmin
    ? userProfile?.classId
    : null;

  // Admission profile values only. Do not infer a student's
  // board/group/medium from the currently selected class.
  const studentBoardId = !isAdmin
    ? getEffectiveValue(userProfile?.boardId, userProfile?.board)
    : "";

  const studentGroupId = !isAdmin
    ? getEffectiveValue(userProfile?.groupId, userProfile?.academicGroupId)
    : "";

  const studentMedium = !isAdmin
    ? getEffectiveValue(userProfile?.medium, userProfile?.studyMedium)
    : "";

  const [activeTab, setActiveTab] = useState("quizzes");
  const [search, setSearch] = useState("");
  const [selectedClassFilter, setSelectedClassFilter] = useState("all");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState("all");

  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [quizForm, setQuizForm] = useState(getInitialQuizForm);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  const [preQuizModal, setPreQuizModal] = useState(null);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState({});
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [showAnswerReview, setShowAnswerReview] = useState(false);
  const [inspectAttemptModal, setInspectAttemptModal] = useState(null);
  const [isLoadingAnswerReview, setIsLoadingAnswerReview] = useState(false);

  const timerRef = useRef(null);
  const submissionRef = useRef(null);
  const autoSubmitLockRef = useRef(false);

  /* -------------------------------------------------------
     Related records and inherited metadata
  ------------------------------------------------------- */

  const getQuizRelations = (quiz) => {
    const chapter = chapters.find(
      (item) => String(item.id) === String(quiz?.chapterId)
    );

    const subjectId = getEffectiveValue(
      quiz?.subjectId,
      chapter?.subjectId
    );

    const subject = subjects.find(
      (item) => String(item.id) === String(subjectId)
    );

    const classId = getEffectiveValue(
      quiz?.classId,
      chapter?.classId,
      subject?.classId
    );

    const classItem = classes.find(
      (item) => String(item.id) === String(classId)
    );

    return { chapter, subject, classItem, classId, subjectId };
  };

  const getQuizMetadata = (quiz) => {
    const { chapter, subject, classItem } = getQuizRelations(quiz);

    return {
      boardId: getEffectiveValue(
        quiz?.boardId,
        chapter?.boardId,
        subject?.boardId,
        classItem?.boardId
      ),
      groupId: getEffectiveValue(
        quiz?.groupId,
        chapter?.groupId,
        subject?.groupId,
        classItem?.groupId
      ),
      medium: getEffectiveValue(
        quiz?.medium,
        chapter?.medium,
        subject?.medium,
        classItem?.medium
      ),
    };
  };

  const quizMatchesStudent = (quiz) => {
    if (!user?.uid || !studentClassId) return false;

    const { classId } = getQuizRelations(quiz);

    if (!classId || String(classId) !== String(studentClassId)) {
      return false;
    }

    const metadata = getQuizMetadata(quiz);

    if (
      metadata.boardId &&
      !matchesStudentValue(studentBoardId, metadata.boardId)
    ) {
      return false;
    }

    if (
      metadata.groupId &&
      !matchesStudentValue(studentGroupId, metadata.groupId)
    ) {
      return false;
    }

    if (
      metadata.medium &&
      !matchesStudentValue(studentMedium, metadata.medium)
    ) {
      return false;
    }

    return true;
  };

  /* -------------------------------------------------------
     Form dropdown filtering
  ------------------------------------------------------- */

  const formSubjects = useMemo(() => {
    if (!quizForm.classId) return [];

    return subjects.filter(
      (subject) =>
        String(subject.classId) === String(quizForm.classId)
    );
  }, [subjects, quizForm.classId]);

  const formChapters = useMemo(() => {
    if (!quizForm.subjectId) return [];

    return chapters.filter(
      (chapter) =>
        String(chapter.subjectId) === String(quizForm.subjectId) &&
        (!chapter.classId ||
          String(chapter.classId) === String(quizForm.classId))
    );
  }, [chapters, quizForm.subjectId, quizForm.classId]);

  const filterSubjects = useMemo(() => {
    let list = subjects;

    if (isAdmin && selectedClassFilter !== "all") {
      list = list.filter(
        (subject) =>
          String(subject.classId) === String(selectedClassFilter)
      );
    }

    if (!isAdmin && studentClassId) {
      list = list.filter(
        (subject) =>
          String(subject.classId) === String(studentClassId)
      );
    }

    return list;
  }, [subjects, isAdmin, selectedClassFilter, studentClassId]);

  useEffect(() => {
    if (!isAdmin && studentClassId) {
      setSelectedClassFilter(String(studentClassId));
    }
  }, [isAdmin, studentClassId]);

  useEffect(() => {
    if (
      selectedSubjectFilter !== "all" &&
      !filterSubjects.some(
        (subject) =>
          String(subject.id) === String(selectedSubjectFilter)
      )
    ) {
      setSelectedSubjectFilter("all");
    }
  }, [filterSubjects, selectedSubjectFilter]);

  /* -------------------------------------------------------
     Quiz and attempt filtering
  ------------------------------------------------------- */

  const filteredQuizzes = useMemo(() => {
    return quizzes.filter((quiz) => {
      const relations = getQuizRelations(quiz);

      if (isAdmin) {
        if (
          selectedClassFilter !== "all" &&
          String(relations.classId) !== String(selectedClassFilter)
        ) {
          return false;
        }
      } else {
        if (!quizMatchesStudent(quiz)) return false;
      }

      if (
        selectedSubjectFilter !== "all" &&
        String(relations.subjectId) !== String(selectedSubjectFilter)
      ) {
        return false;
      }

      if (search.trim()) {
        const query = normalize(search);
        const titleMatch = normalize(quiz.title).includes(query);
        const subjectMatch = normalize(
          relations.subject?.name
        ).includes(query);

        if (!titleMatch && !subjectMatch) return false;
      }

      return true;
    });
  }, [
    quizzes,
    isAdmin,
    studentClassId,
    studentBoardId,
    studentGroupId,
    studentMedium,
    selectedClassFilter,
    selectedSubjectFilter,
    search,
    subjects,
    chapters,
    classes,
    user?.uid,
  ]);

  const displayAttempts = useMemo(() => {
    if (!isAdmin && (!user?.uid || !studentClassId)) return [];

    const list = isAdmin ? allQuizAttempts : studentAttempts;

    return list.filter((attempt) => {
      if (!isAdmin) {
        // Students only see their own attempts for their exact class.
        if (String(attempt.userId) !== String(user.uid)) return false;
        if (String(attempt.classId) !== String(studentClassId)) {
          return false;
        }
      } else if (
        selectedClassFilter !== "all" &&
        String(attempt.classId) !== String(selectedClassFilter)
      ) {
        return false;
      }

      if (search.trim()) {
        const query = normalize(search);

        if (isAdmin) {
          const studentMatch =
            normalize(attempt.userName).includes(query) ||
            normalize(attempt.userEmail).includes(query);

          const titleMatch = normalize(attempt.quizTitle).includes(query);

          return studentMatch || titleMatch;
        }

        return normalize(attempt.quizTitle).includes(query);
      }

      return true;
    });
  }, [
    isAdmin,
    user?.uid,
    studentClassId,
    allQuizAttempts,
    studentAttempts,
    selectedClassFilter,
    search,
  ]);

  /* -------------------------------------------------------
     Admin create/edit quiz
  ------------------------------------------------------- */

  const openCreateQuizModal = () => {
    if (!isAdmin) return;

    const initialClassId =
      selectedClassFilter !== "all"
        ? selectedClassFilter
        : classes[0]?.id || "";

    const initialSubject = subjects.find(
      (subject) =>
        String(subject.classId) === String(initialClassId)
    );

    const initialChapter = initialSubject
      ? chapters.find(
          (chapter) =>
            String(chapter.subjectId) === String(initialSubject.id)
        )
      : null;

    setEditingQuiz(null);

    setQuizForm({
      ...getInitialQuizForm(),
      classId: String(initialClassId),
      subjectId: initialSubject?.id || "",
      chapterId: initialChapter?.id || "",
      description: "",
      questions: [getQuestionDefaults()],
    });

    setIsQuizModalOpen(true);
  };

  const openEditQuizModal = (quiz, event) => {
    event?.stopPropagation();
    if (!isAdmin) return;

    const relations = getQuizRelations(quiz);

    setEditingQuiz(quiz);

    setQuizForm({
      classId: String(relations.classId || ""),
      subjectId: String(relations.subjectId || ""),
      chapterId: String(quiz.chapterId || ""),
      title: quiz.title || "",
      description: quiz.description || "",
      timeLimitMinutes: quiz.timeLimitMinutes || 15,
      passingScore: quiz.passingScore ?? 50,
      totalMarks: quiz.totalMarks || quiz.questions?.length || 5,
      startDate: toDateTimeLocalValue(quiz.startDate),
      endDate: toDateTimeLocalValue(quiz.endDate),
      questions:
        Array.isArray(quiz.questions) && quiz.questions.length
          ? quiz.questions.map((question, index) => ({
              ...question,
              id: question.id || `q_${Date.now()}_${index}`,
              options: Array.isArray(question.options)
                ? [...question.options]
                : ["", "", "", ""],
              correctAnswer: Number(question.correctAnswer ?? 0),
            }))
          : [getQuestionDefaults()],
    });

    setIsQuizModalOpen(true);
  };

  const addQuestionField = () => {
    setQuizForm((previous) => ({
      ...previous,
      questions: [
        ...previous.questions,
        getQuestionDefaults(
          `q_${Date.now()}_${previous.questions.length + 1}`
        ),
      ],
    }));
  };

  const removeQuestionField = (index) => {
    if (quizForm.questions.length <= 1) {
      toast.error("A quiz must have at least one question.");
      return;
    }

    setQuizForm((previous) => ({
      ...previous,
      questions: previous.questions.filter(
        (_, questionIndex) => questionIndex !== index
      ),
    }));
  };

  const updateQuestionField = (index, field, value) => {
    setQuizForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, questionIndex) =>
        questionIndex === index
          ? { ...question, [field]: value }
          : question
      ),
    }));
  };

  const updateOptionText = (questionIndex, optionIndex, value) => {
    setQuizForm((previous) => ({
      ...previous,
      questions: previous.questions.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.map((option, currentIndex) =>
                currentIndex === optionIndex ? value : option
              ),
            }
          : question
      ),
    }));
  };

  const handleSaveQuiz = async (event) => {
    event.preventDefault();

    if (!isAdmin) {
      toast.error("Only administrators can manage quizzes.");
      return;
    }

    if (!quizForm.title.trim()) {
      toast.error("Please provide a quiz title.");
      return;
    }

    if (!quizForm.classId || !quizForm.subjectId) {
      toast.error("Please select a class and subject.");
      return;
    }

    const selectedClass = classes.find(
      (item) => String(item.id) === String(quizForm.classId)
    );

    const selectedSubject = subjects.find(
      (item) =>
        String(item.id) === String(quizForm.subjectId) &&
        String(item.classId) === String(quizForm.classId)
    );

    if (!selectedClass || !selectedSubject) {
      toast.error("The selected class or subject is invalid.");
      return;
    }

    const selectedChapter = quizForm.chapterId
      ? chapters.find(
          (item) =>
            String(item.id) === String(quizForm.chapterId) &&
            String(item.subjectId) === String(quizForm.subjectId)
        )
      : null;

    if (quizForm.chapterId && !selectedChapter) {
      toast.error("The selected chapter does not belong to this subject.");
      return;
    }

    const startDate = toIsoDateTime(quizForm.startDate);
    const endDate = toIsoDateTime(quizForm.endDate);

    if (
      !startDate ||
      !endDate ||
      Date.parse(startDate) >= Date.parse(endDate)
    ) {
      toast.error("Choose a valid start date before the deadline.");
      return;
    }

    const timeLimit = Number(quizForm.timeLimitMinutes);
    const passingScore = Number(quizForm.passingScore);

    if (!Number.isFinite(timeLimit) || timeLimit < 1 || timeLimit > 180) {
      toast.error("Time limit must be between 1 and 180 minutes.");
      return;
    }

    if (
      !Number.isFinite(passingScore) ||
      passingScore < 0 ||
      passingScore > 100
    ) {
      toast.error("Passing score must be between 0 and 100.");
      return;
    }

    if (!quizForm.questions.length) {
      toast.error("Add at least one question.");
      return;
    }

    for (let index = 0; index < quizForm.questions.length; index++) {
      const question = quizForm.questions[index];

      if (!question.question?.trim()) {
        toast.error(`Question ${index + 1} cannot be empty.`);
        return;
      }

      if (
        !Array.isArray(question.options) ||
        question.options.length !== 4 ||
        question.options.some((option) => !String(option).trim())
      ) {
        toast.error(`Provide all four options for Question ${index + 1}.`);
        return;
      }

      if (
        !Number.isInteger(Number(question.correctAnswer)) ||
        Number(question.correctAnswer) < 0 ||
        Number(question.correctAnswer) > 3
      ) {
        toast.error(`Select a correct answer for Question ${index + 1}.`);
        return;
      }
    }

    setIsSubmittingQuiz(true);

    try {
      // Preserve inherited board/group/medium values.
      const boardId = getEffectiveValue(
        selectedChapter?.boardId,
        selectedSubject.boardId,
        selectedClass.boardId
      );

      const groupId = getEffectiveValue(
        selectedChapter?.groupId,
        selectedSubject.groupId,
        selectedClass.groupId
      );

      const medium = getEffectiveValue(
        selectedChapter?.medium,
        selectedSubject.medium,
        selectedClass.medium
      );

      const quizPayload = {
        title: quizForm.title.trim(),
        description: quizForm.description.trim(),
        classId: String(quizForm.classId),
        subjectId: String(quizForm.subjectId),
        chapterId: String(quizForm.chapterId || ""),
        boardId: String(boardId || ""),
        groupId: String(groupId || ""),
        medium: String(medium || ""),
        timeLimitMinutes: timeLimit,
        passingScore,
        totalMarks:
          Number(quizForm.totalMarks) || quizForm.questions.length,
        startDate,
        endDate,
        questions: quizForm.questions.map((question) => ({
          ...question,
          question: question.question.trim(),
          options: question.options.map((option) => String(option).trim()),
          correctAnswer: Number(question.correctAnswer),
          explanation: String(question.explanation || "").trim(),
        })),
      };

      if (editingQuiz) {
        await updateQuiz(editingQuiz.id, quizPayload);
        toast.success("Quiz updated successfully.");
      } else {
        await addQuiz(quizPayload);
        toast.success("Quiz created successfully.");
      }

      setIsQuizModalOpen(false);
      setEditingQuiz(null);
    } catch (error) {
      console.error("Quiz save failed:", error);
      toast.error(error?.message || "Could not save the quiz.");
    } finally {
      setIsSubmittingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (quizId, quizTitle, event) => {
    event?.stopPropagation();

    if (!isAdmin) return;

    if (
      !window.confirm(
        `Are you sure you want to delete "${quizTitle}"? This cannot be undone.`
      )
    ) {
      return;
    }

    try {
      await deleteQuiz(quizId);
      toast.success("Quiz deleted successfully.");
    } catch (error) {
      console.error("Quiz delete failed:", error);
      toast.error(error?.message || "Could not delete the quiz.");
    }
  };

  /* -------------------------------------------------------
     Student quiz availability and attempts
  ------------------------------------------------------- */

  const getUserAttempt = (quizId) => {
    if (!user?.uid) return null;

    return studentAttempts.find(
      (attempt) =>
        String(attempt.quizId) === String(quizId) &&
        String(attempt.userId) === String(user.uid) &&
        attempt.attemptType !== "deadline_zero"
    ) || null;
  };

  const hasSubmittedQuiz = (quiz) => {
    if (!user?.uid) return false;

    return (
      Boolean(quiz.hasSubmitted) ||
      hasStudentSubmitted(studentAttempts, quiz.id, user.uid)
    );
  };

  const handleInitiateQuiz = (quiz) => {
    if (isAdmin) {
      toast.error("Admin accounts cannot take student quizzes.");
      return;
    }

    if (!quizMatchesStudent(quiz)) {
      toast.error("This quiz is not assigned to your admission.");
      return;
    }

    const availability = getQuizWindowStatus(quiz);
    const submitted = hasSubmittedQuiz(quiz);

    if (availability !== "open" || submitted) {
      toast.error(
        submitted
          ? "You have already submitted this quiz."
          : availability === "upcoming"
            ? "This quiz has not started yet."
            : availability === "expired"
              ? "The quiz deadline has passed."
              : "This quiz has not been scheduled."
      );
      return;
    }

    setPreQuizModal({ quiz });
  };

  const startActiveQuiz = async (quiz) => {
    if (isAdmin || !user?.uid || !studentClassId) {
      toast.error("A valid student admission is required.");
      setPreQuizModal(null);
      return;
    }

    if (!quizMatchesStudent(quiz)) {
      toast.error("This quiz is not assigned to your admission.");
      setPreQuizModal(null);
      return;
    }

    if (
      getQuizWindowStatus(quiz) !== "open" ||
      hasSubmittedQuiz(quiz)
    ) {
      toast.error("This quiz is no longer available.");
      setPreQuizModal(null);
      return;
    }

    try {
      const session = await startQuizAttempt(quiz.id);

      if (!session || Number(session.remainingSeconds) <= 0) {
        throw new Error("The quiz attempt has expired.");
      }

      autoSubmitLockRef.current = false;
      setPreQuizModal(null);
      setActiveQuiz(quiz);
      setCurrentQuestionIndex(0);
      setSelectedAnswers({});
      setMarkedForReview({});
      setQuizFinished(false);
      setQuizResult(null);
      setShowAnswerReview(false);
      setTimeLeftSeconds(Number(session.remainingSeconds));

      toast.success(
        `Exam started! You have ${Math.ceil(
          Number(session.remainingSeconds) / 60
        )} minutes remaining.`
      );
    } catch (error) {
      console.error("Could not start quiz:", error);
      toast.error(error?.message || "Could not start the quiz.");
    }
  };

  /* -------------------------------------------------------
     Submission and timer
  ------------------------------------------------------- */

  const executeSubmission = async () => {
    if (!activeQuiz || quizFinished || autoSubmitLockRef.current) return;

    autoSubmitLockRef.current = true;
    setConfirmSubmitOpen(false);

    try {
      const gradedResult = await submitQuizAttempt({
        quizId: activeQuiz.id,
        selectedAnswers,
      });

      if (!gradedResult?.attempt) {
        throw new Error("The server did not return a submission result.");
      }

      const attempt = gradedResult.attempt;

      // Never display another student's returned attempt.
      if (
        String(attempt.userId) !== String(user?.uid) ||
        String(attempt.quizId) !== String(activeQuiz.id)
      ) {
        throw new Error("The returned submission does not belong to this account.");
      }

      const timeSpent = Number(attempt.timeTakenSeconds) || 0;

      setQuizFinished(true);
      setQuizResult({
        ...attempt,
        timeTakenString: `${Math.floor(timeSpent / 60)}m ${timeSpent % 60}s`,
      });

      if (attempt.passed) {
        toast.success(`Passed! You achieved ${attempt.percentage}%.`);
      } else {
        toast.error(
          `Exam finished: ${attempt.percentage}%. You need ${
            activeQuiz.passingScore ?? 50
          }% to pass.`
        );
      }
    } catch (error) {
      console.error("Quiz submission failed:", error);
      autoSubmitLockRef.current = false;
      toast.error(error?.message || "Failed to submit quiz. Please try again.");
    }
  };

  submissionRef.current = executeSubmission;

  useEffect(() => {
    if (!activeQuiz || quizFinished || timeLeftSeconds <= 0) {
      clearInterval(timerRef.current);
      return undefined;
    }

    timerRef.current = setInterval(() => {
      setTimeLeftSeconds((previous) => {
        if (previous <= 1) {
          clearInterval(timerRef.current);

          if (!autoSubmitLockRef.current) {
            toast.error("Time expired! Your examination is being submitted.");
            submissionRef.current?.();
          }

          return 0;
        }

        return previous - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [activeQuiz, quizFinished, timeLeftSeconds > 0]);

  const handleLoadAnswerReview = async (quiz, attempt) => {
    if (isAdmin || !user?.uid || !attempt) {
      toast.error("Answer review is not available.");
      return;
    }

    // Ownership and quiz relation must match before requesting review.
    if (
      String(attempt.userId) !== String(user.uid) ||
      String(attempt.quizId) !== String(quiz.id)
    ) {
      toast.error("You cannot view another student's answers.");
      return;
    }

    if (!quizMatchesStudent(quiz)) {
      toast.error("This quiz is not assigned to your admission.");
      return;
    }

    setIsLoadingAnswerReview(true);

    try {
      const answerReview = await getQuizAnswerReview(quiz.id);

      setActiveQuiz(quiz);
      setSelectedAnswers(attempt.selectedAnswers || {});
      setQuizResult({ ...attempt, answerReview });
      setQuizFinished(true);
      setShowAnswerReview(true);
    } catch (error) {
      console.error("Could not load answer review:", error);
      toast.error(error?.message || "Answer review is not available yet.");
    } finally {
      setIsLoadingAnswerReview(false);
    }
  };

  const handleSelectOption = (questionIndex, optionIndex) => {
    if (quizFinished) return;

    setSelectedAnswers((previous) => ({
      ...previous,
      [questionIndex]: optionIndex,
    }));
  };

  const toggleMarkForReview = (index) => {
    setMarkedForReview((previous) => ({
      ...previous,
      [index]: !previous[index],
    }));
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remaining
    ).padStart(2, "0")}`;
  };

  const closeActiveQuiz = () => {
    clearInterval(timerRef.current);
    setActiveQuiz(null);
    setQuizResult(null);
    setQuizFinished(false);
    setShowAnswerReview(false);
    setSelectedAnswers({});
    setMarkedForReview({});
    setTimeLeftSeconds(0);
    autoSubmitLockRef.current = false;
  };

  /* -------------------------------------------------------
     Pre-quiz status
  ------------------------------------------------------- */

  const preQuizAvailability = preQuizModal
    ? getQuizWindowStatus(preQuizModal.quiz)
    : "unscheduled";

  const preQuizHasSubmitted = preQuizModal
    ? hasSubmittedQuiz(preQuizModal.quiz)
    : false;

  const canStartPreQuiz =
    !isAdmin &&
    Boolean(user?.uid && studentClassId) &&
    preQuizAvailability === "open" &&
    !preQuizHasSubmitted &&
    preQuizModal &&
    quizMatchesStudent(preQuizModal.quiz);

  /* -------------------------------------------------------
     Render
  ------------------------------------------------------- */

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
              Multi-Board Assessment Center
            </span>

            {!isAdmin && userProfile?.className && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-secondary text-secondary-foreground border border-border">
                {userProfile.className}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-1.5">
            {isAdmin ? "Institutional Quizzes & Tests" : "My Chapter Quizzes"}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? "Create and manage assessments for classes, subjects and chapters."
              : "Complete quizzes assigned to your enrolled board and class."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <Button
              onClick={openCreateQuizModal}
              className="text-xs h-9 rounded-xl font-bold gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create New Quiz
            </Button>
          )}

          <Button
            variant="outline"
            onClick={() => navigate("/classes")}
            className="text-xs h-9 rounded-xl font-semibold gap-1.5"
          >
            <GraduationCap className="w-4 h-4 text-primary" />
            Browse Curriculum
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border/70 pb-3">
        <button
          onClick={() => setActiveTab("quizzes")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "quizzes"
              ? "bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-500 text-white shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          {isAdmin ? "All Quizzes" : "My Class Quizzes"}
          <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-black/20 text-white font-mono">
            {filteredQuizzes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("results")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "results"
              ? "bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-500 text-white shadow-sm"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
          }`}
        >
          <Trophy className="w-4 h-4" />
          {isAdmin ? "Student Submissions" : "My Quiz Results"}
          <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-black/20 text-white font-mono">
            {displayAttempts.length}
          </span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-border/80 shadow-sm">
        <div className="relative flex-1 w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder={
              activeTab === "quizzes"
                ? "Search quizzes by title or subject..."
                : "Search submissions..."
            }
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 h-9 text-xs rounded-xl"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          {isAdmin && (
            <select
              value={selectedClassFilter}
              onChange={(event) => {
                setSelectedClassFilter(event.target.value);
                setSelectedSubjectFilter("all");
              }}
              className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none font-medium"
            >
              <option value="all">All Classes</option>
              {classes.map((classItem) => (
                <option key={classItem.id} value={classItem.id}>
                  {classItem.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedSubjectFilter}
            onChange={(event) => setSelectedSubjectFilter(event.target.value)}
            className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none font-medium"
          >
            <option value="all">All Subjects</option>
            {filterSubjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name} ({subject.code || subject.classId})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quiz list */}
      {activeTab === "quizzes" && (
        <>
          {!isAdmin && (!user?.uid || !studentClassId) ? (
            <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-3">
              <AlertCircle className="w-10 h-10 text-destructive mx-auto" />
              <h3 className="text-base font-bold text-foreground">
                Admission information required
              </h3>
              <p className="text-xs text-muted-foreground">
                Your student profile does not have a valid class admission.
                Please contact your administrator.
              </p>
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <HelpCircle className="w-7 h-7" />
              </div>

              <div>
                <h3 className="text-base font-bold text-foreground">
                  No quizzes available
                </h3>
                <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                  {search
                    ? "No quizzes match your search."
                    : isAdmin
                      ? "No quizzes have been created yet."
                      : "There are currently no quizzes assigned to your admission."}
                </p>
              </div>

              {isAdmin && (
                <Button
                  onClick={openCreateQuizModal}
                  size="sm"
                  className="rounded-xl font-bold text-xs gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add First Quiz
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredQuizzes.map((quiz) => {
                const relations = getQuizRelations(quiz);
                const userAttempt = !isAdmin
                  ? getUserAttempt(quiz.id)
                  : null;

                const hasSubmitted = !isAdmin && hasSubmittedQuiz(quiz);
                const availability = getQuizWindowStatus(quiz);
                const canStart =
                  !isAdmin &&
                  availability === "open" &&
                  !hasSubmitted;

                return (
                  <div
                    key={quiz.id}
                    className="group p-5 rounded-2xl bg-card border border-border/80 hover:border-primary/50 hover:shadow-lg transition-all duration-200 flex flex-col justify-between relative overflow-hidden"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                            {relations.subject?.name || "Subject"}
                          </span>

                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                            {relations.classItem?.name || "Class"}
                          </span>
                        </div>

                        {userAttempt ? (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                              userAttempt.passed
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-destructive/10 text-destructive border border-destructive/20"
                            }`}
                          >
                            <Trophy className="w-3 h-3" />
                            {userAttempt.percentage}%
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                            {isAdmin ? "Quiz" : "New Test"}
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-sm sm:text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                        {quiz.title}
                      </h3>

                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {quiz.description || "Chapter assessment."}
                      </p>

                      <div className="flex items-center gap-3 pt-2 text-[11px] text-muted-foreground border-t border-border/60 flex-wrap">
                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <HelpCircle className="w-3.5 h-3.5 text-primary" />
                          {quiz.questions?.length || 0} Questions
                        </span>

                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Clock className="w-3.5 h-3.5 text-cyan-500" />
                          {quiz.timeLimitMinutes || 15} Mins
                        </span>

                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Trophy className="w-3.5 h-3.5 text-amber-500" />
                          Pass: {quiz.passingScore ?? 50}%
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                      {!isAdmin &&
                      hasSubmitted &&
                      userAttempt &&
                      availability === "expired" ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            handleLoadAnswerReview(quiz, userAttempt)
                          }
                          disabled={isLoadingAnswerReview}
                          className="text-xs font-bold rounded-xl h-8 gap-1.5 flex-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {isLoadingAnswerReview
                            ? "Loading Review..."
                            : "Review Answers"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() =>
                            isAdmin
                              ? openEditQuizModal(quiz)
                              : handleInitiateQuiz(quiz)
                          }
                          disabled={!isAdmin && !canStart}
                          className="text-xs font-bold rounded-xl h-8 gap-1.5 flex-1"
                        >
                          {isAdmin ? (
                            <>
                              <Pencil className="w-3.5 h-3.5" />
                              Edit Quiz
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5" />
                              {hasSubmitted
                                ? "Submitted"
                                : availability === "upcoming"
                                  ? "Not Started"
                                  : availability === "expired"
                                    ? "Closed"
                                    : availability === "unscheduled"
                                      ? "Schedule Required"
                                      : "Start Assessment"}
                            </>
                          )}
                        </Button>
                      )}

                      {isAdmin && (
                        <button
                          onClick={(event) =>
                            handleDeleteQuiz(
                              quiz.id,
                              quiz.title,
                              event
                            )
                          }
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          title="Delete Quiz"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Results */}
      {activeTab === "results" && (
        <div className="space-y-4">
          {displayAttempts.length === 0 ? (
            <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-3">
              <Trophy className="w-12 h-12 text-muted-foreground/60 mx-auto" />
              <h3 className="text-base font-bold text-foreground">
                No submissions found
              </h3>
              <p className="text-xs text-muted-foreground">
                {search
                  ? "No submissions match your search."
                  : "No quiz submissions are available."}
              </p>
            </div>
          ) : (
            <div className="bg-card border border-border/80 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-muted/30 text-muted-foreground text-[11px] uppercase tracking-wider border-b border-border font-bold">
                    <tr>
                      <th className="px-5 py-3.5">Student</th>
                      <th className="px-4 py-3.5">Class</th>
                      <th className="px-5 py-3.5">Quiz</th>
                      <th className="px-4 py-3.5">Score</th>
                      <th className="px-4 py-3.5">Percentage</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">Submitted</th>
                      <th className="px-4 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border/60">
                    {displayAttempts.map((attempt, index) => {
                      const matchClass = classes.find(
                        (item) =>
                          String(item.id) === String(attempt.classId)
                      );

                      return (
                        <tr
                          key={attempt.id || index}
                          className="hover:bg-muted/20 transition-colors"
                        >
                          <td className="px-5 py-3.5 font-semibold text-foreground">
                            <div>{attempt.userName || "Student"}</div>
                            <div className="text-[11px] text-muted-foreground font-normal">
                              {attempt.userEmail || ""}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-xs text-muted-foreground font-medium">
                            {matchClass?.name || attempt.classId || "Class"}
                          </td>

                          <td className="px-5 py-3.5 font-medium text-foreground">
                            {attempt.quizTitle || "Quiz"}
                          </td>

                          <td className="px-4 py-3.5 font-mono font-bold">
                            {attempt.score} / {attempt.totalQuestions}
                          </td>

                          <td className="px-4 py-3.5 font-bold">
                            {attempt.percentage}%
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${
                                attempt.passed
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-destructive/10 text-destructive border-destructive/20"
                              }`}
                            >
                              {attempt.passed ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" />
                                  Pass
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3" />
                                  Fail
                                </>
                              )}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-xs text-muted-foreground">
                            {attempt.submittedAtString || "Recorded"}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setInspectAttemptModal(attempt)}
                              className="text-xs h-8 px-2.5 rounded-xl text-primary hover:text-primary font-bold gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Answers
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pre-Quiz Dialog */}
      <Dialog
        open={!!preQuizModal}
        onOpenChange={(open) => !open && setPreQuizModal(null)}
      >
        <DialogContent className="max-w-md rounded-2xl">
          {preQuizModal && (
            <div className="space-y-4">
              <DialogHeader>
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-1">
                  <HelpCircle className="w-6 h-6" />
                </div>

                <DialogTitle className="text-xl font-black text-foreground">
                  {preQuizModal.quiz.title}
                </DialogTitle>

                <p className="text-xs text-muted-foreground">
                  Virtual Examination Mode
                </p>
              </DialogHeader>

              <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Questions:</span>
                  <span className="font-bold text-foreground">
                    {preQuizModal.quiz.questions?.length || 0} MCQs
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Time Limit:</span>
                  <span className="font-bold text-foreground">
                    {preQuizModal.quiz.timeLimitMinutes || 15} Minutes
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Passing Score:</span>
                  <span className="font-bold text-foreground">
                    {preQuizModal.quiz.passingScore ?? 50}%
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Availability:</span>
                  <span className="font-bold text-foreground">
                    {preQuizAvailability}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  The countdown begins when you start. Answers are
                  automatically submitted when the timer reaches zero.
                </span>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={() => setPreQuizModal(null)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>

                <Button
                  onClick={() => startActiveQuiz(preQuizModal.quiz)}
                  disabled={!canStartPreQuiz}
                  className="rounded-xl text-xs font-bold gap-1.5"
                >
                  <PlayCircle className="w-4 h-4" />
                  {preQuizHasSubmitted
                    ? "Already Submitted"
                    : "Start Examination"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Active Examination */}
      {activeQuiz && (
        <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex flex-col overflow-y-auto p-4 sm:p-6 lg:p-8 animate-in fade-in duration-200">
          <div className="max-w-4xl w-full mx-auto flex items-center justify-between border-b border-border pb-4">
            <div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                Live Virtual Examination
              </span>

              <h2 className="text-lg sm:text-xl font-black text-foreground mt-1">
                {activeQuiz.title}
              </h2>
            </div>

            {!quizFinished && (
              <div
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-sm font-mono font-bold shadow-sm ${
                  timeLeftSeconds < 120
                    ? "bg-destructive/10 text-destructive border-destructive/30 animate-pulse"
                    : "bg-card text-foreground border-border"
                }`}
              >
                <Clock className="w-4 h-4 text-primary" />
                {formatTime(timeLeftSeconds)}
              </div>
            )}
          </div>

          <div className="max-w-3xl w-full mx-auto my-auto py-6">
            {!quizFinished ? (
              <div className="space-y-6">
                <div className="p-3 rounded-2xl bg-card border border-border/80 shadow-sm space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
                    <span className="font-bold uppercase tracking-wider">
                      Question Navigator
                    </span>

                    <div className="flex items-center gap-3">
                      <span>
                        Answered ({Object.keys(selectedAnswers).length})
                      </span>
                      <span>
                        Flagged (
                        {Object.values(markedForReview).filter(Boolean).length})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activeQuiz.questions?.map((_, index) => {
                      const current = index === currentQuestionIndex;
                      const answered = selectedAnswers[index] !== undefined;
                      const flagged = markedForReview[index];

                      let className =
                        "bg-muted/60 text-muted-foreground hover:bg-muted";

                      if (current) {
                        className =
                          "bg-primary text-primary-foreground font-black ring-2 ring-primary/30";
                      } else if (flagged) {
                        className = "bg-amber-500 text-white font-bold";
                      } else if (answered) {
                        className = "bg-emerald-600 text-white font-bold";
                      }

                      return (
                        <button
                          key={index}
                          onClick={() => setCurrentQuestionIndex(index)}
                          className={`w-8 h-8 rounded-xl text-xs font-semibold flex items-center justify-center transition-all ${className}`}
                        >
                          {index + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeQuiz.questions?.[currentQuestionIndex] && (
                  <div className="p-6 sm:p-8 rounded-3xl bg-card border border-border/80 shadow-sm space-y-6">
                    <div className="flex items-center justify-between pb-3 border-b border-border/60">
                      <span className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary font-bold text-xs">
                        Question {currentQuestionIndex + 1} of{" "}
                        {activeQuiz.questions.length}
                      </span>

                      <Button
                        variant={
                          markedForReview[currentQuestionIndex]
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() =>
                          toggleMarkForReview(currentQuestionIndex)
                        }
                        className={`gap-1.5 text-xs h-8 rounded-xl ${
                          markedForReview[currentQuestionIndex]
                            ? "bg-amber-500 hover:bg-amber-600 text-white border-transparent font-bold"
                            : "text-muted-foreground"
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        {markedForReview[currentQuestionIndex]
                          ? "Flagged for Review"
                          : "Mark for Review"}
                      </Button>
                    </div>

                    <div className="text-base sm:text-lg font-bold text-foreground leading-relaxed">
                      {activeQuiz.questions[currentQuestionIndex].question}
                    </div>

                    <div className="space-y-3 pt-2">
                      {activeQuiz.questions[currentQuestionIndex].options?.map(
                        (option, optionIndex) => {
                          const selected =
                            selectedAnswers[currentQuestionIndex] ===
                            optionIndex;

                          return (
                            <button
                              type="button"
                              key={optionIndex}
                              onClick={() =>
                                handleSelectOption(
                                  currentQuestionIndex,
                                  optionIndex
                                )
                              }
                              className={`w-full text-left p-4 rounded-2xl border transition-all duration-150 flex items-center justify-between ${
                                selected
                                  ? "border-primary bg-primary/10 text-foreground font-bold shadow-sm ring-1 ring-primary"
                                  : "border-border/80 bg-card hover:border-border hover:bg-muted/30 text-foreground"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold ${
                                    selected
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted text-muted-foreground"
                                  }`}
                                >
                                  {String.fromCharCode(65 + optionIndex)}
                                </div>

                                <span className="text-xs sm:text-sm">
                                  {option}
                                </span>
                              </div>

                              <div
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                  selected
                                    ? "border-primary bg-primary"
                                    : "border-muted-foreground/40"
                                }`}
                              >
                                {selected && (
                                  <Check className="w-3 h-3 text-primary-foreground" />
                                )}
                              </div>
                            </button>
                          );
                        }
                      )}
                    </div>

                    <div className="pt-4 border-t border-border/60 flex items-center justify-between">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setCurrentQuestionIndex((previous) =>
                            Math.max(0, previous - 1)
                          )
                        }
                        disabled={currentQuestionIndex === 0}
                        className="gap-1.5 text-xs h-9 rounded-xl font-semibold"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </Button>

                      {currentQuestionIndex ===
                      activeQuiz.questions.length - 1 ? (
                        <Button
                          size="sm"
                          onClick={() => setConfirmSubmitOpen(true)}
                          className="gap-1.5 text-xs font-bold h-9 rounded-xl"
                        >
                          Review & Submit
                          <Send className="w-3.5 h-3.5" />
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() =>
                            setCurrentQuestionIndex((previous) => previous + 1)
                          }
                          className="gap-1.5 text-xs font-bold h-9 rounded-xl"
                        >
                          Next Question
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              quizResult && (
                <div className="p-6 sm:p-8 rounded-3xl bg-card border border-border/80 text-center space-y-6 shadow-xl animate-in fade-in duration-300">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                    <Sparkles className="w-3.5 h-3.5" />
                    Official Result Card
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-black text-foreground">
                    {activeQuiz.title}
                  </h1>

                  <div
                    className={`p-6 rounded-2xl border ${
                      quizResult.passed
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                        : "bg-destructive/10 border-destructive/30 text-destructive"
                    }`}
                  >
                    <div className="text-5xl font-black">
                      {quizResult.percentage}%
                    </div>

                    <div className="text-sm font-bold uppercase tracking-wider mt-1">
                      {quizResult.passed
                        ? "Examination Passed"
                        : "Needs Revision"}
                    </div>

                    <p className="text-xs mt-1 opacity-80">
                      Score: {quizResult.score} / {quizResult.totalQuestions}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-muted/40 border border-border">
                      <div className="text-muted-foreground">Total Marks</div>
                      <div className="text-base font-black text-foreground mt-0.5">
                        {quizResult.score} / {quizResult.totalQuestions}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-muted/40 border border-border">
                      <div className="text-muted-foreground">Time Spent</div>
                      <div className="text-base font-black text-foreground mt-0.5">
                        {quizResult.timeTakenString || "Completed"}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-muted/40 border border-border">
                      <div className="text-muted-foreground">Submission</div>
                      <div className="text-base font-black text-foreground mt-0.5">
                        {quizResult.autoSubmitted
                          ? "Auto Expired"
                          : "Manual"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
                    {quizResult.answerReview ? (
                      <Button
                        onClick={() =>
                          setShowAnswerReview((previous) => !previous)
                        }
                        variant="outline"
                        className="text-xs font-bold rounded-xl h-10 gap-1.5"
                      >
                        <Eye className="w-4 h-4 text-primary" />
                        {showAnswerReview
                          ? "Hide Answer Key"
                          : "Review Answers"}
                      </Button>
                    ) : (
                      !isAdmin &&
                      quizResult.attemptType !== "deadline_zero" &&
                      getQuizWindowStatus(activeQuiz) === "expired" && (
                        <Button
                          onClick={() =>
                            handleLoadAnswerReview(activeQuiz, quizResult)
                          }
                          disabled={isLoadingAnswerReview}
                          variant="outline"
                          className="text-xs font-bold rounded-xl h-10 gap-1.5"
                        >
                          <Eye className="w-4 h-4 text-primary" />
                          {isLoadingAnswerReview
                            ? "Loading Review..."
                            : "Review Answers"}
                        </Button>
                      )
                    )}

                    <Button
                      onClick={closeActiveQuiz}
                      className="text-xs font-bold rounded-xl h-10"
                    >
                      Close & Return
                    </Button>
                  </div>

                  {showAnswerReview && quizResult.answerReview && (
                    <div className="space-y-3 pt-4 text-left border-t border-border">
                      {activeQuiz.questions.map((question, index) => {
                        const studentAnswer = selectedAnswers[index];
                        const correctAnswer =
                          quizResult.answerReview.correctAnswers?.[index];

                        const explanation =
                          quizResult.answerReview.explanations?.[index];

                        const isCorrect =
                          studentAnswer !== undefined &&
                          Number(studentAnswer) === Number(correctAnswer);

                        return (
                          <div
                            key={question.id || index}
                            className={`p-4 rounded-xl border ${
                              isCorrect
                                ? "border-emerald-500/30"
                                : "border-destructive/30"
                            } space-y-2`}
                          >
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>Question {index + 1}</span>
                              <span
                                className={
                                  isCorrect
                                    ? "text-emerald-500"
                                    : "text-destructive"
                                }
                              >
                                {isCorrect ? "Correct" : "Incorrect"}
                              </span>
                            </div>

                            <p className="text-xs text-foreground font-semibold">
                              {question.question}
                            </p>

                            {Number.isInteger(Number(correctAnswer)) &&
                              question.options?.[Number(correctAnswer)] !==
                                undefined && (
                                <div className="text-[11px] text-muted-foreground">
                                  Correct answer:{" "}
                                  <span className="text-foreground font-bold">
                                    {question.options[Number(correctAnswer)]}
                                  </span>
                                </div>
                              )}

                            {explanation && (
                              <div className="text-[11px] text-primary italic">
                                Note: {explanation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {/* Submit confirmation */}
          <Dialog
            open={confirmSubmitOpen}
            onOpenChange={setConfirmSubmitOpen}
          >
            <DialogContent className="sm:max-w-md rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-primary" />
                  Submit Assessment?
                </DialogTitle>
              </DialogHeader>

              <div className="py-3 text-xs text-muted-foreground">
                You have answered {Object.keys(selectedAnswers).length} of{" "}
                {activeQuiz.questions.length} questions. Are you ready to
                finalize your submission?
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  variant="outline"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="rounded-xl text-xs"
                >
                  Continue Testing
                </Button>

                <Button
                  onClick={executeSubmission}
                  className="rounded-xl text-xs font-bold"
                >
                  Yes, Submit Now
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {/* Admin create/edit dialog */}
      <Dialog
        open={isQuizModalOpen}
        onOpenChange={(open) => {
          if (!isSubmittingQuiz) setIsQuizModalOpen(open);
        }}
      >
        <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-primary" />
              {editingQuiz ? "Edit Quiz" : "Create New Quiz"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveQuiz} className="space-y-4 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Quiz Title</Label>
              <Input
                placeholder="Enter quiz title..."
                value={quizForm.title}
                onChange={(event) =>
                  setQuizForm((previous) => ({
                    ...previous,
                    title: event.target.value,
                  }))
                }
                className="h-9 text-xs rounded-xl"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Class</Label>
                <select
                  value={quizForm.classId}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      classId: event.target.value,
                      subjectId: "",
                      chapterId: "",
                    }))
                  }
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                  required
                >
                  <option value="">Select Class...</option>
                  {classes.map((classItem) => (
                    <option key={classItem.id} value={classItem.id}>
                      {classItem.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Subject</Label>
                <select
                  value={quizForm.subjectId}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      subjectId: event.target.value,
                      chapterId: "",
                    }))
                  }
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                  required
                >
                  <option value="">Select Subject...</option>
                  {formSubjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Chapter (Optional)</Label>
                <select
                  value={quizForm.chapterId}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      chapterId: event.target.value,
                    }))
                  }
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                >
                  <option value="">General / Entire Syllabus</option>
                  {formChapters.map((chapter) => (
                    <option key={chapter.id} value={chapter.id}>
                      Ch {chapter.chapterNumber}: {chapter.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Time Limit (Minutes)
                </Label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={quizForm.timeLimitMinutes}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      timeLimitMinutes: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Passing Score (%)
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={quizForm.passingScore}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      passingScore: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Quiz Starts</Label>
                <Input
                  type="datetime-local"
                  value={quizForm.startDate}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      startDate: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Quiz Deadline</Label>
                <Input
                  type="datetime-local"
                  value={quizForm.endDate}
                  onChange={(event) =>
                    setQuizForm((previous) => ({
                      ...previous,
                      endDate: event.target.value,
                    }))
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Description / Syllabus Notes
              </Label>
              <Textarea
                rows={2}
                placeholder="Instructions for students..."
                value={quizForm.description}
                onChange={(event) =>
                  setQuizForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
                className="text-xs rounded-xl"
              />
            </div>

            {/* Questions builder */}
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <span className="font-black text-sm text-foreground">
                  Questions ({quizForm.questions.length})
                </span>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addQuestionField}
                  className="text-xs rounded-xl h-8 gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-primary" />
                  Add Question
                </Button>
              </div>

              {quizForm.questions.map((question, questionIndex) => (
                <div
                  key={question.id || questionIndex}
                  className="p-4 rounded-2xl bg-muted/30 border border-border/80 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-primary">
                      Question #{questionIndex + 1}
                    </span>

                    {quizForm.questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeQuestionField(questionIndex)}
                        className="text-muted-foreground hover:text-destructive text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  <Input
                    placeholder="Enter question..."
                    value={question.question}
                    onChange={(event) =>
                      updateQuestionField(
                        questionIndex,
                        "question",
                        event.target.value
                      )
                    }
                    className="h-9 text-xs rounded-xl bg-background"
                    required
                  />

                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Options & Correct Answer:
                    </span>

                    {question.options.map((option, optionIndex) => (
                      <div
                        key={optionIndex}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="radio"
                          name={`correct_${question.id || questionIndex}`}
                          checked={
                            Number(question.correctAnswer) === optionIndex
                          }
                          onChange={() =>
                            updateQuestionField(
                              questionIndex,
                              "correctAnswer",
                              optionIndex
                            )
                          }
                          className="w-4 h-4"
                          title="Mark correct answer"
                        />

                        <span className="text-xs font-mono font-bold w-4 text-muted-foreground">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>

                        <Input
                          placeholder={`Option ${String.fromCharCode(
                            65 + optionIndex
                          )}...`}
                          value={option}
                          onChange={(event) =>
                            updateOptionText(
                              questionIndex,
                              optionIndex,
                              event.target.value
                            )
                          }
                          className="h-8 text-xs rounded-lg flex-1 bg-background"
                          required
                        />
                      </div>
                    ))}
                  </div>

                  <Input
                    placeholder="Explanation..."
                    value={question.explanation || ""}
                    onChange={(event) =>
                      updateQuestionField(
                        questionIndex,
                        "explanation",
                        event.target.value
                      )
                    }
                    className="h-8 text-xs rounded-lg bg-background"
                  />
                </div>
              ))}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsQuizModalOpen(false)}
                className="text-xs rounded-xl"
                disabled={isSubmittingQuiz}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={isSubmittingQuiz}
                className="text-xs font-bold rounded-xl"
              >
                {isSubmittingQuiz
                  ? "Saving..."
                  : editingQuiz
                    ? "Save Changes"
                    : "Publish Quiz"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inspect attempt modal */}
      <Dialog
        open={!!inspectAttemptModal}
        onOpenChange={(open) =>
          !open && setInspectAttemptModal(null)
        }
      >
        <DialogContent className="max-w-xl rounded-2xl max-h-[85vh] overflow-y-auto">
          {inspectAttemptModal && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-primary" />
                  Submission Details — {inspectAttemptModal.userName}
                </DialogTitle>

                <p className="text-xs text-muted-foreground">
                  {inspectAttemptModal.quizTitle} •{" "}
                  {inspectAttemptModal.userEmail}
                </p>
              </DialogHeader>

              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-muted-foreground">Score</div>
                  <div className="text-base font-black text-foreground mt-0.5">
                    {inspectAttemptModal.score} /{" "}
                    {inspectAttemptModal.totalQuestions}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-muted-foreground">Percentage</div>
                  <div className="text-base font-black text-foreground mt-0.5">
                    {inspectAttemptModal.percentage}%
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-muted-foreground">Status</div>
                  <div className="text-sm font-bold text-foreground mt-1">
                    {inspectAttemptModal.passed ? "PASSED" : "FAILED"}
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-2 border-t border-border pt-3">
                <div className="font-bold text-foreground">
                  Answers Breakdown:
                </div>

                {inspectAttemptModal.selectedAnswers &&
                Object.keys(inspectAttemptModal.selectedAnswers).length ? (
                  <div className="space-y-1.5 font-mono text-[11px]">
                    {Object.entries(
                      inspectAttemptModal.selectedAnswers
                    ).map(([questionIndex, optionIndex]) => (
                      <div
                        key={questionIndex}
                        className="p-2 rounded-lg bg-muted/30 flex justify-between"
                      >
                        <span>Question #{Number(questionIndex) + 1}</span>
                        <span className="font-bold text-foreground">
                          Option Selected:{" "}
                          {String.fromCharCode(65 + Number(optionIndex))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    No detailed option log recorded.
                  </p>
                )}
              </div>

              <DialogFooter>
                <Button
                  onClick={() => setInspectAttemptModal(null)}
                  className="text-xs font-bold rounded-xl"
                >
                  Close
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
