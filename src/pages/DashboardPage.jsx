import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  GraduationCap,
  Users,
  BookOpen,
  Layers,
  HelpCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowRight,
  TrendingUp,
  Sparkles,
  Award,
  Trophy,
  Calendar,
  Activity,
  PlayCircle,
  UserCheck,
  UserX,
  FileText,
  ChevronRight,
  BarChart3,
  Flame,
  ClipboardList,
  BookMarked,
  FileCheck2,
  Bell,
  Eye,
  ShieldCheck,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    classes,
    subjects,
    books,
    chapters,
    quizzes,
    students,
    studentAttempts,
    allQuizAttempts,
    announcements,
    assignments,
    addClass,
    addSubject,
    addChapter,
    updateStudentApproval,
  } = useLms();
  const { user, userProfile, isAdmin } = useAuth();

  const displayName =
    userProfile?.name ||
    user?.displayName ||
    (isAdmin ? "Administrator" : "Student");

  // Current Date string
  const currentDateStr = useMemo(() => {
    return new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, []);

  // Admin Quick Action Modal States
  const [quickClassModal, setQuickClassModal] = useState(false);
  const [quickClassData, setQuickClassData] = useState({ name: "", grade: "" });

  const [quickSubModal, setQuickSubModal] = useState(false);
  const [quickSubData, setQuickSubData] = useState({ name: "", classId: "", code: "" });

  // Admin Calculations
  const pendingStudents = useMemo(() => (students || []).filter((s) => !s.isApproved), [students]);
  const approvedStudents = useMemo(() => (students || []).filter((s) => s.isApproved), [students]);
  const recentSubmissions = useMemo(() => (allQuizAttempts || []).slice(0, 6), [allQuizAttempts]);
  const upcomingQuizzesList = useMemo(() => (quizzes || []).slice(0, 4), [quizzes]);
  const recentStudentsList = useMemo(() => (students || []).slice(0, 5), [students]);

  // Student Calculations strictly filtered to student's class
  const studentClassId = !isAdmin ? userProfile?.classId : null;
  const normalizeClassId = (value) => String(value ?? "").trim().toLowerCase();

  const studentClass = useMemo(() => {
    if (!studentClassId) return null;
    return classes.find((c) => normalizeClassId(c.id) === normalizeClassId(studentClassId)) || {
      id: studentClassId,
      name: userProfile?.className || `Class ${String(studentClassId).replace("class-", "")}`,
    };
  }, [classes, studentClassId, userProfile]);

  const studentSubjects = useMemo(() => {
    if (isAdmin) return subjects;
    if (!studentClassId) return [];

    return subjects.filter((subject) => {
      const sameClassId = normalizeClassId(subject.classId) === normalizeClassId(studentClassId);
      const sameClassName =
        userProfile?.className &&
        normalizeClassId(subject.className || "") === normalizeClassId(userProfile.className);
      return sameClassId || sameClassName;
    });
  }, [subjects, isAdmin, studentClassId, userProfile]);

  const studentBooks = useMemo(() => {
    if (isAdmin) return books;
    if (!studentClassId) return [];
    return books.filter(
      (book) =>
        normalizeClassId(book.classId) === normalizeClassId(studentClassId) ||
        (!book.classId &&
          studentSubjects.some(
            (subject) => normalizeClassId(subject.id) === normalizeClassId(book.subjectId)
          ))
    );
  }, [books, isAdmin, studentClassId, studentSubjects]);

  const studentChapters = useMemo(() => {
    if (isAdmin) return chapters;
    if (!studentClassId) return [];
    const studentSubjectIds = new Set(studentSubjects.map((subject) => normalizeClassId(subject.id)));
    const studentBookIds = new Set(studentBooks.map((book) => normalizeClassId(book.id)));
    return chapters.filter(
      (chapter) =>
        normalizeClassId(chapter.classId) === normalizeClassId(studentClassId) ||
        studentSubjectIds.has(normalizeClassId(chapter.subjectId)) ||
        (chapter.bookId && studentBookIds.has(normalizeClassId(chapter.bookId)))
    );
  }, [chapters, isAdmin, studentClassId, studentSubjects, studentBooks]);

  const studentQuizzes = useMemo(() => {
    if (isAdmin) return quizzes;
    if (!studentClassId) return [];
    return quizzes.filter(
      (quiz) => normalizeClassId(quiz.classId) === normalizeClassId(studentClassId)
    );
  }, [quizzes, isAdmin, studentClassId]);

  const studentAssignments = useMemo(() => {
    if (isAdmin) return assignments;
    if (!studentClassId) return [];
    return assignments.filter(
      (assignment) => normalizeClassId(assignment.classId) === normalizeClassId(studentClassId)
    );
  }, [assignments, isAdmin, studentClassId]);

  const studentSubjectChapterCounts = useMemo(() => {
    return studentSubjects.map((subject) => {
      const subjectBooks = studentBooks.filter(
        (book) => normalizeClassId(book.subjectId) === normalizeClassId(subject.id)
      );
      const subjectBookIds = new Set(subjectBooks.map((book) => normalizeClassId(book.id)));
      const subjectChapterIds = new Set(
        studentChapters
          .filter(
            (chapter) =>
              normalizeClassId(chapter.subjectId) === normalizeClassId(subject.id) ||
              (chapter.bookId && subjectBookIds.has(normalizeClassId(chapter.bookId)))
          )
          .map((chapter) => chapter.id)
      );
      const subjectQuizCount = studentQuizzes.filter(
        (quiz) => normalizeClassId(quiz.subjectId) === normalizeClassId(subject.id)
      ).length;

      return {
        subjectId: subject.id,
        chapterCount: subjectChapterIds.size,
        quizCount: subjectQuizCount,
      };
    });
  }, [studentSubjects, studentBooks, studentChapters, studentQuizzes]);

  const userAttempts = useMemo(() => {
    if (!user) return [];
    return studentAttempts.filter((a) => a.userId === user.uid || !a.userId);
  }, [studentAttempts, user]);

  const totalQuizzesCount = studentQuizzes.length;
  const attemptedQuizzesCount = userAttempts.length;
  const passedQuizzesCount = userAttempts.filter((a) => a.passed).length;
  const avgQuizScore =
    attemptedQuizzesCount > 0
      ? Math.round(
          userAttempts.reduce((acc, curr) => acc + (curr.percentage || 0), 0) /
            attemptedQuizzesCount
        )
      : 0;

  const overallProgressPercentage =
    totalQuizzesCount > 0
      ? Math.min(Math.round((passedQuizzesCount / totalQuizzesCount) * 100), 100)
      : 0;

  // Student Continue Learning Target
  const continueLearningItem = useMemo(() => {
    if (studentSubjects.length === 0) return null;
    const latestAttempt = userAttempts[userAttempts.length - 1];
    if (latestAttempt) {
      const matchSubject = studentSubjects.find((s) => String(s.id) === String(latestAttempt.subjectId));
      const matchChapter = chapters.find((c) => String(c.id) === String(latestAttempt.chapterId));
      return {
        subject: matchSubject?.name || "Sindh Board Course",
        subjectId: latestAttempt.subjectId,
        classId: latestAttempt.classId || studentClassId,
        chapterTitle: matchChapter?.title || "Chapter Self-Assessment",
        chapterId: latestAttempt.chapterId,
        progress: latestAttempt.percentage || 70,
        lastActivity: "Recent Quiz Attempt",
      };
    }

    const firstSub = studentSubjects[0];
    const firstChap = chapters.find((c) => String(c.subjectId) === String(firstSub?.id));
    return {
      subject: firstSub?.name || "Mathematics",
      subjectId: firstSub?.id,
      classId: firstSub?.classId || studentClassId,
      chapterTitle: firstChap?.title || "Chapter 1: Foundational Principles",
      chapterId: firstChap?.id || "ch-1",
      progress: 0,
      lastActivity: "Ready to Start",
    };
  }, [studentSubjects, chapters, userAttempts, studentClassId]);

  const handleApproveStudent = async (uid, name) => {
    try {
      await updateStudentApproval(uid, true);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-300">
      {isAdmin && (
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-card border border-border/80 shadow-xl shadow-black/5 dark:shadow-black/20">
          {/* Glow backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full opacity-40 dark:opacity-60"
            style={{
              background:
                "radial-gradient(circle, var(--color-accent-glow) 0%, transparent 70%)",
            }}
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs px-3 py-1 rounded-full font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  {"Institutional Admin Portal"}
                </span>

                <span className="text-xs text-muted-foreground font-medium hidden sm:inline">
                  {currentDateStr}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground">
                Welcome back, <span className="gradient-accent-text">{displayName}</span>
              </h1>

              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Oversee student admissions, official Sindh Textbook Board curriculum, virtual tests, and homework submissions.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Button
                onClick={() => navigate("/quizzes")}
                className="text-xs font-bold rounded-xl h-10 px-4 bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-500 text-white shadow-[0_4px_20px_var(--color-accent-glow)] hover:shadow-[0_6px_28px_var(--color-accent-glow)] gap-2"
              >
                <Plus className="w-4 h-4" /> Create New Quiz
              </Button>

              <Button
                variant="outline"
                onClick={() => navigate("/classes")}
                className="text-xs font-semibold rounded-xl h-10 px-4"
              >
                Curriculum
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          ADMIN DASHBOARD VIEW
         ========================================================================= */}
      {isAdmin ? (
        <div className="space-y-8">
          {/* Admin Metrics Grid (User Requirement 3) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {/* Total Students */}
            <div
              onClick={() => navigate("/students")}
              className="p-4 rounded-2xl bg-card border border-border/80 hover:border-primary/40 hover:-translate-y-0.5 transition-all cursor-pointer shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-2">
                <Users className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-foreground">{students.length}</div>
              <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                Total Students
              </div>
            </div>

            {/* Pending Admissions */}
            <div
              onClick={() => navigate("/students")}
              className="p-4 rounded-2xl bg-card border border-amber-500/40 bg-amber-500/5 hover:border-amber-500 hover:-translate-y-0.5 transition-all cursor-pointer shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-2">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {pendingStudents.length}
              </div>
              <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                Pending Admissions
              </div>
            </div>

            {/* Total Subjects */}
            <div
              onClick={() => navigate("/subjects")}
              className="p-4 rounded-2xl bg-card border border-border/80 hover:border-primary/40 hover:-translate-y-0.5 transition-all cursor-pointer shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-foreground">{subjects.length}</div>
              <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                Total Subjects
              </div>
            </div>

            {/* Total Quizzes */}
            <div
              onClick={() => navigate("/quizzes")}
              className="p-4 rounded-2xl bg-card border border-border/80 hover:border-primary/40 hover:-translate-y-0.5 transition-all cursor-pointer shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-2">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-foreground">{quizzes.length}</div>
              <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                Total Quizzes
              </div>
            </div>

            {/* Total Assignments */}
            <div
              onClick={() => navigate("/assignments")}
              className="p-4 rounded-2xl bg-card border border-border/80 hover:border-primary/40 hover:-translate-y-0.5 transition-all cursor-pointer shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-2">
                <Award className="w-4 h-4" />
              </div>
              <div className="text-2xl font-black text-foreground">{assignments.length}</div>
              <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5">
                Total Assignments
              </div>
            </div>
          </div>

          {/* Admin Quick Actions Bar */}
          <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Institutional Quick Actions
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <Button
                size="sm"
                onClick={() => navigate("/quizzes")}
                className="text-xs font-bold rounded-xl h-9 gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Create Quiz
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/assignments")}
                className="text-xs font-semibold rounded-xl h-9 gap-1.5"
              >
                <Award className="w-3.5 h-3.5 text-primary" /> New Assignment
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/books")}
                className="text-xs font-semibold rounded-xl h-9 gap-1.5"
              >
                <BookMarked className="w-3.5 h-3.5 text-primary" /> Add Textbook
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/chapters")}
                className="text-xs font-semibold rounded-xl h-9 gap-1.5"
              >
                <Layers className="w-3.5 h-3.5 text-primary" /> Add Chapter
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate("/students")}
                className="text-xs font-semibold rounded-xl h-9 gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-primary" /> Review Admissions ({pendingStudents.length})
              </Button>
            </div>
          </div>

          {/* Main 2-Column Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Pending Admissions + Recent Submissions */}
            <div className="lg:col-span-2 space-y-6">
              {/* Pending Admissions Panel */}
              {pendingStudents.length > 0 && (
                <div className="p-5 rounded-2xl bg-amber-500/5 border border-amber-500/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                      <h3 className="font-bold text-sm text-foreground">
                        Pending Student Admissions ({pendingStudents.length})
                      </h3>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate("/students")}
                      className="text-xs text-amber-600 dark:text-amber-400 font-bold"
                    >
                      View All
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {pendingStudents.slice(0, 3).map((st) => (
                      <div
                        key={st.uid}
                        className="p-3 rounded-xl bg-card border border-border/80 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-foreground truncate">{st.name}</div>
                          <div className="text-[11px] text-muted-foreground truncate">{st.email}</div>
                          <div className="text-[10px] font-semibold text-primary mt-0.5">
                            Applying for: {st.className || "Class"}
                          </div>
                        </div>

                        <Button
                          size="sm"
                          onClick={() => handleApproveStudent(st.uid, st.name)}
                          className="text-xs font-bold rounded-xl h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0 shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Quiz Submissions Table */}
              <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-primary" />
                    <h3 className="font-bold text-sm text-foreground">Recent Quiz Submissions</h3>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate("/results")}
                    className="text-xs text-primary font-bold"
                  >
                    View All
                  </Button>
                </div>

                {recentSubmissions.length === 0 ? (
                  <div className="text-center py-8 text-xs text-muted-foreground">
                    No student quiz submissions recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/30 text-muted-foreground uppercase text-[10px] border-b border-border">
                        <tr>
                          <th className="px-3 py-2">Student</th>
                          <th className="px-3 py-2">Quiz</th>
                          <th className="px-3 py-2">Score</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {recentSubmissions.map((sub, idx) => (
                          <tr key={sub.id || idx} className="hover:bg-muted/20">
                            <td className="px-3 py-2.5 font-bold text-foreground">
                              {sub.userName}
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground">
                              {sub.quizTitle}
                            </td>
                            <td className="px-3 py-2.5 font-mono font-bold">
                              {sub.score} / {sub.totalQuestions} ({sub.percentage}%)
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  sub.passed
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "bg-destructive/10 text-destructive"
                                }`}
                              >
                                {sub.passed ? "Pass" : "Fail"}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground text-[10px]">
                              {sub.submittedAtString || "Today"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Right 1 Col: Upcoming Quizzes & Recent Students */}
            <div className="space-y-6">
              {/* Upcoming Quizzes */}
              <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-primary" /> Active Quizzes
                  </h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate("/quizzes")}
                    className="text-xs text-primary font-bold"
                  >
                    Manage
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {upcomingQuizzesList.map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl bg-muted/30 border border-border/60 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-foreground truncate">{q.title}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {q.timeLimitMinutes || 15} mins • {q.questions?.length || 5} questions
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary font-bold">
                        {q.classId}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Students */}
              <div className="p-5 rounded-2xl bg-card border border-border/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" /> Recent Students
                  </h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => navigate("/students")}
                    className="text-xs text-primary font-bold"
                  >
                    Directory
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {recentStudentsList.map((st) => (
                    <div
                      key={st.uid}
                      className="p-3 rounded-xl bg-muted/30 border border-border/60 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-foreground truncate">{st.name}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{st.email}</div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          st.isApproved
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {st.isApproved ? "Approved" : "Pending"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =========================================================================
            STUDENT DASHBOARD VIEW - Subject-led curriculum overview
           ========================================================================= */
        <div className="space-y-7">
          <section className="relative isolate overflow-hidden rounded-3xl border border-border/80 bg-card px-6 py-7 shadow-sm sm:px-8 sm:py-9">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-24 -z-10 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
            />
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
                  <GraduationCap className="h-3.5 w-3.5" />
                  Student learning space
                  {studentClass?.name && <span className="text-muted-foreground">· {studentClass.name}</span>}
                </div>
                <div>
                  <p className="mb-1 text-sm text-muted-foreground">{currentDateStr}</p>
                  <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                    Welcome back, <span className="gradient-accent-text">{displayName}</span>
                  </h1>
                </div>
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                  Pick a subject to explore its chapters, study materials, and quizzes. Your class curriculum is all in one place.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:min-w-64">
                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <BookOpen className="mb-3 h-4 w-4 text-primary" />
                  <div className="text-2xl font-black text-foreground">{studentSubjects.length}</div>
                  <div className="text-xs font-medium text-muted-foreground">Subjects</div>
                </div>
                <div className="rounded-2xl border border-border/70 bg-background/80 p-4">
                  <Layers className="mb-3 h-4 w-4 text-primary" />
                  <div className="text-2xl font-black text-foreground">{studentChapters.length}</div>
                  <div className="text-xs font-medium text-muted-foreground">Chapters</div>
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">Your subjects</h2>
              <p className="text-sm text-muted-foreground">Choose a subject to see every chapter in your curriculum.</p>
            </div>
          </div>

          {studentSubjects.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card px-6 py-14 text-center">
              <BookOpen className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" />
              <h3 className="font-semibold text-foreground">No subjects available yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Subjects for {studentClass?.name || "your class"} will appear here once they are added.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {studentSubjects.map((sub) => {
                const counts = studentSubjectChapterCounts.find((item) => item.subjectId === sub.id);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      navigate(`/classes/${sub.classId || studentClassId}/subjects/${sub.id}/chapters`)
                    }
                    className="group relative flex min-h-56 w-full flex-col overflow-hidden rounded-3xl border border-border/80 bg-card p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-cyan-500 to-emerald-400" />
                    <div className="flex w-full items-start justify-between gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <span className="rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {sub.code || "Subject"}
                      </span>
                    </div>
                    <div className="mt-5 w-full">
                      <h3 className="text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
                        {sub.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
                        {sub.description || "Explore the syllabus and learning materials for this subject."}
                      </p>
                    </div>
                    <div className="mt-auto flex w-full items-center justify-between border-t border-border/70 pt-4">
                      <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-primary" />
                          {counts?.chapterCount || 0} chapters
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <HelpCircle className="h-3.5 w-3.5 text-primary" />
                          {counts?.quizCount || 0} quizzes
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                        Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
